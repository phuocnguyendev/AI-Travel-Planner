package api

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/phuocnguyendev/AI-Travel-Planner/worker/metrics"
)

type HealthResponse struct {
	Status    string            `json:"status"`
	Timestamp string            `json:"timestamp"`
	Services  map[string]string `json:"services"`
}

type Server struct {
	port   string
	checks map[string]func() error
}

func NewServer(port string) *Server {
	return &Server{
		port:   port,
		checks: make(map[string]func() error),
	}
}

func (s *Server) AddCheck(name string, check func() error) {
	s.checks[name] = check
}

func (s *Server) Start() {
	mux := http.NewServeMux()

	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		services := make(map[string]string)
		allOk := true

		for name, check := range s.checks {
			if err := check(); err != nil {
				services[name] = fmt.Sprintf("unhealthy: %v", err)
				allOk = false
			} else {
				services[name] = "healthy"
			}
		}

		status := "ok"
		if !allOk {
			status = "degraded"
		}

		resp := HealthResponse{
			Status:    status,
			Timestamp: time.Now().Format(time.RFC3339),
			Services:  services,
		}

		w.Header().Set("Content-Type", "application/json")
		if !allOk {
			w.WriteHeader(http.StatusServiceUnavailable)
		}
		json.NewEncoder(w).Encode(resp)
	})

	// Prometheus metrics
	mux.Handle("/metrics", metrics.Handler())

	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]string{
			"service": "ai-travel-planner-worker",
			"version": "1.0.0",
		})
	})

	addr := ":" + s.port
	srv := &http.Server{
		Addr:              addr,
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      10 * time.Second,
	}
	log.Printf("[api] Health server listening on %s", addr)
	// Don't crash the whole worker if the health port can't bind — the cron/queue
	// work is more important than the health endpoint.
	if err := srv.ListenAndServe(); err != nil {
		log.Printf("[api] Health server error: %v", err)
	}
}
