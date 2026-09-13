package weather

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"
)

// Service fetches forecasts from Open-Meteo (free, no API key).
type Service struct {
	client *http.Client
}

func New() *Service {
	return &Service{client: &http.Client{Timeout: 10 * time.Second}}
}

type Forecast struct {
	MaxRainProb int     // max precipitation probability (%) over the window
	MaxTempC    float64 // max temperature over the window
	RainyHours  []string
}

type openMeteoResp struct {
	Hourly struct {
		Time                    []string  `json:"time"`
		PrecipitationProbability []int    `json:"precipitation_probability"`
		Temperature2m           []float64 `json:"temperature_2m"`
	} `json:"hourly"`
}

// GetForecast returns the outlook for roughly the next `hours` hours.
func (s *Service) GetForecast(ctx context.Context, lat, lng float64, hours int) (*Forecast, error) {
	url := fmt.Sprintf(
		"https://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f&hourly=precipitation_probability,temperature_2m&forecast_days=1&timezone=auto",
		lat, lng,
	)
	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		return nil, err
	}
	resp, err := s.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("open-meteo returned %d", resp.StatusCode)
	}

	var data openMeteoResp
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil {
		return nil, err
	}

	f := &Forecast{}
	n := len(data.Hourly.PrecipitationProbability)
	if hours > n {
		hours = n
	}
	for i := 0; i < hours; i++ {
		p := data.Hourly.PrecipitationProbability[i]
		if p > f.MaxRainProb {
			f.MaxRainProb = p
		}
		if i < len(data.Hourly.Temperature2m) && data.Hourly.Temperature2m[i] > f.MaxTempC {
			f.MaxTempC = data.Hourly.Temperature2m[i]
		}
		if p >= 60 && i < len(data.Hourly.Time) {
			f.RainyHours = append(f.RainyHours, data.Hourly.Time[i])
		}
	}
	return f, nil
}
