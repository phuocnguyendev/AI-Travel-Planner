/**
 * OpenTelemetry tracing bootstrap. Imported first in main.ts so HTTP/express/
 * other libraries get auto-instrumented. Opt-in: only starts when an OTLP
 * endpoint is configured (or OTEL_ENABLED=true) to avoid noisy exporter errors
 * in local dev without a collector.
 */
import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { Resource } from '@opentelemetry/resources';

const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
const enabled = process.env.OTEL_ENABLED === 'true' || !!endpoint;

if (enabled) {
  const sdk = new NodeSDK({
    resource: new Resource({ 'service.name': process.env.OTEL_SERVICE_NAME || 'travel-api' }),
    traceExporter: new OTLPTraceExporter({
      url: `${endpoint || 'http://localhost:4318'}/v1/traces`,
    }),
    instrumentations: [
      getNodeAutoInstrumentations({
        '@opentelemetry/instrumentation-fs': { enabled: false },
      }),
    ],
  });

  try {
    sdk.start();
    // eslint-disable-next-line no-console
    console.log('[otel] Tracing started →', endpoint || 'http://localhost:4318');
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn('[otel] Failed to start tracing:', (e as Error).message);
  }

  process.on('SIGTERM', () => {
    sdk.shutdown().finally(() => process.exit(0));
  });
}
