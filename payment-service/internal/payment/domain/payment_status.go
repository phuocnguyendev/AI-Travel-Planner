package domain

// PaymentStatus is the state of a payment. Transitions are forward-only and
// validated centrally (see CanTransition); terminal states never change.
type PaymentStatus string

const (
	PaymentPending           PaymentStatus = "PENDING"
	PaymentPaid              PaymentStatus = "PAID"
	PaymentFailed            PaymentStatus = "FAILED"
	PaymentExpired           PaymentStatus = "EXPIRED"
	PaymentCancelled         PaymentStatus = "CANCELLED"
	PaymentPartiallyRefunded PaymentStatus = "PARTIALLY_REFUNDED"
	PaymentRefunded          PaymentStatus = "REFUNDED"
)

// allowedTransitions defines the legal state machine.
var allowedTransitions = map[PaymentStatus]map[PaymentStatus]bool{
	PaymentPending: {
		PaymentPaid:      true,
		PaymentFailed:    true,
		PaymentExpired:   true,
		PaymentCancelled: true,
	},
	PaymentPaid: {
		PaymentPartiallyRefunded: true,
		PaymentRefunded:          true,
	},
	PaymentPartiallyRefunded: {
		PaymentPartiallyRefunded: true, // further partial refunds
		PaymentRefunded:          true,
	},
	// terminal: FAILED, EXPIRED, CANCELLED, REFUNDED
}

// CanTransition reports whether from → to is a legal state change.
func CanTransition(from, to PaymentStatus) bool {
	if from == to {
		return false
	}
	next, ok := allowedTransitions[from]
	return ok && next[to]
}

// IsTerminal reports whether a status can never change again.
func IsTerminal(s PaymentStatus) bool {
	_, hasNext := allowedTransitions[s]
	return !hasNext
}

// IsValid reports whether s is a known status.
func (s PaymentStatus) IsValid() bool {
	switch s {
	case PaymentPending, PaymentPaid, PaymentFailed, PaymentExpired,
		PaymentCancelled, PaymentPartiallyRefunded, PaymentRefunded:
		return true
	}
	return false
}
