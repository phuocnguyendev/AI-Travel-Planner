import { Injectable, Inject } from '@nestjs/common';
import { IDeviceRepository, DEVICE_REPOSITORY } from '../../../domain/repositories/device.repository.interface';

@Injectable()
export class GetDevicesUseCase {
  constructor(@Inject(DEVICE_REPOSITORY) private deviceRepo: IDeviceRepository) {}
  async execute(userId: string) {
    return this.deviceRepo.findByUser(userId);
  }
}
