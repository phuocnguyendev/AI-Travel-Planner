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
        cities: { orderBy: { order: 'asc' } },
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
    // AI-generated days may not carry a concrete date — derive it from the
    // trip's start date + (day - 1) so persistence never gets an Invalid Date.
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
    const start = trip ? new Date(trip.startDate) : new Date();
    const resolveDate = (it: any) => {
      if (it.date) {
        const d = new Date(it.date);
        if (!isNaN(d.getTime())) return d;
      }
      const d = new Date(start);
      d.setDate(d.getDate() + (Number(it.day) || 1) - 1);
      return d;
    };

    await this.prisma.itinerary.deleteMany({ where: { tripId } });
    await this.prisma.itinerary.createMany({
      data: itineraries.map((it) => ({
        tripId,
        day: it.day,
        date: resolveDate(it),
        items: it.items ?? it,
        aiGenerated: it.aiGenerated ?? true,
      })),
    });
    return this.prisma.trip.findUnique({
      where: { id: tripId },
      include: { itineraries: { orderBy: { day: 'asc' } } },
    }) as any;
  }

  // ---- Versioning ----------------------------------------------------------

  async createVersion(tripId: string, data: any[], label?: string) {
    const last = await this.prisma.itineraryVersion.findFirst({
      where: { tripId },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    const version = (last?.version ?? 0) + 1;
    return this.prisma.itineraryVersion.create({
      data: { tripId, version, label: label ?? null, data },
    }) as any;
  }

  async getVersions(tripId: string) {
    return this.prisma.itineraryVersion.findMany({
      where: { tripId },
      orderBy: { version: 'desc' },
      select: { id: true, version: true, label: true, createdAt: true },
    }) as any;
  }

  async getVersion(tripId: string, versionId: string) {
    return this.prisma.itineraryVersion.findFirst({ where: { id: versionId, tripId } }) as any;
  }

  // ---- Sharing -------------------------------------------------------------

  async setShareId(tripId: string, shareId: string) {
    return this.prisma.trip.update({ where: { id: tripId }, data: { shareId } }) as any;
  }

  async setCities(tripId: string, cities: any[]) {
    await this.prisma.tripCity.deleteMany({ where: { tripId } });
    if (cities.length) {
      await this.prisma.tripCity.createMany({
        data: cities.map((c, i) => ({
          tripId,
          name: c.name,
          slug: c.slug ?? null,
          order: c.order ?? i,
          nights: c.nights ?? null,
          arriveDate: c.arriveDate ? new Date(c.arriveDate) : null,
          departDate: c.departDate ? new Date(c.departDate) : null,
          lat: c.lat ?? null,
          lng: c.lng ?? null,
        })),
      });
    }
    return this.prisma.tripCity.findMany({ where: { tripId }, orderBy: { order: 'asc' } }) as any;
  }

  async createProposal(tripId: string, data: { reason?: string; createdBy?: string; diff: any; impact?: any }) {
    return this.prisma.itineraryProposal.create({
      data: {
        tripId,
        reason: data.reason ?? null,
        createdBy: data.createdBy ?? 'assistant',
        diff: data.diff,
        impact: data.impact ?? null,
      },
    }) as any;
  }

  async getProposals(tripId: string, status?: string) {
    return this.prisma.itineraryProposal.findMany({
      where: { tripId, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
    }) as any;
  }

  async getProposal(tripId: string, id: string) {
    return this.prisma.itineraryProposal.findFirst({ where: { id, tripId } }) as any;
  }

  async decideProposal(id: string, status: string) {
    return this.prisma.itineraryProposal.update({
      where: { id },
      data: { status, decidedAt: new Date() },
    }) as any;
  }

  async findByShareId(shareId: string) {
    return this.prisma.trip.findUnique({
      where: { shareId },
      include: {
        itineraries: { orderBy: { day: 'asc' } },
        user: { select: { name: true } },
      },
    }) as any;
  }
}
