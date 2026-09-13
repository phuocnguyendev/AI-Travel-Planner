import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { GetNotificationsUseCase } from '../../application/use-cases/notifications/get-notifications.use-case';
import { MarkAsReadUseCase } from '../../application/use-cases/notifications/mark-as-read.use-case';
import { MarkAllAsReadUseCase } from '../../application/use-cases/notifications/mark-all-as-read.use-case';
import { GetUnreadCountUseCase } from '../../application/use-cases/notifications/get-unread-count.use-case';
import { SendNotificationUseCase } from '../../application/use-cases/notifications/send-notification.use-case';

@ApiTags('Notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(
    private getNotifications: GetNotificationsUseCase,
    private markAsRead: MarkAsReadUseCase,
    private markAllAsRead: MarkAllAsReadUseCase,
    private getUnreadCount: GetUnreadCountUseCase,
    private sendNotification: SendNotificationUseCase,
  ) {}

  @ApiOperation({ summary: 'Send yourself a test notification (demo real-time WebSocket push)' })
  @Post('test')
  test(@CurrentUser('id') userId: string, @Body() dto: { title?: string; body?: string }) {
    return this.sendNotification.execute(userId, {
      title: dto?.title || '🔔 Thông báo thử',
      body: dto?.body || 'Đây là thông báo real-time gửi qua WebSocket.',
      type: 'general',
    });
  }

  @ApiOperation({ summary: 'List notifications' })
  @Get()
  list(@CurrentUser('id') userId: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.getNotifications.execute(userId, page ? parseInt(page) : 1, limit ? parseInt(limit) : 20);
  }

  @ApiOperation({ summary: 'Unread count' })
  @Get('unread/count')
  unreadCount(@CurrentUser('id') userId: string) {
    return this.getUnreadCount.execute(userId);
  }

  @ApiOperation({ summary: 'Mark all as read' })
  @Patch('read-all')
  readAll(@CurrentUser('id') userId: string) {
    return this.markAllAsRead.execute(userId);
  }

  @ApiOperation({ summary: 'Mark notification as read' })
  @Patch(':id/read')
  read(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.markAsRead.execute(userId, id);
  }
}
