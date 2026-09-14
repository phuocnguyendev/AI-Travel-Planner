import { Injectable, BadRequestException } from '@nestjs/common';
import { SchemaType } from '@google/generative-ai';
import { GeminiService } from '../../../infrastructure/external/gemini/gemini.service';
import { WeatherService } from '../../../infrastructure/external/weather/weather.service';
import { CurrencyService } from '../../../infrastructure/external/currency/currency.service';
import { TransportService } from '../../../infrastructure/external/transport/transport.service';
import { HotelService } from '../../../infrastructure/recommendation/hotel.service';
import { SearchDestinationsUseCase } from '../search/search-destinations.use-case';
import { OptimizeDestinationRouteUseCase } from '../routes/optimize-destination-route.use-case';
import { PlanBudgetUseCase } from '../itinerary/plan-budget.use-case';

/**
 * AI Travel Agent: a Gemini tool-calling loop that orchestrates the app's own
 * capabilities (search, weather, route optimization, budget, hotel) to produce
 * a full travel plan.
 */
@Injectable()
export class RunAgentUseCase {
  constructor(
    private gemini: GeminiService,
    private weather: WeatherService,
    private hotels: HotelService,
    private search: SearchDestinationsUseCase,
    private optimizeRoute: OptimizeDestinationRouteUseCase,
    private planBudget: PlanBudgetUseCase,
    private currency: CurrencyService,
    private transport: TransportService,
  ) {}

  private declarations() {
    return [
      {
        name: 'search_destinations',
        description: 'Tìm điểm đến du lịch Việt Nam theo từ khoá (trả về tên, slug, vùng, rating).',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            query: { type: SchemaType.STRING, description: 'Từ khoá, ví dụ "biển", "đà lạt"' },
            region: { type: SchemaType.STRING, description: 'north | central | south (tuỳ chọn)' },
          },
          required: ['query'],
        },
      },
      {
        name: 'get_weather',
        description: 'Lấy dự báo thời tiết (khả năng mưa) tại toạ độ.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            lat: { type: SchemaType.NUMBER },
            lng: { type: SchemaType.NUMBER },
          },
          required: ['lat', 'lng'],
        },
      },
      {
        name: 'optimize_route',
        description: 'Tối ưu thứ tự tham quan các địa điểm của một điểm đến (theo slug).',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            slug: { type: SchemaType.STRING },
            mode: { type: SchemaType.STRING, description: 'walking | car | transit' },
          },
          required: ['slug'],
        },
      },
      {
        name: 'plan_budget',
        description: 'Chia ngân sách chuyến đi thành các hạng mục.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            total: { type: SchemaType.NUMBER },
            days: { type: SchemaType.NUMBER },
          },
          required: ['total', 'days'],
        },
      },
      {
        name: 'recommend_hotel',
        description: 'Gợi ý khách sạn theo độ tương thích với lịch trình (gần các địa điểm) cho một điểm đến (slug).',
        parameters: {
          type: SchemaType.OBJECT,
          properties: { slug: { type: SchemaType.STRING } },
          required: ['slug'],
        },
      },
      {
        name: 'generate_itinerary',
        description: 'Tạo lịch trình chi tiết theo ngày cho một điểm đến.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            destination: { type: SchemaType.STRING },
            days: { type: SchemaType.NUMBER },
            budget: { type: SchemaType.NUMBER },
          },
          required: ['destination', 'days'],
        },
      },
      {
        name: 'search_transport',
        description: 'Ước tính phương án di chuyển (đi bộ/taxi/xe/bus/tàu/bay) giữa 2 toạ độ — giá ước tính, có link đặt vé.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            fromLat: { type: SchemaType.NUMBER },
            fromLng: { type: SchemaType.NUMBER },
            toLat: { type: SchemaType.NUMBER },
            toLng: { type: SchemaType.NUMBER },
          },
          required: ['fromLat', 'fromLng', 'toLat', 'toLng'],
        },
      },
      {
        name: 'currency_convert',
        description: 'Quy đổi tiền tệ (ví dụ USD sang VND).',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            amount: { type: SchemaType.NUMBER },
            from: { type: SchemaType.STRING, description: 'Mã tiền tệ nguồn, mặc định USD' },
            to: { type: SchemaType.STRING, description: 'Mã tiền tệ đích, mặc định VND' },
          },
          required: ['amount'],
        },
      },
    ];
  }

  private handlers() {
    return {
      search_destinations: async (a: any) => {
        const res = await this.search.execute({ query: a.query, region: a.region, limit: 5 });
        return { results: (res.hits || []).map((h: any) => ({ name: h.name, slug: h.slug, region: h.region, rating: h.rating })) };
      },
      get_weather: async (a: any) => {
        const f = await this.weather.getForecast(Number(a.lat), Number(a.lng));
        return f ? { maxRainProb: f.maxRainProb, rainyHours: f.rainyHours } : { error: 'no data' };
      },
      optimize_route: async (a: any) => {
        const r = await this.optimizeRoute.execute(a.slug, a.mode || 'car');
        return { totalDistanceKm: r.totalDistanceKm, totalTravelMin: r.totalTravelMin, order: r.stops.map((s: any) => s.name) };
      },
      plan_budget: async (a: any) => this.planBudget.execute({ total: Number(a.total), days: Number(a.days) }),
      recommend_hotel: async (a: any) => this.hotels.recommend(a.slug),
      generate_itinerary: async (a: any) =>
        this.gemini.generateItinerary({ destination: a.destination, days: Number(a.days), budget: a.budget }),
      currency_convert: async (a: any) => this.currency.convert(Number(a.amount), a.from || 'USD', a.to || 'VND'),
      search_transport: async (a: any) => ({
        options: this.transport.options(
          { lat: Number(a.fromLat), lng: Number(a.fromLng) },
          { lat: Number(a.toLat), lng: Number(a.toLng) },
        ),
      }),
    } as Record<string, (args: any) => Promise<any>>;
  }

  async execute(goal: string) {
    if (!goal?.trim()) throw new BadRequestException('goal is required');
    return this.gemini.runAgent(goal, this.declarations(), this.handlers(), 6);
  }
}
