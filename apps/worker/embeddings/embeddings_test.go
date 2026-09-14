package embeddings

import "testing"

func TestMockEmbeddingDimensions(t *testing.T) {
	v := mockEmbedding("Đà Lạt thành phố ngàn hoa")
	if len(v) != 768 {
		t.Fatalf("expected 768 dims, got %d", len(v))
	}
	for i, f := range v {
		if f < 0 || f > 1 {
			t.Fatalf("value at %d out of [0,1]: %f", i, f)
		}
	}
}

func TestMockEmbeddingEmptyText(t *testing.T) {
	v := mockEmbedding("")
	if len(v) != 768 {
		t.Fatalf("expected 768 dims for empty text, got %d", len(v))
	}
	for _, f := range v {
		if f != 0 {
			t.Fatalf("empty text should produce zero vector")
		}
	}
}

func TestFloat32SliceToString(t *testing.T) {
	s := float32SliceToString([]float32{1, 2.5, 3})
	if s == "" || s[0] != '[' || s[len(s)-1] != ']' {
		t.Fatalf("unexpected vector literal: %q", s)
	}
}
