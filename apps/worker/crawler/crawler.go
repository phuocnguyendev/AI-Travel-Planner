package crawler

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"math/rand"
	"time"

	"github.com/your-org/ai-travel-planner/worker/db"
	"github.com/your-org/ai-travel-planner/worker/metrics"
)

// Simulated crawl data — in production replace with real API calls
// (Google Places API, Foursquare, TripAdvisor, etc.)

type PlaceData struct {
	Name        string
	Description string
	Type        string
	Address     string
	Lat         float64
	Lng         float64
	Rating      float64
}

var destinationPlaces = map[string][]PlaceData{
	"da-lat": {
		{"Thác Datanla", "Thác nước đẹp ngoại ô Đà Lạt", "attraction", "Đường Prenn, Đà Lạt", 11.9056, 108.4378, 4.4},
		{"Thiền Viện Trúc Lâm", "Thiền viện trên đồi thông", "attraction", "Phường 3, Đà Lạt", 11.9167, 108.4361, 4.6},
		{"Cà phê Tùng", "Quán cà phê lâu đời nhất Đà Lạt", "cafe", "6 Khu Hòa Bình, Đà Lạt", 11.9421, 108.4389, 4.5},
		{"Nhà hàng Gác Khuê", "Ẩm thực Đà Lạt truyền thống", "restaurant", "186 Phan Đình Phùng, Đà Lạt", 11.9401, 108.4359, 4.3},
		{"Khách sạn Dalat Palace", "Khách sạn di sản 5 sao", "hotel", "12 Trần Phú, Đà Lạt", 11.9389, 108.4347, 4.7},
	},
	"hoi-an": {
		{"Bãi biển An Bàng", "Bãi biển hoang sơ cách phố cổ 3km", "attraction", "An Bàng, Hội An", 15.9078, 108.3467, 4.6},
		{"Làng gốm Thanh Hà", "Làng nghề gốm truyền thống 500 năm", "attraction", "Thanh Hà, Hội An", 15.8889, 108.3069, 4.5},
		{"Cao Lầu Bà Bé", "Cao lầu Hội An nổi tiếng", "restaurant", "35 Trần Phú, Hội An", 15.8783, 108.3283, 4.7},
		{"The Nam Hai Resort", "Resort 5 sao trên bãi biển", "hotel", "Điện Dương, Hội An", 15.9244, 108.3578, 4.8},
	},
	"da-nang": {
		{"Núi Ngũ Hành Sơn", "Quần thể núi đá vôi và hang động", "attraction", "Ngũ Hành Sơn, Đà Nẵng", 16.0022, 108.2622, 4.5},
		{"Làng chài Mân Thái", "Làng chài truyền thống", "attraction", "Mân Thái, Sơn Trà", 16.1089, 108.2728, 4.2},
		{"Nhà hàng Madame Lân", "Ẩm thực miền Trung", "restaurant", "4 Bạch Đằng, Đà Nẵng", 16.0678, 108.2267, 4.4},
		{"Novotel Đà Nẵng", "Khách sạn 5 sao bờ sông Hàn", "hotel", "36 Bạch Đằng, Đà Nẵng", 16.0689, 108.2244, 4.6},
	},
	"phu-quoc": {
		{"Rừng nguyên sinh Phú Quốc", "Vườn quốc gia bảo tồn thiên nhiên", "attraction", "Phú Quốc", 10.2567, 103.9789, 4.5},
		{"Làng chài Hàm Ninh", "Làng chài với hải sản tươi ngon", "restaurant", "Hàm Ninh, Phú Quốc", 10.2211, 103.9978, 4.6},
		{"JW Marriott Phú Quốc", "Resort 5 sao hàng đầu", "hotel", "Bãi Kem, Phú Quốc", 10.0011, 104.0356, 4.9},
		{"Câu cá Biển", "Tour câu cá biển ban đêm", "activity", "Cảng Dương Đông, Phú Quốc", 10.2178, 103.9589, 4.3},
	},
}

type Crawler struct {
	db *db.DB
}

func New(database *db.DB) *Crawler {
	return &Crawler{db: database}
}

func (c *Crawler) CrawlDestination(ctx context.Context, slug, destinationID string) error {
	log.Printf("[crawler] Crawling destination: %s (id=%s)", slug, destinationID)

	places, ok := destinationPlaces[slug]
	if !ok {
		log.Printf("[crawler] No crawl data for slug: %s", slug)
		return nil
	}

	for _, p := range places {
		// Simulate network delay
		time.Sleep(time.Duration(100+rand.Intn(200)) * time.Millisecond)

		placeID := fmt.Sprintf("crawled-%s-%s", slug, sanitizeID(p.Name))
		dbPlace := db.Place{
			ID:            placeID,
			Name:          p.Name,
			Description:   p.Description,
			Type:          p.Type,
			Address:       p.Address,
			Lat:           p.Lat,
			Lng:           p.Lng,
			Rating:        p.Rating,
			DestinationID: destinationID,
		}

		if err := c.db.UpsertPlace(ctx, dbPlace); err != nil {
			log.Printf("[crawler] Failed to upsert place %s: %v", p.Name, err)
			continue
		}
		metrics.PlacesUpserted.Inc()
		log.Printf("[crawler] Saved: %s", p.Name)
	}

	// Update destination average rating
	avgRating := calculateAvgRating(places)
	if err := c.db.UpdateDestinationRating(ctx, destinationID, avgRating, len(places)*10); err != nil {
		log.Printf("[crawler] Failed to update rating for %s: %v", slug, err)
	}

	log.Printf("[crawler] Done crawling %s — %d places saved", slug, len(places))
	return nil
}

func (c *Crawler) CrawlAll(ctx context.Context) error {
	log.Println("[crawler] Starting full crawl of all destinations...")
	rows, err := c.db.Pool.Query(ctx, `SELECT id, slug FROM "Destination"`)
	if err != nil {
		return fmt.Errorf("failed to fetch destinations: %w", err)
	}
	defer rows.Close()

	type dest struct{ id, slug string }
	var dests []dest
	for rows.Next() {
		var d dest
		if err := rows.Scan(&d.id, &d.slug); err == nil {
			dests = append(dests, d)
		}
	}

	for _, d := range dests {
		if err := c.CrawlDestination(ctx, d.slug, d.id); err != nil {
			log.Printf("[crawler] Error crawling %s: %v", d.slug, err)
		}
	}
	log.Printf("[crawler] Full crawl complete — %d destinations processed", len(dests))
	return nil
}

func sanitizeID(s string) string {
	result := make([]byte, 0, len(s))
	for _, b := range []byte(s) {
		if (b >= 'a' && b <= 'z') || (b >= 'A' && b <= 'Z') || (b >= '0' && b <= '9') {
			result = append(result, b)
		} else {
			result = append(result, '-')
		}
	}
	return string(result)
}

func calculateAvgRating(places []PlaceData) float64 {
	if len(places) == 0 {
		return 0
	}
	var sum float64
	for _, p := range places {
		sum += p.Rating
	}
	return sum / float64(len(places))
}

// CrawlResult is used for queue handler
type CrawlResult struct {
	Slug string `json:"destinationSlug"`
	ID   string `json:"destinationId"`
}

func UnmarshalCrawlPayload(raw json.RawMessage) (CrawlResult, error) {
	var r CrawlResult
	return r, json.Unmarshal(raw, &r)
}
