import { DeviceEntity } from '../entities/device.entity';

export const DEVICE_REPOSITORY = 'DEVICE_REPOSITORY';

export interface IDeviceRepository {
  upsert(data: { userId: string; token: string; platform: string; deviceName?: string; appVersion?: string }): Promise<DeviceEntity>;
  deactivate(userId: string, token: string): Promise<void>;
  findByUser(userId: string): Promise<DeviceEntity[]>;
  getActiveTokens(userId: string): Promise<string[]>;
  deactivateAll(userId: string): Promise<void>;
}
