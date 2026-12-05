import type { Config } from '../model/types';
import { MIN_WALL } from './constants';

/** A problem with the user's input. Shown to the user instead of a model. */
export class UserError extends Error {}

export const fmt = (n: number) => `${Math.round(n * 100) / 100} mm`;

/** Derived dimensions used throughout the geometry code (all mm, Z up, box centred on X/Y). */
export interface Dims {
  /** Outer size. */
  L: number;
  W: number;
  H: number;
  /** Cavity size. */
  iL: number;
  iW: number;
  iH: number;
  wall: number;
  floor: number;
  lidT: number;
  /** Outer and inner corner radius. */
  R: number;
  ri: number;
  /** Underside of the lid = top of the cavity. */
  Hb: number;
  cb: number;
  ct: number;
  /** Clearance between mating parts. */
  c: number;
}

export function deriveDims(cfg: Config): Dims {
  const b = cfg.box;
  const wall = b.wall;
  const floor = b.floor;
  const lidT = b.lid;
  const c = cfg.print.clearance;

  if (wall < MIN_WALL) throw new UserError(`Wall thickness must be at least ${fmt(MIN_WALL)}.`);
  if (floor < MIN_WALL) throw new UserError(`Floor thickness must be at least ${fmt(MIN_WALL)}.`);
  if (lidT < MIN_WALL) throw new UserError(`Lid thickness must be at least ${fmt(MIN_WALL)}.`);
  if (c < 0 || c > 1) throw new UserError('Fit clearance must be between 0 and 1 mm.');

  let L: number, W: number, H: number, iL: number, iW: number, iH: number;
  if (b.dimMode === 'inner') {
    iL = b.length;
    iW = b.width;
    iH = b.height;
    L = iL + 2 * wall;
    W = iW + 2 * wall;
    H = iH + floor + lidT;
  } else {
    L = b.length;
    W = b.width;
    H = b.height;
    iL = L - 2 * wall;
    iW = W - 2 * wall;
    iH = H - floor - lidT;
  }
  const minInner = 5;
  if (iL < minInner || iW < minInner || iH < minInner) {
    throw new UserError(
      `The inside would be ${fmt(Math.max(iL, 0))} x ${fmt(Math.max(iW, 0))} x ${fmt(Math.max(iH, 0))}. ` +
        `Make the box bigger or the walls thinner (at least ${fmt(minInner)} inside).`,
    );
  }

  const maxR = Math.min(L, W) / 2 - 0.5;
  if (b.cornerRadius > maxR) throw new UserError(`Corner radius is too large: the maximum for this size is ${fmt(maxR)}.`);
  const R = Math.max(0, b.cornerRadius);
  const ri = Math.max(0, R - wall);

  const cb = Math.max(0, b.chamferBottom);
  const ct = Math.max(0, b.chamferTop);
  const maxCb = Math.min(wall + floor - 1, H / 3);
  if (cb > maxCb) throw new UserError(`Bottom chamfer is too large: the maximum is ${fmt(Math.max(0, maxCb))} (wall + floor - 1 mm).`);
  const maxCt = Math.min(wall + lidT - 1, H / 3);
  if (ct > maxCt) throw new UserError(`Top chamfer is too large: the maximum is ${fmt(Math.max(0, maxCt))} (wall + lid - 1 mm).`);

  return { L, W, H, iL, iW, iH, wall, floor, lidT, R, ri, Hb: H - lidT, cb, ct, c };
}
