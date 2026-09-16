package domain

import (
	"testing"
	"time"
)

func newPending() *Payment {
	return &Payment{ID: "p1", Amount: 100000, Currency: "VND", Status: PaymentPending}
}

func TestStateMachine(t *testing.T) {
	if !CanTransition(PaymentPending, PaymentPaid) {
		t.Fatal("PENDING→PAID must be allowed")
	}
	if CanTransition(PaymentPaid, PaymentPending) {
		t.Fatal("PAID→PENDING must be forbidden (forward-only)")
	}
	if CanTransition(PaymentFailed, PaymentPaid) {
		t.Fatal("FAILED is terminal")
	}
	if !IsTerminal(PaymentRefunded) || IsTerminal(PaymentPending) {
		t.Fatal("terminal detection wrong")
	}
}

func TestMarkPaidAmountMismatch(t *testing.T) {
	p := newPending()
	if err := p.MarkPaid(999, "VND", time.Now()); err != ErrAmountMismatch {
		t.Fatalf("expected amount mismatch, got %v", err)
	}
	if err := p.MarkPaid(100000, "USD", time.Now()); err != ErrAmountMismatch {
		t.Fatalf("expected currency mismatch, got %v", err)
	}
	if err := p.MarkPaid(100000, "VND", time.Now()); err != nil {
		t.Fatalf("expected success, got %v", err)
	}
	if p.Status != PaymentPaid || p.PaidAt == nil {
		t.Fatal("payment not marked paid")
	}
}

func TestRefundPartialThenFull(t *testing.T) {
	p := newPending()
	_ = p.MarkPaid(100000, "VND", time.Now())

	if err := p.Refund(30000); err != nil {
		t.Fatalf("partial refund failed: %v", err)
	}
	if p.Status != PaymentPartiallyRefunded || p.RefundedAmount != 30000 {
		t.Fatalf("unexpected state: %s / %d", p.Status, p.RefundedAmount)
	}
	if err := p.Refund(70000); err != nil {
		t.Fatalf("final refund failed: %v", err)
	}
	if p.Status != PaymentRefunded {
		t.Fatalf("expected REFUNDED, got %s", p.Status)
	}
}

func TestRefundExceeds(t *testing.T) {
	p := newPending()
	_ = p.MarkPaid(100000, "VND", time.Now())
	if err := p.Refund(200000); err != ErrRefundExceeds {
		t.Fatalf("expected refund-exceeds, got %v", err)
	}
}

func TestRefundNotPaid(t *testing.T) {
	p := newPending()
	if err := p.Refund(1000); err != ErrNotRefundable {
		t.Fatalf("expected not-refundable, got %v", err)
	}
}

func TestIsExpired(t *testing.T) {
	past := time.Now().Add(-time.Hour)
	p := &Payment{Status: PaymentPending, ExpiresAt: &past}
	if !p.IsExpired(time.Now()) {
		t.Fatal("should be expired")
	}
}
