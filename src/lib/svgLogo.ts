// Converts an SVG file into normalised 2D contours for embossing/engraving.
// Runs on the main thread because the SVG parser needs the DOM.

import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import type { LogoData } from '../model/types';

const MAX_POINTS = 40000;

export function parseSvgLogo(text: string, name: string): LogoData {
  if (!/<svg[\s>]/i.test(text)) throw new Error('This file does not look like an SVG.');
  let data;
  try {
    data = new SVGLoader().parse(text);
  } catch {
    throw new Error('The SVG could not be read.');
  }
  const contours: number[][][] = [];
  for (const path of data.paths) {
    const style = (path.userData as { style?: { fill?: string } } | undefined)?.style;
    if (style && (style.fill === 'none' || style.fill === 'transparent')) continue;
    for (const shape of SVGLoader.createShapes(path)) {
      const { shape: outer, holes } = shape.extractPoints(16);
      if (outer.length >= 3) contours.push(outer.map((p) => [p.x, -p.y]));
      for (const h of holes) if (h.length >= 3) contours.push(h.map((p) => [p.x, -p.y]));
    }
  }
  if (contours.length === 0) throw new Error('No filled shapes found. Convert strokes and text to filled paths, then try again.');
  const total = contours.reduce((n, c) => n + c.length, 0);
  if (total > MAX_POINTS) throw new Error(`The SVG is too detailed (${total} points; the limit is ${MAX_POINTS}). Simplify it first.`);

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of contours) for (const [x, y] of c) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  if (!(w > 0) || !(h > 0)) throw new Error('The SVG has no visible size.');
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const round = (n: number) => Math.round(n * 1e5) / 1e5;
  const polygons = contours.map((c) => c.map(([x, y]) => [round((x - cx) / w), round((y - cy) / w)]));
  return { name: name || 'logo', polygons, aspect: h / w };
}
