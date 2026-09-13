import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { GenerateItineraryUseCase } from '../../application/use-cases/ai/generate-itinerary.use-case';
import { ChatUseCase } from '../../application/use-cases/ai/chat.use-case';
import { GenerateItineraryDto } from '../dto/ai/generate-itinerary.dto';
import { ChatDto } from '../dto/ai/chat.dto';

@ApiTags('AI')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('ai')
export class AiController {
  constructor(
    private generateItineraryUseCase: GenerateItineraryUseCase,
    private chatUseCase: ChatUseCase,
  ) {}

  @ApiOperation({ summary: 'Generate AI itinerary' })
  @Post('generate-itinerary')
  generateItinerary(@CurrentUser('id') userId: string, @Body() dto: GenerateItineraryDto) {
    return this.generateItineraryUseCase.execute(userId, dto);
  }

  @ApiOperation({ summary: 'Chat with AI' })
  @Post('chat')
  chat(@Body() dto: ChatDto) {
    return this.chatUseCase.execute(dto.message, dto.history);
  }
}
