// A small built-in stroke font for embossed and engraved labels. Glyphs are
// polylines on a grid 6 units tall; strokes are thickened into rounded
// capsules, which print cleanly at small sizes. Lower-case letters are drawn
// as capitals. No external font file is needed (and none needs licensing).

import { M, type CrossSection } from './manifold';
import { union2D } from './shapes';

type Glyph = { w: number; s: string };

const O = '1,0 0,1 0,5 1,6 3,6 4,5 4,1 3,0 1,0';
const P = '0,0 0,6 3,6 4,5 4,4 3,3 0,3';

const GLYPHS: Record<string, Glyph> = {
  A: { w: 4, s: '0,0 2,6 4,0|0.7,2 3.3,2' },
  B: { w: 4, s: '0,0 0,6 3,6 4,5 4,4 3,3 0,3|3,3 4,2 4,1 3,0 0,0' },
  C: { w: 4, s: '4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1' },
  D: { w: 4, s: '0,0 0,6 2.5,6 4,4.5 4,1.5 2.5,0 0,0' },
  E: { w: 4, s: '4,6 0,6 0,0 4,0|0,3 3,3' },
  F: { w: 4, s: '4,6 0,6 0,0|0,3 3,3' },
  G: { w: 4, s: '4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1 4,3 2,3' },
  H: { w: 4, s: '0,0 0,6|4,0 4,6|0,3 4,3' },
  I: { w: 2, s: '0,6 2,6|1,6 1,0|0,0 2,0' },
  J: { w: 4, s: '4,6 4,1 3,0 1,0 0,1' },
  K: { w: 4, s: '0,0 0,6|4,6 0,2|1.3,3.3 4,0' },
  L: { w: 4, s: '0,6 0,0 4,0' },
  M: { w: 5, s: '0,0 0,6 2.5,2.5 5,6 5,0' },
  N: { w: 4, s: '0,0 0,6 4,0 4,6' },
  O: { w: 4, s: O },
  P: { w: 4, s: P },
  Q: { w: 4, s: `${O}|2.5,1.5 4.2,-0.3` },
  R: { w: 4, s: `${P}|2,3 4,0` },
  S: { w: 4, s: '4,5 3,6 1,6 0,5 0,4 1,3 3,3 4,2 4,1 3,0 1,0 0,1' },
  T: { w: 4, s: '0,6 4,6|2,6 2,0' },
  U: { w: 4, s: '0,6 0,1 1,0 3,0 4,1 4,6' },
  V: { w: 4, s: '0,6 2,0 4,6' },
  W: { w: 5, s: '0,6 1.25,0 2.5,5 3.75,0 5,6' },
  X: { w: 4, s: '0,0 4,6|0,6 4,0' },
  Y: { w: 4, s: '0,6 2,3 4,6|2,3 2,0' },
  Z: { w: 4, s: '0,6 4,6 0,0 4,0' },
  '0': { w: 4, s: `${O}|0.6,1.2 3.4,4.8` },
  '1': { w: 4, s: '0.5,5 2,6 2,0|0.5,0 3.5,0' },
  '2': { w: 4, s: '0,5 1,6 3,6 4,5 4,4 0,0 4,0' },
  '3': { w: 4, s: '0,5 1,6 3,6 4,5 4,4 3,3 1.5,3|3,3 4,2 4,1 3,0 1,0 0,1' },
  '4': { w: 4, s: '3,0 3,6 0,2 4,2' },
  '5': { w: 4, s: '4,6 0,6 0,3.5 3,3.5 4,2.5 4,1 3,0 1,0 0,1' },
  '6': { w: 4, s: '4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1 4,2.5 3,3.5 0,3.5' },
  '7': { w: 4, s: '0,6 4,6 1.5,0' },
  '8': { w: 4, s: '1,3 0,4 0,5 1,6 3,6 4,5 4,4 3,3 1,3 0,2 0,1 1,0 3,0 4,1 4,2 3,3' },
  '9': { w: 4, s: '0,1 1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,3.5 1,2.5 4,2.5' },
  '-': { w: 3, s: '0,3 3,3' },
  '+': { w: 4, s: '0,3 4,3|2,1 2,5' },
  '=': { w: 4, s: '0.5,2 3.5,2|0.5,4 3.5,4' },
  '.': { w: 1, s: '0.5,0 0.5,0' },
  ',': { w: 1, s: '0.7,0.3 0.2,-1' },
  ':': { w: 1, s: '0.5,0.5 0.5,0.5|0.5,4 0.5,4' },
  ';': { w: 1, s: '0.5,4 0.5,4|0.7,0.3 0.2,-1' },
  '!': { w: 1, s: '0.5,6 0.5,2|0.5,0 0.5,0' },
  '?': { w: 4, s: '0,5 1,6 3,6 4,5 4,4 2,3 2,2|2,0 2,0' },
  '/': { w: 4, s: '0,0 4,6' },
  '\\': { w: 4, s: '0,6 4,0' },
  '(': { w: 2, s: '2,6 1,5 0.5,3 1,1 2,0' },
  ')': { w: 2, s: '0,6 1,5 1.5,3 1,1 0,0' },
  '[': { w: 2, s: '2,6 0,6 0,0 2,0' },
  ']': { w: 2, s: '0,6 2,6 2,0 0,0' },
  '<': { w: 4, s: '4,5 0,3 4,1' },
  '>': { w: 4, s: '0,5 4,3 0,1' },
  '*': { w: 4, s: '2,1.5 2,4.5|0.7,2.2 3.3,3.8|0.7,3.8 3.3,2.2' },
  '#': { w: 4, s: '1,0 1.5,6|2.5,0 3,6|0,2 4,2|0,4 4,4' },
  '%': { w: 4, s: '0,0 4,6|0.5,5.5 0.5,5.5|3.5,0.5 3.5,0.5' },
  "'": { w: 1, s: '0.5,6 0.5,4.5' },
  '"': { w: 2, s: '0,6 0,4.5|2,6 2,4.5' },
  '_': { w: 4, s: '0,-0.5 4,-0.5' },
  '°': { w: 2, s: '1,6 2,5 1,4 0,5 1,6' },
  '~': { w: 4, s: '0,3 1,4 3,2 4,3' },
  '&': { w: 4, s: '4,0 1,4 1,5 2,6 3,5 3,4 0,2 0,1 1,0 2,0 4,2' },
  '@': { w: 5, s: '3.5,2 3.5,4 2,4 1.5,3 2,2 3.5,2 4.5,2 5,3 5,4.5 3.5,6 1.5,6 0,4.5 0,1.5 1.5,0 4,0' },
  '$': { w: 4, s: '4,5 3,5.5 1,5.5 0,4.5 1,3 3,3 4,1.5 3,0.5 1,0.5 0,1|2,6.3 2,-0.3' },
};

const SPACE_WIDTH = 3;
const LETTER_GAP = 1.4;

function parse(s: string): [number, number][][] {
  return s.split('|').map((line) =>
    line
      .trim()
      .split(/\s+/)
      .map((p) => p.split(',').map(Number) as [number, number]),
  );
}

/**
 * Text as a 2D shape, centred on the origin. `size` is the capital height in
 * mm; the stroke width scales with it.
 */
export function textSection(text: string, size: number): CrossSection | null {
  const k = size / 6;
  const stroke = Math.max(0.5, size * 0.14);
  const rad = stroke / 2;
  const n = 12;
  const W = M();
  const lines = text.toUpperCase().split('\n');
  const pieces: CrossSection[] = [];
  const lineHeight = 9.5;
  lines.forEach((line, li) => {
    let x = 0;
    const lineParts: CrossSection[] = [];
    for (const ch of line) {
      if (ch === ' ') {
        x += SPACE_WIDTH + LETTER_GAP;
        continue;
      }
      const g = GLYPHS[ch] ?? GLYPHS['?'];
      for (const pl of parse(g.s)) {
        for (let i = 0; i < Math.max(1, pl.length - 1); i++) {
          const a = pl[i];
          const b = pl[Math.min(i + 1, pl.length - 1)];
          const ca = W.CrossSection.circle(rad, n).translate([(x + a[0]) * k, a[1] * k]);
          const cb = W.CrossSection.circle(rad, n).translate([(x + b[0]) * k, b[1] * k]);
          lineParts.push(W.CrossSection.hull([ca, cb]));
        }
      }
      x += g.w + LETTER_GAP;
    }
    const lineWidth = Math.max(0, x - LETTER_GAP) * k;
    const u = union2D(lineParts);
    if (u) pieces.push(u.translate([-lineWidth / 2, -li * lineHeight * k]));
  });
  const all = union2D(pieces);
  if (!all) return null;
  // Centre vertically.
  const b = all.bounds();
  return all.translate([-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2]);
}
