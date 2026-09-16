import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { MulterModule } from '@nestjs/platform-express';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';

// Infrastructure — Database
import { PrismaService } from './infrastructure/database/prisma.service';
import { UserPrismaRepository } from './infrastructure/database/repositories/user.prisma-repository';
import { TripPrismaRepository } from './infrastructure/database/repositories/trip.prisma-repository';
import { DevicePrismaRepository } from './infrastructure/database/repositories/device.prisma-repository';
import { NotificationPrismaRepository } from './infrastructure/database/repositories/notification.prisma-repository';
import { DestinationPrismaRepository } from './infrastructure/database/repositories/destination.prisma-repository';

// Infrastructure — External
import { FcmService } from './infrastructure/external/push/fcm.service';
import { GeminiService } from './infrastructure/external/gemini/gemini.service';
import { LocalUploadService } from './infrastructure/external/upload/local-upload.service';
import { ElasticsearchService } from './infrastructure/external/search/elasticsearch.service';
import { RabbitMQService } from './infrastructure/external/messaging/rabbitmq.service';
import { NotificationConsumer } from './infrastructure/external/messaging/notification.consumer';
import { PaymentClient } from './infrastructure/external/payment/payment.client';
import { PaymentEventConsumer } from './infrastructure/external/payment/payment-event.consumer';
import { PaymentsController } from './presentation/controllers/payments.controller';
import { RealtimeGateway } from './infrastructure/realtime/realtime.gateway';
import { MetricsService } from './infrastructure/observability/metrics.service';
import { MetricsInterceptor } from './presentation/interceptors/metrics.interceptor';
import { RedisService } from './infrastructure/cache/redis.service';
import { AiRateLimitGuard } from './presentation/guards/ai-rate-limit.guard';
import { AiAvailableGuard } from './presentation/guards/ai-available.guard';
import { IdempotencyInterceptor } from './presentation/interceptors/idempotency.interceptor';

// Infrastructure — Auth
import { JwtStrategy } from './infrastructure/auth/jwt.strategy';
import { JwtRefreshStrategy } from './infrastructure/auth/jwt-refresh.strategy';

// Domain tokens
import { USER_REPOSITORY } from './domain/repositories/user.repository.interface';
import { TRIP_REPOSITORY } from './domain/repositories/trip.repository.interface';
import { DEVICE_REPOSITORY } from './domain/repositories/device.repository.interface';
import { NOTIFICATION_REPOSITORY } from './domain/repositories/notification.repository.interface';
import { DESTINATION_REPOSITORY } from './domain/repositories/destination.repository.interface';
import { PUSH_SERVICE } from './application/use-cases/notifications/send-notification.use-case';

// Use Cases — Auth
import { RegisterUseCase } from './application/use-cases/auth/register.use-case';
import { LoginUseCase } from './application/use-cases/auth/login.use-case';
import { LogoutUseCase } from './application/use-cases/auth/logout.use-case';
import { RefreshTokenUseCase } from './application/use-cases/auth/refresh-token.use-case';

// Use Cases — Users
import { GetUserProfileUseCase } from './application/use-cases/users/get-user-profile.use-case';
import { UpdateUserProfileUseCase } from './application/use-cases/users/update-user-profile.use-case';
import { GetUserTripsUseCase } from './application/use-cases/users/get-user-trips.use-case';

// Use Cases — Trips
import { CreateTripUseCase } from './application/use-cases/trips/create-trip.use-case';
import { GetTripsUseCase } from './application/use-cases/trips/get-trips.use-case';
import { GetTripUseCase } from './application/use-cases/trips/get-trip.use-case';
import { UpdateTripUseCase } from './application/use-cases/trips/update-trip.use-case';
import { DeleteTripUseCase } from './application/use-cases/trips/delete-trip.use-case';
import { SaveItineraryUseCase } from './application/use-cases/trips/save-itinerary.use-case';
import { ItineraryVersionsUseCase } from './application/use-cases/trips/itinerary-versions.use-case';
import { ShareTripUseCase, GetSharedTripUseCase } from './application/use-cases/trips/share-trip.use-case';
import { SetTripCitiesUseCase } from './application/use-cases/trips/set-cities.use-case';
import { ProposalsUseCase } from './application/use-cases/trips/proposals.use-case';

// Use Cases — Destinations
import { GetDestinationsUseCase } from './application/use-cases/destinations/get-destinations.use-case';
import { GetDestinationUseCase } from './application/use-cases/destinations/get-destination.use-case';
import { GetDestinationPlacesUseCase } from './application/use-cases/destinations/get-destination-places.use-case';

// Use Cases — AI
import { GenerateItineraryUseCase } from './application/use-cases/ai/generate-itinerary.use-case';
import { ChatUseCase } from './application/use-cases/ai/chat.use-case';

// Use Cases — Itinerary & Budget (Phase 5)
import { RegenerateDayUseCase } from './application/use-cases/itinerary/regenerate-day.use-case';
import { AdjustItineraryUseCase } from './application/use-cases/itinerary/adjust-itinerary.use-case';
import { PlanBudgetUseCase } from './application/use-cases/itinerary/plan-budget.use-case';
import { CheckBudgetUseCase } from './application/use-cases/itinerary/check-budget.use-case';

// Use Cases — Routes (Phase 6)
import { OptimizeRouteUseCase } from './application/use-cases/routes/optimize-route.use-case';
import { OptimizeDestinationRouteUseCase } from './application/use-cases/routes/optimize-destination-route.use-case';
import { RouteOptimizerService } from './infrastructure/routing/route-optimizer.service';

// Assistant & Weather (Phase 7)
import { TripAssistantUseCase } from './application/use-cases/assistant/trip-assistant.use-case';
import { WeatherAdjustUseCase } from './application/use-cases/assistant/weather-adjust.use-case';
import { WeatherService } from './infrastructure/external/weather/weather.service';

// AI Travel Agent (Phase 8)
import { RunAgentUseCase } from './application/use-cases/agent/run-agent.use-case';
import { HotelService } from './infrastructure/recommendation/hotel.service';
import { CurrencyService } from './infrastructure/external/currency/currency.service';
import { TransportService } from './infrastructure/external/transport/transport.service';
import { TransportController } from './presentation/controllers/transport.controller';

// Planning core (Constraint + Validation) — P0
import { ExtractConstraintsUseCase } from './application/use-cases/planning/extract-constraints.use-case';
import { ValidateItineraryUseCase } from './application/use-cases/planning/validate-itinerary.use-case';
import { PlanTripUseCase } from './application/use-cases/planning/plan-trip.use-case';
import { ScoreItineraryUseCase } from './application/use-cases/planning/score-itinerary.use-case';
import { ItineraryValidationService } from './infrastructure/planning/itinerary-validation.service';
import { RepairService } from './infrastructure/planning/repair.service';
import { ScoringService } from './infrastructure/planning/scoring.service';
import { CoordEnrichmentService } from './infrastructure/planning/coord-enrichment.service';
import { PreferenceService } from './infrastructure/preference/preference.service';
import { PreferencesController } from './presentation/controllers/preferences.controller';

// Use Cases — Recommendations
import { SemanticSearchUseCase } from './application/use-cases/recommendations/semantic-search.use-case';
import { GetTrendingUseCase } from './application/use-cases/recommendations/get-trending.use-case';
import { GetPersonalizedUseCase } from './application/use-cases/recommendations/get-personalized.use-case';
import { SuggestTripUseCase } from './application/use-cases/recommendations/suggest-trip.use-case';
import { GetSimilarUseCase } from './application/use-cases/recommendations/get-similar.use-case';
import { SearchPlacesUseCase } from './application/use-cases/recommendations/search-places.use-case';

// Use Cases — Search (Elasticsearch)
import { SearchDestinationsUseCase } from './application/use-cases/search/search-destinations.use-case';
import { AutocompleteUseCase } from './application/use-cases/search/autocomplete.use-case';
import { NearbyPlacesUseCase } from './application/use-cases/search/nearby-places.use-case';
import { ReindexUseCase } from './application/use-cases/search/reindex.use-case';

// Use Cases — Devices
import { RegisterDeviceUseCase } from './application/use-cases/devices/register-device.use-case';
import { UnregisterDeviceUseCase } from './application/use-cases/devices/unregister-device.use-case';
import { GetDevicesUseCase } from './application/use-cases/devices/get-devices.use-case';

// Use Cases — Notifications
import { SendNotificationUseCase } from './application/use-cases/notifications/send-notification.use-case';
import { GetNotificationsUseCase } from './application/use-cases/notifications/get-notifications.use-case';
import { MarkAsReadUseCase } from './application/use-cases/notifications/mark-as-read.use-case';
import { MarkAllAsReadUseCase } from './application/use-cases/notifications/mark-all-as-read.use-case';
import { GetUnreadCountUseCase } from './application/use-cases/notifications/get-unread-count.use-case';

// Presentation — Controllers
import { AuthController } from './presentation/controllers/auth.controller';
import { UsersController } from './presentation/controllers/users.controller';
import { DestinationsController } from './presentation/controllers/destinations.controller';
import { TripsController } from './presentation/controllers/trips.controller';
import { AiController } from './presentation/controllers/ai.controller';
import { RecommendationsController } from './presentation/controllers/recommendations.controller';
import { DevicesController } from './presentation/controllers/devices.controller';
import { NotificationsController } from './presentation/controllers/notifications.controller';
import { UploadController } from './presentation/controllers/upload.controller';
import { SearchController } from './presentation/controllers/search.controller';
import { MetricsController } from './presentation/controllers/metrics.controller';
import { RoutesController } from './presentation/controllers/routes.controller';
import { SharedController } from './presentation/controllers/shared.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([
      { name: 'short', ttl: 1000, limit: 10 },
      { name: 'long', ttl: 60000, limit: 200 },
    ]),
    PassportModule,
    JwtModule.register({}),
    MulterModule.register({ dest: './uploads' }),
  ],
  controllers: [
    AuthController,
    UsersController,
    DestinationsController,
    TripsController,
    AiController,
    RecommendationsController,
    DevicesController,
    NotificationsController,
    UploadController,
    SearchController,
    MetricsController,
    RoutesController,
    SharedController,
    PreferencesController,
    TransportController,
    PaymentsController,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
    MetricsService,
    RedisService,
    AiRateLimitGuard,
    AiAvailableGuard,

    // Infrastructure — Database
    PrismaService,

    // Repository bindings (interface token → implementation)
    { provide: USER_REPOSITORY, useClass: UserPrismaRepository },
    { provide: TRIP_REPOSITORY, useClass: TripPrismaRepository },
    { provide: DEVICE_REPOSITORY, useClass: DevicePrismaRepository },
    { provide: NOTIFICATION_REPOSITORY, useClass: NotificationPrismaRepository },
    { provide: DESTINATION_REPOSITORY, useClass: DestinationPrismaRepository },
    { provide: PUSH_SERVICE, useClass: FcmService },

    // Concrete repository classes (needed when injected directly alongside interface token)
    UserPrismaRepository,
    TripPrismaRepository,
    DevicePrismaRepository,
    NotificationPrismaRepository,
    DestinationPrismaRepository,

    // Infrastructure — External services
    FcmService,
    GeminiService,
    LocalUploadService,
    ElasticsearchService,
    RabbitMQService,
    NotificationConsumer,

    // Payment Service (Go) integration
    PaymentClient,
    PaymentEventConsumer,

    // Real-time (WebSocket)
    RealtimeGateway,

    // Infrastructure — Auth strategies
    JwtStrategy,
    JwtRefreshStrategy,

    // Use Cases — Auth
    RegisterUseCase,
    LoginUseCase,
    LogoutUseCase,
    RefreshTokenUseCase,

    // Use Cases — Users
    GetUserProfileUseCase,
    UpdateUserProfileUseCase,
    GetUserTripsUseCase,

    // Use Cases — Trips
    CreateTripUseCase,
    GetTripsUseCase,
    GetTripUseCase,
    UpdateTripUseCase,
    DeleteTripUseCase,
    SaveItineraryUseCase,
    ItineraryVersionsUseCase,
    ShareTripUseCase,
    GetSharedTripUseCase,
    SetTripCitiesUseCase,
    ProposalsUseCase,

    // Use Cases — Destinations
    GetDestinationsUseCase,
    GetDestinationUseCase,
    GetDestinationPlacesUseCase,

    // Use Cases — AI
    GenerateItineraryUseCase,
    ChatUseCase,
    RegenerateDayUseCase,
    AdjustItineraryUseCase,
    PlanBudgetUseCase,
    CheckBudgetUseCase,
    RouteOptimizerService,
    OptimizeRouteUseCase,
    OptimizeDestinationRouteUseCase,
    WeatherService,
    TripAssistantUseCase,
    WeatherAdjustUseCase,
    HotelService,
    CurrencyService,
    TransportService,
    RunAgentUseCase,
    ItineraryValidationService,
    RepairService,
    ScoringService,
    CoordEnrichmentService,
    PreferenceService,
    ExtractConstraintsUseCase,
    ValidateItineraryUseCase,
    PlanTripUseCase,
    ScoreItineraryUseCase,

    // Use Cases — Recommendations
    SemanticSearchUseCase,
    GetTrendingUseCase,
    GetPersonalizedUseCase,
    SuggestTripUseCase,
    GetSimilarUseCase,
    SearchPlacesUseCase,

    // Use Cases — Search (Elasticsearch)
    SearchDestinationsUseCase,
    AutocompleteUseCase,
    NearbyPlacesUseCase,
    ReindexUseCase,

    // Use Cases — Devices
    RegisterDeviceUseCase,
    UnregisterDeviceUseCase,
    GetDevicesUseCase,

    // Use Cases — Notifications
    SendNotificationUseCase,
    GetNotificationsUseCase,
    MarkAsReadUseCase,
    MarkAllAsReadUseCase,
    GetUnreadCountUseCase,
  ],
})
export class AppModule {}
