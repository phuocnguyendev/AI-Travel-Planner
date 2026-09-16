package config

import (
	"log"
	"os"

	"github.com/joho/godotenv"
)

type Config struct {
	DatabaseURL    string
	RabbitMQURL    string
	GoogleAPIKey   string
	PlacesProvider string // osm | geoapify | google
	GeoapifyKey    string
	APIURL         string
	Port           string
}

func Load() *Config {
	if err := godotenv.Load(); err != nil {
		log.Println("[config] No .env file found, using environment variables")
	}

	return &Config{
		DatabaseURL:    getEnv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/travel_planner"),
		RabbitMQURL:    getEnv("RABBITMQ_URL", "amqp://guest:guest@localhost:5672/"),
		GoogleAPIKey:   getEnv("GOOGLE_API_KEY", ""),
		PlacesProvider: getEnv("PLACES_PROVIDER", "osm"),
		GeoapifyKey:    getEnv("GEOAPIFY_API_KEY", ""),
		APIURL:         getEnv("API_URL", "http://localhost:3001/api/v1"),
		Port:           getEnv("WORKER_PORT", "3002"),
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
