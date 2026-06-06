import { Injectable, Inject } from '@nestjs/common';
import { INotificationRepository, NOTIFICATION_REPOSITORY } from '../../../domain/repositories/notification.repository.interface';

@Injectable()
export class MarkAsReadUseCase {
  constructor(@Inject(NOTIFICATION_REPOSITORY) private notifRepo: INotificationRepository) {}
  async execute(userId: string, id: string) {
    await this.notifRepo.markAsRead(userId, id);
    return { message: 'Marked as read' };
  }
}
