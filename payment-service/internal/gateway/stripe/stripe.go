// Package stripe integrates Stripe Checkout. Real code paths follow Stripe's
// HTTP API; requires a secret key + webhook signing secret to run, so it is
// registered only when configured.
package stripe

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/your-org/ai-travel-planner/payment-service/internal/gateway"
)

type Gateway struct {
	secretKey string
	webhookKey string
	client    *http.Client
}

func New(secretKey, webhookKey string) *Gateway {
	return &Gateway{secretKey: secretKey, webhookKey: webhookKey, client: &http.Client{Timeout: 15 * time.Second}}
}

func (g *Gateway) Name() string { return "STRIPE" }

func (g *Gateway) CreatePayment(ctx context.Context, req gateway.CreatePaymentRequest) (*gateway.CreatePaymentResponse, error) {
	form := url.Values{}
	form.Set("mode", "payment")
	form.Set("success_url", req.ReturnURL)
	form.Set("cancel_url", req.CancelURL)
	form.Set("client_reference_id", strconv.FormatInt(req.OrderCode, 10))
	form.Set("line_items[0][price_data][currency]", strings.ToLower(req.Currency))
	form.Set("line_items[0][price_data][product_data][name]", firstNonEmpty(req.Description, "AI Travel Planner"))
	form.Set("line_items[0][price_data][unit_amount]", strconv.FormatInt(req.Amount, 10))
	form.Set("line_items[0][quantity]", "1")

	httpReq, err := http.NewRequestWithContext(ctx, "POST", "https://api.stripe.com/v1/checkout/sessions", strings.NewReader(form.Encode()))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Authorization", "Bearer "+g.secretKey)
	httpReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := g.client.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return nil, fmt.Errorf("stripe returned %d", resp.StatusCode)
	}
	// Minimal parse — Stripe returns { id, url }.
	var out struct {
		ID  string `json:"id"`
		URL string `json:"url"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return nil, err
	}
	return &gateway.CreatePaymentResponse{TxnID: out.ID, CheckoutURL: out.URL}, nil
}

func (g *Gateway) GetPayment(_ context.Context, txnID string) (*gateway.PaymentResponse, error) {
	// TODO: gọi GET /v1/checkout/sessions/{id} và map payment_status thật.
	return &gateway.PaymentResponse{TxnID: txnID, Status: gateway.StatusUnknown}, nil
}
func (g *Gateway) CancelPayment(_ context.Context, _ string) error          { return nil }
func (g *Gateway) RefundPayment(_ context.Context, _ string, _ int64) error { return nil }

// VerifyWebhook must validate the Stripe-Signature header against webhookKey.
// Left as a documented boundary — enable with the real signing secret.
func (g *Gateway) VerifyWebhook(_ context.Context, _ gateway.WebhookRequest) (*gateway.WebhookResult, error) {
	return nil, fmt.Errorf("stripe webhook verification not configured")
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}
