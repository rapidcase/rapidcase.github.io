// Snapping for the measure tool: nearest vertex, a point on a flat face (with
// its plane), or the centre of a face / round feature (hole, rounded corner).
// Works on the preview meshes, which are indexed and manifold.

import * as THREE from 'three';

export type SnapMode = 'vertex' | 'face' | 'center';

export interface Pick {
  kind: SnapMode;
  /** World position. */
  point: THREE.Vector3;
  /** World normal of the face (face picks, flat-face centres). */
  normal?: THREE.Vector3;
  /** Radius and axis (world) when the centre of a round feature was picked. */
  radius?: number;
  axis?: THREE.Vector3;
  /** The picked flat face as world-space triangles (x,y,z × 3 per triangle), for highlighting. */
  face?: Float32Array;
  /** Identifies the picked face or curve, so hover highlights are only rebuilt when it changes. */
  key?: string;
}

interface Group {
  normal: THREE.Vector3;
  tris: number[];
  area: number;
  centroid: THREE.Vector3;
  /** Width of the face across its shorter direction. */
  minor: number;
}

interface Topology {
  pos: THREE.BufferAttribute;
  idx: ArrayLike<number>;
  normals: Float32Array;
  neighbors: Int32Array;
  group: Int32Array;
  groups: Group[];
}

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();

function vert(pos: THREE.BufferAttribute, i: number, out: THREE.Vector3) {
  return out.set(pos.getX(i), pos.getY(i), pos.getZ(i));
}

function topology(geom: THREE.BufferGeometry): Topology {
  const cached = geom.userData.topology as Topology | undefined;
  if (cached) return cached;
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  const idx = geom.getIndex()!.array;
  const T = idx.length / 3;
  const V = pos.count;
  const normals = new Float32Array(T * 3);
  const areas = new Float32Array(T);
  for (let t = 0; t < T; t++) {
    vert(pos, idx[t * 3], tmpA);
    vert(pos, idx[t * 3 + 1], tmpB);
    vert(pos, idx[t * 3 + 2], tmpC);
    tmpB.sub(tmpA);
    tmpC.sub(tmpA);
    tmpB.cross(tmpC);
    areas[t] = tmpB.length() / 2;
    tmpB.normalize();
    normals.set([tmpB.x, tmpB.y, tmpB.z], t * 3);
  }
  // Triangle neighbours across each edge.
  const edges = new Map<number, number>();
  const neighbors = new Int32Array(T * 3).fill(-1);
  for (let t = 0; t < T; t++) {
    for (let k = 0; k < 3; k++) {
      const a = idx[t * 3 + k];
      const b = idx[t * 3 + ((k + 1) % 3)];
      const key = Math.min(a, b) * V + Math.max(a, b);
      const other = edges.get(key);
      if (other === undefined) edges.set(key, t * 3 + k);
      else {
        neighbors[t * 3 + k] = Math.floor(other / 3);
        neighbors[other] = t;
      }
    }
  }
  // Group triangles into flat faces.
  const group = new Int32Array(T).fill(-1);
  const groups: Group[] = [];
  const n0 = new THREE.Vector3();
  for (let s = 0; s < T; s++) {
    if (group[s] >= 0) continue;
    const gi = groups.length;
    n0.set(normals[s * 3], normals[s * 3 + 1], normals[s * 3 + 2]);
    const p0 = vert(pos, idx[s * 3], new THREE.Vector3());
    const tris: number[] = [];
    const stack = [s];
    group[s] = gi;
    while (stack.length) {
      const t = stack.pop()!;
      tris.push(t);
      for (let k = 0; k < 3; k++) {
        const nb = neighbors[t * 3 + k];
        if (nb < 0 || group[nb] >= 0) continue;
        const dot = n0.x * normals[nb * 3] + n0.y * normals[nb * 3 + 1] + n0.z * normals[nb * 3 + 2];
        if (dot < 0.99995) continue;
        vert(pos, idx[nb * 3], tmpA).sub(p0);
        if (Math.abs(tmpA.dot(n0)) > 1e-3) continue;
        group[nb] = gi;
        stack.push(nb);
      }
    }
    // Area-weighted centroid and the face's narrow width (2D principal axes).
    const centroid = new THREE.Vector3();
    let area = 0;
    const vs = new Set<number>();
    for (const t of tris) {
      vert(pos, idx[t * 3], tmpA);
      vert(pos, idx[t * 3 + 1], tmpB);
      vert(pos, idx[t * 3 + 2], tmpC);
      const c = tmpA.add(tmpB).add(tmpC).multiplyScalar(1 / 3);
      centroid.addScaledVector(c, areas[t]);
      area += areas[t];
      vs.add(idx[t * 3]).add(idx[t * 3 + 1]).add(idx[t * 3 + 2]);
    }
    if (area > 0) centroid.multiplyScalar(1 / area);
    groups.push({ normal: n0.clone(), tris, area, centroid, minor: minorWidth(pos, [...vs], n0) });
  }
  const topo = { pos, idx, normals, neighbors, group, groups };
  geom.userData.topology = topo;
  return topo;
}

function planeBasis(n: THREE.Vector3): [THREE.Vector3, THREE.Vector3] {
  const u = Math.abs(n.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  u.sub(n.clone().multiplyScalar(u.dot(n))).normalize();
  return [u, n.clone().cross(u)];
}

function minorWidth(pos: THREE.BufferAttribute, verts: number[], n: THREE.Vector3): number {
  const [u, v] = planeBasis(n);
  const pts = verts.map((i) => {
    const p = vert(pos, i, tmpA);
    return [p.dot(u), p.dot(v)];
  });
  const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of pts) {
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
    sxy += (x - mx) * (y - my);
  }
  // Direction of least spread.
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy) + Math.PI / 2;
  const dx = Math.cos(ang), dy = Math.sin(ang);
  let lo = Infinity, hi = -Infinity;
  for (const [x, y] of pts) {
    const p = x * dx + y * dy;
    lo = Math.min(lo, p);
    hi = Math.max(hi, p);
  }
  return hi - lo;
}

/** Neighbouring faces and the length of the boundary shared with each. */
function groupNeighbors(topo: Topology, g: number): Map<number, number> {
  const out = new Map<number, number>();
  const { pos, idx } = topo;
  for (const t of topo.groups[g].tris) {
    for (let k = 0; k < 3; k++) {
      const nb = topo.neighbors[t * 3 + k];
      if (nb < 0 || topo.group[nb] === g) continue;
      const len = vert(pos, idx[t * 3 + k], tmpA).distanceTo(vert(pos, idx[t * 3 + ((k + 1) % 3)], tmpB));
      out.set(topo.group[nb], (out.get(topo.group[nb]) ?? 0) + len);
    }
  }
  return out;
}

const SMALL_ANGLE = Math.cos((35 * Math.PI) / 180);
const TINY_ANGLE = Math.cos((0.5 * Math.PI) / 180);

/**
 * One facet of a curved surface: a narrow face joined along its long side to a
 * neighbour at a shallow angle. (A thin flat strip that only meets a curve at
 * its short ends, like the edge of a lid next to a rounded corner, is not.)
 */
function isFacet(topo: Topology, g: number): boolean {
  const minor = topo.groups[g].minor;
  if (minor > 4) return false;
  const n = topo.groups[g].normal;
  for (const [nb, shared] of groupNeighbors(topo, g)) {
    const d = n.dot(topo.groups[nb].normal);
    if (d > SMALL_ANGLE && d < TINY_ANGLE && shared > 1.5 * minor) return true;
  }
  return false;
}

/** Centre and radius of the curved surface containing triangle `tri`, in local coordinates. */
function curvedCenter(geom: THREE.BufferGeometry, topo: Topology, tri: number): { point: THREE.Vector3; radius: number; axis: THREE.Vector3; key: string } | null {
  const start = topo.group[tri];
  if (!isFacet(topo, start)) return null;
  const region = new Set([start]);
  const queue = [start];
  while (queue.length && region.size < 2000) {
    const g = queue.shift()!;
    for (const nb of groupNeighbors(topo, g).keys()) {
      if (region.has(nb)) continue;
      if (topo.groups[g].normal.dot(topo.groups[nb].normal) < SMALL_ANGLE) continue;
      if (!isFacet(topo, nb)) continue;
      region.add(nb);
      queue.push(nb);
    }
  }
  if (region.size < 2) return null;
  const list = [...region].map((g) => topo.groups[g]);
  const n0 = list[0].normal;
  let best = list[0].normal;
  let bestLen = 0;
  for (const g of list) {
    const l = tmpA.copy(n0).cross(g.normal).length();
    if (l > bestLen) {
      bestLen = l;
      best = g.normal;
    }
  }
  if (bestLen < 0.05) return null;
  const axis = n0.clone().cross(best).normalize();
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  const idx = geom.getIndex()!.array;
  const vs = new Set<number>();
  for (const g of list) for (const t of g.tris) vs.add(idx[t * 3]).add(idx[t * 3 + 1]).add(idx[t * 3 + 2]);
  const pts = [...vs].map((i) => vert(pos, i, new THREE.Vector3()));
  const mean = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
  const [u, v] = planeBasis(axis);
  // Algebraic (Kasa) circle fit in the plane across the axis.
  let sxx = 0, sxy = 0, syy = 0, sx = 0, sy = 0, sz = 0, sxz = 0, syz = 0;
  const n = pts.length;
  for (const p of pts) {
    const d = tmpB.copy(p).sub(mean);
    const x = d.dot(u);
    const y = d.dot(v);
    const z = x * x + y * y;
    sxx += x * x;
    sxy += x * y;
    syy += y * y;
    sx += x;
    sy += y;
    sz += z;
    sxz += x * z;
    syz += y * z;
  }
  const A = [
    [sxx, sxy, sx],
    [sxy, syy, sy],
    [sx, sy, n],
  ];
  const sol = solve3(A, [-sxz, -syz, -sz]);
  if (!sol) return null;
  const [D, E, F] = sol;
  const cx = -D / 2;
  const cy = -E / 2;
  const r2 = cx * cx + cy * cy - F;
  if (!(r2 > 0)) return null;
  const point = mean.clone().addScaledVector(u, cx).addScaledVector(v, cy);
  return { point, radius: Math.sqrt(r2), axis, key: `c${start}` };
}

/** World-space triangles of one flat face. */
function faceTriangles(geom: THREE.BufferGeometry, g: Group, mw: THREE.Matrix4): Float32Array {
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  const idx = geom.getIndex()!.array;
  const out = new Float32Array(g.tris.length * 9);
  let o = 0;
  for (const t of g.tris) {
    for (let k = 0; k < 3; k++) {
      vert(pos, idx[t * 3 + k], tmpA).applyMatrix4(mw);
      out[o++] = tmpA.x;
      out[o++] = tmpA.y;
      out[o++] = tmpA.z;
    }
  }
  return out;
}

function solve3(A: number[][], b: number[]): number[] | null {
  const m = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-12) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      for (let k = c; k < 4; k++) m[r][k] -= f * m[c][k];
    }
  }
  return [m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2]];
}

/** Snap a ray hit on `mesh` according to the mode. Returns world coordinates. */
export function snapHit(mesh: THREE.Mesh, hit: THREE.Intersection, mode: SnapMode): Pick | null {
  const geom = mesh.geometry as THREE.BufferGeometry;
  if (hit.faceIndex == null || !geom.getIndex()) return null;
  const tri = hit.faceIndex;
  const mw = mesh.matrixWorld;
  const nm = new THREE.Matrix3().getNormalMatrix(mw);
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  const idx = geom.getIndex()!.array;
  if (mode === 'vertex') {
    let best: THREE.Vector3 | null = null;
    let bestD = Infinity;
    for (let k = 0; k < 3; k++) {
      const p = vert(pos, idx[tri * 3 + k], new THREE.Vector3()).applyMatrix4(mw);
      const dd = p.distanceTo(hit.point);
      if (dd < bestD) {
        bestD = dd;
        best = p;
      }
    }
    return best ? { kind: 'vertex', point: best } : null;
  }
  const topo = topology(geom);
  const gi = topo.group[tri];
  const g = topo.groups[gi];
  const normal = g.normal.clone().applyMatrix3(nm).normalize();
  const key = `${mesh.uuid}:${gi}`;
  if (mode === 'face') return { kind: 'face', point: hit.point.clone(), normal, face: faceTriangles(geom, g, mw), key };
  const curved = curvedCenter(geom, topo, tri);
  if (curved) {
    return {
      kind: 'center',
      point: curved.point.applyMatrix4(mw),
      radius: curved.radius,
      axis: curved.axis.applyMatrix3(nm).normalize(),
      key: `${mesh.uuid}:${curved.key}`,
    };
  }
  return { kind: 'center', point: g.centroid.clone().applyMatrix4(mw), normal, face: faceTriangles(geom, g, mw), key };
}

export interface MeasureResult {
  distance: number;
  dx: number;
  dy: number;
  dz: number;
  /** Perpendicular distance: between two parallel faces, or from a point to a face. */
  planeGap?: number;
  planeGapLabel?: string;
  /** Endpoints of the line to draw (the perpendicular when there is one). */
  from: THREE.Vector3;
  to: THREE.Vector3;
}

export function measure(a: Pick, b: Pick): MeasureResult {
  const d = b.point.clone().sub(a.point);
  const r: MeasureResult = { distance: d.length(), dx: Math.abs(d.x), dy: Math.abs(d.y), dz: Math.abs(d.z), from: a.point, to: b.point };
  const isFace = (p: Pick) => p.kind === 'face' && !!p.normal;
  if (isFace(a) && isFace(b)) {
    if (Math.abs(a.normal!.dot(b.normal!)) > 0.9998) {
      // Parallel faces: drop a perpendicular from A onto B's plane.
      const gap = d.dot(b.normal!);
      r.planeGap = Math.abs(gap);
      r.planeGapLabel = 'Face gap';
      r.to = a.point.clone().addScaledVector(b.normal!, gap);
    }
  } else if (isFace(a) || isFace(b)) {
    // A point and a face: perpendicular from the point to the face's plane.
    const f = isFace(a) ? a : b;
    const q = isFace(a) ? b : a;
    const gap = q.point.clone().sub(f.point).dot(f.normal!);
    r.planeGap = Math.abs(gap);
    r.planeGapLabel = 'To face';
    r.from = q.point;
    r.to = q.point.clone().addScaledVector(f.normal!, -gap);
  }
  return r;
}
