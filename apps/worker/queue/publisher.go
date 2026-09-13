package queue

import (
	"context"
	"encoding/json"
	"fmt"
	"log"

	"github.com/redis/go-redis/v9"
)

const (
	QueueCrawl  = "queue:crawl"
	QueueEmbed  = "queue:embed"
	QueueNotify = "queue:notify"
	// QueueDead holds messages that exhausted their retries or had no handler,
	// so they are inspectable instead of silently lost.
	QueueDead = "queue:dead"
)

type Message struct {
	Type    string          `json:"type"`
	Payload json.RawMessage `json:"payload"`
	// Attempts counts how many times delivery of this message has been tried.
	Attempts int `json:"attempts,omitempty"`
}

type CrawlPayload struct {
	DestinationSlug string `json:"destinationSlug"`
	DestinationID   string `json:"destinationId"`
}

type EmbedPayload struct {
	EntityType string `json:"entityType"` // "destination" | "place"
	EntityID   string `json:"entityId"`
	Text       string `json:"text"`
}

type Publisher struct {
	client *redis.Client
}

func NewPublisher(redisURL string) (*Publisher, error) {
	opts, err := redis.ParseURL(redisURL)
	if err != nil {
		return nil, fmt.Errorf("invalid redis URL: %w", err)
	}
	client := redis.NewClient(opts)
	if err := client.Ping(context.Background()).Err(); err != nil {
		return nil, fmt.Errorf("redis ping failed: %w", err)
	}
	log.Println("[queue] Publisher connected to Redis")
	return &Publisher{client: client}, nil
}

func (p *Publisher) Publish(ctx context.Context, queue string, msg Message) error {
	data, err := json.Marshal(msg)
	if err != nil {
		return err
	}
	return p.client.RPush(ctx, queue, data).Err()
}

func (p *Publisher) PublishCrawl(ctx context.Context, slug, id string) error {
	payload, _ := json.Marshal(CrawlPayload{DestinationSlug: slug, DestinationID: id})
	return p.Publish(ctx, QueueCrawl, Message{Type: "crawl_destination", Payload: payload})
}

func (p *Publisher) PublishEmbed(ctx context.Context, entityType, entityID, text string) error {
	payload, _ := json.Marshal(EmbedPayload{EntityType: entityType, EntityID: entityID, Text: text})
	return p.Publish(ctx, QueueEmbed, Message{Type: "generate_embedding", Payload: payload})
}

// Ping checks Redis liveness (used by the health endpoint).
func (p *Publisher) Ping(ctx context.Context) error {
	return p.client.Ping(ctx).Err()
}

func (p *Publisher) Close() {
	p.client.Close()
}
