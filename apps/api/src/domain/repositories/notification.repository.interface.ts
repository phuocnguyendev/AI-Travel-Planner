import { NotificationEntity } from '../entities/notification.entity';

export const NOTIFICATION_REPOSITORY = 'NOTIFICATION_REPOSITORY';

export interface INotificationRepository {
  create(data: { userId: string; title: string; body: string; data?: any; type?: string }): Promise<NotificationEntity>;
  findByUser(userId: string, page: number, limit: number): Promise<{ data: NotificationEntity[]; meta: any }>;
  markAsRead(userId: string, id: string): Promise<void>;
  markAllAsRead(userId: string): Promise<void>;
  getUnreadCount(userId: string): Promise<number>;
}
