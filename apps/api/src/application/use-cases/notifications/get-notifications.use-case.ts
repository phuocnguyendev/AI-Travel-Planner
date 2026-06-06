import { Injectable, Inject } from '@nestjs/common';
import { INotificationRepository, NOTIFICATION_REPOSITORY } from '../../../domain/repositories/notification.repository.interface';

@Injectable()
export class GetNotificationsUseCase {
  constructor(@Inject(NOTIFICATION_REPOSITORY) private notifRepo: INotificationRepository) {}

  async execute(userId: string, page = 1, limit = 20) {
    return this.notifRepo.findByUser(userId, page, limit);
  }

  async getUnreadCount(userId: string) {
    const count = await this.notifRepo.getUnreadCount(userId);
    return { count };
  }

  async markAsRead(userId: string, id: string) {
    return this.notifRepo.markAsRead(userId, id);
  }

  async markAllAsRead(userId: string) {
    await this.notifRepo.markAllAsRead(userId);
    return { message: 'All notifications marked as read' };
  }
}
