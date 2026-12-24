/** Display transform for a number input (e.g. 0.1 → 10 for percentages); `fromInput` reverses it. */
export interface NumberFormat {
  toInput(v: number): number;
  fromInput(v: number): number;
}

export const PERCENT_FORMAT: NumberFormat = { toInput: (v) => Math.round(v * 100), fromInput: (v) => v / 100 };

export interface NumberRange {
  min: number;
  max: number;
}

export function clampNumber(n: number, { min, max }: NumberRange): number {
  return Math.min(max, Math.max(min, n));
}

/** Typed text → clamped value, or null when the text isn't a number. */
export function parseNumberInput(raw: string, range: NumberRange, format?: NumberFormat): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n) || raw.trim() === '') return null;
  return clampNumber(format ? format.fromInput(n) : n, range);
}

/** Value → text shown in the input. */
export function numberInputText(value: number, format?: NumberFormat): string {
  return String(format ? format.toInput(value) : value);
}

/** One -/+ step from `value`, clamped (rounded to avoid 0.1 + 0.2 drift). */
export function stepNumber(value: number, dir: 1 | -1, step: number, range: NumberRange): number {
  return clampNumber(Number((value + dir * step).toFixed(6)), range);
}
