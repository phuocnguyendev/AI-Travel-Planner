import { Injectable, Inject, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { GeminiService } from '../../../infrastructure/external/gemini/gemini.service';
import { ItineraryValidationService } from '../../../infrastructure/planning/itinerary-validation.service';
import { RepairService } from '../../../infrastructure/planning/repair.service';
import { ScoringService } from '../../../infrastructure/planning/scoring.service';
import { CoordEnrichmentService } from '../../../infrastructure/planning/coord-enrichment.service';
import { PreferenceService } from '../../../infrastructure/preference/preference.service';
import { ITripRepository, TRIP_REPOSITORY } from '../../../domain/repositories/trip.repository.interface';
import { ConstraintModel } from '../../../domain/planning/constraint.model';

export interface PlanTripInput {
  destination: string;
  startDate: string;
  endDate: string;
  budget?: number;
  groupSize?: number;
  interests?: string[];
  travelStyle?: string;
  freeText?: string; // natural-language constraints
  constraints?: ConstraintModel;
  tripId?: string;
}

const MAX_REPAIR_ATTEMPTS = 2;

/**
 * Full planning pipeline (F3): generate → deterministic reschedule → validate →
 * targeted repair (bounded) → final validate. The deterministic validator is the
 * gate; the LLM only plans/repairs. Full regeneration is intentionally avoided —
 * we return best-effort with remaining violations surfaced.
 */
@Injectable()
export class PlanTripUseCase {
  constructor(
    private gemini: GeminiService,
    private validator: ItineraryValidationService,
    private repair: RepairService,
    private scorer: ScoringService,
    private enrich: CoordEnrichmentService,
    private preferences: PreferenceService,
    @Inject(TRIP_REPOSITORY) private tripRepo: ITripRepository,
  ) {}

  async execute(userId: string, input: PlanTripInput) {
    const start = new Date(input.startDate);
    const end = new Date(input.endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
      throw new BadRequestException('Invalid start/end date range');
    }
    if (input.tripId) {
      const trip = await this.tripRepo.findById(input.tripId);
      if (!trip) throw new NotFoundException('Trip not found');
      if ((trip as any).userId !== userId) throw new ForbiddenException();
    }
    const numDays = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;

    // 1) Constraints — stored preferences as a base, overridden by explicit input.
    const base = await this.preferences.toConstraints(userId);
    let constraints: ConstraintModel = { ...base, ...(input.constraints || {}) } as ConstraintModel;
    if (!input.constraints && input.freeText) {
      const extracted = await this.gemini.extractConstraints(input.freeText);
      constraints = { ...base, ...extracted } as ConstraintModel;
    }
    if (input.budget && !constraints.budget) constraints.budget = { currency: 'VND', max: input.budget } as any;
    if (input.groupSize && !constraints.travelers) constraints.travelers = input.groupSize;
    constraints.dates = constraints.dates || { start: input.startDate, end: input.endDate };

    // 2) Generate (schema-validated)
    const itinerary = await this.gemini.generateItinerary({
      destination: input.destination,
      days: numDays,
      budget: input.budget ?? constraints.budget?.max,
      interests: input.interests ?? constraints.interests,
      travelStyle: input.travelStyle ?? constraints.travelStyle,
      groupSize: input.groupSize ?? constraints.travelers,
    });
    let days = itinerary.days;

    // 3) Enrich items with REAL coordinates from the DB (no hardcoded tables),
    //    then deterministic reschedule + validate (now geo-aware).
    days = await this.enrich.enrich(days);
    days = this.repair.rescheduleForTravelTime(days, constraints);
    let validation = this.validator.validate(days, constraints, { travelers: constraints.travelers });

    // 4) Targeted repair loop (bounded)
    let attempts = 0;
    while (!validation.valid && attempts < MAX_REPAIR_ATTEMPTS) {
      attempts++;
      try {
        const repaired = await this.gemini.repairItinerary(days, validation.violations, constraints);
        days = this.repair.rescheduleForTravelTime(repaired, constraints);
      } catch {
        break; // repair unavailable — return best-effort
      }
      validation = this.validator.validate(days, constraints, { travelers: constraints.travelers });
    }

    return {
      destination: input.destination,
      summary: itinerary.summary,
      totalEstimatedCost: itinerary.totalEstimatedCost,
      highlights: itinerary.highlights,
      tips: itinerary.tips,
      days,
      constraints,
      validation,
      score: this.scorer.score(days, constraints, validation),
      repairAttempts: attempts,
    };
  }
}
