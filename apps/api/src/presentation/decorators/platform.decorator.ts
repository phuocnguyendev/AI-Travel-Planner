import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const Platform = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();
    return request.headers['x-platform'] || 'web';
  },
);

export const AppVersion = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();
    return request.headers['x-app-version'] || '1.0.0';
  },
);
