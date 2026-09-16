package gateway

import (
	"context"
	"errors"
)

var ErrGatewayNotFound = errors.New("payment gateway not found")

// ---- Contracts (gateway-agnostic; no PayOS/Stripe types leak into business logic) ----

type Item struct {
	Name     string
	Quantity int
	Price    int64
}

type CreatePaymentRequest struct {
	OrderCode   int64
	Amount      int64
	Currency    string
	Description string
	ReturnURL   string
	CancelURL   string
	Items       []Item
	Metadata    map[string]any
}

type CreatePaymentResponse struct {
	TxnID       string
	CheckoutURL string
	QRCode      string
}

type PaymentResponse struct {
	TxnID  string
	Status string // provider status, normalized by the caller
	Amount int64
}

type WebhookRequest struct {
	Headers map[string]string
	Body    []byte
}

// WebhookResult is the normalized outcome of a verified webhook.
type WebhookResult struct {
	ExternalID string // provider event/transaction id — used for idempotency
	TxnID      string
	OrderCode  int64
	Amount     int64
	Currency   string
	Paid       bool // true = paid, false = failed/cancelled
}

// PaymentGateway is the interface every provider adapter implements.
type PaymentGateway interface {
	Name() string
	CreatePayment(ctx context.Context, req CreatePaymentRequest) (*CreatePaymentResponse, error)
	GetPayment(ctx context.Context, txnID string) (*PaymentResponse, error)
	CancelPayment(ctx context.Context, txnID string) error
	RefundPayment(ctx context.Context, txnID string, amount int64) error
	VerifyWebhook(ctx context.Context, req WebhookRequest) (*WebhookResult, error)
}

// Factory resolves a gateway by name (e.g. "PAYOS", "STRIPE", "MOCK").
type Factory struct {
	gateways map[string]PaymentGateway
}

func NewFactory() *Factory {
	return &Factory{gateways: make(map[string]PaymentGateway)}
}

func (f *Factory) Register(g PaymentGateway) {
	f.gateways[g.Name()] = g
}

func (f *Factory) Get(name string) (PaymentGateway, error) {
	g, ok := f.gateways[name]
	if !ok {
		return nil, ErrGatewayNotFound
	}
	return g, nil
}

func (f *Factory) Available() []string {
	names := make([]string, 0, len(f.gateways))
	for n := range f.gateways {
		names = append(names, n)
	}
	return names
}
