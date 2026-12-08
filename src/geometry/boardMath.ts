// Board placement math (no geometry engine needed, so the interface can use it).

import type { Cutout, PlacedBoard, SideFace } from '../model/types';
import type { BoardEdge, BoardPreset } from '../data/boards';
import { findCutoutPreset } from '../data/cutoutPresets';
import type { Dims } from './dims';
import { worldToFace } from './faces';

/** Map a point in board coordinates to enclosure X/Y. */
export function boardToWorld(pl: PlacedBoard, b: BoardPreset, px: number, py: number): [number, number] {
  const a = (pl.rotation * Math.PI) / 180;
  const x = px - b.length / 2;
  const y = py - b.width / 2;
  const c = Math.round(Math.cos(a) * 1e9) / 1e9;
  const s = Math.round(Math.sin(a) * 1e9) / 1e9;
  return [pl.x + x * c - y * s, pl.y + x * s + y * c];
}

/** Footprint of the board (rotated) in enclosure X/Y: half extents. */
export function boardHalfExtents(pl: PlacedBoard, b: BoardPreset): [number, number] {
  const swap = pl.rotation === 90 || pl.rotation === 270;
  return swap ? [b.width / 2, b.length / 2] : [b.length / 2, b.width / 2];
}


const EDGE_NORMAL: Record<BoardEdge, [number, number]> = { x0: [-1, 0], x1: [1, 0], y0: [0, -1], y1: [0, 1] };

export interface PortPlacement {
  id: string;
  label: string;
  face: SideFace;
  /** Distance between the connector face and the inside of the wall (negative = into the wall). */
  gap: number;
  cutout: Cutout;
}

/** Where each enabled board port lands on the enclosure. */
export function boardPortPlacements(pl: PlacedBoard, d: Dims, b: BoardPreset, includeDisabled = false): PortPlacement[] {
  const out: PortPlacement[] = [];
  const a = (pl.rotation * Math.PI) / 180;
  const pcbTop = d.floor + pl.standoffHeight + pl.pcbThickness;
  for (const port of b.ports) {
    if (!includeDisabled && pl.disabledPorts.includes(port.id)) continue;
    const preset = findCutoutPreset(port.preset);
    if (!preset) continue;
    const [nx0, ny0] = EDGE_NORMAL[port.edge];
    const nx = Math.round(nx0 * Math.cos(a) - ny0 * Math.sin(a));
    const ny = Math.round(nx0 * Math.sin(a) + ny0 * Math.cos(a));
    const face: SideFace = nx < 0 ? 'left' : nx > 0 ? 'right' : ny < 0 ? 'front' : 'back';
    const local: [number, number] =
      port.edge === 'x0' ? [0, port.pos] : port.edge === 'x1' ? [b.length, port.pos] : port.edge === 'y0' ? [port.pos, 0] : [port.pos, b.width];
    const [wx, wy] = boardToWorld(pl, b, local[0], local[1]);
    const wz = pcbTop + port.z;
    const [u, v] = worldToFace(face, d, wx, wy, wz);
    const wallInner = face === 'left' || face === 'right' ? d.iL / 2 : d.iW / 2;
    const along = face === 'left' ? -wx : face === 'right' ? wx : face === 'front' ? -wy : wy;
    out.push({
      id: port.id,
      label: port.label,
      face,
      gap: wallInner - along - port.overhang,
      cutout: {
        id: `board-${pl.id}-${port.id}`,
        category: 'hole',
        label: port.label,
        face,
        shape: preset.shape,
        u,
        v,
        d: preset.d ?? 5,
        w: preset.w ?? 10,
        h: preset.h ?? 5,
        r: preset.r ?? 0.5,
        recess: 0,
        recessDepth: 0,
      },
    });
  }
  return out;
}
