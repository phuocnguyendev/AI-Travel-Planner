package handler

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/go-playground/validator/v10"

	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/payment/dto"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/payment/repository"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/payment/service"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/pkg/response"
)

var validate = validator.New()

type Handler struct {
	svc            *service.Service
	defaultGateway string
}

func New(svc *service.Service, defaultGateway string) *Handler {
	return &Handler{svc: svc, defaultGateway: defaultGateway}
}

func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	var req dto.CreatePaymentRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		response.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	if err := validate.Struct(req); err != nil {
		response.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	in := req.ToServiceInput(h.defaultGateway, r.Header.Get("Idempotency-Key"))
	p, err := h.svc.Create(r.Context(), in)
	if err != nil {
		response.Error(w, http.StatusBadGateway, err.Error())
		return
	}
	response.JSON(w, http.StatusCreated, dto.NewPaymentResponse(p))
}

func (h *Handler) GetByID(w http.ResponseWriter, r *http.Request) {
	p, err := h.svc.GetByID(r.Context(), chi.URLParam(r, "paymentId"))
	if err != nil {
		response.Error(w, http.StatusNotFound, "payment not found")
		return
	}
	response.JSON(w, http.StatusOK, dto.NewPaymentResponse(p))
}

func (h *Handler) GetByOrder(w http.ResponseWriter, r *http.Request) {
	p, err := h.svc.GetByOrderID(r.Context(), chi.URLParam(r, "orderId"))
	if err != nil {
		response.Error(w, http.StatusNotFound, "payment not found")
		return
	}
	response.JSON(w, http.StatusOK, dto.NewPaymentResponse(p))
}

func (h *Handler) Refund(w http.ResponseWriter, r *http.Request) {
	var req dto.RefundRequest
	_ = json.NewDecoder(r.Body).Decode(&req)
	p, err := h.svc.Refund(r.Context(), chi.URLParam(r, "paymentId"), req.Amount)
	if err != nil {
		response.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	response.JSON(w, http.StatusOK, dto.NewPaymentResponse(p))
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
	response.JSON(w, http.StatusOK, dto.NewPaymentListResponse(list))
}
