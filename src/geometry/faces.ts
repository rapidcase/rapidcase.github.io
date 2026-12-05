// Face coordinate frames. Every face has a 2D frame (u to the right, v up, as
// seen from outside the box) with its origin at the face centre. Local Z points
// outwards, so a shape extruded from z = -t to 0 sits inside the wall.

import type { Face } from '../model/types';
import type { Dims } from './dims';
type Vec3 = [number, number, number];

export const FACE_LABELS: Record<Face, string> = {
  front: 'Front',
  back: 'Back',
  left: 'Left',
  right: 'Right',
  lid: 'Lid (top)',
  bottom: 'Bottom',
};

export const FACES: Face[] = ['front', 'back', 'left', 'right', 'lid', 'bottom'];

export interface FaceInfo {
  origin: Vec3;
  /** Rotation (degrees, applied X then Y then Z) taking local axes to the face. */
  rot: Vec3;
  /** Material thickness behind the face. */
  thickness: number;
  /** Face extents along u and v. */
  width: number;
  height: number;
}

export function faceInfo(face: Face, d: Dims): FaceInfo {
  const zc = d.H / 2;
  switch (face) {
    case 'front':
      return { origin: [0, -d.W / 2, zc], rot: [90, 0, 0], thickness: d.wall, width: d.L, height: d.H };
    case 'back':
      return { origin: [0, d.W / 2, zc], rot: [90, 0, 180], thickness: d.wall, width: d.L, height: d.H };
    case 'right':
      return { origin: [d.L / 2, 0, zc], rot: [90, 0, 90], thickness: d.wall, width: d.W, height: d.H };
    case 'left':
      return { origin: [-d.L / 2, 0, zc], rot: [90, 0, -90], thickness: d.wall, width: d.W, height: d.H };
    case 'lid':
      return { origin: [0, 0, d.H], rot: [0, 0, 0], thickness: d.lidT, width: d.L, height: d.W };
    case 'bottom':
      return { origin: [0, 0, 0], rot: [0, 180, 0], thickness: d.floor, width: d.L, height: d.W };
  }
}

/** World position of a point (u, v) on a face, `depth` behind the outer surface. */
export function faceToWorld(face: Face, d: Dims, u: number, v: number, depth = 0): Vec3 {
  const zc = d.H / 2;
  switch (face) {
    case 'front':
      return [u, -d.W / 2 + depth, zc + v];
    case 'back':
      return [-u, d.W / 2 - depth, zc + v];
    case 'right':
      return [d.L / 2 - depth, u, zc + v];
    case 'left':
      return [-d.L / 2 + depth, -u, zc + v];
    case 'lid':
      return [u, v, d.H - depth];
    case 'bottom':
      return [-u, v, depth];
  }
}

/** Inverse of faceToWorld for side faces: face coordinates of a world point. */
export function worldToFace(face: Face, d: Dims, x: number, y: number, z: number): [number, number] {
  const zc = d.H / 2;
  switch (face) {
    case 'front':
      return [x, z - zc];
    case 'back':
      return [-x, z - zc];
    case 'right':
      return [y, z - zc];
    case 'left':
      return [-y, z - zc];
    case 'lid':
      return [x, y];
    case 'bottom':
      return [-x, y];
  }
}

/** Warn when a shape of half-size (hw, hh) at (u, v) runs past the face edge. */
export function checkOnFace(
  warnings: string[],
  what: string,
  face: Face,
  d: Dims,
  u: number,
  v: number,
  hw: number,
  hh: number,
): void {
  const f = faceInfo(face, d);
  const tol = 0.01;
  if (Math.abs(u) + hw > f.width / 2 + tol || Math.abs(v) + hh > f.height / 2 + tol) {
    warnings.push(`${what} runs past the edge of the ${FACE_LABELS[face].toLowerCase()} face.`);
  }
}
