import type { Config, PlacedBoard } from './types';
import { findBoard, type BoardEdge } from '../data/boards';
import { findCutoutPreset } from '../data/cutoutPresets';

/** World footprint of one board, including room for connectors past its edges, and its height need. */
function boardEnvelope(pl: PlacedBoard) {
  const b = findBoard(pl.preset);
  if (!b) return null;
  const gap = 1.5;
  const margin: Record<BoardEdge, number> = { x0: gap, x1: gap, y0: gap, y1: gap };
  let tallest = 3;
  for (const p of b.ports) {
    if (pl.disabledPorts.includes(p.id)) continue;
    margin[p.edge] = Math.max(margin[p.edge], p.overhang + 0.5);
    const pre = findCutoutPreset(p.preset);
    const h = pre ? (pre.shape === 'circle' ? pre.d ?? 5 : pre.h ?? 5) : 5;
    tallest = Math.max(tallest, p.z + h / 2);
  }
  // Board-local margins, rotated into box X/Y (left, right, front, back).
  const sides: Record<number, [BoardEdge, BoardEdge, BoardEdge, BoardEdge]> = {
    0: ['x0', 'x1', 'y0', 'y1'],
    90: ['y1', 'y0', 'x0', 'x1'],
    180: ['x1', 'x0', 'y1', 'y0'],
    270: ['y0', 'y1', 'x1', 'x0'],
  };
  const [l, r, f, k] = sides[pl.rotation].map((e) => margin[e]);
  const swap = pl.rotation === 90 || pl.rotation === 270;
  const hx = (swap ? b.width : b.length) / 2;
  const hy = (swap ? b.length : b.width) / 2;
  return {
    minX: pl.x - hx - l,
    maxX: pl.x + hx + r,
    minY: pl.y - hy - f,
    maxY: pl.y + hy + k,
    height: pl.standoffHeight + pl.pcbThickness + tallest + 4,
  };
}

/**
 * Inner box size that fits every placed board (with room for connectors that
 * stick out past board edges), and the shift that centres them in the box.
 * The boards keep their positions relative to each other.
 */
export function fitBoxToBoards(cfg: Config): { length: number; width: number; height: number; shiftX: number; shiftY: number } | null {
  const envs = cfg.pcb.boards.map(boardEnvelope).filter((e): e is NonNullable<typeof e> => !!e);
  if (envs.length === 0) return null;
  const minX = Math.min(...envs.map((e) => e.minX));
  const maxX = Math.max(...envs.map((e) => e.maxX));
  const minY = Math.min(...envs.map((e) => e.minY));
  const maxY = Math.max(...envs.map((e) => e.maxY));
  return {
    length: Math.ceil((maxX - minX) * 10) / 10,
    width: Math.ceil((maxY - minY) * 10) / 10,
    height: Math.ceil(Math.max(...envs.map((e) => e.height))),
    shiftX: -(minX + maxX) / 2,
    shiftY: -(minY + maxY) / 2,
  };
}
