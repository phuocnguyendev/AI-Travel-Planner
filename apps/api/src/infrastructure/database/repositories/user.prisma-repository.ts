import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { IUserRepository } from '../../../domain/repositories/user.repository.interface';
import { UserEntity } from '../../../domain/entities/user.entity';

@Injectable()
export class UserPrismaRepository implements IUserRepository {
  constructor(private prisma: PrismaService) {}

  async findById(id: string): Promise<UserEntity | null> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, name: true, avatar: true, createdAt: true, updatedAt: true },
    });
    if (!user) return null;
    return UserEntity.create(user);
  }

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } }) as any;
  }

  async findByIdFull(id: string): Promise<any> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async create(data: { email: string; password: string; name: string }): Promise<UserEntity> {
    const user = await this.prisma.user.create({
      data,
      select: { id: true, email: true, name: true, avatar: true, createdAt: true, updatedAt: true },
    });
    return UserEntity.create(user);
  }

  async update(id: string, data: any): Promise<UserEntity> {
    const user = await this.prisma.user.update({
      where: { id },
      data,
      select: { id: true, email: true, name: true, avatar: true, createdAt: true, updatedAt: true },
    });
    return UserEntity.create(user);
  }

  async getTrips(userId: string) {
    return this.prisma.trip.findMany({
      where: { userId },
      include: { itineraries: { orderBy: { day: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
  }
}
