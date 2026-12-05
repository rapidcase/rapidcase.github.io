import type { FastenerType, ScrewSize } from '../model/types';

// Metric screw data used for screw bosses, standoffs and lid holes.
// Heat-set insert holes are typical for short brass inserts (e.g. Ruthex /
// CNC Kitchen); check your insert's datasheet if fit is critical.

export interface ScrewSpec {
  /** Free-fit hole for the screw shank. */
  clearance: number;
  /** Pilot hole for a self-tapping (thread-forming) screw in plastic. */
  pilot: number;
  /** Hole diameter and depth for a heat-set insert. */
  insertHole: number;
  insertDepth: number;
  /** Hex nut size across flats and thickness. */
  nutAF: number;
  nutThickness: number;
  /** Screw head diameter and height (countersunk / cap head). */
  headDiameter: number;
  headHeight: number;
}

export const SCREWS: Record<ScrewSize, ScrewSpec> = {
  M2: { clearance: 2.4, pilot: 1.7, insertHole: 3.2, insertDepth: 3.0, nutAF: 4.0, nutThickness: 1.6, headDiameter: 3.8, headHeight: 1.2 },
  'M2.5': { clearance: 2.9, pilot: 2.1, insertHole: 3.6, insertDepth: 4.0, nutAF: 5.0, nutThickness: 2.0, headDiameter: 4.7, headHeight: 1.5 },
  M3: { clearance: 3.4, pilot: 2.5, insertHole: 4.0, insertDepth: 4.0, nutAF: 5.5, nutThickness: 2.4, headDiameter: 5.6, headHeight: 1.7 },
  M4: { clearance: 4.5, pilot: 3.4, insertHole: 5.6, insertDepth: 6.0, nutAF: 7.0, nutThickness: 3.2, headDiameter: 7.5, headHeight: 2.3 },
};

export const SCREW_SIZES: ScrewSize[] = ['M2', 'M2.5', 'M3', 'M4'];

export const FASTENER_TYPES: { id: FastenerType; label: string }[] = [
  { id: 'selftap', label: 'Self-tapping screw' },
  { id: 'insert', label: 'Heat-set insert' },
  { id: 'nut', label: 'Nut trap' },
];

/** Diameter of the hole in a boss or standoff for the given fastener. */
export function bossHoleDiameter(type: FastenerType, size: ScrewSize): number {
  const s = SCREWS[size];
  if (type === 'selftap') return s.pilot;
  if (type === 'insert') return s.insertHole;
  return s.clearance;
}

/** Minimum outer diameter of a boss or standoff for the given fastener. */
export function minBossDiameter(type: FastenerType, size: ScrewSize): number {
  const s = SCREWS[size];
  const hole = bossHoleDiameter(type, size);
  const nut = type === 'nut' ? s.nutAF / Math.cos(Math.PI / 6) + 1.6 : 0;
  return Math.max(hole + 3.2, nut, 4.5);
}
