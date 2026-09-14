import { Injectable, Inject } from '@nestjs/common';
import { IDestinationRepository, DESTINATION_REPOSITORY } from '../../domain/repositories/destination.repository.interface';
import { RedisService } from '../cache/redis.service';

interface Coord { lat: number; lng: number }

/**
 * Recommends hotels by an itinerary-compatibility score: how close a hotel is to
 * the destination's points of interest (and its rating). Explains the choice
 * ("close to N places, saves ~M min/day"). Uses real Place coordinates.
 */
@Injectable()
export class HotelService {
  constructor(
    @Inject(DESTINATION_REPOSITORY) private destRepo: IDestinationRepository,
    private redis: RedisService,
  ) {}

  private haversineKm(a: Coord, b: Coord): number {
    const R = 6371;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  async recommend(slug: string, limit = 3) {
    return this.redis.getOrSet(`hotels:${slug}:${limit}`, 600, () => this.compute(slug, limit));
  }

  private async compute(slug: string, limit: number) {
    const places = await this.destRepo.getPlacesBySlug(slug);
    const hotels = places.filter((p: any) => p.type === 'hotel' && p.lat && p.lng);
    const pois = places.filter((p: any) => p.type !== 'hotel' && p.lat && p.lng);

    if (hotels.length === 0) return { slug, pois: pois.length, hotels: [], source: 'internal', status: 'estimated' as const, fetchedAt: new Date().toISOString() };

    const NEAR_KM = 3; // "close" threshold
    const CAR_KMH = 30;

    const scored = hotels.map((h: any) => {
      const dists = pois.map((p: any) => this.haversineKm(h, p));
      const avg = dists.length ? dists.reduce((s, d) => s + d, 0) / dists.length : 0;
      const nearCount = dists.filter((d) => d <= NEAR_KM).length;
      // Score: rating (0..5 → 0..50) minus average-distance penalty, plus near bonus.
      const score = Math.max(0, Math.round((h.rating || 0) * 10 - avg * 4 + nearCount * 3));
      // Rough saved travel time vs a hotel ~2x farther, per round trip per day.
      const savedMinPerDay = Math.round((avg / CAR_KMH) * 60);
      return {
        id: h.id,
        name: h.name,
        address: h.address,
        rating: h.rating,
        priceRange: h.priceRange,
        lat: h.lat,
        lng: h.lng,
        compatibilityScore: score,
        avgDistanceKm: Math.round(avg * 100) / 100,
        nearCount,
        explanation: `Gần ${nearCount}/${pois.length} địa điểm trong lịch trình (trung bình ${(Math.round(avg * 10) / 10)} km), ước tính tiết kiệm ~${savedMinPerDay} phút di chuyển mỗi lượt.`,
        // F6: recommendation, NOT verified live availability. Booking deep-link to verify.
        available: 'unknown' as const,
        bookingUrl: `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(h.name)}`,
      };
    });

    scored.sort((a, b) => b.compatibilityScore - a.compatibilityScore);
    // Recommendations from stored data, not live availability — label as estimated.
    return {
      slug,
      pois: pois.length,
      hotels: scored.slice(0, limit),
      source: 'internal',
      status: 'estimated' as const,
      fetchedAt: new Date().toISOString(),
    };
  }
}
