package repository

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/phuocnguyendev/AI-Travel-Planner/payment-service/internal/payment/domain"
)

var ErrNotFound = errors.New("payment not found")

type ListFilter struct {
	UserID string
	Status string
	Limit  int
	Offset int
}

type AuditEntry struct {
	PaymentID  string
	Action     string
	FromStatus string
	ToStatus   string
	Actor      string
	Detail     string
}

type Repository interface {
	Create(ctx context.Context, p *domain.Payment) error
	GetByID(ctx context.Context, id string) (*domain.Payment, error)
	GetByOrderID(ctx context.Context, orderID string) (*domain.Payment, error)
	GetByOrderCode(ctx context.Context, code int64) (*domain.Payment, error)
	GetByIdempotencyKey(ctx context.Context, key string) (*domain.Payment, error)
	Update(ctx context.Context, p *domain.Payment) error
	List(ctx context.Context, f ListFilter) ([]*domain.Payment, error)
	// SaveWebhookEvent returns true if the event is new (false = duplicate).
	SaveWebhookEvent(ctx context.Context, gateway, externalID string, payload []byte) (bool, error)
	AddAudit(ctx context.Context, e AuditEntry) error
	ExpirePending(ctx context.Context, now time.Time) ([]*domain.Payment, error)
	// ListReconcilable trả các payment còn PENDING, đã có gateway_txn_id và tạo
	// trước mốc `olderThan` — ứng viên để đối soát trực tiếp với gateway.
	ListReconcilable(ctx context.Context, olderThan time.Time, limit int) ([]*domain.Payment, error)
}

type PostgresRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (r *PostgresRepository) Create(ctx context.Context, p *domain.Payment) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	meta, _ := json.Marshal(p.Metadata)
	_, err = tx.Exec(ctx, `
		INSERT INTO payments (id, order_id, user_id, gateway, gateway_txn_id, order_code, amount, currency,
			status, description, metadata, idempotency_key, refunded_amount, checkout_url, qr_code,
			expires_at, paid_at, created_at, updated_at)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
		p.ID, p.OrderID, p.UserID, p.Gateway, nullStr(p.GatewayTxnID), p.OrderCode, p.Amount, p.Currency,
		p.Status, p.Description, meta, nullStr(p.IdempotencyKey), p.RefundedAmount, nullStr(p.CheckoutURL), nullStr(p.QRCode),
		p.ExpiresAt, p.PaidAt, p.CreatedAt, p.UpdatedAt)
	if err != nil {
		return err
	}
	for _, it := range p.Items {
		if _, err = tx.Exec(ctx, `
			INSERT INTO payment_items (id, payment_id, name, quantity, unit_price, amount)
			VALUES ($1,$2,$3,$4,$5,$6)`,
			it.ID, p.ID, it.Name, it.Quantity, it.UnitPrice, it.Amount); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

func (r *PostgresRepository) Update(ctx context.Context, p *domain.Payment) error {
	p.UpdatedAt = time.Now().UTC()
	_, err := r.pool.Exec(ctx, `
		UPDATE payments SET status=$2, gateway_txn_id=$3, refunded_amount=$4, checkout_url=$5,
			qr_code=$6, paid_at=$7, updated_at=$8 WHERE id=$1`,
		p.ID, p.Status, nullStr(p.GatewayTxnID), p.RefundedAmount, nullStr(p.CheckoutURL),
		nullStr(p.QRCode), p.PaidAt, p.UpdatedAt)
	return err
}

const selectCols = `id, order_id, user_id, gateway, COALESCE(gateway_txn_id,''), order_code, amount, currency,
	status, description, metadata, refunded_amount, COALESCE(checkout_url,''), COALESCE(qr_code,''),
	expires_at, paid_at, created_at, updated_at`

func scanPayment(row pgx.Row) (*domain.Payment, error) {
	var p domain.Payment
	var meta []byte
	err := row.Scan(&p.ID, &p.OrderID, &p.UserID, &p.Gateway, &p.GatewayTxnID, &p.OrderCode, &p.Amount, &p.Currency,
		&p.Status, &p.Description, &meta, &p.RefundedAmount, &p.CheckoutURL, &p.QRCode,
		&p.ExpiresAt, &p.PaidAt, &p.CreatedAt, &p.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	if len(meta) > 0 {
		_ = json.Unmarshal(meta, &p.Metadata)
	}
	return &p, nil
}

func (r *PostgresRepository) getBy(ctx context.Context, where string, arg any) (*domain.Payment, error) {
	p, err := scanPayment(r.pool.QueryRow(ctx, `SELECT `+selectCols+` FROM payments WHERE `+where, arg))
	if err != nil {
		return nil, err
	}
	p.Items, _ = r.items(ctx, p.ID)
	return p, nil
}

func (r *PostgresRepository) GetByID(ctx context.Context, id string) (*domain.Payment, error) {
	return r.getBy(ctx, "id=$1", id)
}
func (r *PostgresRepository) GetByOrderID(ctx context.Context, orderID string) (*domain.Payment, error) {
	return r.getBy(ctx, "order_id=$1 ORDER BY created_at DESC LIMIT 1", orderID)
}
func (r *PostgresRepository) GetByOrderCode(ctx context.Context, code int64) (*domain.Payment, error) {
	return r.getBy(ctx, "order_code=$1", code)
}
func (r *PostgresRepository) GetByIdempotencyKey(ctx context.Context, key string) (*domain.Payment, error) {
	return r.getBy(ctx, "idempotency_key=$1", key)
}

func (r *PostgresRepository) items(ctx context.Context, paymentID string) ([]domain.PaymentItem, error) {
	rows, err := r.pool.Query(ctx, `SELECT id, payment_id, name, quantity, unit_price, amount FROM payment_items WHERE payment_id=$1`, paymentID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []domain.PaymentItem
	for rows.Next() {
		var it domain.PaymentItem
		if err := rows.Scan(&it.ID, &it.PaymentID, &it.Name, &it.Quantity, &it.UnitPrice, &it.Amount); err != nil {
			return nil, err
		}
		out = append(out, it)
	}
	return out, nil
}

func (r *PostgresRepository) List(ctx context.Context, f ListFilter) ([]*domain.Payment, error) {
	if f.Limit <= 0 || f.Limit > 100 {
		f.Limit = 20
	}
	return r.queryList(ctx, `SELECT `+selectCols+` FROM payments
		WHERE ($1='' OR user_id=$1) AND ($2='' OR status=$2)
		ORDER BY created_at DESC LIMIT $3 OFFSET $4`, f.UserID, f.Status, f.Limit, f.Offset)
}

func (r *PostgresRepository) SaveWebhookEvent(ctx context.Context, gateway, externalID string, payload []byte) (bool, error) {
	tag, err := r.pool.Exec(ctx, `
		INSERT INTO webhook_events (id, gateway, external_id, payload, received_at)
		VALUES (gen_random_uuid(), $1, $2, $3, now())
		ON CONFLICT (gateway, external_id) DO NOTHING`, gateway, externalID, payload)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() == 1, nil
}

func (r *PostgresRepository) AddAudit(ctx context.Context, e AuditEntry) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO audit_log (id, payment_id, action, from_status, to_status, actor, detail, created_at)
		VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, now())`,
		e.PaymentID, e.Action, e.FromStatus, e.ToStatus, e.Actor, e.Detail)
	return err
}

func (r *PostgresRepository) ExpirePending(ctx context.Context, now time.Time) ([]*domain.Payment, error) {
	return r.queryList(ctx, `SELECT `+selectCols+` FROM payments
		WHERE status='PENDING' AND expires_at IS NOT NULL AND expires_at < $1 LIMIT 100`, now)
}

func (r *PostgresRepository) ListReconcilable(ctx context.Context, olderThan time.Time, limit int) ([]*domain.Payment, error) {
	if limit <= 0 || limit > 200 {
		limit = 100
	}
	return r.queryList(ctx, `SELECT `+selectCols+` FROM payments
		WHERE status='PENDING' AND gateway_txn_id IS NOT NULL AND created_at < $1
		ORDER BY created_at ASC LIMIT $2`, olderThan, limit)
}

// queryList chạy 1 câu SELECT trả nhiều payment (dùng chung selectCols/scanPayment).
func (r *PostgresRepository) queryList(ctx context.Context, sql string, args ...any) ([]*domain.Payment, error) {
	rows, err := r.pool.Query(ctx, sql, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*domain.Payment
	for rows.Next() {
		p, err := scanPayment(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, nil
}

func nullStr(s string) any {
	if s == "" {
		return nil
	}
	return s
}
