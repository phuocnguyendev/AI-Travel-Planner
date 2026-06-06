package queue

import (
	"context"
	"encoding/json"
	"log"
	"time"

	"github.com/redis/go-redis/v9"
)

type Handler func(ctx context.Context, msg Message) error

type Consumer struct {
	client   *redis.Client
	handlers map[string]Handler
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
	}, nil
}

func (c *Consumer) Register(msgType string, handler Handler) {
	c.handlers[msgType] = handler
}

func (c *Consumer) Start(ctx context.Context, queues ...string) {
	log.Printf("[queue] Consumer listening on: %v", queues)
	go func() {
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

				var msg Message
				if err := json.Unmarshal([]byte(result[1]), &msg); err != nil {
					log.Printf("[queue] Failed to parse message: %v", err)
					continue
				}

				handler, ok := c.handlers[msg.Type]
				if !ok {
					log.Printf("[queue] No handler for type: %s", msg.Type)
					continue
				}

				if err := handler(ctx, msg); err != nil {
					log.Printf("[queue] Handler error for %s: %v", msg.Type, err)
				}
			}
		}
	}()
}

func (c *Consumer) Close() {
	c.client.Close()
}
