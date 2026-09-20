package service

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/event"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/gateway"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/idempotency"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/payment/domain"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/payment/repository"
)

// ---- fakes ----

type fakeRepo struct {
	byID      map[string]*domain.Payment
	byCode    map[int64]*domain.Payment
	byOrder   map[string]*domain.Payment
	byIdem    map[string]*domain.Payment
	webhooks  map[string]bool // gateway|externalID → seen
	audits    int
	reconcile []*domain.Payment
}

func newFakeRepo() *fakeRepo {
	return &fakeRepo{
		byID: map[string]*domain.Payment{}, byCode: map[int64]*domain.Payment{},
		byOrder: map[string]*domain.Payment{}, byIdem: map[string]*domain.Payment{},
		webhooks: map[string]bool{},
	}
}

func (f *fakeRepo) Create(_ context.Context, p *domain.Payment) error {
	f.byID[p.ID] = p
	f.byCode[p.OrderCode] = p
	f.byOrder[p.OrderID] = p
	if p.IdempotencyKey != "" {
		f.byIdem[p.IdempotencyKey] = p
	}
	return nil
}
func (f *fakeRepo) GetByID(_ context.Context, id string) (*domain.Payment, error) {
	if p, ok := f.byID[id]; ok {
		return p, nil
	}
	return nil, repository.ErrNotFound
}
func (f *fakeRepo) GetByOrderID(_ context.Context, o string) (*domain.Payment, error) {
	if p, ok := f.byOrder[o]; ok {
		return p, nil
	}
	return nil, repository.ErrNotFound
}
func (f *fakeRepo) GetByOrderCode(_ context.Context, c int64) (*domain.Payment, error) {
	if p, ok := f.byCode[c]; ok {
		return p, nil
	}
	return nil, repository.ErrNotFound
}
func (f *fakeRepo) GetByIdempotencyKey(_ context.Context, k string) (*domain.Payment, error) {
	if p, ok := f.byIdem[k]; ok {
		return p, nil
	}
	return nil, repository.ErrNotFound
}
func (f *fakeRepo) Update(_ context.Context, _ *domain.Payment) error { return nil }
func (f *fakeRepo) List(_ context.Context, _ repository.ListFilter) ([]*domain.Payment, error) {
	return nil, nil
}
func (f *fakeRepo) SaveWebhookEvent(_ context.Context, gw, ext string, _ []byte) (bool, error) {
	k := gw + "|" + ext
	if f.webhooks[k] {
		return false, nil
	}
	f.webhooks[k] = true
	return true, nil
}
func (f *fakeRepo) AddAudit(_ context.Context, _ repository.AuditEntry) error { f.audits++; return nil }
func (f *fakeRepo) ExpirePending(_ context.Context, _ time.Time) ([]*domain.Payment, error) {
	return nil, nil
}
func (f *fakeRepo) ListReconcilable(_ context.Context, _ time.Time, _ int) ([]*domain.Payment, error) {
	return f.reconcile, nil
}

// fakeGateway implements gateway.PaymentGateway.
type fakeGateway struct {
	getStatus gateway.Status
}

func (fakeGateway) Name() string { return "FAKE" }
func (fakeGateway) CreatePayment(_ context.Context, req gateway.CreatePaymentRequest) (*gateway.CreatePaymentResponse, error) {
	return &gateway.CreatePaymentResponse{TxnID: "txn-1", CheckoutURL: "http://pay/checkout"}, nil
}
func (g fakeGateway) GetPayment(_ context.Context, txnID string) (*gateway.PaymentResponse, error) {
	return &gateway.PaymentResponse{TxnID: txnID, Status: g.getStatus}, nil
}
func (fakeGateway) CancelPayment(_ context.Context, _ string) error          { return nil }
func (fakeGateway) RefundPayment(_ context.Context, _ string, _ int64) error { return nil }
func (fakeGateway) VerifyWebhook(_ context.Context, req gateway.WebhookRequest) (*gateway.WebhookResult, error) {
	var r gateway.WebhookResult
	if err := json.Unmarshal(req.Body, &r); err != nil {
		return nil, err
	}
	return &r, nil
}

type capturePublisher struct{ keys []string }

func (c *capturePublisher) Publish(_ context.Context, rk string, _ event.PaymentEvent) error {
	c.keys = append(c.keys, rk)
	return nil
}
func (c *capturePublisher) Close() {}

// ---- helpers ----

func newSvc(repo repository.Repository, gw gateway.PaymentGateway) (*Service, *capturePublisher) {
	f := gateway.NewFactory()
	f.Register(gw)
	pub := &capturePublisher{}
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	return New(repo, f, pub, idempotency.New(""), log, "http://base"), pub
}

func TestCreateAndIdempotentReplay(t *testing.T) {
	repo := newFakeRepo()
	svc, _ := newSvc(repo, fakeGateway{})
	ctx := context.Background()

	in := CreateInput{OrderID: "o1", UserID: "u1", Gateway: "FAKE", Amount: 50000, Currency: "VND", IdempotencyKey: "k1"}
	p, err := svc.Create(ctx, in)
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if p.Status != domain.PaymentPending || p.CheckoutURL == "" || p.OrderCode == 0 {
		t.Fatalf("unexpected payment: %+v", p)
	}
	// Replay cùng idempotency key → trả đúng payment cũ, không tạo mới.
	p2, err := svc.Create(ctx, in)
	if err != nil {
		t.Fatalf("replay: %v", err)
	}
	if p2.ID != p.ID {
		t.Fatalf("idempotent replay created a new payment: %s != %s", p2.ID, p.ID)
	}
}

func webhookBody(t *testing.T, ext string, code, amount int64, currency string, paid bool) []byte {
	t.Helper()
	b, _ := json.Marshal(map[string]any{
		"externalId": ext, "orderCode": code, "amount": amount, "currency": currency, "paid": paid,
	})
	return b
}

func TestProcessWebhookPaidAndDedup(t *testing.T) {
	repo := newFakeRepo()
	svc, pub := newSvc(repo, fakeGateway{})
	ctx := context.Background()

	p, _ := svc.Create(ctx, CreateInput{OrderID: "o1", UserID: "u1", Gateway: "FAKE", Amount: 50000, Currency: "VND"})
	body := webhookBody(t, "evt-1", p.OrderCode, 50000, "VND", true)

	if err := svc.ProcessWebhook(ctx, "FAKE", gateway.WebhookRequest{Body: body}); err != nil {
		t.Fatalf("webhook: %v", err)
	}
	if repo.byID[p.ID].Status != domain.PaymentPaid {
		t.Fatalf("want PAID, got %s", repo.byID[p.ID].Status)
	}
	// Gửi lại cùng externalId → dedupe, không đổi state, không phát event lần 2.
	if err := svc.ProcessWebhook(ctx, "FAKE", gateway.WebhookRequest{Body: body}); err != nil {
		t.Fatalf("webhook dup: %v", err)
	}
	if got := countKey(pub.keys, event.RoutingPaid); got != 1 {
		t.Fatalf("payment.paid published %d times, want 1", got)
	}
}

func TestRefundPartialThenFull(t *testing.T) {
	repo := newFakeRepo()
	svc, pub := newSvc(repo, fakeGateway{})
	ctx := context.Background()

	p, _ := svc.Create(ctx, CreateInput{OrderID: "o1", UserID: "u1", Gateway: "FAKE", Amount: 100000, Currency: "VND"})
	_ = svc.ProcessWebhook(ctx, "FAKE", gateway.WebhookRequest{Body: webhookBody(t, "e1", p.OrderCode, 100000, "VND", true)})

	r1, err := svc.Refund(ctx, p.ID, 40000)
	if err != nil || r1.Status != domain.PaymentPartiallyRefunded {
		t.Fatalf("partial refund: status=%s err=%v", r1.Status, err)
	}
	r2, err := svc.Refund(ctx, p.ID, 0) // hoàn phần còn lại
	if err != nil || r2.Status != domain.PaymentRefunded || r2.RefundedAmount != 100000 {
		t.Fatalf("full refund: status=%s refunded=%d err=%v", r2.Status, r2.RefundedAmount, err)
	}
	if got := countKey(pub.keys, event.RoutingRefunded); got != 2 {
		t.Fatalf("payment.refunded published %d times, want 2", got)
	}
}

func TestReconcileMarksPaid(t *testing.T) {
	repo := newFakeRepo()
	svc, pub := newSvc(repo, fakeGateway{getStatus: gateway.StatusPaid})
	ctx := context.Background()

	p, _ := svc.Create(ctx, CreateInput{OrderID: "o1", UserID: "u1", Gateway: "FAKE", Amount: 50000, Currency: "VND"})
	p.GatewayTxnID = "txn-1"
	repo.reconcile = []*domain.Payment{p}

	n, err := svc.Reconcile(ctx)
	if err != nil || n != 1 {
		t.Fatalf("reconcile: n=%d err=%v", n, err)
	}
	if p.Status != domain.PaymentPaid {
		t.Fatalf("want PAID after reconcile, got %s", p.Status)
	}
	if countKey(pub.keys, event.RoutingPaid) != 1 {
		t.Fatalf("reconcile should publish payment.paid once")
	}
}

func countKey(keys []string, k string) int {
	n := 0
	for _, x := range keys {
		if x == k {
			n++
		}
	}
	return n
}
