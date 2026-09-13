package queue

import (
	"context"
	"encoding/json"
	"fmt"
	"log"

	amqp "github.com/rabbitmq/amqp091-go"
)

const (
	// ExchangeEvents is the topic exchange all work events flow through.
	ExchangeEvents = "travel.events"
	// ExchangeDLX is the dead-letter (fanout) exchange for failed messages.
	ExchangeDLX = "travel.dlx"

	QueueCrawl = "travel.crawl"
	QueueEmbed = "travel.embed"
	QueueDead  = "travel.dead"

	RoutingCrawl  = "crawl.destination"
	RoutingEmbed  = "embed.generate"
	RoutingNotify = "notify.crawl_done"

	// maxAttempts is the number of tries before a message is dead-lettered.
	maxAttempts = 3
)

type Message struct {
	Type    string          `json:"type"`
	Payload json.RawMessage `json:"payload"`
}

type CrawlPayload struct {
	DestinationSlug string `json:"destinationSlug"`
	DestinationID   string `json:"destinationId"`
}

type EmbedPayload struct {
	EntityType string `json:"entityType"`
	EntityID   string `json:"entityId"`
	Text       string `json:"text"`
}

// declareTopology sets up the exchanges, queues and bindings idempotently.
// Work queues route their rejected/expired messages to the dead-letter exchange.
func declareTopology(ch *amqp.Channel) error {
	if err := ch.ExchangeDeclare(ExchangeEvents, "topic", true, false, false, false, nil); err != nil {
		return err
	}
	if err := ch.ExchangeDeclare(ExchangeDLX, "fanout", true, false, false, false, nil); err != nil {
		return err
	}

	// Dead-letter queue
	if _, err := ch.QueueDeclare(QueueDead, true, false, false, false, nil); err != nil {
		return err
	}
	if err := ch.QueueBind(QueueDead, "", ExchangeDLX, false, nil); err != nil {
		return err
	}

	workArgs := amqp.Table{"x-dead-letter-exchange": ExchangeDLX}

	if _, err := ch.QueueDeclare(QueueCrawl, true, false, false, false, workArgs); err != nil {
		return err
	}
	if err := ch.QueueBind(QueueCrawl, "crawl.#", ExchangeEvents, false, nil); err != nil {
		return err
	}

	if _, err := ch.QueueDeclare(QueueEmbed, true, false, false, false, workArgs); err != nil {
		return err
	}
	if err := ch.QueueBind(QueueEmbed, "embed.#", ExchangeEvents, false, nil); err != nil {
		return err
	}
	return nil
}

type Publisher struct {
	conn *amqp.Connection
	ch   *amqp.Channel
}

func NewPublisher(url string) (*Publisher, error) {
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
	log.Println("[queue] Publisher connected to RabbitMQ")
	return &Publisher{conn: conn, ch: ch}, nil
}

func (p *Publisher) Publish(ctx context.Context, routingKey string, msg Message) error {
	data, err := json.Marshal(msg)
	if err != nil {
		return err
	}
	return p.ch.PublishWithContext(ctx, ExchangeEvents, routingKey, false, false, amqp.Publishing{
		ContentType:  "application/json",
		DeliveryMode: amqp.Persistent,
		Body:         data,
	})
}

func (p *Publisher) PublishCrawl(ctx context.Context, slug, id string) error {
	payload, _ := json.Marshal(CrawlPayload{DestinationSlug: slug, DestinationID: id})
	return p.Publish(ctx, RoutingCrawl, Message{Type: "crawl_destination", Payload: payload})
}

func (p *Publisher) PublishEmbed(ctx context.Context, entityType, entityID, text string) error {
	payload, _ := json.Marshal(EmbedPayload{EntityType: entityType, EntityID: entityID, Text: text})
	return p.Publish(ctx, RoutingEmbed, Message{Type: "generate_embedding", Payload: payload})
}

// PublishNotify emits a system notification event (routing notify.<event>) that
// the API consumes and broadcasts to connected clients over WebSocket.
func (p *Publisher) PublishNotify(ctx context.Context, event string, data map[string]any) error {
	payload, _ := json.Marshal(data)
	return p.Publish(ctx, "notify."+event, Message{Type: "system_notification", Payload: payload})
}

// Ping reports whether the broker connection is still alive.
func (p *Publisher) Ping() error {
	if p.conn == nil || p.conn.IsClosed() {
		return fmt.Errorf("rabbitmq connection is closed")
	}
	return nil
}

func (p *Publisher) Close() {
	if p.ch != nil {
		p.ch.Close()
	}
	if p.conn != nil {
		p.conn.Close()
	}
}
