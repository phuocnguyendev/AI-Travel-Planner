import { Injectable, Inject } from '@nestjs/common';
import { IUserRepository, USER_REPOSITORY } from '../../../domain/repositories/user.repository.interface';

@Injectable()
export class GetUserTripsUseCase {
  constructor(@Inject(USER_REPOSITORY) private userRepo: IUserRepository) {}
  async execute(userId: string) {
    return this.userRepo.getTrips(userId);
  }
}
