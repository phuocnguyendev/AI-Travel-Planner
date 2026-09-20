package service

import (
	"context"
	"crypto/rand"
	"encoding/binary"
	"fmt"
	"log/slog"
	"time"

	"github.com/google/uuid"

	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/event"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/gateway"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/idempotency"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/metrics"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/payment/domain"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/payment/repository"
)

const paymentTTL = 15 * time.Minute

type CreateInput struct {
	OrderID        string
	UserID         string
	Gateway        string
	Amount         int64
	Currency       string
	Description    string
	Items          []domain.PaymentItem
	Metadata       map[string]any
	IdempotencyKey string
}

type Service struct {
	repo    repository.Repository
	factory *gateway.Factory
	events  event.Publisher
	idem    *idempotency.Service
	log     *slog.Logger
	baseURL string
}

func New(repo repository.Repository, f *gateway.Factory, ev event.Publisher, idem *idempotency.Service, log *slog.Logger, baseURL string) *Service {
	return &Service{repo: repo, factory: f, events: ev, idem: idem, log: log, baseURL: baseURL}
}

func (s *Service) Create(ctx context.Context, in CreateInput) (*domain.Payment, error) {
	if in.IdempotencyKey != "" {
		if existing, err := s.repo.GetByIdempotencyKey(ctx, in.IdempotencyKey); err == nil {
			return existing, nil // idempotent replay
		}
	}
	gw, err := s.factory.Get(in.Gateway)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	exp := now.Add(paymentTTL)
	p := &domain.Payment{
		ID:             uuid.NewString(),
		OrderID:        in.OrderID,
		UserID:         in.UserID,
		Gateway:        in.Gateway,
		OrderCode:      newOrderCode(),
		Amount:         in.Amount,
		Currency:       in.Currency,
		Status:         domain.PaymentPending,
		Description:    in.Description,
		Items:          in.Items,
		Metadata:       in.Metadata,
		IdempotencyKey: in.IdempotencyKey,
		ExpiresAt:      &exp,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	for i := range p.Items {
		if p.Items[i].ID == "" {
			p.Items[i].ID = uuid.NewString()
		}
		p.Items[i].PaymentID = p.ID
	}

	gwItems := make([]gateway.Item, 0, len(in.Items))
	for _, it := range in.Items {
		gwItems = append(gwItems, gateway.Item{Name: it.Name, Quantity: it.Quantity, Price: it.UnitPrice})
	}
	resp, err := gw.CreatePayment(ctx, gateway.CreatePaymentRequest{
		OrderCode:   p.OrderCode,
		Amount:      p.Amount,
		Currency:    p.Currency,
		Description: p.Description,
		ReturnURL:   fmt.Sprintf("%s/payment/return?order=%s", s.baseURL, p.OrderID),
		CancelURL:   fmt.Sprintf("%s/payment/cancel?order=%s", s.baseURL, p.OrderID),
		Items:       gwItems,
		Metadata:    p.Metadata,
	})
	if err != nil {
		return nil, fmt.Errorf("gateway create failed: %w", err)
	}
	p.GatewayTxnID = resp.TxnID
	p.CheckoutURL = resp.CheckoutURL
	p.QRCode = resp.QRCode

	if err := s.repo.Create(ctx, p); err != nil {
		return nil, err
	}
	_ = s.repo.AddAudit(ctx, repository.AuditEntry{PaymentID: p.ID, Action: "CREATE", ToStatus: string(p.Status), Actor: "system"})
	metrics.Created.WithLabelValues(p.Gateway).Inc()
	return p, nil
}

func (s *Service) GetByID(ctx context.Context, id string) (*domain.Payment, error) {
	return s.repo.GetByID(ctx, id)
}
func (s *Service) GetByOrderID(ctx context.Context, orderID string) (*domain.Payment, error) {
	return s.repo.GetByOrderID(ctx, orderID)
}
func (s *Service) History(ctx context.Context, f repository.ListFilter) ([]*domain.Payment, error) {
	return s.repo.List(ctx, f)
}

func (s *Service) Refund(ctx context.Context, paymentID string, amount int64) (*domain.Payment, error) {
	p, err := s.repo.GetByID(ctx, paymentID)
	if err != nil {
		return nil, err
	}
	if amount <= 0 {
		amount = p.Amount - p.RefundedAmount // full remaining
	}
	gw, err := s.factory.Get(p.Gateway)
	if err != nil {
		return nil, err
	}
	if err := gw.RefundPayment(ctx, p.GatewayTxnID, amount); err != nil {
		return nil, fmt.Errorf("gateway refund failed: %w", err)
	}
	from := p.Status
	if err := p.Refund(amount); err != nil {
		return nil, err
	}
	if err := s.repo.Update(ctx, p); err != nil {
		return nil, err
	}
	_ = s.repo.AddAudit(ctx, repository.AuditEntry{PaymentID: p.ID, Action: "REFUND", FromStatus: string(from), ToStatus: string(p.Status), Actor: "system", Detail: fmt.Sprintf("amount=%d", amount)})
	metrics.Refunded.WithLabelValues(p.Gateway).Inc()
	s.publish(ctx, event.RoutingRefunded, p)
	return p, nil
}

// ProcessWebhook verifies + applies a gateway webhook (idempotent, forward-only).
func (s *Service) ProcessWebhook(ctx context.Context, gatewayName string, req gateway.WebhookRequest) error {
	gw, err := s.factory.Get(gatewayName)
	if err != nil {
		return err
	}
	res, err := gw.VerifyWebhook(ctx, req)
	if err != nil {
		metrics.Webhooks.WithLabelValues(gatewayName, "error").Inc()
		return fmt.Errorf("webhook verify failed: %w", err)
	}
	// Idempotency: dedupe by provider event id (durable) + Redis short-circuit.
	isNew, err := s.repo.SaveWebhookEvent(ctx, gatewayName, res.ExternalID, req.Body)
	if err != nil {
		return err
	}
	if !isNew {
		metrics.Webhooks.WithLabelValues(gatewayName, "duplicate").Inc()
		s.log.Info("webhook duplicate ignored", "gateway", gatewayName, "externalId", res.ExternalID)
		return nil
	}

	p, err := s.repo.GetByOrderCode(ctx, res.OrderCode)
	if err != nil {
		return err
	}
	lockKey := "pay:" + p.ID
	if ok, _ := s.idem.Lock(ctx, lockKey, 10*time.Second); !ok {
		return fmt.Errorf("payment %s is being processed", p.ID)
	}
	defer s.idem.Unlock(ctx, lockKey)

	from := p.Status
	if res.Paid {
		if err := p.MarkPaid(res.Amount, res.Currency, time.Now().UTC()); err != nil {
			return err // amount mismatch or non-forward transition
		}
	} else {
		if err := p.MarkFailed(); err != nil {
			return err
		}
	}
	if err := s.repo.Update(ctx, p); err != nil {
		return err
	}
	_ = s.repo.AddAudit(ctx, repository.AuditEntry{PaymentID: p.ID, Action: "WEBHOOK", FromStatus: string(from), ToStatus: string(p.Status), Actor: gatewayName})
	metrics.Webhooks.WithLabelValues(gatewayName, "applied").Inc()
	if res.Paid {
		metrics.Paid.WithLabelValues(p.Gateway).Inc()
		s.publish(ctx, event.RoutingPaid, p)
	} else {
		metrics.Failed.WithLabelValues(p.Gateway).Inc()
		s.publish(ctx, event.RoutingFailed, p)
	}
	return nil
}

// ExpireDue marks overdue PENDING payments as EXPIRED (scheduled).
func (s *Service) ExpireDue(ctx context.Context) (int, error) {
	due, err := s.repo.ExpirePending(ctx, time.Now().UTC())
	if err != nil {
		return 0, err
	}
	for _, p := range due {
		if err := p.MarkExpired(); err != nil {
			continue
		}
		_ = s.repo.Update(ctx, p)
		_ = s.repo.AddAudit(ctx, repository.AuditEntry{PaymentID: p.ID, Action: "EXPIRE", ToStatus: string(p.Status), Actor: "scheduler"})
		metrics.Expired.Inc()
		s.publish(ctx, event.RoutingExpired, p)
	}
	return len(due), nil
}

// reconcileAge: chỉ đối soát payment PENDING đủ "già" (webhook lẽ ra đã tới).
const reconcileAge = 2 * time.Minute

// Reconcile hỏi thẳng gateway trạng thái các payment PENDING bị kẹt (webhook
// lỡ/mất) và cập nhật lại. Idempotent nhờ transition forward-only + lock.
// Trả về số payment đã được cập nhật.
func (s *Service) Reconcile(ctx context.Context) (int, error) {
	cutoff := time.Now().UTC().Add(-reconcileAge)
	list, err := s.repo.ListReconcilable(ctx, cutoff, 100)
	if err != nil {
		return 0, err
	}
	updated := 0
	for _, p := range list {
		gw, err := s.factory.Get(p.Gateway)
		if err != nil {
			continue
		}
		res, err := gw.GetPayment(ctx, p.GatewayTxnID)
		if err != nil {
			s.log.Warn("reconcile query failed", "paymentId", p.ID, "err", err)
			continue
		}
		// UNKNOWN/PENDING → chưa kết luận, để lần sau.
		if res.Status != gateway.StatusPaid && res.Status != gateway.StatusFailed && res.Status != gateway.StatusCancelled {
			continue
		}

		lockKey := "pay:" + p.ID
		if ok, _ := s.idem.Lock(ctx, lockKey, 10*time.Second); !ok {
			continue // đang được webhook xử lý
		}
		if err := s.applyReconciled(ctx, p, res); err != nil {
			s.log.Warn("reconcile apply failed", "paymentId", p.ID, "err", err)
		} else {
			updated++
		}
		s.idem.Unlock(ctx, lockKey)
	}
	return updated, nil
}

func (s *Service) applyReconciled(ctx context.Context, p *domain.Payment, res *gateway.PaymentResponse) error {
	from := p.Status
	routing := event.RoutingFailed
	if res.Status == gateway.StatusPaid {
		if err := p.MarkPaid(p.Amount, p.Currency, time.Now().UTC()); err != nil {
			return err
		}
		routing = event.RoutingPaid
	} else {
		if err := p.MarkFailed(); err != nil {
			return err
		}
	}
	if err := s.repo.Update(ctx, p); err != nil {
		return err
	}
	_ = s.repo.AddAudit(ctx, repository.AuditEntry{PaymentID: p.ID, Action: "RECONCILE", FromStatus: string(from), ToStatus: string(p.Status), Actor: "reconciler"})
	metrics.Reconciled.Inc()
	if routing == event.RoutingPaid {
		metrics.Paid.WithLabelValues(p.Gateway).Inc()
	} else {
		metrics.Failed.WithLabelValues(p.Gateway).Inc()
	}
	s.publish(ctx, routing, p)
	return nil
}

func (s *Service) publish(ctx context.Context, routingKey string, p *domain.Payment) {
	err := s.events.Publish(ctx, routingKey, event.PaymentEvent{
		Version: event.EventVersion,
		Event:   routingKey, PaymentID: p.ID, OrderID: p.OrderID, UserID: p.UserID,
		Amount: p.Amount, Currency: p.Currency, Gateway: p.Gateway, At: time.Now().UTC().Format(time.RFC3339),
	})
	if err != nil {
		// Never fail the transaction because the bus is down — log for retry/DLQ.
		s.log.Warn("event publish failed", "routingKey", routingKey, "paymentId", p.ID, "err", err)
	}
}

// newOrderCode returns a positive int64 order code (gateway-friendly).
func newOrderCode() int64 {
	var b [8]byte
	_, _ = rand.Read(b[:])
	n := int64(binary.BigEndian.Uint64(b[:]) & 0x7FFFFFFFFFFF) // 47-bit positive
	if n == 0 {
		n = time.Now().UnixMilli()
	}
	return n
}
