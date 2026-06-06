export class NotificationEntity {
  constructor(
    public readonly id: string,
    public readonly userId: string,
    public readonly title: string,
    public readonly body: string,
    public readonly data: Record<string, any> | null,
    public readonly isRead: boolean,
    public readonly type: string,
    public readonly createdAt: Date,
  ) {}
}
