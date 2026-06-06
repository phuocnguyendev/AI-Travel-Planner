import { Controller, Get, Patch, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { GetUserProfileUseCase } from '../../application/use-cases/users/get-user-profile.use-case';
import { UpdateUserProfileUseCase } from '../../application/use-cases/users/update-user-profile.use-case';
import { GetUserTripsUseCase } from '../../application/use-cases/users/get-user-trips.use-case';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(
    private getProfileUseCase: GetUserProfileUseCase,
    private updateProfileUseCase: UpdateUserProfileUseCase,
    private getTripsUseCase: GetUserTripsUseCase,
  ) {}

  @ApiOperation({ summary: 'Get my profile' })
  @Get('me')
  getMe(@CurrentUser('id') userId: string) {
    return this.getProfileUseCase.execute(userId);
  }

  @ApiOperation({ summary: 'Update my profile' })
  @Patch('me')
  updateMe(@CurrentUser('id') userId: string, @Body() dto: any) {
    return this.updateProfileUseCase.execute(userId, dto);
  }

  @ApiOperation({ summary: 'Get my trips' })
  @Get('me/trips')
  getMyTrips(@CurrentUser('id') userId: string) {
    return this.getTripsUseCase.execute(userId);
  }
}
