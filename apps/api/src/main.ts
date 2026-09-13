// Must be first so auto-instrumentation can patch libraries before they load.
import './infrastructure/observability/tracing';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { NestExpressApplication } from '@nestjs/platform-express';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const compression = require('compression');
import helmet from 'helmet';
import * as path from 'path';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './presentation/filters/http-exception.filter';
import { ResponseInterceptor } from './presentation/interceptors/response.interceptor';
import { RedisIoAdapter } from './infrastructure/realtime/redis-io.adapter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn', 'log', 'debug'],
  });
  const logger = new Logger('Bootstrap');

  // Security
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  // Compression
  app.use(compression());

  // Global prefix
  app.setGlobalPrefix('api/v1');

  // Static files (uploads)
  app.useStaticAssets(path.join(process.cwd(), 'uploads'), { prefix: '/uploads' });

  // CORS — allow web + mobile
  app.enableCors({
    origin: [
      process.env.FRONTEND_URL || 'http://localhost:3000',
      'http://localhost:8081',   // React Native Metro bundler
      'http://localhost:19006',  // Expo web
      /^exp:\/\//,               // Expo deep links
    ],
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Platform', 'X-App-Version', 'X-Device-ID'],
    credentials: true,
  });

  // Global pipes
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Global filters & interceptors
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());

  // WebSocket adapter — use Redis pub/sub so real-time events fan out across
  // instances; falls back to in-memory when Redis is unreachable.
  const redisAdapter = new RedisIoAdapter(app);
  if (await redisAdapter.connectToRedis(process.env.REDIS_URL || 'redis://localhost:6379')) {
    app.useWebSocketAdapter(redisAdapter);
  }

  // Swagger
  const config = new DocumentBuilder()
    .setTitle('AI Travel Planner Vietnam API')
    .setDescription('REST API for AI Travel Planner — supports Web, React Native, and Swift iOS')
    .setVersion('1.0.0')
    .addBearerAuth()
    .addTag('Auth', 'Authentication endpoints')
    .addTag('Users', 'User profile management')
    .addTag('Destinations', 'Travel destinations')
    .addTag('Trips', 'Trip planning and management')
    .addTag('AI', 'AI-powered itinerary generation')
    .addTag('Recommendations', 'Personalized recommendations')
    .addTag('Devices', 'Mobile device registration for push notifications')
    .addTag('Notifications', 'In-app and push notifications')
    .addTag('Upload', 'File upload endpoints')
    .addServer('http://localhost:3001', 'Local development')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  const port = process.env.PORT || 3001;
  await app.listen(port);
  logger.log(`API running on http://localhost:${port}/api/v1`);
  logger.log(`Swagger docs: http://localhost:${port}/api/docs`);
}
bootstrap();
