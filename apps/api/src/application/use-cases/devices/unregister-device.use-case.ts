import { Injectable, Inject } from '@nestjs/common';
import { IDeviceRepository, DEVICE_REPOSITORY } from '../../../domain/repositories/device.repository.interface';

@Injectable()
export class UnregisterDeviceUseCase {
  constructor(@Inject(DEVICE_REPOSITORY) private deviceRepo: IDeviceRepository) {}
  async execute(userId: string, token: string) {
    await this.deviceRepo.deactivate(userId, token);
    return { message: 'Device unregistered' };
  }
}
