import type { BatteryType } from '../model/types';

// Battery cell sizes for the battery compartment. To add a type, add it to
// BatteryType in model/types.ts and give it an entry here.

export interface BatterySpec {
  label: string;
  shape: 'cylinder' | 'block' | 'coin' | 'pouch';
  /** Cylinder / coin diameter. */
  diameter: number;
  /** Cylinder length, or block length. */
  length: number;
  /** Block width and height (9V). Coin thickness uses `height`. */
  width: number;
  height: number;
  /** Extra length for springs and contacts. */
  contactAllowance: number;
}

export const BATTERIES: Record<BatteryType, BatterySpec> = {
  AA: { label: 'AA', shape: 'cylinder', diameter: 14.5, length: 50.5, width: 0, height: 0, contactAllowance: 7 },
  AAA: { label: 'AAA', shape: 'cylinder', diameter: 10.5, length: 44.5, width: 0, height: 0, contactAllowance: 7 },
  '18650': { label: '18650', shape: 'cylinder', diameter: 18.6, length: 65.5, width: 0, height: 0, contactAllowance: 6 },
  '9V': { label: '9 V', shape: 'block', diameter: 0, length: 48.5, width: 26.5, height: 17.5, contactAllowance: 4 },
  CR2032: { label: 'CR2032 coin cell', shape: 'coin', diameter: 20, length: 0, width: 0, height: 3.2, contactAllowance: 0 },
  // LiPo pouch sizes vary, so the cell size is set per compartment (defaults: a 503450 cell).
  LiPo: { label: 'LiPo pouch', shape: 'pouch', diameter: 0, length: 50, width: 34, height: 5, contactAllowance: 0 },
};

export const BATTERY_TYPES = Object.keys(BATTERIES) as BatteryType[];
