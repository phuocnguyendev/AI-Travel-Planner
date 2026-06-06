export class DeviceEntity {
  constructor(
    public readonly id: string,
    public readonly userId: string,
    public readonly token: string,
    public readonly platform: 'ios' | 'android' | 'web',
    public readonly deviceName: string | null,
    public readonly appVersion: string | null,
    public readonly isActive: boolean,
    public readonly createdAt: Date,
  ) {}
}
