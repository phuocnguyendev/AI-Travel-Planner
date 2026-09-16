package crawler

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"strconv"
	"strings"
)

// PlacesProvider fetches REAL POIs (attractions/restaurants/hotels) for a
// destination. Implementations: osm (Overpass, keyless), geoapify, google.
type PlacesProvider interface {
	Name() string
	Search(ctx context.Context, destinationName string) ([]PlaceData, error)
}

// NewProvider selects a provider by name, falling back to keyless OSM when a
// key-based provider is chosen without its key.
func NewProvider(provider, googleKey, geoapifyKey string, client *http.Client) PlacesProvider {
	switch strings.ToLower(strings.TrimSpace(provider)) {
	case "geoapify":
		if geoapifyKey != "" {
			return &geoapifyProvider{key: geoapifyKey, client: client}
		}
		log.Println("[crawler] PLACES_PROVIDER=geoapify but no GEOAPIFY_API_KEY — using OSM")
	case "google":
		if googleKey != "" {
			return &googleProvider{key: googleKey, client: client}
		}
		log.Println("[crawler] PLACES_PROVIDER=google but no GOOGLE_API_KEY — using OSM")
	}
	return &osmProvider{client: client}
}

// geocode resolves a place name to coordinates via Nominatim (OSM, keyless).
func geocode(ctx context.Context, client *http.Client, name string) (float64, float64, error) {
	u := "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + url.QueryEscape(name+", Vietnam")
	req, err := http.NewRequestWithContext(ctx, "GET", u, nil)
	if err != nil {
		return 0, 0, err
	}
	// Nominatim usage policy requires a descriptive User-Agent.
	req.Header.Set("User-Agent", "ai-travel-planner/1.0 (place crawler)")
	resp, err := client.Do(req)
	if err != nil {
		return 0, 0, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return 0, 0, fmt.Errorf("nominatim returned %d", resp.StatusCode)
	}
	var out []struct {
		Lat string `json:"lat"`
		Lon string `json:"lon"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return 0, 0, err
	}
	if len(out) == 0 {
		return 0, 0, fmt.Errorf("no geocode result for %q", name)
	}
	lat, _ := strconv.ParseFloat(out[0].Lat, 64)
	lng, _ := strconv.ParseFloat(out[0].Lon, 64)
	return lat, lng, nil
}
