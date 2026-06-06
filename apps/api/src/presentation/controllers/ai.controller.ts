import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { GenerateItineraryUseCase } from '../../application/use-cases/ai/generate-itinerary.use-case';
import { ChatUseCase } from '../../application/use-cases/ai/chat.use-case';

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
  generateItinerary(@Body() dto: any) {
    return this.generateItineraryUseCase.execute(dto);
  }

  @ApiOperation({ summary: 'Chat with AI' })
  @Post('chat')
  chat(@Body() dto: any) {
    return this.chatUseCase.execute(dto.message, dto.history);
  }
}
