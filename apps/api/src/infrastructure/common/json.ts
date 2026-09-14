import { z } from 'zod';

/** Extract the first JSON object from arbitrary LLM text. */
export function extractJson(text: string): any {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('No JSON object found in text');
  return JSON.parse(match[0]);
}

export interface ParseResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

/**
 * Parse LLM text into a schema-validated object (R1 — never trust raw LLM JSON).
 */
export function parseWithSchema<T>(text: string, schema: z.ZodType<T>): ParseResult<T> {
  let raw: any;
  try {
    raw = extractJson(text);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    return { ok: false, error: result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
  }
  return { ok: true, data: result.data };
}
