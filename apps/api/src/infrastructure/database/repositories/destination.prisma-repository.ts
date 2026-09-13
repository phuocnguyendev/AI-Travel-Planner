import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { IDestinationRepository, IDestinationQuery } from '../../../domain/repositories/destination.repository.interface';
import { Prisma } from '@prisma/client';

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
        { name: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
        { province: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.destination.findMany({
        where,
        skip,
        take: limit,
        select: { id: true, name: true, slug: true, province: true, region: true, imageUrl: true, rating: true, reviewCount: true, tags: true },
        orderBy: { rating: 'desc' },
      }),
      this.prisma.destination.count({ where }),
    ]);

    return { data: data as any[], meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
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
    const destination = await this.prisma.destination.findUnique({ where: { slug } });
    if (!destination) return [];
    return this.prisma.place.findMany({
      where: { destinationId: destination.id },
      orderBy: [{ type: 'asc' }, { rating: 'desc' }],
    });
  }

  async semanticSearch(vectorStr: string, limit: number, region?: string) {
    const regionClause = region ? Prisma.sql`AND region = ${region}` : Prisma.sql``;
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
    return results.map((r) => ({ ...r, tags: r.tags || [], score: Number(r.similarity) }));
  }

  async findAllForIndex() {
    return this.prisma.destination.findMany({
      select: {
        id: true, name: true, slug: true, description: true, province: true,
        region: true, imageUrl: true, rating: true, reviewCount: true, tags: true,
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
        id: true, name: true, slug: true, province: true,
        region: true, imageUrl: true, rating: true, reviewCount: true, tags: true,
      },
      orderBy: [{ rating: 'desc' }, { reviewCount: 'desc' }],
    }) as any;
  }

  async seedVietnamDestinations() {
    const destinations = [
      { name: 'Da Lat', slug: 'da-lat', description: 'Thanh pho ngan hoa voi khi hau mat me quanh nam', province: 'Lam Dong', region: 'south', tags: ['mountain', 'flower', 'coffee', 'romantic'] },
      { name: 'Ha Giang', slug: 'ha-giang', description: 'Vung cao nguyen da hung vi, thien nhien hoang so', province: 'Ha Giang', region: 'north', tags: ['mountain', 'trekking', 'culture', 'adventure'] },
      { name: 'Da Nang', slug: 'da-nang', description: 'Thanh pho bien nang dong voi bai bien dep', province: 'Da Nang', region: 'central', tags: ['beach', 'city', 'seafood', 'nightlife'] },
      { name: 'Phu Quoc', slug: 'phu-quoc', description: 'Dao ngoc voi bien trong xanh va rung nhiet doi', province: 'Kien Giang', region: 'south', tags: ['island', 'beach', 'diving', 'luxury'] },
      { name: 'Hoi An', slug: 'hoi-an', description: 'Pho co di san the gioi voi den long ruc ro', province: 'Quang Nam', region: 'central', tags: ['heritage', 'culture', 'lantern', 'food'] },
      { name: 'Sa Pa', slug: 'sa-pa', description: 'Thi tran mu suong voi ruong bac thang tuyet dep', province: 'Lao Cai', region: 'north', tags: ['mountain', 'trekking', 'ethnic', 'rice-terrace'] },
      { name: 'Nha Trang', slug: 'nha-trang', description: 'Thanh pho bien voi lan nuoc trong xanh va dao dep', province: 'Khanh Hoa', region: 'central', tags: ['beach', 'island', 'diving', 'city'] },
      { name: 'Ha Long', slug: 'ha-long', description: 'Vinh nuoc tuyet dep voi hang nghin dao da voi', province: 'Quang Ninh', region: 'north', tags: ['cruise', 'cave', 'heritage', 'island'] },
    ];

    for (const dest of destinations) {
      await this.prisma.destination.upsert({
        where: { slug: dest.slug },
        update: {},
        create: dest,
      });
    }
    return { message: `Seeded ${destinations.length} destinations` };
  }

  async seedPlaces() {
    const destinations = await this.prisma.destination.findMany({ select: { id: true, slug: true } });
    const destMap = Object.fromEntries(destinations.map((d) => [d.slug, d.id]));

    const places = [
      // Da Lat
      { name: 'Ho Xuan Huong', description: 'Ho trung tam thanh pho Da Lat', type: 'attraction', address: 'Trung tam Da Lat', lat: 11.9419, lng: 108.4354, rating: 4.5, destinationId: destMap['da-lat'] },
      { name: 'Cho Da Lat', description: 'Cho truyen thong noi tieng', type: 'attraction', address: 'Nguyen Thi Minh Khai, Da Lat', lat: 11.9421, lng: 108.4379, rating: 4.2, destinationId: destMap['da-lat'] },
      { name: 'Vuon hoa Da Lat', description: 'Vuon hoa dep nhat Da Lat', type: 'attraction', address: 'Phu Dong, Da Lat', lat: 11.9574, lng: 108.4389, rating: 4.6, destinationId: destMap['da-lat'] },
      { name: 'Cung duong Trieu Duong', description: 'Nha hang view dep', type: 'restaurant', address: 'Trieu Viet Vuong, Da Lat', lat: 11.9432, lng: 108.4378, rating: 4.4, priceRange: '$$', destinationId: destMap['da-lat'] },
      // Hoi An
      { name: 'Pho co Hoi An', description: 'Di san the gioi UNESCO', type: 'attraction', address: 'Minh An, Hoi An', lat: 15.8800, lng: 108.3380, rating: 4.9, destinationId: destMap['hoi-an'] },
      { name: 'Chua Cau', description: 'Bieu tuong cua Hoi An', type: 'attraction', address: 'Nguyen Thi Minh Khai, Hoi An', lat: 15.8775, lng: 108.3267, rating: 4.7, destinationId: destMap['hoi-an'] },
      { name: 'Com Ga Ba Buoi', description: 'Com ga Hoi An noi tieng nhat', type: 'restaurant', address: '22 Phan Chau Trinh, Hoi An', lat: 15.8793, lng: 108.3351, rating: 4.6, priceRange: '$', destinationId: destMap['hoi-an'] },
      // Da Nang
      { name: 'Cau Rong', description: 'Bieu tuong cua Da Nang', type: 'attraction', address: 'Cau Rong, Da Nang', lat: 16.0612, lng: 108.2275, rating: 4.5, destinationId: destMap['da-nang'] },
      { name: 'Bai bien My Khe', description: 'Bai bien dep nhat Da Nang', type: 'attraction', address: 'My Khe, Da Nang', lat: 16.0497, lng: 108.2469, rating: 4.7, destinationId: destMap['da-nang'] },
      { name: 'Ba Na Hills', description: 'Khu du lich noi tieng voi cau Vang', type: 'attraction', address: 'Hoa Vang, Da Nang', lat: 15.9932, lng: 107.9941, rating: 4.6, destinationId: destMap['da-nang'] },
      // Phu Quoc
      { name: 'Bai Sao', description: 'Bai bien dep nhat Phu Quoc', type: 'attraction', address: 'An Thoi, Phu Quoc', lat: 10.0283, lng: 103.9942, rating: 4.8, destinationId: destMap['phu-quoc'] },
      { name: 'VinWonders Phu Quoc', description: 'Cong vien giai tri lon nhat', type: 'activity', address: 'Bai Dai, Phu Quoc', lat: 10.3306, lng: 103.8606, rating: 4.5, destinationId: destMap['phu-quoc'] },
      // Hotels (for hotel recommendation / compatibility scoring)
      { name: 'Khach san Trung tam Da Lat', description: 'Khach san gan Ho Xuan Huong va cho', type: 'hotel', address: 'Bui Thi Xuan, Da Lat', lat: 11.9412, lng: 108.4370, rating: 4.4, priceRange: '$$', destinationId: destMap['da-lat'] },
      { name: 'Resort ven ho Da Lat', description: 'Resort yen tinh ven ho', type: 'hotel', address: 'Ho Tuyen Lam, Da Lat', lat: 11.9010, lng: 108.4450, rating: 4.6, priceRange: '$$$', destinationId: destMap['da-lat'] },
      { name: 'Homestay Pho co Hoi An', description: 'Homestay trong pho co', type: 'hotel', address: 'Tran Phu, Hoi An', lat: 15.8785, lng: 108.3300, rating: 4.5, priceRange: '$$', destinationId: destMap['hoi-an'] },
      { name: 'Khach san bien My Khe', description: 'Khach san sat bai bien My Khe', type: 'hotel', address: 'Vo Nguyen Giap, Da Nang', lat: 16.0520, lng: 108.2450, rating: 4.5, priceRange: '$$', destinationId: destMap['da-nang'] },
      { name: 'Resort Bai Truong Phu Quoc', description: 'Resort ven bien Bai Truong', type: 'hotel', address: 'Duong To, Phu Quoc', lat: 10.1800, lng: 103.9700, rating: 4.6, priceRange: '$$$', destinationId: destMap['phu-quoc'] },
    ].filter((p) => p.destinationId);

    for (const place of places) {
      await this.prisma.place.upsert({
        where: { id: `seed-${place.name.toLowerCase().replace(/\s+/g, '-')}` },
        update: {},
        create: { ...place, id: `seed-${place.name.toLowerCase().replace(/\s+/g, '-')}` },
      });
    }
    return { message: `Seeded ${places.length} places` };
  }
}
