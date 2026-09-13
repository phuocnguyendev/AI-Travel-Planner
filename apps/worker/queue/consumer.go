package queue

import (
	"context"
	"encoding/json"
	"log"
	"time"

	"github.com/redis/go-redis/v9"
)

// maxAttempts is the number of delivery tries before a message is dead-lettered.
const maxAttempts = 3

type Handler func(ctx context.Context, msg Message) error

type Consumer struct {
	client   *redis.Client
	handlers map[string]Handler
	done     chan struct{}
}

func NewConsumer(redisURL string) (*Consumer, error) {
	opts, err := redis.ParseURL(redisURL)
	if err != nil {
		return nil, err
	}
	client := redis.NewClient(opts)
	if err := client.Ping(context.Background()).Err(); err != nil {
		return nil, err
	}
	log.Println("[queue] Consumer connected to Redis")
	return &Consumer{
		client:   client,
		handlers: make(map[string]Handler),
		done:     make(chan struct{}),
	}, nil
}

func (c *Consumer) Register(msgType string, handler Handler) {
	c.handlers[msgType] = handler
}

func (c *Consumer) Start(ctx context.Context, queues ...string) {
	log.Printf("[queue] Consumer listening on: %v", queues)
	go func() {
		defer close(c.done)
		for {
			select {
			case <-ctx.Done():
				log.Println("[queue] Consumer stopped")
				return
			default:
				result, err := c.client.BLPop(ctx, 2*time.Second, queues...).Result()
				if err != nil {
					if err != redis.Nil && ctx.Err() == nil {
						log.Printf("[queue] BLPop error: %v", err)
					}
					continue
				}
				if len(result) < 2 {
					continue
				}

				queueKey := result[0]
				var msg Message
				if err := json.Unmarshal([]byte(result[1]), &msg); err != nil {
					log.Printf("[queue] Failed to parse message, dead-lettering raw: %v", err)
					c.deadLetterRaw(result[1])
					continue
				}

				handler, ok := c.handlers[msg.Type]
				if !ok {
					log.Printf("[queue] No handler for type %q — dead-lettering", msg.Type)
					c.dead(msg)
					continue
				}

				if err := handler(ctx, msg); err != nil {
					log.Printf("[queue] Handler error for %s (attempt %d): %v", msg.Type, msg.Attempts+1, err)
					c.retryOrDead(ctx, queueKey, msg)
				}
			}
		}
	}()
}

// retryOrDead re-queues a failed message for another attempt, or moves it to the
// dead-letter queue once maxAttempts is reached. It uses a background context so
// the re-queue still lands in Redis even during shutdown (ctx already cancelled).
func (c *Consumer) retryOrDead(ctx context.Context, queueKey string, msg Message) {
	msg.Attempts++
	if msg.Attempts >= maxAttempts {
		log.Printf("[queue] Message %q exhausted %d attempts — dead-lettering", msg.Type, maxAttempts)
		c.dead(msg)
		return
	}

	// Small backoff before re-queueing so a single persistently-failing message
	// doesn't spin in a tight BLPOP/RPUSH loop. Skip the wait if we're shutting down.
	if ctx.Err() == nil {
		select {
		case <-ctx.Done():
		case <-time.After(time.Duration(msg.Attempts) * time.Second):
		}
	}

	bg, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	data, err := json.Marshal(msg)
	if err != nil {
		log.Printf("[queue] Failed to marshal for retry: %v", err)
		return
	}
	if err := c.client.RPush(bg, queueKey, data).Err(); err != nil {
		log.Printf("[queue] Failed to re-queue message: %v", err)
	}
}

func (c *Consumer) dead(msg Message) {
	bg, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	data, err := json.Marshal(msg)
	if err != nil {
		return
	}
	if err := c.client.RPush(bg, QueueDead, data).Err(); err != nil {
		log.Printf("[queue] Failed to dead-letter message: %v", err)
	}
}

func (c *Consumer) deadLetterRaw(raw string) {
	bg, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := c.client.RPush(bg, QueueDead, raw).Err(); err != nil {
		log.Printf("[queue] Failed to dead-letter raw message: %v", err)
	}
}

// Wait blocks until the consumer loop has fully exited. Call it before Close so
// an in-flight handler/re-queue finishes before the Redis client is torn down.
func (c *Consumer) Wait() {
	if c.done != nil {
		<-c.done
	}
}

func (c *Consumer) Close() {
	c.client.Close()
}
