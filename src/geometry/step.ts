// STEP (ISO 10303-21, AP214) export. Each part becomes a closed solid
// (MANIFOLD_SOLID_BREP) made of planar faces. Coplanar triangles are merged
// into single faces (with holes where needed), so flat walls arrive in CAD as
// one face; curved surfaces stay faceted. Units: millimetres.

import type { MeshData } from './mesh';

export interface StepPart {
  name: string;
  mesh: MeshData;
}

export interface StepOptions {
  /** Merge coplanar triangles into single faces (smaller, cleaner file). */
  mergeFaces: boolean;
  /** Product name written into the file. */
  product: string;
}

type V3 = [number, number, number];

/** STEP real: always has a decimal point, no exponent for normal sizes. */
function num(x: number): string {
  if (!Number.isFinite(x) || Math.abs(x) < 1e-12) return '0.';
  let s = x.toFixed(6).replace(/0+$/, '');
  if (s === '-0.') s = '0.';
  return s;
}

function str(s: string): string {
  return `'${s.replace(/'/g, "''").replace(/[^\x20-\x7e]/g, '_')}'`;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** One planar face: an outer loop and optional hole loops, as vertex index lists. */
interface PlanarFace {
  normal: V3;
  origin: V3;
  loops: number[][]; // first = outer
}

function vertex(mesh: MeshData, i: number): V3 {
  const p = mesh.positions;
  return [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
}

function triangleFaces(mesh: MeshData, tris: number[]): PlanarFace[] {
  const idx = mesh.indices;
  const out: PlanarFace[] = [];
  for (const t of tris) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    const pa = vertex(mesh, a);
    const n = cross(sub(vertex(mesh, b), pa), sub(vertex(mesh, c), pa));
    if (len(n) < 1e-14) continue; // degenerate sliver
    out.push({ normal: norm(n), origin: pa, loops: [[a, b, c]] });
  }
  return out;
}

/** Split the mesh into planar faces, merging coplanar neighbours when asked. */
function planarFaces(mesh: MeshData, merge: boolean): PlanarFace[] {
  const idx = mesh.indices;
  const T = idx.length / 3;
  const all = Array.from({ length: T }, (_, i) => i);
  if (!merge) return triangleFaces(mesh, all);

  const V = mesh.positions.length / 3;
  const normals: V3[] = [];
  const areas: number[] = [];
  for (let t = 0; t < T; t++) {
    const pa = vertex(mesh, idx[t * 3]);
    const n = cross(sub(vertex(mesh, idx[t * 3 + 1]), pa), sub(vertex(mesh, idx[t * 3 + 2]), pa));
    areas.push(len(n) / 2);
    normals.push(norm(n));
  }
  // Half-edge twins.
  const key = (a: number, b: number) => a * V + b;
  const halfToTri = new Map<number, number>();
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) halfToTri.set(key(idx[t * 3 + k], idx[t * 3 + ((k + 1) % 3)]), t);

  const group = new Int32Array(T).fill(-1);
  const groups: number[][] = [];
  for (let s = 0; s < T; s++) {
    if (group[s] >= 0 || areas[s] < 1e-14) continue;
    const gi = groups.length;
    const n0 = normals[s];
    const p0 = vertex(mesh, idx[s * 3]);
    const tris: number[] = [];
    const stack = [s];
    group[s] = gi;
    while (stack.length) {
      const t = stack.pop()!;
      tris.push(t);
      for (let k = 0; k < 3; k++) {
        const nb = halfToTri.get(key(idx[t * 3 + ((k + 1) % 3)], idx[t * 3 + k]));
        if (nb === undefined || group[nb] >= 0 || areas[nb] < 1e-14) continue;
        if (dot(n0, normals[nb]) < 0.999999) continue;
        let flat = true;
        for (let j = 0; j < 3; j++) if (Math.abs(dot(sub(vertex(mesh, idx[nb * 3 + j]), p0), n0)) > 1e-5) flat = false;
        if (!flat) continue;
        group[nb] = gi;
        stack.push(nb);
      }
    }
    groups.push(tris);
  }

  const faces: PlanarFace[] = [];
  for (let gi = 0; gi < groups.length; gi++) {
    const tris = groups[gi];
    if (tris.length === 1) {
      faces.push(...triangleFaces(mesh, tris));
      continue;
    }
    // Boundary half-edges: those whose twin lies in another face.
    const next = new Map<number, number>();
    let pinched = false;
    for (const t of tris) {
      for (let k = 0; k < 3; k++) {
        const a = idx[t * 3 + k];
        const b = idx[t * 3 + ((k + 1) % 3)];
        const twin = halfToTri.get(key(b, a));
        if (twin !== undefined && group[twin] === gi) continue;
        if (next.has(a)) pinched = true;
        next.set(a, b);
      }
    }
    if (pinched) {
      // A vertex where the boundary touches itself: keep this face as triangles.
      faces.push(...triangleFaces(mesh, tris));
      continue;
    }
    const loops: number[][] = [];
    const seen = new Set<number>();
    let broken = false;
    for (const startV of next.keys()) {
      if (seen.has(startV)) continue;
      const loop: number[] = [];
      let v = startV;
      while (!seen.has(v)) {
        seen.add(v);
        loop.push(v);
        const nv = next.get(v);
        if (nv === undefined) {
          broken = true;
          break;
        }
        v = nv;
      }
      if (broken || v !== startV || loop.length < 3) {
        broken = true;
        break;
      }
      loops.push(loop);
    }
    if (broken || loops.length === 0) {
      faces.push(...triangleFaces(mesh, tris));
      continue;
    }
    // Area-weighted face normal, then put the outer loop (positive area) first.
    const n: V3 = [0, 0, 0];
    for (const t of tris) {
      n[0] += normals[t][0] * areas[t];
      n[1] += normals[t][1] * areas[t];
      n[2] += normals[t][2] * areas[t];
    }
    const fn = norm(n);
    const signedArea = (loop: number[]) => {
      const acc: V3 = [0, 0, 0];
      const o = vertex(mesh, loop[0]);
      for (let i = 1; i + 1 < loop.length; i++) {
        const c = cross(sub(vertex(mesh, loop[i]), o), sub(vertex(mesh, loop[i + 1]), o));
        acc[0] += c[0];
        acc[1] += c[1];
        acc[2] += c[2];
      }
      return dot(acc, fn) / 2;
    };
    const withArea = loops.map((l) => ({ l, a: signedArea(l) }));
    const outer = withArea.reduce((best, x) => (x.a > best.a ? x : best));
    if (outer.a <= 0) {
      faces.push(...triangleFaces(mesh, tris));
      continue;
    }
    faces.push({ normal: fn, origin: vertex(mesh, outer.l[0]), loops: [outer.l, ...withArea.filter((x) => x !== outer).map((x) => x.l)] });
  }
  return faces;
}

/** Build a STEP file containing one solid per part. */
export function toStep(parts: StepPart[], opts: StepOptions): string {
  const lines: string[] = [];
  let id = 0;
  const add = (entity: string): number => {
    id += 1;
    lines.push(`#${id}=${entity};`);
    return id;
  };

  const appCtx = add(`APPLICATION_CONTEXT('core data for automotive mechanical design processes')`);
  add(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#${appCtx})`);
  const prodCtx = add(`PRODUCT_CONTEXT('',#${appCtx},'mechanical')`);
  const product = add(`PRODUCT(${str(opts.product)},${str(opts.product)},'',(#${prodCtx}))`);
  const pdf = add(`PRODUCT_DEFINITION_FORMATION('','',#${product})`);
  const pdCtx = add(`PRODUCT_DEFINITION_CONTEXT('part definition',#${appCtx},'design')`);
  const pd = add(`PRODUCT_DEFINITION('design','',#${pdf},#${pdCtx})`);
  const pds = add(`PRODUCT_DEFINITION_SHAPE('','',#${pd})`);
  const lenUnit = add(`(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))`);
  const angUnit = add(`(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))`);
  const solUnit = add(`(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())`);
  const unc = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-05),#${lenUnit},'distance_accuracy_value','confusion accuracy')`);
  const ctx = add(
    `(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${unc}))GLOBAL_UNIT_ASSIGNED_CONTEXT((#${lenUnit},#${angUnit},#${solUnit}))REPRESENTATION_CONTEXT('Context3D','3D context'))`,
  );
  const origin = add(`CARTESIAN_POINT('',(0.,0.,0.))`);
  const zDir = add(`DIRECTION('',(0.,0.,1.))`);
  const xDir = add(`DIRECTION('',(1.,0.,0.))`);
  const worldAxis = add(`AXIS2_PLACEMENT_3D('',#${origin},#${zDir},#${xDir})`);

  const solids: number[] = [];
  for (const part of parts) {
    const mesh = part.mesh;
    const faces = planarFaces(mesh, opts.mergeFaces);
    const pointId = new Map<number, number>();
    const vertexId = new Map<number, number>();
    const edgeId = new Map<string, number>(); // undirected "lo,hi" -> EDGE_CURVE
    const vtx = (i: number): number => {
      let v = vertexId.get(i);
      if (v === undefined) {
        const p = vertex(mesh, i);
        const pt = add(`CARTESIAN_POINT('',(${num(p[0])},${num(p[1])},${num(p[2])}))`);
        pointId.set(i, pt);
        v = add(`VERTEX_POINT('',#${pt})`);
        vertexId.set(i, v);
      }
      return v;
    };
    const edge = (a: number, b: number): number => {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const k = `${lo},${hi}`;
      let e = edgeId.get(k);
      if (e === undefined) {
        const va = vtx(lo);
        const vb = vtx(hi);
        const pa = vertex(mesh, lo);
        const d = sub(vertex(mesh, hi), pa);
        const dir = norm(d);
        const dirId = add(`DIRECTION('',(${num(dir[0])},${num(dir[1])},${num(dir[2])}))`);
        const vec = add(`VECTOR('',#${dirId},${num(len(d))})`);
        const line = add(`LINE('',#${pointId.get(lo)},#${vec})`);
        e = add(`EDGE_CURVE('',#${va},#${vb},#${line},.T.)`);
        edgeId.set(k, e);
      }
      // Oriented along the curve when walking lo -> hi.
      return add(`ORIENTED_EDGE('',*,*,#${e},${a === lo ? '.T.' : '.F.'})`);
    };

    const faceIds: number[] = [];
    for (const f of faces) {
      const bounds: number[] = [];
      f.loops.forEach((loop, li) => {
        const oriented = loop.map((a, i) => `#${edge(a, loop[(i + 1) % loop.length])}`);
        const el = add(`EDGE_LOOP('',(${oriented.join(',')}))`);
        bounds.push(add(`${li === 0 ? 'FACE_OUTER_BOUND' : 'FACE_BOUND'}('',#${el},.T.)`));
      });
      // Plane through the face, normal pointing out of the solid.
      const n = f.normal;
      const ref = norm(Math.abs(n[0]) < 0.9 ? cross(n, [1, 0, 0]) : cross(n, [0, 1, 0]));
      const op = add(`CARTESIAN_POINT('',(${num(f.origin[0])},${num(f.origin[1])},${num(f.origin[2])}))`);
      const nd = add(`DIRECTION('',(${num(n[0])},${num(n[1])},${num(n[2])}))`);
      const rd = add(`DIRECTION('',(${num(ref[0])},${num(ref[1])},${num(ref[2])}))`);
      const ax = add(`AXIS2_PLACEMENT_3D('',#${op},#${nd},#${rd})`);
      const plane = add(`PLANE('',#${ax})`);
      faceIds.push(add(`ADVANCED_FACE('',(${bounds.map((b) => `#${b}`).join(',')}),#${plane},.T.)`));
    }
    const shell = add(`CLOSED_SHELL('',(${faceIds.map((f) => `#${f}`).join(',')}))`);
    solids.push(add(`MANIFOLD_SOLID_BREP(${str(part.name)},#${shell})`));
  }

  const rep = add(`ADVANCED_BREP_SHAPE_REPRESENTATION(${str(opts.product)},(${[...solids, worldAxis].map((s) => `#${s}`).join(',')}),#${ctx})`);
  add(`SHAPE_DEFINITION_REPRESENTATION(#${pds},#${rep})`);

  const stamp = new Date().toISOString().slice(0, 19);
  const header = [
    'ISO-10303-21;',
    'HEADER;',
    "FILE_DESCRIPTION(('RapidCase enclosure'),'2;1');",
    `FILE_NAME(${str(`${opts.product}.step`)},'${stamp}',(''),(''),'RapidCase','RapidCase','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
    'ENDSEC;',
    'DATA;',
  ];
  return [...header, ...lines, 'ENDSEC;', 'END-ISO-10303-21;', ''].join('\n');
}
