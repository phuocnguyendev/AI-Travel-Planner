package domain

// PaymentItem is a single line of a payment. A payment may have many items.
type PaymentItem struct {
	ID        string `json:"id"`
	PaymentID string `json:"paymentId"`
	Name      string `json:"name"`
	Quantity  int    `json:"quantity"`
	UnitPrice int64  `json:"unitPrice"` // smallest currency unit
	Amount    int64  `json:"amount"`    // Quantity * UnitPrice
}
