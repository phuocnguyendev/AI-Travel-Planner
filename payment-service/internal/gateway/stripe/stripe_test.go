package stripe

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"testing"
	"time"

	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/gateway"
)

func sign(secret, ts, body string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(ts + "." + body))
	return fmt.Sprintf("t=%s,v1=%s", ts, hex.EncodeToString(mac.Sum(nil)))
}

func TestVerifyWebhookValidSignature(t *testing.T) {
	g := New("sk_test", "whsec_test")
	body := `{"id":"evt_1","type":"checkout.session.completed","data":{"object":{"id":"cs_1","client_reference_id":"12345","payment_status":"paid","amount_total":50000,"currency":"vnd"}}}`
	ts := fmt.Sprintf("%d", time.Now().Unix())

	res, err := g.VerifyWebhook(context.Background(), gateway.WebhookRequest{
		Headers: map[string]string{"Stripe-Signature": sign("whsec_test", ts, body)},
		Body:    []byte(body),
	})
	if err != nil {
		t.Fatalf("verify: %v", err)
	}
	if !res.Paid || res.OrderCode != 12345 || res.Amount != 50000 || res.ExternalID != "evt_1" || res.Currency != "VND" {
		t.Fatalf("unexpected result: %+v", res)
	}
}

func TestVerifyWebhookBadSignature(t *testing.T) {
	g := New("sk_test", "whsec_test")
	body := `{"id":"evt_1","type":"checkout.session.completed","data":{"object":{}}}`
	ts := fmt.Sprintf("%d", time.Now().Unix())
	bad := fmt.Sprintf("t=%s,v1=%s", ts, "deadbeef")

	if _, err := g.VerifyWebhook(context.Background(), gateway.WebhookRequest{
		Headers: map[string]string{"Stripe-Signature": bad},
		Body:    []byte(body),
	}); err == nil {
		t.Fatal("expected signature error")
	}
}

func TestVerifyWebhookStaleTimestamp(t *testing.T) {
	g := New("sk_test", "whsec_test")
	body := `{"id":"evt_1","type":"checkout.session.completed","data":{"object":{}}}`
	ts := fmt.Sprintf("%d", time.Now().Add(-10*time.Minute).Unix())

	if _, err := g.VerifyWebhook(context.Background(), gateway.WebhookRequest{
		Headers: map[string]string{"Stripe-Signature": sign("whsec_test", ts, body)},
		Body:    []byte(body),
	}); err == nil {
		t.Fatal("expected stale timestamp rejection")
	}
}
