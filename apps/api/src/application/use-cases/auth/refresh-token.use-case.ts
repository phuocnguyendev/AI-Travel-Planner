import { Injectable, UnauthorizedException, Inject } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { IUserRepository, USER_REPOSITORY } from '../../../domain/repositories/user.repository.interface';

@Injectable()
export class RefreshTokenUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private userRepo: IUserRepository,
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  async execute(userId: string, refreshToken: string) {
    const fullUser = await this.userRepo.findByIdFull(userId);
    if (!fullUser?.refreshToken) throw new UnauthorizedException();

    const matches = await bcrypt.compare(refreshToken, fullUser.refreshToken);
    if (!matches) throw new UnauthorizedException();

    const [accessToken, newRefreshToken] = await Promise.all([
      this.jwtService.signAsync({ sub: userId, email: fullUser.email }, {
        secret: this.configService.get('JWT_ACCESS_SECRET'),
        expiresIn: '15m',
      }),
      this.jwtService.signAsync({ sub: userId, email: fullUser.email }, {
        secret: this.configService.get('JWT_REFRESH_SECRET'),
        expiresIn: '7d',
      }),
    ]);
    await this.userRepo.update(userId, { refreshToken: await bcrypt.hash(newRefreshToken, 10) });
    return { accessToken, refreshToken: newRefreshToken };
  }
}
