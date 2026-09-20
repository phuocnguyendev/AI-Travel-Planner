// Package mock is a deterministic gateway for LOCAL DEV and tests only.
// It never touches a real payment provider — do not enable in production config.
package mock

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"

	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/gateway"
)

type Gateway struct {
	secret string // used to sign/verify mock webhooks
}

func New(secret string) *Gateway {
	if secret == "" {
		secret = "mock-secret"
	}
	return &Gateway{secret: secret}
}

func (g *Gateway) Name() string { return "MOCK" }

func (g *Gateway) CreatePayment(_ context.Context, req gateway.CreatePaymentRequest) (*gateway.CreatePaymentResponse, error) {
	txn := fmt.Sprintf("mock-txn-%d", req.OrderCode)
	return &gateway.CreatePaymentResponse{
		TxnID:       txn,
		CheckoutURL: fmt.Sprintf("http://localhost:3002/mock-checkout?order=%d&amount=%d", req.OrderCode, req.Amount),
		QRCode:      fmt.Sprintf("MOCKQR:%d:%d", req.OrderCode, req.Amount),
	}, nil
}

func (g *Gateway) GetPayment(_ context.Context, txnID string) (*gateway.PaymentResponse, error) {
	// Mock không giữ state — trạng thái chỉ đổi qua webhook, nên đối soát trả PENDING.
	return &gateway.PaymentResponse{TxnID: txnID, Status: gateway.StatusPending}, nil
}

func (g *Gateway) CancelPayment(_ context.Context, _ string) error { return nil }

func (g *Gateway) RefundPayment(_ context.Context, _ string, _ int64) error { return nil }

// Sign produces the signature a mock webhook body must carry (HMAC-SHA256).
func (g *Gateway) Sign(body []byte) string {
	mac := hmac.New(sha256.New, []byte(g.secret))
	mac.Write(body)
	return hex.EncodeToString(mac.Sum(nil))
}

func (g *Gateway) VerifyWebhook(_ context.Context, req gateway.WebhookRequest) (*gateway.WebhookResult, error) {
	expected := g.Sign(req.Body)
	got := req.Headers["X-Signature"]
	if !hmac.Equal([]byte(expected), []byte(got)) {
		return nil, fmt.Errorf("invalid mock signature")
	}
	var payload struct {
		EventID   string `json:"eventId"`
		TxnID     string `json:"txnId"`
		OrderCode int64  `json:"orderCode"`
		Amount    int64  `json:"amount"`
		Currency  string `json:"currency"`
		Status    string `json:"status"`
	}
	if err := json.Unmarshal(req.Body, &payload); err != nil {
		return nil, err
	}
	return &gateway.WebhookResult{
		ExternalID: payload.EventID,
		TxnID:      payload.TxnID,
		OrderCode:  payload.OrderCode,
		Amount:     payload.Amount,
		Currency:   payload.Currency,
		Paid:       payload.Status == "PAID",
	}, nil
}
