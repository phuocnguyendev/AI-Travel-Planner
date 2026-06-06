import { Injectable, Inject } from '@nestjs/common';
import { IUserRepository, USER_REPOSITORY } from '../../../domain/repositories/user.repository.interface';

@Injectable()
export class UpdateUserProfileUseCase {
  constructor(@Inject(USER_REPOSITORY) private userRepo: IUserRepository) {}
  async execute(userId: string, dto: { name?: string; avatar?: string }) {
    return this.userRepo.update(userId, dto);
  }
}
