package crawler

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"strings"
)

// osmProvider fetches POIs from OpenStreetMap Overpass API — free, no key.
type osmProvider struct {
	client *http.Client
}

func (p *osmProvider) Name() string { return "osm" }

var osmCategories = []struct {
	typ    string
	filter string
}{
	{"attraction", `node["tourism"~"attraction|museum|viewpoint|artwork|theme_park|gallery"]`},
	{"restaurant", `node["amenity"~"restaurant|cafe"]`},
	{"hotel", `node["tourism"~"hotel|hostel|guest_house"]`},
}

func (p *osmProvider) Search(ctx context.Context, destinationName string) ([]PlaceData, error) {
	lat, lng, err := geocode(ctx, p.client, destinationName)
	if err != nil {
		return nil, fmt.Errorf("geocode failed: %w", err)
	}
	var all []PlaceData
	for _, c := range osmCategories {
		places, err := p.overpass(ctx, c.filter, lat, lng, c.typ)
		if err != nil {
			log.Printf("[crawler:osm] %s query failed: %v", c.typ, err)
			continue
		}
		all = append(all, places...)
	}
	return all, nil
}

type overpassResponse struct {
	Elements []struct {
		Lat  float64           `json:"lat"`
		Lon  float64           `json:"lon"`
		Tags map[string]string `json:"tags"`
	} `json:"elements"`
}

func (p *osmProvider) overpass(ctx context.Context, filter string, lat, lng float64, typ string) ([]PlaceData, error) {
	query := fmt.Sprintf(`[out:json][timeout:25];%s(around:8000,%f,%f);out 12;`, filter, lat, lng)
	req, err := http.NewRequestWithContext(ctx, "POST", "https://overpass-api.de/api/interpreter",
		strings.NewReader("data="+url.QueryEscape(query)))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("User-Agent", "ai-travel-planner/1.0 (place crawler)")
	resp, err := p.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("overpass returned %d", resp.StatusCode)
	}
	var data overpassResponse
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil {
		return nil, err
	}

	var out []PlaceData
	for _, el := range data.Elements {
		name := el.Tags["name"]
		if name == "" || el.Lat == 0 {
			continue
		}
		out = append(out, PlaceData{
			Name:        name,
			Description: osmAddress(el.Tags),
			Type:        typ,
			Address:     osmAddress(el.Tags),
			Lat:         el.Lat,
			Lng:         el.Lon,
			Rating:      0, // OSM has no ratings
			Reviews:     0,
		})
	}
	return out, nil
}

func osmAddress(tags map[string]string) string {
	parts := []string{}
	for _, k := range []string{"addr:housenumber", "addr:street", "addr:city"} {
		if v := tags[k]; v != "" {
			parts = append(parts, v)
		}
	}
	return strings.Join(parts, ", ")
}
