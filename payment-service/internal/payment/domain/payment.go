package domain

import (
	"errors"
	"time"
)

var (
	ErrInvalidTransition = errors.New("invalid payment status transition")
	ErrAmountMismatch    = errors.New("amount/currency mismatch")
	ErrRefundExceeds     = errors.New("refund amount exceeds paid amount")
	ErrNotRefundable     = errors.New("payment is not in a refundable state")
)

// Payment is the aggregate root — the source of truth for one transaction.
type Payment struct {
	ID             string                 `json:"id"`
	OrderID        string                 `json:"orderId"`
	UserID         string                 `json:"userId"`
	Gateway        string                 `json:"gateway"`
	GatewayTxnID   string                 `json:"gatewayTxnId,omitempty"`
	OrderCode      int64                  `json:"orderCode"`
	Amount         int64                  `json:"amount"`   // smallest currency unit
	Currency       string                 `json:"currency"` // VND, USD, ...
	Status         PaymentStatus          `json:"status"`
	Description    string                 `json:"description,omitempty"`
	Items          []PaymentItem          `json:"items,omitempty"`
	Metadata       map[string]any         `json:"metadata,omitempty"`
	IdempotencyKey string                 `json:"-"`
	RefundedAmount int64                  `json:"refundedAmount"`
	CheckoutURL    string                 `json:"checkoutUrl,omitempty"`
	QRCode         string                 `json:"qrCode,omitempty"`
	ExpiresAt      *time.Time             `json:"expiresAt,omitempty"`
	PaidAt         *time.Time             `json:"paidAt,omitempty"`
	CreatedAt      time.Time              `json:"createdAt"`
	UpdatedAt      time.Time              `json:"updatedAt"`
}

func (p *Payment) transition(to PaymentStatus) error {
	if !CanTransition(p.Status, to) {
		return ErrInvalidTransition
	}
	p.Status = to
	p.UpdatedAt = time.Now().UTC()
	return nil
}

// MarkPaid validates the amount/currency then moves PENDING → PAID.
func (p *Payment) MarkPaid(amount int64, currency string, at time.Time) error {
	if amount != p.Amount || currency != p.Currency {
		return ErrAmountMismatch
	}
	if err := p.transition(PaymentPaid); err != nil {
		return err
	}
	p.PaidAt = &at
	return nil
}

func (p *Payment) MarkFailed() error   { return p.transition(PaymentFailed) }
func (p *Payment) MarkExpired() error  { return p.transition(PaymentExpired) }
func (p *Payment) MarkCancelled() error { return p.transition(PaymentCancelled) }

// Refund records a (partial or full) refund. Full → REFUNDED, else PARTIALLY_REFUNDED.
func (p *Payment) Refund(amount int64) error {
	if p.Status != PaymentPaid && p.Status != PaymentPartiallyRefunded {
		return ErrNotRefundable
	}
	if amount <= 0 || p.RefundedAmount+amount > p.Amount {
		return ErrRefundExceeds
	}
	p.RefundedAmount += amount
	to := PaymentPartiallyRefunded
	if p.RefundedAmount == p.Amount {
		to = PaymentRefunded
	}
	return p.transition(to)
}

// IsExpired reports whether a pending payment has passed its expiry.
func (p *Payment) IsExpired(now time.Time) bool {
	return p.Status == PaymentPending && p.ExpiresAt != nil && now.After(*p.ExpiresAt)
}
