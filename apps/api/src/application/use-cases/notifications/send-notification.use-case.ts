import { Injectable, Inject } from '@nestjs/common';
import { INotificationRepository, NOTIFICATION_REPOSITORY } from '../../../domain/repositories/notification.repository.interface';
import { IDeviceRepository, DEVICE_REPOSITORY } from '../../../domain/repositories/device.repository.interface';
import { RealtimeGateway } from '../../../infrastructure/realtime/realtime.gateway';

export const PUSH_SERVICE = 'PUSH_SERVICE';

export interface IPushService {
  send(token: string, title: string, body: string, data?: Record<string, string>): Promise<void>;
}

@Injectable()
export class SendNotificationUseCase {
  constructor(
    @Inject(NOTIFICATION_REPOSITORY) private notifRepo: INotificationRepository,
    @Inject(DEVICE_REPOSITORY) private deviceRepo: IDeviceRepository,
    @Inject(PUSH_SERVICE) private pushService: IPushService,
    private realtime: RealtimeGateway,
  ) {}

  async execute(userId: string, payload: { title: string; body: string; data?: Record<string, string>; type?: string }) {
    const notif = await this.notifRepo.create({ userId, ...payload });
    // Real-time push to the user's connected tabs/devices via WebSocket.
    this.realtime.emitToUser(userId, 'notification', notif);
    const tokens = await this.deviceRepo.getActiveTokens(userId);
    let sent = 0;
    for (const token of tokens) {
      try {
        await this.pushService.send(token, payload.title, payload.body, payload.data);
        sent++;
      } catch {}
    }
    return { sent, total: tokens.length };
  }
}
