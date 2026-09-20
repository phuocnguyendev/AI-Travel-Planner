// Package dto tập trung toàn bộ type ở tầng presentation (request/response API)
// cùng các hàm map sang/khỏi domain. Handler chỉ import và gọi vào đây,
// không tự khai báo struct rải rác trong từng file — giữ đúng ranh giới Clean:
// presentation không lộ thẳng domain aggregate ra ngoài.
package dto

import (
	"time"

	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/payment/domain"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/payment/service"
)

// ---- Request DTOs (client → API) ----

type ItemInput struct {
	Name      string `json:"name" validate:"required"`
	Quantity  int    `json:"quantity" validate:"required,gt=0"`
	UnitPrice int64  `json:"unitPrice" validate:"required,gt=0"`
}

type CreatePaymentRequest struct {
	OrderID     string         `json:"orderId" validate:"required"`
	UserID      string         `json:"userId" validate:"required"`
	Gateway     string         `json:"gateway"` // rỗng → dùng default gateway
	Amount      int64          `json:"amount" validate:"required,gt=0"`
	Currency    string         `json:"currency" validate:"required"`
	Description string         `json:"description"`
	Items       []ItemInput    `json:"items" validate:"dive"`
	Metadata    map[string]any `json:"metadata"`
}

// ToServiceInput map request HTTP → input của application layer.
// defaultGateway được truyền vào khi client không chỉ định gateway.
func (r CreatePaymentRequest) ToServiceInput(defaultGateway, idempotencyKey string) service.CreateInput {
	gw := r.Gateway
	if gw == "" {
		gw = defaultGateway
	}
	items := make([]domain.PaymentItem, 0, len(r.Items))
	for _, it := range r.Items {
		items = append(items, domain.PaymentItem{
			Name:      it.Name,
			Quantity:  it.Quantity,
			UnitPrice: it.UnitPrice,
			Amount:    int64(it.Quantity) * it.UnitPrice,
		})
	}
	return service.CreateInput{
		OrderID:        r.OrderID,
		UserID:         r.UserID,
		Gateway:        gw,
		Amount:         r.Amount,
		Currency:       r.Currency,
		Description:    r.Description,
		Items:          items,
		Metadata:       r.Metadata,
		IdempotencyKey: idempotencyKey,
	}
}

type RefundRequest struct {
	Amount int64 `json:"amount"` // 0 = hoàn phần còn lại (full)
}

// ---- Response DTOs (API → client) ----

type PaymentItemResponse struct {
	Name      string `json:"name"`
	Quantity  int    `json:"quantity"`
	UnitPrice int64  `json:"unitPrice"`
	Amount    int64  `json:"amount"`
}

type PaymentResponse struct {
	ID             string                `json:"id"`
	OrderID        string                `json:"orderId"`
	UserID         string                `json:"userId"`
	Gateway        string                `json:"gateway"`
	OrderCode      int64                 `json:"orderCode"`
	Amount         int64                 `json:"amount"`
	Currency       string                `json:"currency"`
	Status         string                `json:"status"`
	Description    string                `json:"description,omitempty"`
	RefundedAmount int64                 `json:"refundedAmount"`
	CheckoutURL    string                `json:"checkoutUrl,omitempty"`
	QRCode         string                `json:"qrCode,omitempty"`
	Items          []PaymentItemResponse `json:"items,omitempty"`
	ExpiresAt      *time.Time            `json:"expiresAt,omitempty"`
	PaidAt         *time.Time            `json:"paidAt,omitempty"`
	CreatedAt      time.Time             `json:"createdAt"`
	UpdatedAt      time.Time             `json:"updatedAt"`
}

// NewPaymentResponse map domain aggregate → response API (ẩn các field nội bộ
// như IdempotencyKey, Metadata thô, GatewayTxnID).
func NewPaymentResponse(p *domain.Payment) PaymentResponse {
	items := make([]PaymentItemResponse, 0, len(p.Items))
	for _, it := range p.Items {
		items = append(items, PaymentItemResponse{
			Name:      it.Name,
			Quantity:  it.Quantity,
			UnitPrice: it.UnitPrice,
			Amount:    it.Amount,
		})
	}
	return PaymentResponse{
		ID:             p.ID,
		OrderID:        p.OrderID,
		UserID:         p.UserID,
		Gateway:        p.Gateway,
		OrderCode:      p.OrderCode,
		Amount:         p.Amount,
		Currency:       p.Currency,
		Status:         string(p.Status),
		Description:    p.Description,
		RefundedAmount: p.RefundedAmount,
		CheckoutURL:    p.CheckoutURL,
		QRCode:         p.QRCode,
		Items:          items,
		ExpiresAt:      p.ExpiresAt,
		PaidAt:         p.PaidAt,
		CreatedAt:      p.CreatedAt,
		UpdatedAt:      p.UpdatedAt,
	}
}

// NewPaymentListResponse map danh sách domain → danh sách response.
func NewPaymentListResponse(ps []*domain.Payment) []PaymentResponse {
	out := make([]PaymentResponse, 0, len(ps))
	for _, p := range ps {
		out = append(out, NewPaymentResponse(p))
	}
	return out
}
