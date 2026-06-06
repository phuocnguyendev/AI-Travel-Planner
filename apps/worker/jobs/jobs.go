package jobs

import (
	"context"
	"log"

	"github.com/your-org/ai-travel-planner/worker/crawler"
	"github.com/your-org/ai-travel-planner/worker/db"
	"github.com/your-org/ai-travel-planner/worker/embeddings"
	"github.com/your-org/ai-travel-planner/worker/queue"
)

type Runner struct {
	db        *db.DB
	crawler   *crawler.Crawler
	embedder  *embeddings.Service
	publisher *queue.Publisher
}

func New(database *db.DB, pub *queue.Publisher, apiKey string) *Runner {
	return &Runner{
		db:        database,
		crawler:   crawler.New(database),
		embedder:  embeddings.New(apiKey, database),
		publisher: pub,
	}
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

// EmbeddingJob runs every 6 hours — processes items without embeddings
func (r *Runner) EmbeddingJob(ctx context.Context) {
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
		return r.crawler.CrawlDestination(ctx, result.Slug, result.ID)
	})

	consumer.Register("generate_embedding", func(ctx context.Context, msg queue.Message) error {
		log.Printf("[jobs] generate_embedding received")
		if err := r.embedder.ProcessDestinations(ctx); err != nil {
			log.Printf("[jobs] embedding destinations error: %v", err)
		}
		if err := r.embedder.ProcessPlaces(ctx); err != nil {
			log.Printf("[jobs] embedding places error: %v", err)
		}
		return nil
	})
}
