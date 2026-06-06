import { Injectable, Inject } from '@nestjs/common';
import { INotificationRepository, NOTIFICATION_REPOSITORY } from '../../../domain/repositories/notification.repository.interface';

@Injectable()
export class GetUnreadCountUseCase {
  constructor(@Inject(NOTIFICATION_REPOSITORY) private notifRepo: INotificationRepository) {}
  async execute(userId: string) {
    const count = await this.notifRepo.getUnreadCount(userId);
    return { count };
  }
}
