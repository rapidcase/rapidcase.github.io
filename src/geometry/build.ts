// Assembles every feature into printable parts. Pure geometry: no UI code.

import type { Config } from '../model/types';
import type { Manifold } from './manifold';
import type { BuildContext, PartPlace } from './context';
import { deriveDims, type Dims } from './dims';
import { buildShells, cavitySection, envelope } from './lids';
import { addCutouts, addVents } from './cutouts';
import { addDividers, addPcb } from './pcb';
import { addMounting } from './mounting';
import { addExtras } from './extras';
import { prism, union } from './shapes';

export type PartRole = 'base' | 'lid' | 'extra' | 'ghost';

export interface ModelPart {
  name: string;
  label: string;
  role: PartRole;
  manifold: Manifold;
  /** Same part oriented flat for printing, centred, resting on Z = 0. */
  print: () => Manifold;
  color: string;
  exportable: boolean;
  /** Preview placement for extra parts. */
  place?: PartPlace;
}

export interface Model {
  parts: ModelPart[];
  warnings: string[];
  dims: Dims;
}

/**
 * Centre a part on the bed at Z = 0. `simplify` collapses zero-length edges
 * left where solids touch exactly, so the STL has no coincident vertices
 * once it is welded by position (as slicers do).
 */
function restOnBed(m: Manifold): Manifold {
  const s = m.simplify(1e-4);
  const b = s.boundingBox();
  return s.translate([-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2, -b.min[2]]);
}

export function buildModel(cfg: Config): Model {
  const d = deriveDims(cfg);
  const ctx: BuildContext = {
    cfg,
    d,
    warnings: [],
    baseAdd: [],
    internals: [],
    baseSub: [],
    lidAdd: [],
    lidSub: [],
    allSub: [],
    extraParts: [],
    ghosts: [],
    bossFootprint: null,
  };

  const env = envelope(d);
  const shells = buildShells(ctx, env);

  addCutouts(ctx);
  addVents(ctx);
  addPcb(ctx);
  addDividers(ctx);
  addMounting(ctx);
  addExtras(ctx);

  let base = shells.base;
  const internals = union(ctx.internals);
  if (internals) {
    const clip = prism(cavitySection(d).offset(0.01), d.floor - 0.5, d.Hb - d.c);
    let inner = internals.intersect(clip);
    if (shells.keepout) inner = inner.subtract(shells.keepout);
    base = base.add(inner);
  }
  const baseAdd = union(ctx.baseAdd);
  if (baseAdd) base = base.add(baseAdd);
  const allSub = union(ctx.allSub);
  const baseSub = union([...ctx.baseSub, allSub]);
  if (baseSub) base = base.subtract(baseSub);

  let lid = shells.lid;
  const lidAdd = union(ctx.lidAdd);
  if (lidAdd) lid = lid.add(lidAdd);
  const lidSub = union([...ctx.lidSub, allSub]);
  if (lidSub) lid = lid.subtract(lidSub);

  for (const [name, m] of [
    ['Base', base],
    ['Lid', lid],
  ] as const) {
    const st = m.status();
    if (st !== 'NoError') throw new Error(`${name} geometry failed (${st}).`);
    if (m.isEmpty()) throw new Error(`${name} came out empty.`);
  }

  const parts: ModelPart[] = [
    { name: 'base', label: 'Base', role: 'base', manifold: base, print: () => restOnBed(base), color: '#5b8fd9', exportable: true },
    {
      name: 'lid',
      label: 'Lid',
      role: 'lid',
      manifold: lid,
      print: () => restOnBed(lid.rotate([180, 0, 0])),
      color: '#9cc0f2',
      exportable: true,
    },
  ];
  for (const e of ctx.extraParts) {
    parts.push({
      name: e.name,
      label: e.label,
      role: 'extra',
      manifold: e.manifold,
      print: () => restOnBed(e.print),
      color: e.color,
      exportable: true,
      place: e.place,
    });
  }
  for (const g of ctx.ghosts) {
    parts.push({ name: g.name, label: g.label, role: 'ghost', manifold: g.manifold, print: () => g.manifold, color: g.color, exportable: false });
  }
  return { parts, warnings: ctx.warnings, dims: d };
}
