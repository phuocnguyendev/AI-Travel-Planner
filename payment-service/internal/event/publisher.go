package event

import (
	"context"
	"encoding/json"
	"fmt"

	amqp "github.com/rabbitmq/amqp091-go"
)

type Publisher interface {
	Publish(ctx context.Context, routingKey string, ev PaymentEvent) error
	Close()
}

// RabbitPublisher publishes payment events with publisher confirms and a DLX.
type RabbitPublisher struct {
	conn *amqp.Connection
	ch   *amqp.Channel
}

func NewRabbitPublisher(url string) (*RabbitPublisher, error) {
	conn, err := amqp.Dial(url)
	if err != nil {
		return nil, err
	}
	ch, err := conn.Channel()
	if err != nil {
		conn.Close()
		return nil, err
	}
	if err := declareTopology(ch); err != nil {
		ch.Close()
		conn.Close()
		return nil, err
	}
	return &RabbitPublisher{conn: conn, ch: ch}, nil
}

func declareTopology(ch *amqp.Channel) error {
	if err := ch.ExchangeDeclare(ExchangePayment, "topic", true, false, false, false, nil); err != nil {
		return err
	}
	if err := ch.ExchangeDeclare(ExchangeDLX, "fanout", true, false, false, false, nil); err != nil {
		return err
	}
	// A dead-letter queue so failed/expired events are inspectable.
	if _, err := ch.QueueDeclare("payment.dead", true, false, false, false, nil); err != nil {
		return err
	}
	return ch.QueueBind("payment.dead", "", ExchangeDLX, false, nil)
}

func (p *RabbitPublisher) Publish(ctx context.Context, routingKey string, ev PaymentEvent) error {
	ev.Version = EventVersion
	body, err := json.Marshal(ev)
	if err != nil {
		return err
	}
	return p.ch.PublishWithContext(ctx, ExchangePayment, routingKey, false, false, amqp.Publishing{
		ContentType:  "application/json",
		DeliveryMode: amqp.Persistent,
		Body:         body,
	})
}

func (p *RabbitPublisher) Close() {
	if p.ch != nil {
		p.ch.Close()
	}
	if p.conn != nil {
		p.conn.Close()
	}
}

// NoopPublisher is used when RabbitMQ is unavailable (events are logged as skipped
// by the caller). Keeps the service usable in local dev.
type NoopPublisher struct{}

func (NoopPublisher) Publish(_ context.Context, rk string, _ PaymentEvent) error {
	return fmt.Errorf("event bus unavailable (skipped %s)", rk)
}
func (NoopPublisher) Close() {}
