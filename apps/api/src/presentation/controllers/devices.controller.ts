import { Controller, Post, Delete, Get, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { RegisterDeviceUseCase } from '../../application/use-cases/devices/register-device.use-case';
import { UnregisterDeviceUseCase } from '../../application/use-cases/devices/unregister-device.use-case';
import { GetDevicesUseCase } from '../../application/use-cases/devices/get-devices.use-case';

@ApiTags('Devices')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('devices')
export class DevicesController {
  constructor(
    private registerDevice: RegisterDeviceUseCase,
    private unregisterDevice: UnregisterDeviceUseCase,
    private getDevices: GetDevicesUseCase,
  ) {}

  @ApiOperation({ summary: 'Register device for push notifications' })
  @Post('register')
  register(@CurrentUser('id') userId: string, @Body() dto: any) {
    return this.registerDevice.execute(userId, dto);
  }

  @ApiOperation({ summary: 'Unregister device' })
  @Delete(':token')
  unregister(@CurrentUser('id') userId: string, @Param('token') token: string) {
    return this.unregisterDevice.execute(userId, token);
  }

  @ApiOperation({ summary: 'List my devices' })
  @Get()
  list(@CurrentUser('id') userId: string) {
    return this.getDevices.execute(userId);
  }
}
