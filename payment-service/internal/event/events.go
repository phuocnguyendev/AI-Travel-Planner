package event

const (
	ExchangePayment = "payment.events" // topic
	ExchangeDLX     = "payment.dlx"    // fanout dead-letter

	RoutingPaid     = "payment.paid"
	RoutingFailed   = "payment.failed"
	RoutingRefunded = "payment.refunded"
	RoutingExpired  = "payment.expired"

	EventVersion = 1
)

// PaymentEvent is the versioned contract other services consume.
type PaymentEvent struct {
	Version   int    `json:"version"`
	Event     string `json:"event"`
	PaymentID string `json:"paymentId"`
	OrderID   string `json:"orderId"`
	UserID    string `json:"userId"`
	Amount    int64  `json:"amount"`
	Currency  string `json:"currency"`
	Gateway   string `json:"gateway"`
	At        string `json:"at"`
}
