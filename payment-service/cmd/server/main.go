package main

import (
	"context"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/prometheus/client_golang/prometheus/promhttp"

	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/api"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/configs"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/event"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/gateway"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/gateway/breaker"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/gateway/mock"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/gateway/payos"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/gateway/stripe"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/idempotency"
	phandler "github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/payment/handler"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/payment/repository"
	pservice "github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/payment/service"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/webhook"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/pkg/logger"
	mw "github.com/phuocnguyendev/AI-Travel-Planner/payment-service/pkg/middleware"
	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/pkg/response"
)

func main() {
	cfg := configs.Load()
	log := logger.New()

	// Postgres — source of truth; the service cannot run without it.
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	cancel()
	if err != nil {
		log.Error("failed to connect to Postgres", "err", err)
		os.Exit(1)
	}
	defer pool.Close()
	repo := repository.NewPostgresRepository(pool)

	idem := idempotency.New(cfg.RedisURL)
	defer idem.Close()

	var pub event.Publisher
	if rp, err := event.NewRabbitPublisher(cfg.RabbitMQURL); err == nil {
		pub = rp
		defer rp.Close()
		log.Info("connected to RabbitMQ")
	} else {
		log.Warn("RabbitMQ unavailable — events will be skipped", "err", err)
		pub = event.NoopPublisher{}
	}

	// Gateways: mock always available (dev); real ones only when configured.
	// Gateway mạng (payos/stripe) được bọc circuit breaker để fail-fast khi provider chết.
	factory := gateway.NewFactory()
	factory.Register(mock.New(cfg.MockWebhookKey))
	if cfg.PayOSClientID != "" && cfg.PayOSAPIKey != "" && cfg.PayOSChecksumKey != "" {
		factory.Register(breaker.Wrap(payos.New(cfg.PayOSClientID, cfg.PayOSAPIKey, cfg.PayOSChecksumKey), 5, 30*time.Second))
	}
	if cfg.StripeSecretKey != "" {
		factory.Register(breaker.Wrap(stripe.New(cfg.StripeSecretKey, cfg.StripeWebhookKey), 5, 30*time.Second))
	}
	log.Info("gateways registered", "gateways", factory.Available(), "default", cfg.DefaultGateway)

	svc := pservice.New(repo, factory, pub, idem, log, cfg.PublicBaseURL)
	ph := phandler.New(svc, cfg.DefaultGateway)
	wh := webhook.New(svc)

	r := chi.NewRouter()
	r.Use(mw.RequestID)
	r.Get("/healthz", func(w http.ResponseWriter, req *http.Request) {
		response.JSON(w, 200, map[string]string{"status": "ok"})
	})
	r.Handle("/metrics", promhttp.Handler())
	r.Get("/openapi.yaml", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/yaml")
		_, _ = w.Write(api.OpenAPISpec)
	})

	r.Route("/api/v1", func(r chi.Router) {
		r.Group(func(r chi.Router) {
			r.Use(mw.InternalKey(cfg.InternalAPIKey))
			r.Post("/payments", ph.Create)
			r.Get("/payments/{paymentId}", ph.GetByID)
			r.Get("/payments/order/{orderId}", ph.GetByOrder)
			r.Post("/payments/{paymentId}/refund", ph.Refund)
			r.Get("/paymentHistory", ph.History)
		})
		// Webhooks are public but signature-verified per gateway.
		r.Post("/webhooks/{gateway}", wh.Receive)
	})

	// Expiry scheduler: mark overdue PENDING payments EXPIRED.
	appCtx, appCancel := context.WithCancel(context.Background())
	defer appCancel()
	go func() {
		t := time.NewTicker(time.Minute)
		defer t.Stop()
		for {
			select {
			case <-appCtx.Done():
				return
			case <-t.C:
				if n, err := svc.ExpireDue(appCtx); err != nil {
					log.Warn("expire job failed", "err", err)
				} else if n > 0 {
					log.Info("expired payments", "count", n)
				}
			}
		}
	}()

	// Reconciliation scheduler: đối soát PENDING bị kẹt với gateway (webhook lỡ).
	go func() {
		t := time.NewTicker(5 * time.Minute)
		defer t.Stop()
		for {
			select {
			case <-appCtx.Done():
				return
			case <-t.C:
				if n, err := svc.Reconcile(appCtx); err != nil {
					log.Warn("reconcile job failed", "err", err)
				} else if n > 0 {
					log.Info("reconciled payments", "count", n)
				}
			}
		}
	}()

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           r,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      20 * time.Second,
	}
	go func() {
		log.Info("payment service listening", "port", cfg.Port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Error("server error", "err", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Info("shutting down...")
	appCancel()
	shutCtx, shutCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutCancel()
	_ = srv.Shutdown(shutCtx)
}
