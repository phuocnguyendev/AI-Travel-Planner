import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client } from '@elastic/elasticsearch';

export const DESTINATIONS_INDEX = 'destinations';
export const PLACES_INDEX = 'places';

export interface SearchDestinationsParams {
  query?: string;
  region?: string;
  tags?: string[];
  minRating?: number;
  from?: number;
  size?: number;
}

export interface NearbyPlacesParams {
  lat: number;
  lng: number;
  radiusKm?: number;
  query?: string;
  type?: string;
  size?: number;
}

/**
 * Wraps the official Elasticsearch client. Designed to degrade gracefully: if ES
 * is unreachable the service logs and disables itself so the rest of the API
 * still boots (callers fall back to Postgres search).
 */
@Injectable()
export class ElasticsearchService implements OnModuleInit {
  private readonly logger = new Logger(ElasticsearchService.name);
  private client: Client | null = null;
  private enabled = false;

  constructor(private config: ConfigService) {
    const node = this.config.get<string>('ELASTICSEARCH_NODE') || 'http://localhost:9200';
    const username = this.config.get<string>('ELASTICSEARCH_USERNAME');
    const password = this.config.get<string>('ELASTICSEARCH_PASSWORD');
    try {
      this.client = new Client({
        node,
        auth: username && password ? { username, password } : undefined,
        maxRetries: 2,
        requestTimeout: 5000,
      });
    } catch (e) {
      this.logger.warn(`Failed to init Elasticsearch client: ${(e as Error).message}`);
      this.client = null;
    }
  }

  async onModuleInit() {
    if (!this.client) return;
    try {
      await this.client.ping();
      this.enabled = true;
      this.logger.log('Connected to Elasticsearch');
      await this.ensureIndices();
    } catch {
      this.enabled = false;
      this.logger.warn('Elasticsearch not reachable — search endpoints will fall back to Postgres');
    }
  }

  isEnabled() {
    return this.enabled && this.client !== null;
  }

  /** Vietnamese-friendly analyzer: lowercases and folds diacritics ("Đà Lạt" ⇄ "da lat"). */
  private indexSettings() {
    return {
      analysis: {
        analyzer: {
          vi_folding: {
            type: 'custom',
            tokenizer: 'standard',
            filter: ['lowercase', 'asciifolding'],
          },
        },
      },
    } as any;
  }

  private destinationMapping() {
    return {
      properties: {
        id: { type: 'keyword' },
        name: {
          type: 'text',
          analyzer: 'vi_folding',
          fields: {
            kw: { type: 'keyword' },
            suggest: { type: 'search_as_you_type', analyzer: 'vi_folding' },
          },
        },
        slug: { type: 'keyword' },
        description: { type: 'text', analyzer: 'vi_folding' },
        province: { type: 'text', analyzer: 'vi_folding', fields: { kw: { type: 'keyword' } } },
        region: { type: 'keyword' },
        tags: { type: 'keyword' },
        rating: { type: 'float' },
        reviewCount: { type: 'integer' },
        imageUrl: { type: 'keyword', index: false },
      },
    } as any;
  }

  private placeMapping() {
    return {
      properties: {
        id: { type: 'keyword' },
        name: {
          type: 'text',
          analyzer: 'vi_folding',
          fields: { suggest: { type: 'search_as_you_type', analyzer: 'vi_folding' } },
        },
        description: { type: 'text', analyzer: 'vi_folding' },
        type: { type: 'keyword' },
        address: { type: 'text', analyzer: 'vi_folding' },
        rating: { type: 'float' },
        priceRange: { type: 'keyword' },
        location: { type: 'geo_point' },
        destinationId: { type: 'keyword' },
        destinationSlug: { type: 'keyword' },
      },
    } as any;
  }

  async ensureIndices() {
    if (!this.client) return;
    await this.createIfMissing(DESTINATIONS_INDEX, this.destinationMapping());
    await this.createIfMissing(PLACES_INDEX, this.placeMapping());
  }

  private async createIfMissing(index: string, mappings: any) {
    if (!this.client) return;
    const exists = await this.client.indices.exists({ index });
    if (!exists) {
      await this.client.indices.create({ index, settings: this.indexSettings(), mappings });
      this.logger.log(`Created index "${index}"`);
    }
  }

  // ---- Indexing --------------------------------------------------------------

  async indexDestination(dest: any) {
    if (!this.isEnabled()) return;
    await this.client!.index({
      index: DESTINATIONS_INDEX,
      id: dest.id,
      document: this.toDestinationDoc(dest),
      refresh: 'wait_for',
    });
  }

  async bulkIndexDestinations(destinations: any[]) {
    if (!this.isEnabled() || destinations.length === 0) return 0;
    const operations = destinations.flatMap((d) => [
      { index: { _index: DESTINATIONS_INDEX, _id: d.id } },
      this.toDestinationDoc(d),
    ]);
    const res = await this.client!.bulk({ operations, refresh: true });
    if (res.errors) this.logger.warn('Some destination bulk items failed to index');
    return destinations.length;
  }

  async bulkIndexPlaces(places: any[]) {
    if (!this.isEnabled() || places.length === 0) return 0;
    const operations = places.flatMap((p) => [
      { index: { _index: PLACES_INDEX, _id: p.id } },
      this.toPlaceDoc(p),
    ]);
    const res = await this.client!.bulk({ operations, refresh: true });
    if (res.errors) this.logger.warn('Some place bulk items failed to index');
    return places.length;
  }

  private toDestinationDoc(d: any) {
    return {
      id: d.id,
      name: d.name,
      slug: d.slug,
      description: d.description,
      province: d.province,
      region: d.region,
      tags: d.tags || [],
      rating: d.rating ?? 0,
      reviewCount: d.reviewCount ?? 0,
      imageUrl: d.imageUrl ?? null,
    };
  }

  private toPlaceDoc(p: any) {
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      type: p.type,
      address: p.address,
      rating: p.rating ?? 0,
      priceRange: p.priceRange ?? null,
      location: p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null,
      destinationId: p.destinationId,
      destinationSlug: p.destination?.slug ?? p.destinationSlug ?? null,
    };
  }

  // ---- Searching -------------------------------------------------------------

  async searchDestinations(params: SearchDestinationsParams) {
    if (!this.isEnabled()) return null;
    const { query, region, tags, minRating, from = 0, size = 12 } = params;

    const filter: any[] = [];
    if (region) filter.push({ term: { region } });
    if (tags && tags.length) filter.push({ terms: { tags } });
    if (minRating != null) filter.push({ range: { rating: { gte: minRating } } });

    const must: any[] = query
      ? [
          {
            multi_match: {
              query,
              fields: ['name^3', 'name.suggest^2', 'province^2', 'tags^2', 'description'],
              fuzziness: 'AUTO',
              operator: 'or',
            },
          },
        ]
      : [{ match_all: {} }];

    const res = await this.client!.search({
      index: DESTINATIONS_INDEX,
      from,
      size,
      query: { bool: { must, filter } },
      highlight: { fields: { name: {}, description: {} }, pre_tags: ['<mark>'], post_tags: ['</mark>'] },
      aggs: {
        regions: { terms: { field: 'region' } },
        tags: { terms: { field: 'tags', size: 20 } },
      },
    });

    return this.formatSearch(res);
  }

  async autocomplete(query: string, size = 6) {
    if (!this.isEnabled() || !query) return null;
    const res = await this.client!.search({
      index: DESTINATIONS_INDEX,
      size,
      query: {
        multi_match: {
          query,
          type: 'bool_prefix',
          fields: ['name.suggest', 'name.suggest._2gram', 'name.suggest._3gram'],
        },
      },
      _source: ['name', 'slug', 'region', 'province', 'imageUrl', 'rating'],
    });
    return (res.hits.hits as any[]).map((h) => ({ ...h._source, score: h._score }));
  }

  async searchNearbyPlaces(params: NearbyPlacesParams) {
    if (!this.isEnabled()) return null;
    const { lat, lng, radiusKm = 10, query, type, size = 20 } = params;

    const filter: any[] = [{ geo_distance: { distance: `${radiusKm}km`, location: { lat, lng } } }];
    if (type) filter.push({ term: { type } });
    const must: any[] = query
      ? [{ multi_match: { query, fields: ['name^3', 'name.suggest^2', 'description', 'address'], fuzziness: 'AUTO' } }]
      : [{ match_all: {} }];

    const res = await this.client!.search({
      index: PLACES_INDEX,
      size,
      query: { bool: { must, filter } },
      sort: [{ _geo_distance: { location: { lat, lng }, order: 'asc', unit: 'km' } } as any],
    });

    return (res.hits.hits as any[]).map((h) => ({
      ...h._source,
      score: h._score,
      distanceKm: Array.isArray(h.sort) ? Number(h.sort[0]) : null,
    }));
  }

  private formatSearch(res: any) {
    const hits = (res.hits.hits as any[]).map((h) => ({
      ...h._source,
      score: h._score,
      highlight: h.highlight,
    }));
    const total = typeof res.hits.total === 'object' ? res.hits.total.value : res.hits.total;
    const facets = {
      regions: (res.aggregations?.regions?.buckets || []).map((b: any) => ({ value: b.key, count: b.doc_count })),
      tags: (res.aggregations?.tags?.buckets || []).map((b: any) => ({ value: b.key, count: b.doc_count })),
    };
    return { hits, total, facets, tookMs: res.took };
  }
}
