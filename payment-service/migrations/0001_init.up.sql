CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS payments (
    id              UUID PRIMARY KEY,
    order_id        TEXT        NOT NULL,
    user_id         TEXT        NOT NULL,
    gateway         TEXT        NOT NULL,
    gateway_txn_id  TEXT,
    order_code      BIGINT      NOT NULL UNIQUE,
    amount          BIGINT      NOT NULL,
    currency        TEXT        NOT NULL,
    status          TEXT        NOT NULL DEFAULT 'PENDING',
    description     TEXT        NOT NULL DEFAULT '',
    metadata        JSONB,
    idempotency_key TEXT UNIQUE,
    refunded_amount BIGINT      NOT NULL DEFAULT 0,
    checkout_url    TEXT,
    qr_code         TEXT,
    expires_at      TIMESTAMPTZ,
    paid_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

CREATE TABLE IF NOT EXISTS payment_items (
    id         UUID PRIMARY KEY,
    payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
    name       TEXT   NOT NULL,
    quantity   INT    NOT NULL,
    unit_price BIGINT NOT NULL,
    amount     BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payment_items_payment ON payment_items(payment_id);

-- Webhook idempotency: one row per gateway event.
CREATE TABLE IF NOT EXISTS webhook_events (
    id          UUID PRIMARY KEY,
    gateway     TEXT NOT NULL,
    external_id TEXT NOT NULL,
    payload     JSONB,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed   BOOLEAN NOT NULL DEFAULT true,
    UNIQUE (gateway, external_id)
);

CREATE TABLE IF NOT EXISTS audit_log (
    id          UUID PRIMARY KEY,
    payment_id  UUID,
    action      TEXT NOT NULL,
    from_status TEXT,
    to_status   TEXT,
    actor       TEXT,
    detail      TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_payment ON audit_log(payment_id);
