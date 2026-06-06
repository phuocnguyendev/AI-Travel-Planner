import { Injectable, Inject } from '@nestjs/common';
import { INotificationRepository, NOTIFICATION_REPOSITORY } from '../../../domain/repositories/notification.repository.interface';

@Injectable()
export class MarkAllAsReadUseCase {
  constructor(@Inject(NOTIFICATION_REPOSITORY) private notifRepo: INotificationRepository) {}
  async execute(userId: string) {
    await this.notifRepo.markAllAsRead(userId);
    return { message: 'All notifications marked as read' };
  }
}
