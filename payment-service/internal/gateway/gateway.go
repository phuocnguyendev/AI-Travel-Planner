package gateway

import (
	"context"
	"errors"
)

var ErrGatewayNotFound = errors.New("payment gateway not found")

// Status là trạng thái CHUẨN HOÁ mà mọi adapter phải map provider status về.
// Dùng cho reconciliation (đối soát) — nghiệp vụ không đọc status thô của provider.
type Status string

const (
	StatusPending   Status = "PENDING"
	StatusPaid      Status = "PAID"
	StatusFailed    Status = "FAILED"
	StatusCancelled Status = "CANCELLED"
	StatusUnknown   Status = "UNKNOWN"
)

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
	TxnID    string
	Status   Status // trạng thái CHUẨN HOÁ (adapter tự map từ provider)
	Amount   int64
	Currency string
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
