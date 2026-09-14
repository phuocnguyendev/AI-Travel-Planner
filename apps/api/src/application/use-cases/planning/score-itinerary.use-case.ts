import { Injectable, BadRequestException } from '@nestjs/common';
import { ItineraryValidationService } from '../../../infrastructure/planning/itinerary-validation.service';
import { ScoringService } from '../../../infrastructure/planning/scoring.service';
import { ConstraintModel } from '../../../domain/planning/constraint.model';
import { ItineraryDay } from '../../../domain/planning/itinerary.schema';

@Injectable()
export class ScoreItineraryUseCase {
  constructor(private validator: ItineraryValidationService, private scorer: ScoringService) {}

  execute(days: ItineraryDay[], constraints?: ConstraintModel, travelers?: number) {
    if (!Array.isArray(days) || days.length === 0) throw new BadRequestException('days is required');
    const c = constraints || ({} as ConstraintModel);
    const validation = this.validator.validate(days, c, { travelers });
    const score = this.scorer.score(days, c, validation);
    return { ...score, validation };
  }
}
