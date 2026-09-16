// Package metrics khai báo các Prometheus collector cho nghiệp vụ payment.
// Tự đăng ký vào default registry (promhttp.Handler ở /metrics dùng registry này).
package metrics

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

var (
	Created = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "payment_created_total", Help: "Số payment được tạo.",
	}, []string{"gateway"})

	Paid = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "payment_paid_total", Help: "Số payment chuyển sang PAID.",
	}, []string{"gateway"})

	Failed = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "payment_failed_total", Help: "Số payment chuyển sang FAILED.",
	}, []string{"gateway"})

	Refunded = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "payment_refunded_total", Help: "Số lượt hoàn tiền (partial/full).",
	}, []string{"gateway"})

	Expired = promauto.NewCounter(prometheus.CounterOpts{
		Name: "payment_expired_total", Help: "Số payment hết hạn (expiry cron).",
	})

	Reconciled = promauto.NewCounter(prometheus.CounterOpts{
		Name: "payment_reconciled_total", Help: "Số payment được đối soát cập nhật.",
	})

	// result: applied | duplicate | error
	Webhooks = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "payment_webhook_total", Help: "Số webhook xử lý theo gateway và kết quả.",
	}, []string{"gateway", "result"})
)
