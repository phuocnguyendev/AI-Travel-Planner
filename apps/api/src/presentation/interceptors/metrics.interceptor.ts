import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { MetricsService } from '../../infrastructure/observability/metrics.service';

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private metrics: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') return next.handle();

    const http = context.switchToHttp();
    const req = http.getRequest();
    const method: string = req.method;
    const start = process.hrtime.bigint();

    return next.handle().pipe(
      finalize(() => {
        const res = http.getResponse();
        // Use the route pattern (e.g. /trips/:id) to keep label cardinality low.
        const route: string = req.route?.path || req.originalUrl?.split('?')[0] || 'unknown';
        if (route.endsWith('/metrics')) return;
        const status = String(res?.statusCode ?? 0);
        const seconds = Number(process.hrtime.bigint() - start) / 1e9;
        this.metrics.httpDuration.labels(method, route, status).observe(seconds);
        this.metrics.httpTotal.labels(method, route, status).inc();
      }),
    );
  }
}
