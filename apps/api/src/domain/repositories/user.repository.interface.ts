import { UserEntity } from '../entities/user.entity';

export const USER_REPOSITORY = 'USER_REPOSITORY';

export interface IUserRepository {
  findById(id: string): Promise<UserEntity | null>;
  findByIdFull(id: string): Promise<(UserEntity & { password: string; refreshToken: string | null }) | null>;
  findByEmail(email: string): Promise<(UserEntity & { password: string; refreshToken: string | null }) | null>;
  create(data: { email: string; password: string; name: string }): Promise<UserEntity>;
  update(id: string, data: Partial<{ name: string; avatar: string; refreshToken: string | null }>): Promise<UserEntity>;
  getTrips(userId: string): Promise<any[]>;
}
