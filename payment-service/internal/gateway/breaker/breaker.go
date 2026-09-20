// Package breaker bọc một PaymentGateway bằng circuit breaker: sau N lần lỗi
// liên tiếp, các lời gọi MẠNG bị chặn ngay (fail-fast) trong `cooldown`, tránh
// dồn request vào gateway đang chết. Hết cooldown → half-open thử 1 lần:
// thành công → đóng lại, thất bại → mở tiếp.
//
// VerifyWebhook KHÔNG bị chặn — nó chỉ là kiểm tra chữ ký cục bộ, không gọi mạng.
package breaker

import (
	"context"
	"errors"
	"sync"
	"time"

	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/gateway"
)

var ErrCircuitOpen = errors.New("gateway circuit open")

type state int

const (
	closed state = iota
	open
	halfOpen
)

type Breaker struct {
	inner     gateway.PaymentGateway
	threshold int
	cooldown  time.Duration

	mu       sync.Mutex
	st       state
	failures int
	openedAt time.Time
}

// Wrap bọc gateway với ngưỡng lỗi + thời gian cooldown.
func Wrap(inner gateway.PaymentGateway, threshold int, cooldown time.Duration) *Breaker {
	if threshold <= 0 {
		threshold = 5
	}
	if cooldown <= 0 {
		cooldown = 30 * time.Second
	}
	return &Breaker{inner: inner, threshold: threshold, cooldown: cooldown, st: closed}
}

func (b *Breaker) Name() string { return b.inner.Name() }

// allow quyết định có cho request đi qua không (và chuyển open→half-open khi hết cooldown).
func (b *Breaker) allow() error {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.st == open {
		if time.Since(b.openedAt) < b.cooldown {
			return ErrCircuitOpen
		}
		b.st = halfOpen // thử 1 request
	}
	return nil
}

func (b *Breaker) record(err error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if err != nil {
		b.failures++
		if b.st == halfOpen || b.failures >= b.threshold {
			b.st = open
			b.openedAt = time.Now()
		}
		return
	}
	// thành công → reset
	b.failures = 0
	b.st = closed
}

// call bọc 1 lời gọi mạng qua breaker.
func (b *Breaker) call(fn func() error) error {
	if err := b.allow(); err != nil {
		return err
	}
	err := fn()
	b.record(err)
	return err
}

func (b *Breaker) CreatePayment(ctx context.Context, req gateway.CreatePaymentRequest) (*gateway.CreatePaymentResponse, error) {
	var out *gateway.CreatePaymentResponse
	err := b.call(func() error {
		r, e := b.inner.CreatePayment(ctx, req)
		out = r
		return e
	})
	return out, err
}

func (b *Breaker) GetPayment(ctx context.Context, txnID string) (*gateway.PaymentResponse, error) {
	var out *gateway.PaymentResponse
	err := b.call(func() error {
		r, e := b.inner.GetPayment(ctx, txnID)
		out = r
		return e
	})
	return out, err
}

func (b *Breaker) CancelPayment(ctx context.Context, txnID string) error {
	return b.call(func() error { return b.inner.CancelPayment(ctx, txnID) })
}

func (b *Breaker) RefundPayment(ctx context.Context, txnID string, amount int64) error {
	return b.call(func() error { return b.inner.RefundPayment(ctx, txnID, amount) })
}

// VerifyWebhook đi thẳng — không qua breaker (không phải call mạng).
func (b *Breaker) VerifyWebhook(ctx context.Context, req gateway.WebhookRequest) (*gateway.WebhookResult, error) {
	return b.inner.VerifyWebhook(ctx, req)
}
