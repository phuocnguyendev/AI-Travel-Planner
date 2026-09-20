package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/robfig/cron/v3"
	"github.com/phuocnguyendev/AI-Travel-Planner/worker/api"
	"github.com/phuocnguyendev/AI-Travel-Planner/worker/config"
	"github.com/phuocnguyendev/AI-Travel-Planner/worker/db"
	"github.com/phuocnguyendev/AI-Travel-Planner/worker/jobs"
	"github.com/phuocnguyendev/AI-Travel-Planner/worker/queue"
)

func main() {
	log.SetFlags(log.LstdFlags | log.Lshortfile)
	log.Println("AI Travel Planner Worker starting...")

	cfg := config.Load()

	// Connect to database
	database, err := db.Connect(cfg.DatabaseURL)
	if err != nil {
		log.Printf("[main] DB connection failed: %v — running without DB", err)
		database = nil
	}

	// Connect to RabbitMQ
	publisher, err := queue.NewPublisher(cfg.RabbitMQURL)
	if err != nil {
		log.Printf("[main] RabbitMQ publisher failed: %v — running without queue", err)
		publisher = nil
	}

	// Context for graceful shutdown
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	var runner *jobs.Runner
	var consumer *queue.Consumer
	if database != nil && publisher != nil {
		runner = jobs.New(database, publisher, cfg.GoogleAPIKey, cfg.PlacesProvider, cfg.GeoapifyKey)

		// Start queue consumer
		consumer, err = queue.NewConsumer(cfg.RabbitMQURL)
		if err != nil {
			log.Printf("[main] Consumer failed: %v", err)
			consumer = nil
		} else {
			runner.RegisterQueueHandlers(consumer)
			consumer.Start(ctx, queue.QueueCrawl, queue.QueueEmbed)
		}
	}

	// Set up cron jobs
	c := cron.New(cron.WithSeconds())

	if runner != nil {
		// Daily crawl at midnight
		c.AddFunc("0 0 0 * * *", func() {
			runner.DailyCrawl(ctx)
		})

		// Embedding generation every 6 hours
		c.AddFunc("0 0 */6 * * *", func() {
			runner.EmbeddingJob(ctx)
		})

		// Weather check every 3 hours → publishes rain alerts
		c.AddFunc("0 0 */3 * * *", func() {
			runner.WeatherCheck(ctx)
		})

	}

	// Health check log every minute
	c.AddFunc("0 * * * * *", func() {
		log.Println("[health] Worker is alive")
	})

	c.Start()
	log.Printf("Worker started with %d cron jobs", len(c.Entries()))

	if runner != nil {
		go func() {
			time.Sleep(10 * time.Second)
			log.Println("[main] Running startup embedding pass...")
			runner.EmbeddingJob(ctx)
			runner.WeatherCheck(ctx)
		}()
	}

	// Health API server
	healthServer := api.NewServer(cfg.Port)
	if database != nil {
		healthServer.AddCheck("database", func() error {
			return database.Pool.Ping(ctx)
		})
	}
	if publisher != nil {
		healthServer.AddCheck("rabbitmq", func() error {
			return publisher.Ping()
		})
	}
	go healthServer.Start()
	log.Printf("Health API on http://localhost:%s/health", cfg.Port)

	// Graceful shutdown
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	log.Println("Shutting down worker...")
	cancel()
	cronCtx := c.Stop()
	<-cronCtx.Done()
	if consumer != nil {
		consumer.Wait() // let any in-flight handler/re-queue finish first
		consumer.Close()
	}
	if database != nil {
		database.Close()
	}
	if publisher != nil {
		publisher.Close()
	}
	log.Println("Worker stopped cleanly")
}
