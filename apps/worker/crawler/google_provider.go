package crawler

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
)

// googleProvider fetches POIs from Google Places Text Search — needs a key with
// Places API enabled (billing required).
type googleProvider struct {
	key    string
	client *http.Client
}

func (p *googleProvider) Name() string { return "google" }

var googleCategories = map[string]string{
	"attraction": "tourist attractions in",
	"restaurant": "restaurants in",
	"hotel":      "hotels in",
}

func (p *googleProvider) Search(ctx context.Context, destinationName string) ([]PlaceData, error) {
	var all []PlaceData
	for typ, phrase := range googleCategories {
		places, err := p.textSearch(ctx, fmt.Sprintf("%s %s, Vietnam", phrase, destinationName), typ)
		if err != nil {
			continue
		}
		all = append(all, places...)
	}
	return all, nil
}

type googlePlacesResponse struct {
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

func (p *googleProvider) textSearch(ctx context.Context, query, typ string) ([]PlaceData, error) {
	endpoint := "https://maps.googleapis.com/maps/api/place/textsearch/json?query=" +
		url.QueryEscape(query) + "&region=vn&key=" + p.key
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
		return nil, fmt.Errorf("places API returned %d", resp.StatusCode)
	}
	var data googlePlacesResponse
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil {
		return nil, err
	}
	if data.Status != "OK" && data.Status != "ZERO_RESULTS" {
		return nil, fmt.Errorf("places API status: %s", data.Status)
	}
	var out []PlaceData
	for i, r := range data.Results {
		if i >= 8 {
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
