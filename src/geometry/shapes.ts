// Small solid-modelling helpers on top of Manifold.

import { M, type CrossSection, type Manifold } from './manifold';
import { ARC_SEGMENT_LENGTH } from './constants';

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

/** Number of segments for a circle of radius r: fine enough that curves print and render smooth. */
export function segs(r: number): number {
  const n = Math.ceil((2 * Math.PI * Math.max(r, 0.1)) / ARC_SEGMENT_LENGTH);
  return Math.max(32, Math.min(192, Math.ceil(n / 4) * 4));
}

export const BIG = 10000;

/** Circle of diameter d, centred at (x, y). */
export function circle(d: number, x = 0, y = 0, n?: number): CrossSection {
  const c = M().CrossSection.circle(d / 2, n ?? segs(d / 2));
  return x || y ? c.translate([x, y]) : c;
}

/** Axis-aligned rectangle from corner (x0, y0) to (x1, y1). */
export function rect(x0: number, y0: number, x1: number, y1: number): CrossSection {
  return M()
    .CrossSection.square([Math.max(x1 - x0, 1e-4), Math.max(y1 - y0, 1e-4)])
    .translate([x0, y0]);
}

/** Rectangle of size w x h centred on the origin with corner radius r. */
export function rrect(w: number, h: number, r = 0): CrossSection {
  const rr = Math.max(0, Math.min(r, w / 2 - 0.01, h / 2 - 0.01));
  if (rr < 0.05) return M().CrossSection.square([w, h], true);
  return M()
    .CrossSection.square([w - 2 * rr, h - 2 * rr], true)
    .offset(rr, 'Round', 2, segs(rr) );
}

/** Regular hexagon with the given size across flats (flats on top and bottom). */
export function hexagon(acrossFlats: number): CrossSection {
  const r = acrossFlats / 2 / Math.cos(Math.PI / 6);
  return M().CrossSection.circle(r, 6);
}

/** Polygon from a list of points. */
export function poly(points: Vec2[]): CrossSection {
  return M().CrossSection.ofPolygons([points], 'NonZero');
}

/** Extrude a 2D section between heights z0 and z1. */
export function prism(cs: CrossSection, z0: number, z1: number): Manifold {
  return cs.extrude(Math.max(z1 - z0, 1e-4)).translate([0, 0, z0]);
}

/** Axis-aligned box between two corners. */
export function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Manifold {
  return M()
    .Manifold.cube([Math.max(x1 - x0, 1e-4), Math.max(y1 - y0, 1e-4), Math.max(z1 - z0, 1e-4)])
    .translate([x0, y0, z0]);
}

/** Vertical cylinder of diameter d at (x, y) from z0 to z1. */
export function cyl(d: number, x: number, y: number, z0: number, z1: number, n?: number): Manifold {
  return M()
    .Manifold.cylinder(Math.max(z1 - z0, 1e-4), d / 2, d / 2, n ?? segs(d / 2))
    .translate([x, y, z0]);
}

/** Vertical cone/frustum from diameter d0 at z0 to d1 at z1. */
export function cone(d0: number, d1: number, x: number, y: number, z0: number, z1: number): Manifold {
  return M()
    .Manifold.cylinder(Math.max(z1 - z0, 1e-4), d0 / 2, d1 / 2, segs(Math.max(d0, d1) / 2))
    .translate([x, y, z0]);
}

/** Cylinder along the X axis, centred at (cx, y, z), length len. */
export function cylX(d: number, cx: number, y: number, z: number, len: number, n?: number): Manifold {
  return M()
    .Manifold.cylinder(len, d / 2, d / 2, n ?? segs(d / 2), true)
    .rotate([0, 90, 0])
    .translate([cx, y, z]);
}

/** Cylinder along the Y axis, centred at (x, cy, z), length len. */
export function cylY(d: number, x: number, cy: number, z: number, len: number, n?: number): Manifold {
  return M()
    .Manifold.cylinder(len, d / 2, d / 2, n ?? segs(d / 2), true)
    .rotate([90, 0, 0])
    .translate([x, cy, z]);
}

export function union(parts: (Manifold | null | undefined)[]): Manifold | null {
  const list = parts.filter((p): p is Manifold => !!p && !p.isEmpty());
  if (list.length === 0) return null;
  if (list.length === 1) return list[0];
  return M().Manifold.union(list);
}

export function union2D(parts: (CrossSection | null | undefined)[]): CrossSection | null {
  const list = parts.filter((p): p is CrossSection => !!p && !p.isEmpty());
  if (list.length === 0) return null;
  if (list.length === 1) return list[0];
  return M().CrossSection.union(list);
}

export function subtractAll(target: Manifold, cutters: (Manifold | null | undefined)[]): Manifold {
  const u = union(cutters);
  return u ? target.subtract(u) : target;
}

/** Convex hull through rings of 2D points placed at given heights. */
export function hullRings(rings: { cs: CrossSection; z: number }[]): Manifold {
  const pts: Vec3[] = [];
  for (const { cs, z } of rings) {
    for (const contour of cs.toPolygons()) {
      for (const p of contour) pts.push([p[0], p[1], z]);
    }
  }
  return M().Manifold.hull(pts);
}

/** Apply a 3x4 affine matrix given as rows to a manifold. */
export function transformRows(m: Manifold, r: number[][]): Manifold {
  // Manifold expects a column-major 4x4 matrix.
  const mat = [
    r[0][0], r[1][0], r[2][0], 0,
    r[0][1], r[1][1], r[2][1], 0,
    r[0][2], r[1][2], r[2][2], 0,
    r[0][3], r[1][3], r[2][3], 1,
  ];
  return m.transform(mat as unknown as Parameters<Manifold['transform']>[0]);
}
