package webhook

import (
	"io"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/gateway"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/payment/service"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/pkg/response"
)

// Handler receives gateway webhooks. Signature verification + idempotency happen
// inside the service (per gateway). Endpoints are public (no internal key) but
// each gateway's signature is required.
type Handler struct {
	svc *service.Service
}

func New(svc *service.Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) Receive(w http.ResponseWriter, r *http.Request) {
	gatewayName := chi.URLParam(r, "gateway") // payos | stripe | mock
	body, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		response.Error(w, http.StatusBadRequest, "cannot read body")
		return
	}
	headers := map[string]string{}
	for k := range r.Header {
		headers[k] = r.Header.Get(k)
	}
	// Normalize a couple of common signature headers for gateway adapters.
	headers["X-Signature"] = firstNonEmpty(r.Header.Get("X-Signature"), r.Header.Get("x-signature"))
	headers["Stripe-Signature"] = r.Header.Get("Stripe-Signature")

	if err := h.svc.ProcessWebhook(r.Context(), mapGateway(gatewayName), gateway.WebhookRequest{Headers: headers, Body: body}); err != nil {
		// 400 → gateway will retry (respect its retry policy).
		response.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	response.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func mapGateway(name string) string {
	switch name {
	case "payos":
		return "PAYOS"
	case "stripe":
		return "STRIPE"
	default:
		return "MOCK"
	}
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}
