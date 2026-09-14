export type Severity = 'error' | 'warning' | 'info';

export type ViolationType =
  | 'TRAVEL_TIME'
  | 'WALKING_DISTANCE'
  | 'ACTIVITY_DENSITY'
  | 'BUDGET'
  | 'DAILY_SPEND'
  | 'DUPLICATE'
  | 'INVALID_DATE'
  | 'SCHEDULE'
  | 'OPENING_HOURS'
  | 'AVOID'
  | 'MUST_VISIT'
  | 'OVERLAP';

export interface Violation {
  type: ViolationType;
  severity: Severity;
  day?: number;
  message: string;
}

export interface ValidationResult {
  valid: boolean; // false if any `error`-severity violation exists
  violations: Violation[];
  checked: string[]; // which checks actually ran (some skip when data is missing)
}
