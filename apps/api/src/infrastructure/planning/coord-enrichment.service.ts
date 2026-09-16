import { Injectable, Inject } from '@nestjs/common';
import { IDestinationRepository, DESTINATION_REPOSITORY } from '../../domain/repositories/destination.repository.interface';

const normalize = (s: string) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').trim();

/**
 * Attaches REAL coordinates (from crawled Place rows) to itinerary items by
 * name match — replacing hardcoded coordinate tables. Items with no DB match
 * simply keep no coordinates (never fabricated).
 */
@Injectable()
export class CoordEnrichmentService {
  constructor(@Inject(DESTINATION_REPOSITORY) private destRepo: IDestinationRepository) {}

  async enrich(days: any[]): Promise<any[]> {
    const names: string[] = [];
    for (const d of days || []) for (const it of d.items || []) if (it?.name) names.push(it.name);
    if (!names.length) return days;

    const places = await this.destRepo.findPlaceCoordsByNames(names);
    if (!places.length) return days;
    const byNorm = new Map(places.map((p) => [normalize(p.name), p]));

    return (days || []).map((d) => ({
      ...d,
      items: (d.items || []).map((it: any) => {
        if (it.lat != null && it.lng != null) return it;
        const n = normalize(it.name);
        let match: any = byNorm.get(n);
        if (!match) match = places.find((p) => { const pn = normalize(p.name); return pn.includes(n) || n.includes(pn); });
        return match ? { ...it, lat: match.lat, lng: match.lng } : it;
      }),
    }));
  }
}
