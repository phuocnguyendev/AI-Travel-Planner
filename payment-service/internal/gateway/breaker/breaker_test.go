package breaker

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/gateway"
)

// stubGateway: GetPayment trả lỗi/thành công theo cờ; đếm số lần thực gọi inner.
type stubGateway struct {
	fail  bool
	calls int
}

func (s *stubGateway) Name() string { return "STUB" }
func (s *stubGateway) CreatePayment(context.Context, gateway.CreatePaymentRequest) (*gateway.CreatePaymentResponse, error) {
	return nil, nil
}
func (s *stubGateway) GetPayment(context.Context, string) (*gateway.PaymentResponse, error) {
	s.calls++
	if s.fail {
		return nil, errors.New("boom")
	}
	return &gateway.PaymentResponse{Status: gateway.StatusPaid}, nil
}
func (s *stubGateway) CancelPayment(context.Context, string) error        { return nil }
func (s *stubGateway) RefundPayment(context.Context, string, int64) error { return nil }
func (s *stubGateway) VerifyWebhook(context.Context, gateway.WebhookRequest) (*gateway.WebhookResult, error) {
	return nil, nil
}

func TestBreakerTripsAndRecovers(t *testing.T) {
	stub := &stubGateway{fail: true}
	b := Wrap(stub, 3, 50*time.Millisecond)
	ctx := context.Background()

	// 3 lỗi liên tiếp → mở mạch.
	for i := 0; i < 3; i++ {
		if _, err := b.GetPayment(ctx, "t"); err == nil {
			t.Fatalf("expected error on call %d", i)
		}
	}
	// Khi mở: fail-fast, KHÔNG gọi inner nữa.
	callsAtOpen := stub.calls
	if _, err := b.GetPayment(ctx, "t"); !errors.Is(err, ErrCircuitOpen) {
		t.Fatalf("expected ErrCircuitOpen, got %v", err)
	}
	if stub.calls != callsAtOpen {
		t.Fatalf("inner should not be called while open")
	}

	// Sau cooldown → half-open thử lại; provider hồi phục → đóng mạch.
	time.Sleep(60 * time.Millisecond)
	stub.fail = false
	if _, err := b.GetPayment(ctx, "t"); err != nil {
		t.Fatalf("expected success after recovery, got %v", err)
	}
	// Mạch đã đóng: call tiếp vẫn đi qua.
	if _, err := b.GetPayment(ctx, "t"); err != nil {
		t.Fatalf("expected closed circuit, got %v", err)
	}
}

func TestBreakerDoesNotBlockVerifyWebhook(t *testing.T) {
	stub := &stubGateway{fail: true}
	b := Wrap(stub, 1, time.Minute)
	ctx := context.Background()
	_, _ = b.GetPayment(ctx, "t") // mở mạch ngay (threshold=1)

	// VerifyWebhook không đi qua breaker → vẫn chạy dù mạch mở.
	if _, err := b.VerifyWebhook(ctx, gateway.WebhookRequest{}); err != nil {
		t.Fatalf("VerifyWebhook should bypass breaker, got %v", err)
	}
}
