package queue

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"sync"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
	"github.com/phuocnguyendev/AI-Travel-Planner/worker/metrics"
)

type Handler func(ctx context.Context, msg Message) error

type Consumer struct {
	conn     *amqp.Connection
	ch       *amqp.Channel
	handlers map[string]Handler
	wg       sync.WaitGroup
	done     chan struct{}
}

func NewConsumer(url string) (*Consumer, error) {
	conn, err := amqp.Dial(url)
	if err != nil {
		return nil, fmt.Errorf("amqp dial failed: %w", err)
	}
	ch, err := conn.Channel()
	if err != nil {
		conn.Close()
		return nil, fmt.Errorf("amqp channel failed: %w", err)
	}
	if err := declareTopology(ch); err != nil {
		ch.Close()
		conn.Close()
		return nil, fmt.Errorf("declare topology failed: %w", err)
	}
	// Fair dispatch: don't hand a consumer more than N unacked messages at once.
	if err := ch.Qos(10, 0, false); err != nil {
		ch.Close()
		conn.Close()
		return nil, fmt.Errorf("qos failed: %w", err)
	}
	log.Println("[queue] Consumer connected to RabbitMQ")
	return &Consumer{
		conn:     conn,
		ch:       ch,
		handlers: make(map[string]Handler),
		done:     make(chan struct{}),
	}, nil
}

func (c *Consumer) Register(msgType string, handler Handler) {
	c.handlers[msgType] = handler
}

// Start consumes each queue in its own goroutine with manual ack.
func (c *Consumer) Start(ctx context.Context, queues ...string) {
	log.Printf("[queue] Consumer listening on: %v", queues)
	for _, q := range queues {
		deliveries, err := c.ch.Consume(q, "", false, false, false, false, nil)
		if err != nil {
			log.Printf("[queue] Failed to consume %s: %v", q, err)
			continue
		}
		c.wg.Add(1)
		go c.consumeLoop(ctx, q, deliveries)
	}
	go func() {
		c.wg.Wait()
		close(c.done)
	}()
}

func (c *Consumer) consumeLoop(ctx context.Context, queue string, deliveries <-chan amqp.Delivery) {
	defer c.wg.Done()
	for {
		select {
		case <-ctx.Done():
			log.Printf("[queue] Consumer for %s stopped", queue)
			return
		case d, ok := <-deliveries:
			if !ok {
				return
			}
			c.handleDelivery(ctx, d)
		}
	}
}

func (c *Consumer) handleDelivery(ctx context.Context, d amqp.Delivery) {
	var msg Message
	if err := json.Unmarshal(d.Body, &msg); err != nil {
		log.Printf("[queue] Bad message body, dead-lettering: %v", err)
		_ = d.Nack(false, false) // no requeue → routed to DLX
		return
	}

	handler, ok := c.handlers[msg.Type]
	if !ok {
		log.Printf("[queue] No handler for type %q — dead-lettering", msg.Type)
		_ = d.Nack(false, false)
		return
	}

	start := time.Now()
	err := handler(ctx, msg)
	metrics.JobDuration.WithLabelValues(msg.Type).Observe(time.Since(start).Seconds())

	if err != nil {
		attempt := attemptOf(d) + 1
		log.Printf("[queue] Handler error for %s (attempt %d/%d): %v", msg.Type, attempt, maxAttempts, err)
		if attempt >= maxAttempts {
			metrics.JobsProcessed.WithLabelValues(msg.Type, "dead").Inc()
			_ = d.Nack(false, false) // exhausted → DLX
			return
		}
		metrics.JobsProcessed.WithLabelValues(msg.Type, "retry").Inc()
		c.requeue(ctx, d, attempt)
		_ = d.Ack(false) // original acked; a fresh copy carries the incremented attempt
		return
	}

	metrics.JobsProcessed.WithLabelValues(msg.Type, "success").Inc()
	_ = d.Ack(false)
}

// requeue republishes the message to the same routing key with an incremented
// attempt header, after a small ctx-aware backoff.
func (c *Consumer) requeue(ctx context.Context, d amqp.Delivery, attempt int) {
	if ctx.Err() == nil {
		select {
		case <-ctx.Done():
		case <-time.After(time.Duration(attempt) * time.Second):
		}
	}
	pubCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	err := c.ch.PublishWithContext(pubCtx, ExchangeEvents, d.RoutingKey, false, false, amqp.Publishing{
		ContentType:  "application/json",
		DeliveryMode: amqp.Persistent,
		Headers:      amqp.Table{"x-attempt": int32(attempt)},
		Body:         d.Body,
	})
	if err != nil {
		log.Printf("[queue] Failed to requeue message: %v", err)
	}
}

func attemptOf(d amqp.Delivery) int {
	if d.Headers == nil {
		return 0
	}
	switch v := d.Headers["x-attempt"].(type) {
	case int32:
		return int(v)
	case int:
		return v
	case int64:
		return int(v)
	}
	return 0
}

// Wait blocks until all consume loops have exited.
func (c *Consumer) Wait() {
	if c.done != nil {
		<-c.done
	}
}

func (c *Consumer) Close() {
	if c.ch != nil {
		c.ch.Close()
	}
	if c.conn != nil {
		c.conn.Close()
	}
}
