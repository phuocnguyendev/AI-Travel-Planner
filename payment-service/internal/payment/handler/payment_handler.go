package handler

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/go-playground/validator/v10"

	"github.com/your-org/ai-travel-planner/payment-service/internal/payment/domain"
	"github.com/your-org/ai-travel-planner/payment-service/internal/payment/repository"
	"github.com/your-org/ai-travel-planner/payment-service/internal/payment/service"
	"github.com/your-org/ai-travel-planner/payment-service/pkg/response"
)

var validate = validator.New()

type Handler struct {
	svc            *service.Service
	defaultGateway string
}

func New(svc *service.Service, defaultGateway string) *Handler {
	return &Handler{svc: svc, defaultGateway: defaultGateway}
}

type itemDTO struct {
	Name      string `json:"name" validate:"required"`
	Quantity  int    `json:"quantity" validate:"required,gt=0"`
	UnitPrice int64  `json:"unitPrice" validate:"required,gt=0"`
}

type createDTO struct {
	OrderID     string         `json:"orderId" validate:"required"`
	UserID      string         `json:"userId" validate:"required"`
	Gateway     string         `json:"gateway"`
	Amount      int64          `json:"amount" validate:"required,gt=0"`
	Currency    string         `json:"currency" validate:"required"`
	Description string         `json:"description"`
	Items       []itemDTO      `json:"items"`
	Metadata    map[string]any `json:"metadata"`
}

func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	var dto createDTO
	if err := json.NewDecoder(r.Body).Decode(&dto); err != nil {
		response.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	if err := validate.Struct(dto); err != nil {
		response.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	gw := dto.Gateway
	if gw == "" {
		gw = h.defaultGateway
	}
	items := make([]domain.PaymentItem, 0, len(dto.Items))
	for _, it := range dto.Items {
		items = append(items, domain.PaymentItem{Name: it.Name, Quantity: it.Quantity, UnitPrice: it.UnitPrice, Amount: int64(it.Quantity) * it.UnitPrice})
	}
	p, err := h.svc.Create(r.Context(), service.CreateInput{
		OrderID: dto.OrderID, UserID: dto.UserID, Gateway: gw, Amount: dto.Amount, Currency: dto.Currency,
		Description: dto.Description, Items: items, Metadata: dto.Metadata,
		IdempotencyKey: r.Header.Get("Idempotency-Key"),
	})
	if err != nil {
		response.Error(w, http.StatusBadGateway, err.Error())
		return
	}
	response.JSON(w, http.StatusCreated, p)
}

func (h *Handler) GetByID(w http.ResponseWriter, r *http.Request) {
	p, err := h.svc.GetByID(r.Context(), chi.URLParam(r, "paymentId"))
	if err != nil {
		response.Error(w, http.StatusNotFound, "payment not found")
		return
	}
	response.JSON(w, http.StatusOK, p)
}

func (h *Handler) GetByOrder(w http.ResponseWriter, r *http.Request) {
	p, err := h.svc.GetByOrderID(r.Context(), chi.URLParam(r, "orderId"))
	if err != nil {
		response.Error(w, http.StatusNotFound, "payment not found")
		return
	}
	response.JSON(w, http.StatusOK, p)
}

type refundDTO struct {
	Amount int64 `json:"amount"`
}

func (h *Handler) Refund(w http.ResponseWriter, r *http.Request) {
	var dto refundDTO
	_ = json.NewDecoder(r.Body).Decode(&dto)
	p, err := h.svc.Refund(r.Context(), chi.URLParam(r, "paymentId"), dto.Amount)
	if err != nil {
		response.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	response.JSON(w, http.StatusOK, p)
}

func (h *Handler) History(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	list, err := h.svc.History(r.Context(), repository.ListFilter{
		UserID: q.Get("userId"),
		Status: q.Get("status"),
	})
	if err != nil {
		response.Error(w, http.StatusInternalServerError, err.Error())
		return
	}
	response.JSON(w, http.StatusOK, list)
}
