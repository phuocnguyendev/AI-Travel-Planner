package jobs

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/phuocnguyendev/AI-Travel-Planner/worker/crawler"
	"github.com/phuocnguyendev/AI-Travel-Planner/worker/db"
	"github.com/phuocnguyendev/AI-Travel-Planner/worker/embeddings"
	"github.com/phuocnguyendev/AI-Travel-Planner/worker/queue"
	"github.com/phuocnguyendev/AI-Travel-Planner/worker/weather"
)

type Runner struct {
	db        *db.DB
	crawler   *crawler.Crawler
	embedder  *embeddings.Service
	weather   *weather.Service
	publisher *queue.Publisher
	// embeddingMu guards against overlapping embedding passes (startup pass,
	// 6h cron, and queue-triggered runs all select the same WHERE embedding IS
	// NULL rows — running two at once double-generates and wastes API quota).
	embeddingMu sync.Mutex
}

func New(database *db.DB, pub *queue.Publisher, googleKey, placesProvider, geoapifyKey string) *Runner {
	client := &http.Client{Timeout: 20 * time.Second}
	provider := crawler.NewProvider(placesProvider, googleKey, geoapifyKey, client)
	return &Runner{
		db:        database,
		crawler:   crawler.New(database, provider),
		embedder:  embeddings.New(googleKey, database),
		weather:   weather.New(),
		publisher: pub,
	}
}

// WeatherCheck fetches the forecast per destination and, when rain is likely,
// publishes a weather alert that the API broadcasts over WebSocket.
func (r *Runner) WeatherCheck(ctx context.Context) {
	coords, err := r.db.GetDestinationCoords(ctx)
	if err != nil {
		log.Printf("[jobs] WeatherCheck: failed to load coords: %v", err)
		return
	}
	log.Printf("[jobs] WeatherCheck: checking %d destinations", len(coords))
	for _, c := range coords {
		f, err := r.weather.GetForecast(ctx, c.Lat, c.Lng, 12)
		if err != nil {
			log.Printf("[jobs] WeatherCheck: %s forecast failed: %v", c.Slug, err)
			continue
		}
		if f.MaxRainProb >= 60 {
			msg := fmt.Sprintf("Dự báo mưa tại %s (khả năng %d%%) — cân nhắc dời hoạt động ngoài trời vào buổi sáng.", c.Name, f.MaxRainProb)
			_ = r.publisher.PublishNotify(ctx, "weather_alert", map[string]any{
				"event": "weather_alert", "slug": c.Slug, "rainProb": f.MaxRainProb, "message": msg,
			})
		}
	}
	log.Println("[jobs] WeatherCheck: done")
}

// DailyCrawl runs every night at midnight — enqueues crawl jobs for all destinations
func (r *Runner) DailyCrawl(ctx context.Context) {
	log.Println("[jobs] DailyCrawl: starting...")
	rows, err := r.db.Pool.Query(ctx, `SELECT id, slug FROM "Destination"`)
	if err != nil {
		log.Printf("[jobs] DailyCrawl: failed to fetch destinations: %v", err)
		return
	}
	defer rows.Close()

	count := 0
	for rows.Next() {
		var id, slug string
		if err := rows.Scan(&id, &slug); err != nil {
			log.Printf("[jobs] DailyCrawl: skipping row: scan failed: %v", err)
			continue
		}
		if err := r.publisher.PublishCrawl(ctx, slug, id); err != nil {
			log.Printf("[jobs] Failed to enqueue crawl for %s: %v", slug, err)
			continue
		}
		count++
	}
	log.Printf("[jobs] DailyCrawl: enqueued %d destination crawl jobs", count)
}

// EmbeddingJob runs every 6 hours — processes items without embeddings.
// If a pass is already running, this call is skipped rather than run concurrently.
func (r *Runner) EmbeddingJob(ctx context.Context) {
	if !r.embeddingMu.TryLock() {
		log.Println("[jobs] EmbeddingJob: another pass is already running — skipping")
		return
	}
	defer r.embeddingMu.Unlock()

	log.Println("[jobs] EmbeddingJob: processing destinations...")
	if err := r.embedder.ProcessDestinations(ctx); err != nil {
		log.Printf("[jobs] EmbeddingJob destinations error: %v", err)
	}

	log.Println("[jobs] EmbeddingJob: processing places...")
	if err := r.embedder.ProcessPlaces(ctx); err != nil {
		log.Printf("[jobs] EmbeddingJob places error: %v", err)
	}
	log.Println("[jobs] EmbeddingJob: done")
}

// RegisterQueueHandlers wires up all message type handlers on the consumer
func (r *Runner) RegisterQueueHandlers(consumer *queue.Consumer) {
	consumer.Register("crawl_destination", func(ctx context.Context, msg queue.Message) error {
		result, err := crawler.UnmarshalCrawlPayload(msg.Payload)
		if err != nil {
			return err
		}
		if err := r.crawler.CrawlDestination(ctx, result.Slug, result.ID); err != nil {
			return err
		}
		// Notify the API (→ WebSocket broadcast) that fresh data is available.
		_ = r.publisher.PublishNotify(ctx, "crawl_done", map[string]any{"event": "crawl_done", "slug": result.Slug})
		return nil
	})

	consumer.Register("generate_embedding", func(ctx context.Context, msg queue.Message) error {
		log.Printf("[jobs] generate_embedding received")
		// Reuse EmbeddingJob so this shares the overlap guard with the cron/startup passes.
		r.EmbeddingJob(ctx)
		return nil
	})
}
