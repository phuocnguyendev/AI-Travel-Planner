export type FreshnessStatus = 'live' | 'cached' | 'estimated' | 'unknown';

/**
 * Minimum data-freshness envelope (P0). Every external data object should be
 * wrapped so the UI can distinguish live vs cached vs estimated data and never
 * present stale/estimated information as current.
 */
export interface Fresh<T> {
  value: T;
  source: string;
  fetchedAt: string;
  status: FreshnessStatus;
}

export function fresh<T>(value: T, source: string, status: FreshnessStatus = 'live'): Fresh<T> {
  return { value, source, fetchedAt: new Date().toISOString(), status };
}
