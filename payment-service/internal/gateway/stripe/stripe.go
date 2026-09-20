// Package stripe integrates Stripe Checkout. Real code paths follow Stripe's
// HTTP API; requires a secret key + webhook signing secret to run, so it is
// registered only when configured.
package stripe

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/gateway"
)

// webhookTolerance: chống replay — bỏ event có timestamp lệch quá xa.
const webhookTolerance = 5 * time.Minute

type Gateway struct {
	secretKey  string
	webhookKey string
	client     *http.Client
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

// GetPayment gọi GET /v1/checkout/sessions/{id} và map payment_status/status.
func (g *Gateway) GetPayment(ctx context.Context, txnID string) (*gateway.PaymentResponse, error) {
	httpReq, err := http.NewRequestWithContext(ctx, "GET", "https://api.stripe.com/v1/checkout/sessions/"+txnID, nil)
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Authorization", "Bearer "+g.secretKey)
	resp, err := g.client.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return nil, fmt.Errorf("stripe returned %d", resp.StatusCode)
	}
	var out struct {
		Status        string `json:"status"`         // open | complete | expired
		PaymentStatus string `json:"payment_status"` // paid | unpaid | no_payment_required
		AmountTotal   int64  `json:"amount_total"`
		Currency      string `json:"currency"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return nil, err
	}
	return &gateway.PaymentResponse{
		TxnID:    txnID,
		Status:   mapStripeStatus(out.Status, out.PaymentStatus),
		Amount:   out.AmountTotal,
		Currency: strings.ToUpper(out.Currency),
	}, nil
}

func mapStripeStatus(status, paymentStatus string) gateway.Status {
	switch {
	case paymentStatus == "paid":
		return gateway.StatusPaid
	case status == "expired":
		return gateway.StatusCancelled
	default:
		return gateway.StatusPending
	}
}

func (g *Gateway) CancelPayment(_ context.Context, _ string) error          { return nil }
func (g *Gateway) RefundPayment(_ context.Context, _ string, _ int64) error { return nil }

// VerifyWebhook xác thực header Stripe-Signature (t=…,v1=…): signedPayload =
// "<t>.<rawBody>", so khớp HMAC-SHA256 với webhookKey (hằng thời gian) + cửa sổ
// chống replay, rồi parse checkout.session.completed.
func (g *Gateway) VerifyWebhook(_ context.Context, req gateway.WebhookRequest) (*gateway.WebhookResult, error) {
	if g.webhookKey == "" {
		return nil, fmt.Errorf("stripe webhook secret not configured")
	}
	sigHeader := req.Headers["Stripe-Signature"]
	if sigHeader == "" {
		sigHeader = req.Headers["stripe-signature"]
	}
	ts, v1 := parseStripeSig(sigHeader)
	if ts == "" || v1 == "" {
		return nil, fmt.Errorf("malformed Stripe-Signature")
	}
	if tsInt, err := strconv.ParseInt(ts, 10, 64); err == nil {
		if time.Since(time.Unix(tsInt, 0)) > webhookTolerance {
			return nil, fmt.Errorf("stripe webhook timestamp outside tolerance")
		}
	}
	mac := hmac.New(sha256.New, []byte(g.webhookKey))
	mac.Write([]byte(ts + "." + string(req.Body)))
	expected := hex.EncodeToString(mac.Sum(nil))
	if !hmac.Equal([]byte(expected), []byte(v1)) {
		return nil, fmt.Errorf("invalid stripe signature")
	}

	var evt struct {
		ID   string `json:"id"`
		Type string `json:"type"`
		Data struct {
			Object struct {
				ID                string `json:"id"`
				ClientReferenceID string `json:"client_reference_id"`
				PaymentStatus     string `json:"payment_status"`
				AmountTotal       int64  `json:"amount_total"`
				Currency          string `json:"currency"`
			} `json:"object"`
		} `json:"data"`
	}
	if err := json.Unmarshal(req.Body, &evt); err != nil {
		return nil, err
	}
	obj := evt.Data.Object
	orderCode, _ := strconv.ParseInt(obj.ClientReferenceID, 10, 64)
	paid := evt.Type == "checkout.session.completed" && obj.PaymentStatus == "paid"
	return &gateway.WebhookResult{
		ExternalID: evt.ID, // event id — idempotency key
		TxnID:      obj.ID,
		OrderCode:  orderCode,
		Amount:     obj.AmountTotal,
		Currency:   strings.ToUpper(obj.Currency),
		Paid:       paid,
	}, nil
}

// parseStripeSig tách "t=123,v1=abc,v0=…" → (t, v1).
func parseStripeSig(h string) (ts, v1 string) {
	for _, part := range strings.Split(h, ",") {
		kv := strings.SplitN(strings.TrimSpace(part), "=", 2)
		if len(kv) != 2 {
			continue
		}
		switch kv[0] {
		case "t":
			ts = kv[1]
		case "v1":
			v1 = kv[1]
		}
	}
	return ts, v1
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}
