package crawler

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"strings"

	"github.com/phuocnguyendev/AI-Travel-Planner/worker/db"
	"github.com/phuocnguyendev/AI-Travel-Planner/worker/metrics"
)

// Crawler fetches REAL place data via a pluggable PlacesProvider
// (osm | geoapify | google). No fabricated data.
type Crawler struct {
	db       *db.DB
	provider PlacesProvider
}

func New(database *db.DB, provider PlacesProvider) *Crawler {
	return &Crawler{db: database, provider: provider}
}

type PlaceData struct {
	Name        string
	Description string
	Type        string
	Address     string
	Lat         float64
	Lng         float64
	Rating      float64
	Reviews     int
}

func (c *Crawler) CrawlDestination(ctx context.Context, slug, destinationID string) error {
	name, err := c.db.GetDestinationName(ctx, destinationID)
	if err != nil || name == "" {
		name = strings.ReplaceAll(slug, "-", " ")
	}
	log.Printf("[crawler] Crawling real places for %s (%s) via %s", name, slug, c.provider.Name())

	all, err := c.provider.Search(ctx, name)
	if err != nil {
		return fmt.Errorf("provider %s failed: %w", c.provider.Name(), err)
	}
	if len(all) == 0 {
		log.Printf("[crawler] No places returned for %s", slug)
		return nil
	}

	for _, p := range all {
		if p.Lat == 0 || p.Lng == 0 {
			continue
		}
		placeID := fmt.Sprintf("crawled-%s-%s", slug, sanitizeID(p.Name))
		dbPlace := db.Place{
			ID: placeID, Name: p.Name, Description: p.Description, Type: p.Type,
			Address: p.Address, Lat: p.Lat, Lng: p.Lng, Rating: p.Rating, DestinationID: destinationID,
		}
		if err := c.db.UpsertPlace(ctx, dbPlace); err != nil {
			log.Printf("[crawler] Upsert failed for %s: %v", p.Name, err)
			continue
		}
		metrics.PlacesUpserted.Inc()
	}

	avg := calculateAvgRating(all)
	totalReviews := 0
	for _, p := range all {
		totalReviews += p.Reviews
	}
	if err := c.db.UpdateDestinationRating(ctx, destinationID, avg, totalReviews); err != nil {
		log.Printf("[crawler] Update rating failed for %s: %v", slug, err)
	}
	log.Printf("[crawler] %s — %d real places saved", slug, len(all))
	return nil
}

func (c *Crawler) CrawlAll(ctx context.Context) error {
	rows, err := c.db.Pool.Query(ctx, `SELECT id, slug FROM "Destination"`)
	if err != nil {
		return err
	}
	defer rows.Close()
	type dest struct{ id, slug string }
	var dests []dest
	for rows.Next() {
		var d dest
		if err := rows.Scan(&d.id, &d.slug); err != nil {
			log.Printf("[crawler] scan failed: %v", err)
			continue
		}
		dests = append(dests, d)
	}
	for _, d := range dests {
		if err := c.CrawlDestination(ctx, d.slug, d.id); err != nil {
			log.Printf("[crawler] crawl %s failed: %v", d.slug, err)
		}
	}
	return nil
}

func calculateAvgRating(places []PlaceData) float64 {
	var sum float64
	var n int
	for _, p := range places {
		if p.Rating > 0 {
			sum += p.Rating
			n++
		}
	}
	if n == 0 {
		return 0
	}
	return sum / float64(n)
}

// CrawlResult is the payload for queue-driven crawls.
type CrawlResult struct {
	Slug string `json:"destinationSlug"`
	ID   string `json:"destinationId"`
}

func UnmarshalCrawlPayload(raw json.RawMessage) (CrawlResult, error) {
	var r CrawlResult
	return r, json.Unmarshal(raw, &r)
}

// sanitizeID makes a stable, filesystem-safe id fragment from a place name.
func sanitizeID(s string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(s) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
		} else if r == ' ' {
			b.WriteRune('-')
		}
	}
	out := b.String()
	if out == "" {
		return "place"
	}
	return out
}
