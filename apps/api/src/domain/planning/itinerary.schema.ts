import { z } from 'zod';

/**
 * Canonical, validated shape of an AI-generated itinerary. Used to enforce
 * structured output from the LLM (R1) — the model output is parsed against this
 * before anything downstream trusts it.
 */
export const ItineraryItemSchema = z.object({
  time: z.string().default(''),
  type: z.string().default('activity'),
  name: z.string(),
  description: z.string().default(''),
  duration: z.number().nonnegative().optional(),
  estimatedCost: z.number().nonnegative().default(0),
  address: z.string().optional(),
  tips: z.string().optional(),
  // Optional geo/link metadata used by validation when available.
  lat: z.number().optional(),
  lng: z.number().optional(),
});

export const ItineraryDaySchema = z.object({
  day: z.number().int().positive(),
  title: z.string().default(''),
  theme: z.string().default(''),
  date: z.string().optional(),
  cityId: z.string().optional(),
  items: z.array(ItineraryItemSchema).default([]),
});

export const ItinerarySchema = z.object({
  summary: z.string().default(''),
  totalEstimatedCost: z.number().nonnegative().default(0),
  highlights: z.array(z.string()).default([]),
  tips: z.array(z.string()).default([]),
  days: z.array(ItineraryDaySchema).min(1),
});

export const SingleDaySchema = ItineraryDaySchema;

export type ItineraryItem = z.infer<typeof ItineraryItemSchema>;
export type ItineraryDay = z.infer<typeof ItineraryDaySchema>;
export type Itinerary = z.infer<typeof ItinerarySchema>;
