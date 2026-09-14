import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

/**
 * Travel preference profile + feedback events (F7). Influences the planner and
 * recommendations. Reliable event data only — no ML yet.
 */
@Injectable()
export class PreferenceService {
  constructor(private prisma: PrismaService) {}

  async get(userId: string) {
    return this.prisma.travelPreference.findUnique({ where: { userId } }) as any;
  }

  async upsert(userId: string, data: any) {
    const clean = {
      travelStyle: data.travelStyle ?? null,
      interests: data.interests ?? [],
      walkingTolerance: data.walkingTolerance ?? null,
      wakeTime: data.wakeTime ?? null,
      intensity: data.intensity ?? null,
      foodRestrictions: data.foodRestrictions ?? [],
      transportPreference: data.transportPreference ?? [],
      hotelPreference: data.hotelPreference ?? null,
      budgetStyle: data.budgetStyle ?? null,
    };
    return this.prisma.travelPreference.upsert({
      where: { userId },
      update: clean,
      create: { userId, ...clean },
    }) as any;
  }

  async addEvent(userId: string, ev: { type: string; placeId?: string; destinationId?: string }) {
    return this.prisma.preferenceEvent.create({
      data: { userId, type: ev.type, placeId: ev.placeId ?? null, destinationId: ev.destinationId ?? null },
    }) as any;
  }

  async listEvents(userId: string, limit = 50) {
    return this.prisma.preferenceEvent.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    }) as any;
  }

  /** Merge stored preferences into a partial ConstraintModel (planner influence). */
  async toConstraints(userId: string): Promise<any> {
    const p = await this.get(userId);
    if (!p) return {};
    const c: any = {};
    if (p.interests?.length) c.interests = p.interests;
    if (p.travelStyle) c.travelStyle = p.travelStyle;
    if (p.walkingTolerance) c.walking = { maxKmPerDay: p.walkingTolerance };
    if (p.wakeTime) c.schedule = { earliestStartTime: p.wakeTime };
    if (p.intensity) c.intensity = p.intensity;
    if (p.foodRestrictions?.length) c.dietaryRestrictions = p.foodRestrictions;
    if (p.transportPreference?.length) c.transportPreference = p.transportPreference;
    if (p.hotelPreference) c.hotelPreference = p.hotelPreference;
    return c;
  }
}
