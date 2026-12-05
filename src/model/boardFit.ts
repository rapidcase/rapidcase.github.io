import type { Config } from './types';
import { findBoard, type BoardEdge } from '../data/boards';
import { findCutoutPreset } from '../data/cutoutPresets';

/**
 * Inner box size and board position that fit the selected board, leaving room
 * for connectors that stick out past the board edge.
 */
export function fitBoxToBoard(cfg: Config): { length: number; width: number; height: number; x: number; y: number } | null {
  const b = findBoard(cfg.pcb.board);
  if (!b) return null;
  const gap = 1.5;
  const margin: Record<BoardEdge, number> = { x0: gap, x1: gap, y0: gap, y1: gap };
  let tallest = 3;
  for (const p of b.ports) {
    if (cfg.pcb.disabledPorts.includes(p.id)) continue;
    margin[p.edge] = Math.max(margin[p.edge], p.overhang + 0.5);
    const pre = findCutoutPreset(p.preset);
    const h = pre ? (pre.shape === 'circle' ? pre.d ?? 5 : pre.h ?? 5) : 5;
    tallest = Math.max(tallest, p.z + h / 2);
  }
  // Board-local margins, rotated into box X/Y (left, right, front, back).
  const rot = cfg.pcb.rotation;
  const sides: Record<number, [BoardEdge, BoardEdge, BoardEdge, BoardEdge]> = {
    0: ['x0', 'x1', 'y0', 'y1'],
    90: ['y1', 'y0', 'x0', 'x1'],
    180: ['x1', 'x0', 'y1', 'y0'],
    270: ['y0', 'y1', 'x1', 'x0'],
  };
  const [l, r, f, k] = sides[rot].map((e) => margin[e]);
  const swap = rot === 90 || rot === 270;
  const bl = swap ? b.width : b.length;
  const bw = swap ? b.length : b.width;
  const length = Math.ceil((bl + l + r) * 10) / 10;
  const width = Math.ceil((bw + f + k) * 10) / 10;
  const height = Math.ceil(cfg.pcb.standoffHeight + cfg.pcb.pcbThickness + tallest + 4);
  return { length, width, height, x: (l - r) / 2, y: (f - k) / 2 };
}
