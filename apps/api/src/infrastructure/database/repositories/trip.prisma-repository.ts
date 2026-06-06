import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { ITripRepository, ICreateTripData, IUpdateTripData } from '../../../domain/repositories/trip.repository.interface';

@Injectable()
export class TripPrismaRepository implements ITripRepository {
  constructor(private prisma: PrismaService) {}

  async create(data: ICreateTripData) {
    return this.prisma.trip.create({
      data,
      include: { itineraries: true },
    }) as any;
  }

  async findAllByUser(userId: string) {
    return this.prisma.trip.findMany({
      where: { userId },
      include: { itineraries: { orderBy: { day: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    }) as any;
  }

  async findById(id: string) {
    return this.prisma.trip.findUnique({
      where: { id },
      include: {
        itineraries: { orderBy: { day: 'asc' } },
        user: { select: { id: true, name: true, email: true } },
      },
    }) as any;
  }

  async update(id: string, data: IUpdateTripData) {
    return this.prisma.trip.update({
      where: { id },
      data,
      include: { itineraries: true },
    }) as any;
  }

  async delete(id: string) {
    await this.prisma.trip.delete({ where: { id } });
  }

  async saveItineraries(tripId: string, itineraries: any[]) {
    await this.prisma.itinerary.deleteMany({ where: { tripId } });
    await this.prisma.itinerary.createMany({
      data: itineraries.map((it) => ({
        tripId,
        day: it.day,
        date: new Date(it.date),
        items: it.items,
        aiGenerated: it.aiGenerated ?? false,
      })),
    });
    return this.prisma.trip.findUnique({
      where: { id: tripId },
      include: { itineraries: { orderBy: { day: 'asc' } } },
    }) as any;
  }
}
