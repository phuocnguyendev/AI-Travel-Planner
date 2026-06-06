import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { INotificationRepository } from '../../../domain/repositories/notification.repository.interface';

@Injectable()
export class NotificationPrismaRepository implements INotificationRepository {
  constructor(private prisma: PrismaService) {}

  async create(data: { userId: string; title: string; body: string; data?: any; type?: string }) {
    return this.prisma.notification.create({ data }) as any;
  }

  async findByUser(userId: string, page: number, limit: number) {
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, skip, take: limit }),
      this.prisma.notification.count({ where: { userId } }),
    ]);
    return { data: data as any[], meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async markAsRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({ where: { id, userId }, data: { isRead: true } });
  }

  async markAllAsRead(userId: string) {
    await this.prisma.notification.updateMany({ where: { userId, isRead: false }, data: { isRead: true } });
  }

  async getUnreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, isRead: false } });
  }
}
