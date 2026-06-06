import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { IDeviceRepository } from '../../../domain/repositories/device.repository.interface';

@Injectable()
export class DevicePrismaRepository implements IDeviceRepository {
  constructor(private prisma: PrismaService) {}

  async upsert(data: { userId: string; token: string; platform: string; deviceName?: string; appVersion?: string }) {
    return this.prisma.device.upsert({
      where: { token: data.token },
      update: { ...data, isActive: true, updatedAt: new Date() },
      create: data,
    }) as any;
  }

  async deactivate(userId: string, token: string) {
    await this.prisma.device.updateMany({ where: { token, userId }, data: { isActive: false } });
  }

  async findByUser(userId: string) {
    return this.prisma.device.findMany({
      where: { userId, isActive: true },
      select: { id: true, platform: true, deviceName: true, appVersion: true, createdAt: true },
    }) as any;
  }

  async getActiveTokens(userId: string): Promise<string[]> {
    const devices = await this.prisma.device.findMany({ where: { userId, isActive: true }, select: { token: true } });
    return devices.map((d) => d.token);
  }

  async deactivateAll(userId: string) {
    await this.prisma.device.updateMany({ where: { userId }, data: { isActive: false } });
  }
}
