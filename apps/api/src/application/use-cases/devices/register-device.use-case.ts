import { Injectable, Inject } from '@nestjs/common';
import { IDeviceRepository, DEVICE_REPOSITORY } from '../../../domain/repositories/device.repository.interface';

@Injectable()
export class RegisterDeviceUseCase {
  constructor(@Inject(DEVICE_REPOSITORY) private deviceRepo: IDeviceRepository) {}
  async execute(userId: string, dto: { token: string; platform: string; deviceName?: string; appVersion?: string }) {
    return this.deviceRepo.upsert({ userId, ...dto });
  }
}
