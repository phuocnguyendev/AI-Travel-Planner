// Package payos integrates PayOS (Vietnam). Real code paths follow PayOS docs
// (create-payment-link + HMAC-SHA256 checksum). Requires real credentials — it
// cannot be exercised without them, so it is registered only when configured.
package payos

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"sort"
	"strconv"
	"time"

	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/gateway"
)

const baseURL = "https://api-merchant.payos.vn"

type Gateway struct {
	clientID    string
	apiKey      string
	checksumKey string
	client      *http.Client
}

func New(clientID, apiKey, checksumKey string) *Gateway {
	return &Gateway{clientID: clientID, apiKey: apiKey, checksumKey: checksumKey, client: &http.Client{Timeout: 15 * time.Second}}
}

func (g *Gateway) Name() string { return "PAYOS" }

// signature is HMAC-SHA256 over the key=value pairs sorted by key (PayOS scheme).
func (g *Gateway) signature(fields map[string]string) string {
	keys := make([]string, 0, len(fields))
	for k := range fields {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	var b bytes.Buffer
	for i, k := range keys {
		if i > 0 {
			b.WriteByte('&')
		}
		b.WriteString(k + "=" + fields[k])
	}
	mac := hmac.New(sha256.New, []byte(g.checksumKey))
	mac.Write(b.Bytes())
	return hex.EncodeToString(mac.Sum(nil))
}

func (g *Gateway) CreatePayment(ctx context.Context, req gateway.CreatePaymentRequest) (*gateway.CreatePaymentResponse, error) {
	sig := g.signature(map[string]string{
		"amount":      strconv.FormatInt(req.Amount, 10),
		"cancelUrl":   req.CancelURL,
		"description": req.Description,
		"orderCode":   strconv.FormatInt(req.OrderCode, 10),
		"returnUrl":   req.ReturnURL,
	})
	body, _ := json.Marshal(map[string]any{
		"orderCode":   req.OrderCode,
		"amount":      req.Amount,
		"description": req.Description,
		"returnUrl":   req.ReturnURL,
		"cancelUrl":   req.CancelURL,
		"signature":   sig,
	})
	httpReq, err := http.NewRequestWithContext(ctx, "POST", baseURL+"/v2/payment-requests", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("x-client-id", g.clientID)
	httpReq.Header.Set("x-api-key", g.apiKey)

	resp, err := g.client.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	var out struct {
		Code string `json:"code"`
		Data struct {
			CheckoutURL   string `json:"checkoutUrl"`
			QRCode        string `json:"qrCode"`
			PaymentLinkID string `json:"paymentLinkId"`
		} `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return nil, err
	}
	if out.Code != "00" {
		return nil, fmt.Errorf("payos error code %s", out.Code)
	}
	return &gateway.CreatePaymentResponse{TxnID: out.Data.PaymentLinkID, CheckoutURL: out.Data.CheckoutURL, QRCode: out.Data.QRCode}, nil
}

// GetPayment gọi GET /v2/payment-requests/{id} và map status PayOS về status chuẩn.
func (g *Gateway) GetPayment(ctx context.Context, txnID string) (*gateway.PaymentResponse, error) {
	httpReq, err := http.NewRequestWithContext(ctx, "GET", baseURL+"/v2/payment-requests/"+txnID, nil)
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("x-client-id", g.clientID)
	httpReq.Header.Set("x-api-key", g.apiKey)

	resp, err := g.client.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	var out struct {
		Code string `json:"code"`
		Data struct {
			Status     string `json:"status"`
			Amount     int64  `json:"amount"`
			AmountPaid int64  `json:"amountPaid"`
		} `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return nil, err
	}
	if out.Code != "00" {
		return nil, fmt.Errorf("payos error code %s", out.Code)
	}
	return &gateway.PaymentResponse{
		TxnID:    txnID,
		Status:   mapPayosStatus(out.Data.Status),
		Amount:   out.Data.Amount,
		Currency: "VND",
	}, nil
}

// mapPayosStatus: PENDING/PROCESSING → PENDING, PAID → PAID, CANCELLED/EXPIRED → CANCELLED.
func mapPayosStatus(s string) gateway.Status {
	switch s {
	case "PAID":
		return gateway.StatusPaid
	case "CANCELLED", "EXPIRED":
		return gateway.StatusCancelled
	case "PENDING", "PROCESSING":
		return gateway.StatusPending
	default:
		return gateway.StatusUnknown
	}
}
func (g *Gateway) CancelPayment(_ context.Context, _ string) error { return nil }
func (g *Gateway) RefundPayment(_ context.Context, _ string, _ int64) error {
	return fmt.Errorf("payos refunds are handled out-of-band")
}

func (g *Gateway) VerifyWebhook(_ context.Context, req gateway.WebhookRequest) (*gateway.WebhookResult, error) {
	var body struct {
		Data      map[string]any `json:"data"`
		Signature string         `json:"signature"`
	}
	if err := json.Unmarshal(req.Body, &body); err != nil {
		return nil, err
	}
	fields := map[string]string{}
	for k, v := range body.Data {
		fields[k] = fmt.Sprintf("%v", v)
	}
	if !hmac.Equal([]byte(g.signature(fields)), []byte(body.Signature)) {
		return nil, fmt.Errorf("invalid payos signature")
	}
	orderCode, _ := strconv.ParseInt(fmt.Sprintf("%v", body.Data["orderCode"]), 10, 64)
	amount, _ := strconv.ParseInt(fmt.Sprintf("%v", body.Data["amount"]), 10, 64)
	return &gateway.WebhookResult{
		ExternalID: fmt.Sprintf("%v", body.Data["reference"]),
		OrderCode:  orderCode,
		Amount:     amount,
		Currency:   "VND",
		Paid:       fmt.Sprintf("%v", body.Data["code"]) == "00",
	}, nil
}
