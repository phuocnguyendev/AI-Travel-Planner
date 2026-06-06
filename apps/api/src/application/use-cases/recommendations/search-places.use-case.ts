import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { Prisma } from '@prisma/client';
import { GeminiService } from '../../../infrastructure/external/gemini/gemini.service';

@Injectable()
export class SearchPlacesUseCase {
  private readonly logger = new Logger(SearchPlacesUseCase.name);

  constructor(
    private prisma: PrismaService,
    private geminiService: GeminiService,
  ) {}

  async execute(query: string, limit = 10) {
    const embedding = await this.geminiService.getEmbedding(query);
    if (!embedding) {
      return this.prisma.place.findMany({
        where: { OR: [{ name: { contains: query, mode: 'insensitive' } }, { address: { contains: query, mode: 'insensitive' } }] },
        take: limit,
        include: { destination: { select: { name: true, slug: true } } },
      });
    }
    const vectorStr = `[${embedding.join(',')}]`;
    return this.prisma.$queryRaw<any[]>(Prisma.sql`
      SELECT p.id, p.name, p.type, p.address, p.lat, p.lng, p.rating, p."priceRange",
             d.name as "destinationName", d.slug as "destinationSlug",
             1 - (p.embedding <=> ${vectorStr}::vector) AS similarity
      FROM "Place" p
      JOIN "Destination" d ON p."destinationId" = d.id
      WHERE p.embedding IS NOT NULL
      ORDER BY p.embedding <=> ${vectorStr}::vector
      LIMIT ${limit}
    `);
  }
}
