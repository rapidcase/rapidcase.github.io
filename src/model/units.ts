import type { Units } from './types';

// Values are always stored in millimetres. These helpers only convert for
// display and for reading what the user typed, so switching units never
// changes a stored value.

export const MM_PER_IN = 25.4;

export function toDisplay(mm: number, units: Units): number {
  return units === 'in' ? mm / MM_PER_IN : mm;
}

export function fromDisplay(value: number, units: Units): number {
  return units === 'in' ? value * MM_PER_IN : value;
}

/** Display string with sensible precision and no trailing zeros. */
export function formatLength(mm: number, units: Units): string {
  const v = toDisplay(mm, units);
  const decimals = units === 'in' ? 3 : 2;
  return String(Number(v.toFixed(decimals)));
}

export function unitLabel(units: Units): string {
  return units === 'in' ? 'in' : 'mm';
}

/** Default step for arrow keys / spinner, in display units. */
export function lengthStep(units: Units): number {
  return units === 'in' ? 0.01 : 0.5;
}
