package configs

import (
	"os"

	"github.com/joho/godotenv"
)

type Config struct {
	Port           string
	DatabaseURL    string
	RedisURL       string
	RabbitMQURL    string
	InternalAPIKey string // shared secret for NodeJS ↔ Payment auth
	DefaultGateway string // MOCK | PAYOS | STRIPE
	PublicBaseURL  string // for return/cancel URLs

	// Gateway credentials (empty → that gateway unavailable)
	PayOSClientID    string
	PayOSAPIKey      string
	PayOSChecksumKey string
	StripeSecretKey  string
	StripeWebhookKey string
	MockWebhookKey   string
}

func Load() *Config {
	_ = godotenv.Load()
	return &Config{
		Port:           env("PORT", "3100"),
		DatabaseURL:    env("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/payment_db?sslmode=disable"),
		RedisURL:       env("REDIS_URL", "redis://localhost:6379"),
		RabbitMQURL:    env("RABBITMQ_URL", "amqp://guest:guest@localhost:5672/"),
		InternalAPIKey: env("INTERNAL_API_KEY", "dev-internal-key-change-me"),
		DefaultGateway: env("DEFAULT_GATEWAY", "MOCK"),
		PublicBaseURL:  env("PUBLIC_BASE_URL", "http://localhost:3000"),

		PayOSClientID:    os.Getenv("PAYOS_CLIENT_ID"),
		PayOSAPIKey:      os.Getenv("PAYOS_API_KEY"),
		PayOSChecksumKey: os.Getenv("PAYOS_CHECKSUM_KEY"),
		StripeSecretKey:  os.Getenv("STRIPE_SECRET_KEY"),
		StripeWebhookKey: os.Getenv("STRIPE_WEBHOOK_SECRET"),
		MockWebhookKey:   env("MOCK_WEBHOOK_KEY", "mock-secret"),
	}
}

func env(k, fallback string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return fallback
}
