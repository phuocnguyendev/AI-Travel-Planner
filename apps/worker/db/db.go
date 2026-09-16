package db

import (
	"context"
	"log"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type DB struct {
	Pool *pgxpool.Pool
}

func Connect(databaseURL string) (*DB, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		return nil, err
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, err
	}
	log.Println("[db] Connected to PostgreSQL")
	return &DB{Pool: pool}, nil
}

func (d *DB) Close() {
	d.Pool.Close()
}

type Destination struct {
	ID          string
	Name        string
	Slug        string
	Description string
	Province    string
	Region      string
	Tags        []string
}

type Place struct {
	ID            string
	Name          string
	Description   string
	Type          string
	Address       string
	Lat           float64
	Lng           float64
	Rating        float64
	DestinationID string
}

func (d *DB) GetDestinationsWithoutEmbeddings(ctx context.Context) ([]Destination, error) {
	rows, err := d.Pool.Query(ctx, `
		SELECT id, name, slug, description, province, region, tags
		FROM "Destination"
		WHERE embedding IS NULL
		LIMIT 50
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var destinations []Destination
	for rows.Next() {
		var dest Destination
		if err := rows.Scan(&dest.ID, &dest.Name, &dest.Slug, &dest.Description, &dest.Province, &dest.Region, &dest.Tags); err != nil {
			log.Printf("[db] skipping destination row: scan failed: %v", err)
			continue
		}
		destinations = append(destinations, dest)
	}
	return destinations, nil
}

func (d *DB) GetPlacesWithoutEmbeddings(ctx context.Context) ([]Place, error) {
	rows, err := d.Pool.Query(ctx, `
		SELECT id, name, description, type, address, lat, lng, rating, "destinationId"
		FROM "Place"
		WHERE embedding IS NULL
		LIMIT 100
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var places []Place
	for rows.Next() {
		var p Place
		if err := rows.Scan(&p.ID, &p.Name, &p.Description, &p.Type, &p.Address, &p.Lat, &p.Lng, &p.Rating, &p.DestinationID); err != nil {
			log.Printf("[db] skipping place row: scan failed: %v", err)
			continue
		}
		places = append(places, p)
	}
	return places, nil
}

type DestinationCoord struct {
	Slug string
	Name string
	Lat  float64
	Lng  float64
}

// GetDestinationCoords returns a representative coordinate per destination
// (average of its places' coordinates).
func (d *DB) GetDestinationCoords(ctx context.Context) ([]DestinationCoord, error) {
	rows, err := d.Pool.Query(ctx, `
		SELECT d.slug, d.name, AVG(p.lat) AS lat, AVG(p.lng) AS lng
		FROM "Destination" d
		JOIN "Place" p ON p."destinationId" = d.id
		GROUP BY d.slug, d.name
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var coords []DestinationCoord
	for rows.Next() {
		var c DestinationCoord
		if err := rows.Scan(&c.Slug, &c.Name, &c.Lat, &c.Lng); err != nil {
			log.Printf("[db] skipping destination coord: scan failed: %v", err)
			continue
		}
		coords = append(coords, c)
	}
	return coords, nil
}

func (d *DB) GetDestinationName(ctx context.Context, id string) (string, error) {
	var name string
	err := d.Pool.QueryRow(ctx, `SELECT name FROM "Destination" WHERE id = $1`, id).Scan(&name)
	return name, err
}

func (d *DB) UpsertPlace(ctx context.Context, p Place) error {
	_, err := d.Pool.Exec(ctx, `
		INSERT INTO "Place" (id, name, description, type, address, lat, lng, rating, "destinationId", "createdAt", "updatedAt")
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
		ON CONFLICT (id) DO UPDATE SET
			name = EXCLUDED.name,
			description = EXCLUDED.description,
			rating = EXCLUDED.rating,
			"updatedAt" = NOW()
	`, p.ID, p.Name, p.Description, p.Type, p.Address, p.Lat, p.Lng, p.Rating, p.DestinationID)
	return err
}

func (d *DB) UpdateDestinationRating(ctx context.Context, destID string, rating float64, reviewCount int) error {
	_, err := d.Pool.Exec(ctx, `
		UPDATE "Destination"
		SET rating = $1, "reviewCount" = $2, "updatedAt" = NOW()
		WHERE id = $3
	`, rating, reviewCount, destID)
	return err
}
