// Holes, cutouts, port openings and vent patterns.

import type { Cutout, Vent } from '../model/types';
import type { CrossSection } from './manifold';
import type { BuildContext } from './context';
import { checkOnFace, faceInfo } from './faces';
import { insidePocket, throughCutter } from './faceCut';
import { circle, hexagon, rrect, union2D } from './shapes';

export function cutoutSection(c: Pick<Cutout, 'shape' | 'd' | 'w' | 'h' | 'r'>, grow = 0): CrossSection {
  if (c.shape === 'circle') return circle(c.d + 2 * grow);
  return rrect(c.w + 2 * grow, c.h + 2 * grow, c.r + grow);
}

/** Cut one cutout (from the list or from a board port) into every part. */
export function addOneCutout(ctx: BuildContext, c: Cutout, name: string): void {
  const { d, warnings } = ctx;
  const ok = c.shape === 'circle' ? c.d >= 0.5 : c.w >= 0.5 && c.h >= 0.5;
  if (!ok) {
    warnings.push(`${name} is smaller than 0.5 mm and was skipped.`);
    return;
  }
  const hw = c.shape === 'circle' ? c.d / 2 : c.w / 2;
  const hh = c.shape === 'circle' ? c.d / 2 : c.h / 2;
  checkOnFace(warnings, name, c.face, d, c.u, c.v, hw, hh);
  ctx.allSub.push(throughCutter(cutoutSection(c).translate([c.u, c.v]), c.face, d));
  if (c.recess > 0) {
    const t = faceInfo(c.face, d).thickness;
    const depth = Math.min(c.recessDepth, t - 0.6);
    if (c.recessDepth > t - 0.6) warnings.push(`${name}: recess depth limited to ${(t - 0.6).toFixed(1)} mm to keep 0.6 mm of material.`);
    if (depth > 0) ctx.allSub.push(insidePocket(cutoutSection(c, c.recess).translate([c.u, c.v]), c.face, d, depth));
  }
}

export function addCutouts(ctx: BuildContext): void {
  ctx.cfg.cutouts.forEach((c, i) => addOneCutout(ctx, c, `${c.label || 'Cutout'} (#${i + 1})`));
}

/** The 2D opening pattern of a vent, centred on the origin. */
export function ventSection(v: Vent): { cs: CrossSection | null; w: number; h: number } {
  const cols = Math.max(1, Math.min(100, Math.round(v.cols)));
  const rows = Math.max(1, Math.min(100, Math.round(v.rows)));
  const items: CrossSection[] = [];
  const pts: [number, number][] = [];
  let shape: () => CrossSection;
  let hw: number;
  let hh: number;
  if (v.pattern === 'slots') {
    const horiz = v.orientation === 'horizontal';
    const sw = horiz ? v.length : v.size;
    const sh = horiz ? v.size : v.length;
    shape = () => rrect(sw, sh, v.size / 2);
    hw = sw / 2;
    hh = sh / 2;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) pts.push([i * (sw + v.spacing), j * (sh + v.spacing)]);
  } else if (v.pattern === 'round') {
    shape = () => circle(v.size);
    hw = hh = v.size / 2;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) pts.push([i * (v.size + v.spacing), j * (v.size + v.spacing)]);
  } else {
    // Flat-topped honeycomb.
    const p = v.size + v.spacing;
    shape = () => hexagon(v.size);
    hw = v.size / Math.sqrt(3);
    hh = v.size / 2;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) pts.push([i * p * Math.cos(Math.PI / 6), j * p + (i % 2 ? p / 2 : 0)]);
    }
  }
  const minX = Math.min(...pts.map((p) => p[0]));
  const maxX = Math.max(...pts.map((p) => p[0]));
  const minY = Math.min(...pts.map((p) => p[1]));
  const maxY = Math.max(...pts.map((p) => p[1]));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  for (const [x, y] of pts) items.push(shape().translate([x - cx, y - cy]));
  return { cs: union2D(items), w: maxX - minX + 2 * hw, h: maxY - minY + 2 * hh };
}

export function addVents(ctx: BuildContext): void {
  const { d, warnings } = ctx;
  ctx.cfg.vents.forEach((v, i) => {
    const name = `Vent #${i + 1}`;
    if (v.size < 0.8) {
      warnings.push(`${name}: openings smaller than 0.8 mm were skipped.`);
      return;
    }
    if (v.spacing < 0.8) warnings.push(`${name}: spacing under 0.8 mm leaves very thin bridges.`);
    const { cs, w, h } = ventSection(v);
    if (!cs) return;
    checkOnFace(warnings, name, v.face, d, v.u, v.v, w / 2, h / 2);
    ctx.allSub.push(throughCutter(cs.translate([v.u, v.v]), v.face, d));
  });
}
