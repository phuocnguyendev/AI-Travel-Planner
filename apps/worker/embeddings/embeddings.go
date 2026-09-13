package embeddings

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/your-org/ai-travel-planner/worker/db"
	"github.com/your-org/ai-travel-planner/worker/metrics"
)

type Service struct {
	apiKey string
	db     *db.DB
	client *http.Client
}

func New(apiKey string, database *db.DB) *Service {
	return &Service{
		apiKey: apiKey,
		db:     database,
		client: &http.Client{Timeout: 30 * time.Second},
	}
}

func (s *Service) GenerateEmbedding(ctx context.Context, text string) ([]float32, error) {
	if s.apiKey == "" {
		log.Println("[embeddings] No API key — using mock embedding")
		metrics.EmbeddingsGenerated.WithLabelValues("mock").Inc()
		return mockEmbedding(text), nil
	}

	// Google text-embedding-004 via REST API. Send the key as a header, not a
	// URL query param, so it does not leak into logs/proxies.
	url := "https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent"

	reqBody := map[string]interface{}{
		"model": "models/text-embedding-004",
		"content": map[string]interface{}{
			"parts": []map[string]interface{}{
				{"text": text},
			},
		},
	}
	data, _ := json.Marshal(reqBody)

	req, err := http.NewRequestWithContext(ctx, "POST", url, bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-goog-api-key", s.apiKey)

	resp, err := s.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		// A configured key that fails (quota/auth/transient) must NOT silently
		// write a fake vector — that would mark the row "done" and permanently
		// pollute semantic search. Return an error so the row stays NULL and is
		// retried on the next pass.
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return nil, fmt.Errorf("google embedding API returned %d: %s", resp.StatusCode, string(body))
	}

	var result struct {
		Embedding struct {
			Values []float32 `json:"values"`
		} `json:"embedding"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil, err
	}
	if len(result.Embedding.Values) == 0 {
		return nil, fmt.Errorf("empty embedding response")
	}
	metrics.EmbeddingsGenerated.WithLabelValues("google").Inc()
	return result.Embedding.Values, nil
}

func (s *Service) ProcessDestinations(ctx context.Context) error {
	destinations, err := s.db.GetDestinationsWithoutEmbeddings(ctx)
	if err != nil {
		return fmt.Errorf("failed to get destinations: %w", err)
	}

	log.Printf("[embeddings] Processing %d destinations...", len(destinations))
	for _, dest := range destinations {
		text := fmt.Sprintf("%s. %s. Tỉnh %s, %s. Tags: %s",
			dest.Name, dest.Description, dest.Province, dest.Region, strings.Join(dest.Tags, ", "))

		embedding, err := s.GenerateEmbedding(ctx, text)
		if err != nil {
			log.Printf("[embeddings] Failed for destination %s: %v", dest.Name, err)
			continue
		}

		if err := s.saveDestinationEmbedding(ctx, dest.ID, embedding); err != nil {
			log.Printf("[embeddings] Failed to save embedding for %s: %v", dest.Name, err)
			continue
		}
		log.Printf("[embeddings] ✓ %s", dest.Name)
	}
	return nil
}

func (s *Service) ProcessPlaces(ctx context.Context) error {
	places, err := s.db.GetPlacesWithoutEmbeddings(ctx)
	if err != nil {
		return fmt.Errorf("failed to get places: %w", err)
	}

	log.Printf("[embeddings] Processing %d places...", len(places))
	for _, place := range places {
		text := fmt.Sprintf("%s. %s. Loại: %s. Địa chỉ: %s. Rating: %.1f",
			place.Name, place.Description, place.Type, place.Address, place.Rating)

		embedding, err := s.GenerateEmbedding(ctx, text)
		if err != nil {
			log.Printf("[embeddings] Failed for place %s: %v", place.Name, err)
			continue
		}

		if err := s.savePlaceEmbedding(ctx, place.ID, embedding); err != nil {
			log.Printf("[embeddings] Failed to save embedding for place %s: %v", place.Name, err)
			continue
		}
		log.Printf("[embeddings] ✓ %s", place.Name)
	}
	return nil
}

func (s *Service) saveDestinationEmbedding(ctx context.Context, id string, embedding []float32) error {
	vec := float32SliceToString(embedding)
	_, err := s.db.Pool.Exec(ctx,
		`UPDATE "Destination" SET embedding = $1::vector WHERE id = $2`,
		vec, id,
	)
	return err
}

func (s *Service) savePlaceEmbedding(ctx context.Context, id string, embedding []float32) error {
	vec := float32SliceToString(embedding)
	_, err := s.db.Pool.Exec(ctx,
		`UPDATE "Place" SET embedding = $1::vector WHERE id = $2`,
		vec, id,
	)
	return err
}

func float32SliceToString(v []float32) string {
	parts := make([]string, len(v))
	for i, f := range v {
		parts[i] = fmt.Sprintf("%f", f)
	}
	return "[" + strings.Join(parts, ",") + "]"
}

func mockEmbedding(text string) []float32 {
	vec := make([]float32, 768)
	if len(text) == 0 {
		return vec
	}
	for i := range vec {
		vec[i] = float32(int(text[i%len(text)])) / 255.0
	}
	return vec
}
