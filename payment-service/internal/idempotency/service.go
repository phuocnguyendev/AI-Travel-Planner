package idempotency

import (
	"context"
	"time"

	"github.com/redis/go-redis/v9"
)

// Service provides idempotency short-circuits and a distributed lock backed by
// Redis. The DB unique constraints remain the durable backstop; if Redis is
// unavailable, Lock returns true (no distributed locking) and correctness still
// relies on those constraints.
type Service struct {
	rdb *redis.Client
}

func New(url string) *Service {
	opt, err := redis.ParseURL(url)
	if err != nil {
		return &Service{rdb: nil}
	}
	return &Service{rdb: redis.NewClient(opt)}
}

// Lock acquires a distributed lock (SET NX). Returns true if acquired.
func (s *Service) Lock(ctx context.Context, key string, ttl time.Duration) (bool, error) {
	if s.rdb == nil {
		return true, nil
	}
	return s.rdb.SetNX(ctx, "lock:"+key, "1", ttl).Result()
}

func (s *Service) Unlock(ctx context.Context, key string) {
	if s.rdb == nil {
		return
	}
	_ = s.rdb.Del(ctx, "lock:"+key).Err()
}

// Seen marks an idempotency key as seen for ttl; returns true if it was new.
func (s *Service) Seen(ctx context.Context, key string, ttl time.Duration) (bool, error) {
	if s.rdb == nil {
		return true, nil
	}
	ok, err := s.rdb.SetNX(ctx, "idem:"+key, "1", ttl).Result()
	return ok, err
}

func (s *Service) Close() {
	if s.rdb != nil {
		_ = s.rdb.Close()
	}
}
