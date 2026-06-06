import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as https from 'https';
import { IPushService } from '../../../application/use-cases/notifications/send-notification.use-case';

@Injectable()
export class FcmService implements IPushService {
  private readonly logger = new Logger(FcmService.name);
  private fcmServerKey: string;

  constructor(private configService: ConfigService) {
    this.fcmServerKey = this.configService.get('FCM_SERVER_KEY') || '';
  }

  async send(token: string, title: string, body: string, data?: Record<string, string>): Promise<void> {
    if (!this.fcmServerKey) {
      this.logger.warn('[FCM] FCM_SERVER_KEY not set — skipping push notification');
      return;
    }

    const message = JSON.stringify({
      to: token,
      notification: { title, body, sound: 'default' },
      data: data || {},
      priority: 'high',
    });

    return new Promise((resolve, reject) => {
      const req = https.request(
        {
          hostname: 'fcm.googleapis.com',
          path: '/fcm/send',
          method: 'POST',
          headers: {
            Authorization: `key=${this.fcmServerKey}`,
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(message),
          },
        },
        (res) => {
          res.on('data', () => {});
          res.on('end', () => {
            if (res.statusCode === 200) resolve();
            else reject(new Error(`FCM returned ${res.statusCode}`));
          });
        },
      );
      req.on('error', reject);
      req.write(message);
      req.end();
    });
  }
}
