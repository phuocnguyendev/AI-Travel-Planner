package embeddings

import "testing"

func TestFloat32SliceToString(t *testing.T) {
	s := float32SliceToString([]float32{1, 2.5, 3})
	if s == "" || s[0] != '[' || s[len(s)-1] != ']' {
		t.Fatalf("unexpected vector literal: %q", s)
	}
}

func TestGenerateEmbeddingNoKeySkips(t *testing.T) {
	svc := New("", nil) // no API key
	_, err := svc.GenerateEmbedding(nil, "Đà Lạt")
	if err == nil {
		t.Fatalf("expected an error (skip) when no API key, got nil — must never fabricate vectors")
	}
}
