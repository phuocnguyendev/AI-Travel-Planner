package crawler

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/your-org/ai-travel-planner/worker/db"
	"github.com/your-org/ai-travel-planner/worker/metrics"
)

// Crawler fetches REAL place data from the Google Places API (Text Search).
// No key configured → the crawler is disabled and writes nothing (never fake data).
type Crawler struct {
	db     *db.DB
	apiKey string
	client *http.Client
}

func New(database *db.DB, apiKey string) *Crawler {
	return &Crawler{db: database, apiKey: apiKey, client: &http.Client{Timeout: 15 * time.Second}}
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

// Category → Places text-search phrase.
var categoryQueries = map[string]string{
	"attraction": "tourist attractions in",
	"restaurant": "restaurants in",
	"hotel":      "hotels in",
}

func (c *Crawler) CrawlDestination(ctx context.Context, slug, destinationID string) error {
	if c.apiKey == "" {
		log.Printf("[crawler] disabled (no GOOGLE_API_KEY; enable Places API) — skip %s", slug)
		return nil
	}
	name, err := c.db.GetDestinationName(ctx, destinationID)
	if err != nil || name == "" {
		name = strings.ReplaceAll(slug, "-", " ")
	}
	log.Printf("[crawler] Crawling real places for %s (%s)", name, slug)

	var all []PlaceData
	for typ, phrase := range categoryQueries {
		places, err := c.searchPlaces(ctx, fmt.Sprintf("%s %s, Vietnam", phrase, name), typ)
		if err != nil {
			log.Printf("[crawler] Places search failed (%s): %v", typ, err)
			continue
		}
		all = append(all, places...)
	}
	if len(all) == 0 {
		log.Printf("[crawler] No places returned for %s", slug)
		return nil
	}

	for _, p := range all {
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

type placesResponse struct {
	Status  string `json:"status"`
	Results []struct {
		Name             string  `json:"name"`
		FormattedAddress string  `json:"formatted_address"`
		Rating           float64 `json:"rating"`
		UserRatingsTotal int     `json:"user_ratings_total"`
		Geometry         struct {
			Location struct {
				Lat float64 `json:"lat"`
				Lng float64 `json:"lng"`
			} `json:"location"`
		} `json:"geometry"`
	} `json:"results"`
}

func (c *Crawler) searchPlaces(ctx context.Context, query, typ string) ([]PlaceData, error) {
	endpoint := "https://maps.googleapis.com/maps/api/place/textsearch/json?query=" +
		url.QueryEscape(query) + "&region=vn&key=" + c.apiKey
	req, err := http.NewRequestWithContext(ctx, "GET", endpoint, nil)
	if err != nil {
		return nil, err
	}
	resp, err := c.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("places API returned %d", resp.StatusCode)
	}
	var data placesResponse
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil {
		return nil, err
	}
	if data.Status != "OK" && data.Status != "ZERO_RESULTS" {
		return nil, fmt.Errorf("places API status: %s", data.Status)
	}

	var out []PlaceData
	for i, r := range data.Results {
		if i >= 8 { // cap per category
			break
		}
		out = append(out, PlaceData{
			Name: r.Name, Description: r.FormattedAddress, Type: typ, Address: r.FormattedAddress,
			Lat: r.Geometry.Location.Lat, Lng: r.Geometry.Location.Lng,
			Rating: r.Rating, Reviews: r.UserRatingsTotal,
		})
	}
	return out, nil
}

func (c *Crawler) CrawlAll(ctx context.Context) error {
	if c.apiKey == "" {
		log.Println("[crawler] disabled (no GOOGLE_API_KEY; enable Places API)")
		return nil
	}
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
	if len(places) == 0 {
		return 0
	}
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
