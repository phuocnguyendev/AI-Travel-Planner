import { Controller, Get, Put, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { PreferenceService } from '../../infrastructure/preference/preference.service';

@ApiTags('Preferences')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class PreferencesController {
  constructor(private prefs: PreferenceService) {}

  @ApiOperation({ summary: 'Get my travel preference profile' })
  @Get('users/me/preferences')
  get(@CurrentUser('id') userId: string) {
    return this.prefs.get(userId);
  }

  @ApiOperation({ summary: 'Update my travel preference profile' })
  @Put('users/me/preferences')
  update(@CurrentUser('id') userId: string, @Body() body: any) {
    return this.prefs.upsert(userId, body);
  }

  @ApiOperation({ summary: 'Record a preference feedback event' })
  @Post('preferences/events')
  addEvent(@CurrentUser('id') userId: string, @Body() body: { type: string; placeId?: string; destinationId?: string }) {
    return this.prefs.addEvent(userId, body);
  }

  @ApiOperation({ summary: 'List my preference events' })
  @Get('preferences/events')
  events(@CurrentUser('id') userId: string) {
    return this.prefs.listEvents(userId);
  }
}
