import { Injectable, BadRequestException } from '@nestjs/common';
import { ItineraryValidationService } from '../../../infrastructure/planning/itinerary-validation.service';
import { ConstraintModel } from '../../../domain/planning/constraint.model';
import { ItineraryDay } from '../../../domain/planning/itinerary.schema';

@Injectable()
export class ValidateItineraryUseCase {
  constructor(private validator: ItineraryValidationService) {}

  execute(days: ItineraryDay[], constraints?: ConstraintModel, travelers?: number) {
    if (!Array.isArray(days) || days.length === 0) throw new BadRequestException('days is required');
    return this.validator.validate(days, constraints || ({} as ConstraintModel), { travelers });
  }
}
