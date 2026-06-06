import { Injectable, Inject } from '@nestjs/common';
import { IUserRepository, USER_REPOSITORY } from '../../../domain/repositories/user.repository.interface';

@Injectable()
export class LogoutUseCase {
  constructor(@Inject(USER_REPOSITORY) private userRepo: IUserRepository) {}

  async execute(userId: string) {
    await this.userRepo.update(userId, { refreshToken: null });
    return { message: 'Logged out successfully' };
  }
}
