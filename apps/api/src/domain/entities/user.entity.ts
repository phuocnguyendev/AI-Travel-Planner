export class UserEntity {
  constructor(
    public readonly id: string,
    public readonly email: string,
    public readonly name: string,
    public readonly avatar: string | null,
    public readonly createdAt: Date,
    public readonly updatedAt: Date,
  ) {}

  static create(data: Partial<UserEntity>): UserEntity {
    return new UserEntity(
      data.id ?? '',
      data.email ?? '',
      data.name ?? '',
      data.avatar ?? null,
      data.createdAt ?? new Date(),
      data.updatedAt ?? new Date(),
    );
  }
}
