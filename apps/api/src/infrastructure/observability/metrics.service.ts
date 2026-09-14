import { Injectable } from '@nestjs/common';
import { Registry, collectDefaultMetrics, Histogram, Counter } from 'prom-client';

/**
 * Owns the Prometheus registry and app-level metrics. Default Node/process
 * metrics are collected automatically; HTTP metrics are recorded by
 * MetricsInterceptor.
 */
@Injectable()
export class MetricsService {
  readonly registry = new Registry();
  readonly httpDuration: Histogram<string>;
  readonly httpTotal: Counter<string>;
  // AI cost / usage metrics (R4)
  readonly aiRequests: Counter<string>;
  readonly aiTokens: Counter<string>;
  readonly aiCostUsd: Counter<string>;
  readonly aiDuration: Histogram<string>;

  constructor() {
    this.registry.setDefaultLabels({ app: 'travel-api' });
    collectDefaultMetrics({ register: this.registry });

    this.aiRequests = new Counter({
      name: 'ai_requests_total',
      help: 'AI provider requests.',
      labelNames: ['feature', 'model', 'status'],
      registers: [this.registry],
    });
    this.aiTokens = new Counter({
      name: 'ai_tokens_total',
      help: 'AI tokens by kind (prompt|completion).',
      labelNames: ['feature', 'model', 'kind'],
      registers: [this.registry],
    });
    this.aiCostUsd = new Counter({
      name: 'ai_cost_usd_total',
      help: 'Estimated AI cost in USD.',
      labelNames: ['feature', 'model'],
      registers: [this.registry],
    });
    this.aiDuration = new Histogram({
      name: 'ai_request_duration_seconds',
      help: 'AI provider request duration.',
      labelNames: ['feature', 'model'],
      buckets: [0.5, 1, 2, 5, 10, 20, 40],
      registers: [this.registry],
    });

    this.httpDuration = new Histogram({
      name: 'http_request_duration_seconds',
      help: 'HTTP request duration in seconds.',
      labelNames: ['method', 'route', 'status'],
      buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5],
      registers: [this.registry],
    });

    this.httpTotal = new Counter({
      name: 'http_requests_total',
      help: 'Total HTTP requests.',
      labelNames: ['method', 'route', 'status'],
      registers: [this.registry],
    });
  }

  /** Record one AI provider call (tokens, estimated cost, latency). */
  recordAi(feature: string, model: string, promptTokens: number, completionTokens: number, seconds: number, status = 'ok') {
    this.aiRequests.labels(feature, model, status).inc();
    this.aiTokens.labels(feature, model, 'prompt').inc(promptTokens);
    this.aiTokens.labels(feature, model, 'completion').inc(completionTokens);
    // gemini-1.5-flash approx: $0.075 / 1M input, $0.30 / 1M output.
    const cost = (promptTokens * 0.075) / 1e6 + (completionTokens * 0.3) / 1e6;
    this.aiCostUsd.labels(feature, model).inc(cost);
    this.aiDuration.labels(feature, model).observe(seconds);
  }

  metrics() {
    return this.registry.metrics();
  }

  contentType() {
    return this.registry.contentType;
  }
}
