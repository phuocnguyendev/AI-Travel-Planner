import { z } from 'zod';

/**
 * Structured travel constraints extracted from a user's free-text request (F1).
 * HARD constraints must never be violated; everything else is a soft preference
 * the planner optimizes for.
 */
export const ConstraintModelSchema = z.object({
  budget: z
    .object({ currency: z.string().default('VND'), max: z.number().positive().optional() })
    .optional(),
  travelers: z.number().int().positive().optional(),
  dates: z.object({ start: z.string().optional(), end: z.string().optional() }).optional(),
  schedule: z
    .object({
      earliestStartTime: z.string().optional(), // "08:00"
      latestEndTime: z.string().optional(),
      restTimeMin: z.number().nonnegative().optional(),
    })
    .optional(),
  walking: z.object({ maxKmPerDay: z.number().positive().optional() }).optional(),
  maxTravelMinPerDay: z.number().positive().optional(),
  transportPreference: z.array(z.string()).default([]),
  travelStyle: z.string().optional(),
  interests: z.array(z.string()).default([]),
  foodPreferences: z.array(z.string()).default([]),
  dietaryRestrictions: z.array(z.string()).default([]),
  mustVisit: z.array(z.string()).default([]),
  avoid: z.array(z.string()).default([]),
  intensity: z.enum(['low', 'medium', 'high']).optional(),
  minActivitiesPerDay: z.number().int().positive().optional(),
  maxActivitiesPerDay: z.number().int().positive().optional(),
  hotelPreference: z.string().optional(),
  preferredArea: z.string().optional(),
  maxDailySpend: z.number().positive().optional(),
});

export type ConstraintModel = z.infer<typeof ConstraintModelSchema>;

/**
 * Dot-paths of HARD constraints — the validation engine emits `error` on these
 * and only `warning` on soft-preference mismatches.
 */
export const HARD_CONSTRAINTS: string[] = [
  'budget.max',
  'walking.maxKmPerDay',
  'maxTravelMinPerDay',
  'schedule.earliestStartTime',
  'schedule.latestEndTime',
  'maxActivitiesPerDay',
  'minActivitiesPerDay',
  'maxDailySpend',
  'avoid',
  'dates',
];

export const EMPTY_CONSTRAINTS: ConstraintModel = ConstraintModelSchema.parse({});
