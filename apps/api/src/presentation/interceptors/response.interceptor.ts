import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
  meta: Record<string, any>;
}

@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<ApiResponse<T>> {
    return next.handle().pipe(
      map((data) => {
        const meta: Record<string, any> = {
          timestamp: new Date().toISOString(),
          version: '1.0.0',
        };

        // If data already has pagination meta, hoist it
        if (data && typeof data === 'object' && 'meta' in data && 'data' in data) {
          return {
            success: true,
            data: data.data,
            message: data.message || 'OK',
            meta: { ...meta, ...data.meta },
          };
        }

        return {
          success: true,
          data,
          message: 'OK',
          meta,
        };
      }),
    );
  }
}
