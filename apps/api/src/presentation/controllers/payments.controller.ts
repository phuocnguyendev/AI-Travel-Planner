import { Controller, Post, Get, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { randomUUID } from 'crypto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { PaymentClient } from '../../infrastructure/external/payment/payment.client';
import type { PaymentStatus } from '../../infrastructure/external/payment/payment.types';

/**
 * Cổng vào phía Travel API cho thanh toán. Không chứa logic payment —
 * chỉ gắn userId từ JWT rồi uỷ quyền sang Payment Service qua PaymentClient.
 */
@ApiTags('Payments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payment: PaymentClient) {}

  @ApiOperation({ summary: 'Tạo phiên thanh toán, trả checkoutUrl/qrCode' })
  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body()
    body: {
      amount: number;
      currency: string;
      description?: string;
      gateway?: 'MOCK' | 'PAYOS' | 'STRIPE';
      items?: { name: string; quantity: number; unitPrice: number }[];
    },
  ) {
    // orderId do Travel API sinh (1 đơn = 1 payment); dùng luôn làm idempotency.
    const orderId = randomUUID();
    return this.payment.create({
      orderId,
      userId,
      amount: body.amount,
      currency: body.currency,
      description: body.description,
      gateway: body.gateway,
      items: body.items,
      idempotencyKey: orderId,
    });
  }

  @ApiOperation({ summary: 'Trạng thái thanh toán theo orderId' })
  @Get('order/:orderId')
  getByOrder(@Param('orderId') orderId: string) {
    return this.payment.getByOrder(orderId);
  }

  @ApiOperation({ summary: 'Lịch sử thanh toán của tôi' })
  @Get('history')
  history(@CurrentUser('id') userId: string, @Query('status') status?: PaymentStatus) {
    return this.payment.history(userId, status);
  }
}
