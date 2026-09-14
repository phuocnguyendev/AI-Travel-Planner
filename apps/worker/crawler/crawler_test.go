package crawler

import (
	"strings"
	"testing"
)

func TestSanitizeIDAsciiOnly(t *testing.T) {
	got := sanitizeID("Ho Xuan Huong")
	if strings.ContainsAny(got, " ") {
		t.Fatalf("sanitizeID should not contain spaces: %q", got)
	}
	if got == "" {
		t.Fatalf("sanitizeID returned empty")
	}
}

func TestSanitizeIDDeterministic(t *testing.T) {
	a := sanitizeID("Chợ Đà Lạt")
	b := sanitizeID("Chợ Đà Lạt")
	if a != b {
		t.Fatalf("sanitizeID not deterministic: %q vs %q", a, b)
	}
}

func TestCalculateAvgRating(t *testing.T) {
	places := []PlaceData{{Rating: 4.0}, {Rating: 5.0}}
	avg := calculateAvgRating(places)
	if avg != 4.5 {
		t.Fatalf("expected 4.5, got %f", avg)
	}
}
