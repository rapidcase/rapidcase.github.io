// Outline fonts (via opentype.js) turned into 2D shapes for text.
// Font files are registered by the caller (the worker fetches them, tests read
// them from disk) because geometry building itself is synchronous.

import { parse, type Font, type PathCommand } from 'opentype.js';
import { M, type CrossSection } from './manifold';
import { UserError } from './dims';
import { findFont } from '../data/fonts';

const fonts = new Map<string, Font>();

export function registerFont(id: string, data: ArrayBuffer): void {
  fonts.set(id, parse(data));
}

export function hasFont(id: string): boolean {
  return fonts.has(id);
}

type Pt = [number, number];

function flatten(commands: PathCommand[], tol: number): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  let x = 0;
  let y = 0;
  const steps = (len: number) => Math.max(2, Math.min(24, Math.ceil(len / tol)));
  const close = () => {
    if (cur.length >= 3) out.push(cur);
    cur = [];
  };
  for (const c of commands) {
    if (c.type === 'M') {
      close();
      x = c.x!;
      y = c.y!;
      cur.push([x, -y]);
    } else if (c.type === 'L') {
      x = c.x!;
      y = c.y!;
      cur.push([x, -y]);
    } else if (c.type === 'Q') {
      const n = steps(Math.hypot(c.x1! - x, c.y1! - y) + Math.hypot(c.x! - c.x1!, c.y! - c.y1!));
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const a = (1 - t) * (1 - t);
        const b = 2 * (1 - t) * t;
        const d = t * t;
        cur.push([a * x + b * c.x1! + d * c.x!, -(a * y + b * c.y1! + d * c.y!)]);
      }
      x = c.x!;
      y = c.y!;
    } else if (c.type === 'C') {
      const n = steps(Math.hypot(c.x1! - x, c.y1! - y) + Math.hypot(c.x2! - c.x1!, c.y2! - c.y1!) + Math.hypot(c.x! - c.x2!, c.y! - c.y2!));
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const a = (1 - t) ** 3;
        const b = 3 * (1 - t) ** 2 * t;
        const e = 3 * (1 - t) * t * t;
        const d = t ** 3;
        cur.push([a * x + b * c.x1! + e * c.x2! + d * c.x!, -(a * y + b * c.y1! + e * c.y2! + d * c.y!)]);
      }
      x = c.x!;
      y = c.y!;
    } else if (c.type === 'Z') close();
  }
  close();
  // Drop repeated points (closing points duplicate the start).
  return out
    .map((c) => c.filter((p, i) => i === 0 || Math.hypot(p[0] - c[i - 1][0], p[1] - c[i - 1][1]) > 1e-6))
    .map((c) => (Math.hypot(c[0][0] - c[c.length - 1][0], c[0][1] - c[c.length - 1][1]) < 1e-6 ? c.slice(0, -1) : c))
    .filter((c) => c.length >= 3);
}

/** Text in an outline font, centred on the origin. `size` is the capital height in mm. */
export function fontTextSection(fontId: string, text: string, size: number): CrossSection | null {
  const font = fonts.get(fontId);
  if (!font) throw new UserError(`The font "${findFont(fontId)?.label ?? fontId}" is not loaded.`);
  const capUnits = font.tables.os2?.sCapHeight || font.unitsPerEm * 0.7;
  const fontSize = (size * font.unitsPerEm) / capUnits;
  const scale = fontSize / font.unitsPerEm;
  const lineGap = size * 1.6;
  const tol = Math.max(0.05, size / 40);
  const contours: Pt[][] = [];
  const lines = text.split('\n');
  lines.forEach((line, li) => {
    const lineContours: Pt[][] = [];
    let x = 0;
    let prev: ReturnType<Font['charToGlyph']> | null = null;
    for (const ch of line) {
      const g = font.charToGlyph(ch);
      if (prev) {
        try {
          x += font.getKerningValue(prev, g) * scale;
        } catch {
          /* no kerning data */
        }
      }
      lineContours.push(...flatten(g.getPath(x, 0, fontSize).commands, tol));
      x += (g.advanceWidth ?? font.unitsPerEm * 0.5) * scale;
      prev = g;
    }
    const dy = -li * lineGap;
    for (const c of lineContours) contours.push(c.map(([px, py]) => [px - x / 2, py + dy]));
  });
  if (contours.length === 0) return null;
  const cs = M().CrossSection.ofPolygons(contours, 'NonZero');
  if (cs.isEmpty()) return null;
  const b = cs.bounds();
  return cs.translate([-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2]);
}
