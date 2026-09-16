import { Controller, Post, Body, UseGuards, Res } from '@nestjs/common';
import { Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { AiRateLimitGuard } from '../guards/ai-rate-limit.guard';
import { AiAvailableGuard } from '../guards/ai-available.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { GenerateItineraryUseCase } from '../../application/use-cases/ai/generate-itinerary.use-case';
import { ChatUseCase } from '../../application/use-cases/ai/chat.use-case';
import { RegenerateDayUseCase } from '../../application/use-cases/itinerary/regenerate-day.use-case';
import { AdjustItineraryUseCase } from '../../application/use-cases/itinerary/adjust-itinerary.use-case';
import { PlanBudgetUseCase } from '../../application/use-cases/itinerary/plan-budget.use-case';
import { CheckBudgetUseCase } from '../../application/use-cases/itinerary/check-budget.use-case';
import { TripAssistantUseCase } from '../../application/use-cases/assistant/trip-assistant.use-case';
import { WeatherAdjustUseCase } from '../../application/use-cases/assistant/weather-adjust.use-case';
import { RunAgentUseCase } from '../../application/use-cases/agent/run-agent.use-case';
import { AgentDto } from '../dto/agent/agent.dto';
import { ExtractConstraintsUseCase } from '../../application/use-cases/planning/extract-constraints.use-case';
import { ValidateItineraryUseCase } from '../../application/use-cases/planning/validate-itinerary.use-case';
import { PlanTripUseCase } from '../../application/use-cases/planning/plan-trip.use-case';
import { ScoreItineraryUseCase } from '../../application/use-cases/planning/score-itinerary.use-case';
import { CoordEnrichmentService } from '../../infrastructure/planning/coord-enrichment.service';
import { ExtractConstraintsDto, ValidateItineraryDto, PlanTripDto } from '../dto/planning/planning.dto';
import { GenerateItineraryDto } from '../dto/ai/generate-itinerary.dto';
import { ChatDto } from '../dto/ai/chat.dto';
import { RegenerateDayDto, AdjustItineraryDto, PlanBudgetDto, CheckBudgetDto } from '../dto/itinerary/itinerary.dto';
import { TripAssistantDto, WeatherAdjustDto } from '../dto/assistant/assistant.dto';

@ApiTags('AI')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AiAvailableGuard)
@Controller('ai')
export class AiController {
  constructor(
    private generateItineraryUseCase: GenerateItineraryUseCase,
    private chatUseCase: ChatUseCase,
    private regenerateDayUseCase: RegenerateDayUseCase,
    private adjustItineraryUseCase: AdjustItineraryUseCase,
    private planBudgetUseCase: PlanBudgetUseCase,
    private checkBudgetUseCase: CheckBudgetUseCase,
    private tripAssistantUseCase: TripAssistantUseCase,
    private weatherAdjustUseCase: WeatherAdjustUseCase,
    private runAgentUseCase: RunAgentUseCase,
    private extractConstraintsUseCase: ExtractConstraintsUseCase,
    private validateItineraryUseCase: ValidateItineraryUseCase,
    private planTripUseCase: PlanTripUseCase,
    private scoreItineraryUseCase: ScoreItineraryUseCase,
    private coordEnrichment: CoordEnrichmentService,
  ) {}

  @ApiOperation({ summary: 'Attach real coordinates to itinerary items from the DB' })
  @Post('itinerary/enrich-coords')
  async enrichCoords(@Body() dto: { days: any[] }) {
    return { days: await this.coordEnrichment.enrich(dto.days || []) };
  }

  @ApiOperation({ summary: 'Full planning pipeline: generate → validate → repair → validate' })
  @UseGuards(AiRateLimitGuard)
  @Post('itinerary/plan')
  planTrip(@CurrentUser('id') userId: string, @Body() dto: PlanTripDto) {
    return this.planTripUseCase.execute(userId, dto);
  }

  @ApiOperation({ summary: 'Extract structured constraints from free text (Constraint Engine)' })
  @Post('constraints/extract')
  extractConstraints(@Body() dto: ExtractConstraintsDto) {
    return this.extractConstraintsUseCase.execute(dto.text);
  }

  @ApiOperation({ summary: 'Deterministically validate an itinerary against constraints' })
  @Post('itinerary/validate')
  validateItinerary(@Body() dto: ValidateItineraryDto) {
    return this.validateItineraryUseCase.execute(dto.days, dto.constraints, dto.travelers);
  }

  @ApiOperation({ summary: 'Score an itinerary (deterministic) with explanations' })
  @Post('itinerary/score')
  scoreItinerary(@Body() dto: ValidateItineraryDto) {
    return this.scoreItineraryUseCase.execute(dto.days, dto.constraints, dto.travelers);
  }

  @ApiOperation({ summary: 'AI Travel Agent — tool-calling loop (search, weather, route, budget, hotel)' })
  @UseGuards(AiRateLimitGuard)
  @Post('agent')
  agent(@Body() dto: AgentDto) {
    return this.runAgentUseCase.execute(dto.goal);
  }

  @ApiOperation({ summary: 'Generate AI itinerary' })
  @UseGuards(AiRateLimitGuard)
  @Post('generate-itinerary')
  generateItinerary(@CurrentUser('id') userId: string, @Body() dto: GenerateItineraryDto) {
    return this.generateItineraryUseCase.execute(userId, dto);
  }

  @ApiOperation({ summary: 'Chat with AI' })
  @Post('chat')
  chat(@Body() dto: ChatDto) {
    return this.chatUseCase.execute(dto.message, dto.history);
  }

  @ApiOperation({ summary: 'Regenerate a single day of an itinerary' })
  @Post('itinerary/regenerate-day')
  regenerateDay(@Body() dto: RegenerateDayDto) {
    return this.regenerateDayUseCase.execute(dto);
  }

  @ApiOperation({ summary: 'Adjust itinerary (more_food | more_sightseeing | less_walking | cheaper | free text)' })
  @Post('itinerary/adjust')
  adjustItinerary(@Body() dto: AdjustItineraryDto) {
    return this.adjustItineraryUseCase.execute(dto);
  }

  @ApiOperation({ summary: 'Plan a budget breakdown' })
  @Post('budget/plan')
  planBudget(@Body() dto: PlanBudgetDto) {
    return this.planBudgetUseCase.execute(dto);
  }

  @ApiOperation({ summary: 'Check an itinerary against a budget (deterministic)' })
  @Post('budget/check')
  checkBudget(@Body() dto: CheckBudgetDto) {
    return this.checkBudgetUseCase.execute(dto);
  }

  @ApiOperation({ summary: 'Trip assistant — reads current itinerary and proposes edits' })
  @Post('assistant')
  assistant(@Body() dto: TripAssistantDto) {
    return this.tripAssistantUseCase.execute(dto);
  }

  @ApiOperation({ summary: 'Adjust itinerary for weather (rain → move outdoor activities)' })
  @Post('itinerary/weather-adjust')
  weatherAdjust(@Body() dto: WeatherAdjustDto) {
    return this.weatherAdjustUseCase.execute(dto);
  }

  @ApiOperation({ summary: 'Chat with AI — streamed token-by-token (SSE)' })
  @Post('chat/stream')
  async chatStream(@Body() dto: ChatDto, @Res() res: Response) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    try {
      for await (const delta of this.chatUseCase.executeStream(dto.message, dto.history)) {
        res.write(`data: ${JSON.stringify({ delta })}\n\n`);
      }
      res.write('event: done\ndata: {}\n\n');
    } catch (e) {
      res.write(`event: error\ndata: ${JSON.stringify({ message: (e as Error).message })}\n\n`);
    } finally {
      res.end();
    }
  }
}
