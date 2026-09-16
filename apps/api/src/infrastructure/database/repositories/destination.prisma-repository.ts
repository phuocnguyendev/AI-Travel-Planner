import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma.service";
import {
  IDestinationRepository,
  IDestinationQuery,
} from "../../../domain/repositories/destination.repository.interface";
import { Prisma } from "@prisma/client";

@Injectable()
export class DestinationPrismaRepository implements IDestinationRepository {
  constructor(private prisma: PrismaService) {}

  async findAll(query: IDestinationQuery) {
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 12;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (query.region) where.region = query.region;
    if (query.tag) where.tags = { has: query.tag };
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: "insensitive" } },
        { description: { contains: query.search, mode: "insensitive" } },
        { province: { contains: query.search, mode: "insensitive" } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.destination.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          slug: true,
          province: true,
          region: true,
          imageUrl: true,
          rating: true,
          reviewCount: true,
          tags: true,
        },
        orderBy: { rating: "desc" },
      }),
      this.prisma.destination.count({ where }),
    ]);

    return {
      data: data as any[],
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findBySlug(slug: string) {
    return this.prisma.destination.findUnique({
      where: { slug },
      include: { places: true },
    }) as any;
  }

  async findById(id: string) {
    return this.prisma.destination.findUnique({ where: { id } }) as any;
  }

  async create(data: any) {
    return this.prisma.destination.create({ data }) as any;
  }

  async getPlacesBySlug(slug: string) {
    const destination = await this.prisma.destination.findUnique({
      where: { slug },
    });
    if (!destination) return [];
    return this.prisma.place.findMany({
      where: { destinationId: destination.id },
      orderBy: [{ type: "asc" }, { rating: "desc" }],
    });
  }

  async semanticSearch(vectorStr: string, limit: number, region?: string) {
    const regionClause = region
      ? Prisma.sql`AND region = ${region}`
      : Prisma.sql``;
    const results = await this.prisma.$queryRaw<any[]>(Prisma.sql`
      SELECT
        id, name, slug, description, province, region,
        "imageUrl", rating, "reviewCount", tags,
        1 - (embedding <=> ${vectorStr}::vector) AS similarity
      FROM "Destination"
      WHERE embedding IS NOT NULL ${regionClause}
      ORDER BY embedding <=> ${vectorStr}::vector
      LIMIT ${limit}
    `);
    return results.map((r) => ({
      ...r,
      tags: r.tags || [],
      score: Number(r.similarity),
    }));
  }

  async findPlaceCoordsByNames(names: string[]) {
    if (!names.length) return [];
    return this.prisma.place.findMany({
      where: { OR: names.map((n) => ({ name: { contains: n, mode: 'insensitive' as any } })) },
      select: { name: true, lat: true, lng: true, type: true },
    }) as any;
  }

  async getDestinationCentroid(name: string) {
    const like = `%${name}%`;
    const rows = await this.prisma.$queryRaw<any[]>(Prisma.sql`
      SELECT AVG(p.lat) AS lat, AVG(p.lng) AS lng
      FROM "Place" p JOIN "Destination" d ON p."destinationId" = d.id
      WHERE d.name ILIKE ${like} OR d.province ILIKE ${like}
    `);
    const r = rows?.[0];
    return r?.lat != null ? { lat: Number(r.lat), lng: Number(r.lng) } : null;
  }

  async findAllForIndex() {
    return this.prisma.destination.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        province: true,
        region: true,
        imageUrl: true,
        rating: true,
        reviewCount: true,
        tags: true,
      },
    });
  }

  async findAllPlacesForIndex() {
    return this.prisma.place.findMany({
      include: { destination: { select: { slug: true } } },
    });
  }

  async getTrending(limit: number) {
    return this.prisma.destination.findMany({
      take: limit,
      select: {
        id: true,
        name: true,
        slug: true,
        province: true,
        region: true,
        imageUrl: true,
        rating: true,
        reviewCount: true,
        tags: true,
      },
      orderBy: [{ rating: "desc" }, { reviewCount: "desc" }],
    }) as any;
  }

}
