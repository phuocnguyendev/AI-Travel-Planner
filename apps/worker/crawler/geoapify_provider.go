package crawler

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
)

// geoapifyProvider fetches POIs from Geoapify Places API — free tier, no card.
type geoapifyProvider struct {
	key    string
	client *http.Client
}

func (p *geoapifyProvider) Name() string { return "geoapify" }

func (p *geoapifyProvider) Search(ctx context.Context, destinationName string) ([]PlaceData, error) {
	lat, lng, err := p.geocode(ctx, destinationName)
	if err != nil {
		// Fall back to the keyless OSM geocoder.
		lat, lng, err = geocode(ctx, p.client, destinationName)
		if err != nil {
			return nil, err
		}
	}

	endpoint := fmt.Sprintf(
		"https://api.geoapify.com/v2/places?categories=tourism.attraction,catering.restaurant,accommodation.hotel&filter=circle:%f,%f,8000&limit=40&apiKey=%s",
		lng, lat, p.key,
	)
	req, err := http.NewRequestWithContext(ctx, "GET", endpoint, nil)
	if err != nil {
		return nil, err
	}
	resp, err := p.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("geoapify returned %d", resp.StatusCode)
	}

	var data struct {
		Features []struct {
			Properties struct {
				Name       string   `json:"name"`
				Formatted  string   `json:"formatted"`
				Lat        float64  `json:"lat"`
				Lon        float64  `json:"lon"`
				Categories []string `json:"categories"`
			} `json:"properties"`
		} `json:"features"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil {
		return nil, err
	}

	var out []PlaceData
	for _, f := range data.Features {
		if f.Properties.Name == "" {
			continue
		}
		out = append(out, PlaceData{
			Name:        f.Properties.Name,
			Description: f.Properties.Formatted,
			Type:        geoapifyType(f.Properties.Categories),
			Address:     f.Properties.Formatted,
			Lat:         f.Properties.Lat,
			Lng:         f.Properties.Lon,
		})
	}
	return out, nil
}

func (p *geoapifyProvider) geocode(ctx context.Context, name string) (float64, float64, error) {
	u := "https://api.geoapify.com/v1/geocode/search?limit=1&apiKey=" + p.key + "&text=" + url.QueryEscape(name+", Vietnam")
	req, err := http.NewRequestWithContext(ctx, "GET", u, nil)
	if err != nil {
		return 0, 0, err
	}
	resp, err := p.client.Do(req)
	if err != nil {
		return 0, 0, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return 0, 0, fmt.Errorf("geoapify geocode returned %d", resp.StatusCode)
	}
	var data struct {
		Features []struct {
			Properties struct {
				Lat float64 `json:"lat"`
				Lon float64 `json:"lon"`
			} `json:"properties"`
		} `json:"features"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil {
		return 0, 0, err
	}
	if len(data.Features) == 0 {
		return 0, 0, fmt.Errorf("no geoapify geocode result")
	}
	return data.Features[0].Properties.Lat, data.Features[0].Properties.Lon, nil
}

func geoapifyType(categories []string) string {
	joined := strings.Join(categories, ",")
	switch {
	case strings.Contains(joined, "accommodation"):
		return "hotel"
	case strings.Contains(joined, "catering"):
		return "restaurant"
	default:
		return "attraction"
	}
}
