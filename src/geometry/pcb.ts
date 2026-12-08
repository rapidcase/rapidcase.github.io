// PCB standoffs, board presets (standoffs, corner guides, port cutouts, board
// preview) and internal dividers.

import type { Fastener, PlacedBoard } from '../model/types';
import { findBoard, type BoardPreset } from '../data/boards';
import { findCutoutPreset } from '../data/cutoutPresets';
import { SCREWS, bossHoleDiameter, minBossDiameter } from '../data/fasteners';
import { M, type CrossSection, type Manifold } from './manifold';
import type { BuildContext } from './context';
import { fmt } from './dims';
import { FACE_LABELS } from './faces';
import { boardHalfExtents, boardPortPlacements, boardToWorld } from './boardMath';
import { addOneCutout } from './cutouts';
import { box, circle, cyl, hexagon, prism, rect, subtractAll, union, union2D } from './shapes';

function placeBoard2D(pl: PlacedBoard, b: BoardPreset, cs: CrossSection): CrossSection {
  return cs.translate([-b.length / 2, -b.width / 2]).rotate(pl.rotation).translate([pl.x, pl.y]);
}

/** Board supports described independently of where they are built (box floor or test plate). */
interface Mounts {
  standoffs: { x: number; y: number; h: number; outer: number; screw: Fastener }[];
  /** 2D shapes with heights above the floor (corner guides and ledges). */
  blocks: { cs: CrossSection; h: number }[];
}

/** Build the supports on a floor whose top is at `floorZ`. */
function buildMounts(m: Mounts, floorZ: number): { solids: Manifold[]; holes: Manifold[] } {
  const solids: Manifold[] = [];
  const holes: Manifold[] = [];
  for (const { x, y, h, outer, screw: f } of m.standoffs) {
    const s = SCREWS[f.size];
    const holeD = bossHoleDiameter(f.type, f.size);
    const top = floorZ + h;
    solids.push(cyl(outer, x, y, floorZ - 0.01, top));
    if (f.type === 'selftap') holes.push(cyl(holeD, x, y, Math.max(floorZ + 0.6, top - 12), top + 1));
    else if (f.type === 'insert') {
      holes.push(cyl(holeD, x, y, top - s.insertDepth - 0.5, top + 1));
      holes.push(cyl(s.clearance, x, y, floorZ + 0.6, top));
    } else {
      holes.push(cyl(s.clearance, x, y, -1, top + 1));
      holes.push(prism(hexagon(s.nutAF + 0.3).translate([x, y]), -1, s.nutThickness + 0.3));
    }
  }
  for (const b of m.blocks) solids.push(prism(b.cs, floorZ - 0.01, floorZ + b.h));
  return { solids, holes };
}

/** Thin plate carrying only the board supports, to test-fit a board using little filament. */
function addTestPrint(ctx: BuildContext, m: Mounts): void {
  const { d, cfg, warnings } = ctx;
  if (m.standoffs.length === 0 && m.blocks.length === 0) {
    warnings.push('The PCB test print needs standoffs or a board preset.');
    return;
  }
  const plateT = 1.2;
  const rim = 3;
  const footprint = union2D([
    ...m.standoffs.map((so) => circle(so.outer + 2 * rim, so.x, so.y)),
    ...m.blocks.map((b) => b.cs.offset(rim, 'Round')),
  ])!;
  const outline = footprint.hull();
  // Keep a rim around the edge and pads under the supports; open the middle to save filament.
  const ring = outline.subtract(outline.offset(-6, 'Round'));
  const pads = union2D([ring, footprint, ...connectors(m, rim)])!;
  const { solids, holes } = buildMounts(m, plateT);
  const part = subtractAll(union([prism(pads.intersect(outline), 0, plateT), ...solids])!, holes);
  const b = outline.bounds();
  const flange = cfg.mounting.flanges.enabled && cfg.mounting.flanges.sides === 'sides' ? cfg.mounting.flanges.width : 0;
  const shown = part.translate([0, -(d.W / 2 + flange + 12) - b.max[1], 0]);
  ctx.extraParts.push({ name: 'pcb-test', label: 'PCB test print', manifold: shown, print: part, color: '#c9a227', place: 'aside' });
}

/** Thin ribs from every support to the centre, so open-frame test plates stay in one piece. */
function connectors(m: Mounts, rim: number): CrossSection[] {
  const pts = m.standoffs.map((so) => [so.x, so.y] as [number, number]);
  // A block can be several separate pieces (corner guides): reach each one, not the empty middle between them.
  for (const b of m.blocks) {
    for (const piece of b.cs.decompose()) {
      const bb = piece.bounds();
      pts.push([(bb.min[0] + bb.max[0]) / 2, (bb.min[1] + bb.max[1]) / 2]);
    }
  }
  if (pts.length < 2) return [];
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  return pts.map(([x, y]) => M().CrossSection.hull([circle(rim, x, y), circle(rim, cx, cy)]));
}

export function addPcb(ctx: BuildContext): void {
  const { d, cfg, warnings } = ctx;
  const p = cfg.pcb;
  const what = (f: Fastener) => `${f.size} ${f.type === 'insert' ? 'inserts' : f.type === 'nut' ? 'nut traps' : 'screws'}`;

  const mounts: Mounts = { standoffs: [], blocks: [] };
  const standoffTooTall = (h: number) => d.floor + h > d.Hb - d.c;

  p.standoffs.forEach((so, i) => {
    if (so.height < 1) {
      warnings.push(`Standoff #${i + 1} is lower than 1 mm and was skipped.`);
      return;
    }
    if (standoffTooTall(so.height)) warnings.push(`Standoff #${i + 1} is taller than the inside and was cut short.`);
    if (Math.abs(so.x) > d.iL / 2 || Math.abs(so.y) > d.iW / 2) warnings.push(`Standoff #${i + 1} is outside the box.`);
    const f = so.screw;
    const minD = minBossDiameter(f.type, f.size);
    if (so.diameter < minD) warnings.push(`Standoff #${i + 1} was widened to ${fmt(minD)} to fit ${what(f)}.`);
    if (f.type === 'insert' && so.height < SCREWS[f.size].insertDepth + 1) warnings.push(`Standoff #${i + 1} is too short for a heat-set insert.`);
    mounts.standoffs.push({ x: so.x, y: so.y, h: so.height, outer: Math.max(so.diameter, minD), screw: f });
  });

  // Every placed board: standoffs (or corner guides), port cutouts and a preview.
  p.boards.forEach((pl, bi) => {
    const b = findBoard(pl.preset);
    if (!b) return;
    // Number boards in messages when the same preset is used more than once.
    const same = p.boards.filter((o) => o.preset === pl.preset).length > 1;
    const name = same ? `${b.name} (#${bi + 1})` : b.name;
    const h = pl.standoffHeight;
    if (h < 1) warnings.push(`${name}: standoffs must be at least 1 mm tall.`);
    const [hx, hy] = boardHalfExtents(pl, b);
    if (Math.abs(pl.x) + hx > d.iL / 2 + 0.01 || Math.abs(pl.y) + hy > d.iW / 2 + 0.01) {
      warnings.push(`${name} does not fit inside the box at this position.`);
    }
    const pcbTop = d.floor + h + pl.pcbThickness;
    if (pcbTop > d.Hb - 1) warnings.push(`${name} sits above the top of the inside: lower the standoffs or make the box taller.`);

    if (b.holes.length > 0 && h >= 1) {
      const f = pl.screw;
      const s = SCREWS[f.size];
      const minD = minBossDiameter(f.type, f.size);
      if (pl.standoffDiameter < minD) warnings.push(`${name}: standoffs were widened to ${fmt(minD)} to fit ${what(f)}.`);
      const smallest = Math.min(...b.holes.map((hh) => hh.d));
      if (s.clearance - 0.4 > smallest) {
        warnings.push(`${f.size} screws are too big for the ${fmt(smallest)} holes on the ${name}${b.screw && b.screw !== f.size ? `; use ${b.screw}` : ''}.`);
      }
      if (f.type === 'insert' && h < s.insertDepth + 1) warnings.push(`${name}: standoffs are too short for heat-set inserts.`);
      for (const hole of b.holes) {
        const [x, y] = boardToWorld(pl, b, hole.x, hole.y);
        mounts.standoffs.push({ x, y, h, outer: Math.max(pl.standoffDiameter, minD), screw: f });
      }
    } else if (b.holes.length === 0 && h >= 1) {
      // Corner guides and ledges for boards without mounting holes.
      const c = d.c + 0.1;
      const guides: CrossSection[] = [];
      const ledges: CrossSection[] = [];
      for (const cx of [0, b.length]) {
        for (const cy of [0, b.width]) {
          const sx = cx === 0 ? -1 : 1;
          const sy = cy === 0 ? -1 : 1;
          const xa = cx + sx * (1.6 + c);
          const xb = cx - sx * 6;
          const ya = cy + sy * (1.6 + c);
          const yb = cy - sy * 6;
          guides.push(rect(Math.min(xa, xb), Math.min(ya, yb), Math.max(xa, xb), Math.max(ya, yb)));
          ledges.push(rect(Math.min(cx, cx - sx * 4), Math.min(cy, cy - sy * 4), Math.max(cx, cx - sx * 4), Math.max(cy, cy - sy * 4)));
        }
      }
      const outline = rect(-c, -c, b.length + c, b.width + c);
      const g = placeBoard2D(pl, b, union2D(guides)!.subtract(outline));
      const l = placeBoard2D(pl, b, union2D(ledges)!);
      mounts.blocks.push({ cs: g, h: h + pl.pcbThickness + 1.5 });
      mounts.blocks.push({ cs: l, h });
    }

    // Port cutouts that follow the board.
    for (const pp of boardPortPlacements(pl, d, b)) {
      addOneCutout(ctx, pp.cutout, `${name} ${pp.label}`);
      if (pp.gap > 3) warnings.push(`${name} ${pp.label} is ${fmt(pp.gap)} from the ${FACE_LABELS[pp.face].toLowerCase()} wall: move the board closer.`);
    }

    // Translucent board preview (not exported).
    if (p.showBoard) {
      let plate2D = rect(0, 0, b.length, b.width);
      for (const hole of b.holes) plate2D = plate2D.subtract(circle(hole.d, hole.x, hole.y));
      const plate = prism(placeBoard2D(pl, b, plate2D), pcbTop - pl.pcbThickness, pcbTop);
      const blocks: Manifold[] = [];
      for (const port of b.ports) {
        const pre = findCutoutPreset(port.preset);
        if (!pre) continue;
        const pw = (pre.w ?? pre.d ?? 5) - 0.6;
        const ph = (pre.h ?? pre.d ?? 5) - 0.6;
        const depth = 8;
        const o = port.overhang;
        const r2 =
          port.edge === 'x0'
            ? rect(-o, port.pos - pw / 2, depth - o, port.pos + pw / 2)
            : port.edge === 'x1'
              ? rect(b.length - depth + o, port.pos - pw / 2, b.length + o, port.pos + pw / 2)
              : port.edge === 'y0'
                ? rect(port.pos - pw / 2, -o, port.pos + pw / 2, depth - o)
                : rect(port.pos - pw / 2, b.width - depth + o, port.pos + pw / 2, b.width + o);
        const zc = pcbTop + port.z;
        blocks.push(prism(placeBoard2D(pl, b, r2), zc - ph / 2, zc + ph / 2));
      }
      ctx.ghosts.push({ name: `board-${pl.id}`, label: name, manifold: union([plate, ...blocks])!, color: '#2e9e5b' });
    }
  });
  const built = buildMounts(mounts, d.floor);
  ctx.internals.push(...built.solids);
  ctx.baseSub.push(...built.holes);
  if (p.testPrint) addTestPrint(ctx, mounts);
}

export function addDividers(ctx: BuildContext): void {
  const { d, cfg, warnings } = ctx;
  cfg.dividers.forEach((dv, i) => {
    const name = `Divider #${i + 1}`;
    if (dv.thickness < 0.8) {
      warnings.push(`${name} is thinner than 0.8 mm and was skipped.`);
      return;
    }
    if (dv.height < 1) {
      warnings.push(`${name} is lower than 1 mm and was skipped.`);
      return;
    }
    const half = dv.axis === 'x' ? d.iW / 2 : d.iL / 2;
    if (Math.abs(dv.position) + dv.thickness / 2 > half) {
      warnings.push(`${name} is outside the box and was skipped.`);
      return;
    }
    if (dv.height > d.iH - d.c) warnings.push(`${name} is taller than the inside and was cut to fit.`);
    const z0 = d.floor - 0.01;
    const z1 = d.floor + dv.height;
    const t = dv.thickness / 2;
    // Run along the wall: full span (into both walls) or a set length centred on `offset`.
    const span = dv.axis === 'x' ? d.iL : d.iW;
    let a0 = -span / 2 - 1;
    let a1 = span / 2 + 1;
    if (dv.length > 0) {
      if (dv.length < 1) {
        warnings.push(`${name} is shorter than 1 mm and was skipped.`);
        return;
      }
      a0 = dv.offset - dv.length / 2;
      a1 = dv.offset + dv.length / 2;
      if (a0 < -span / 2 - 0.01 || a1 > span / 2 + 0.01) warnings.push(`${name} runs into the wall and was cut to fit.`);
    }
    ctx.internals.push(
      dv.axis === 'x'
        ? box(a0, a1, dv.position - t, dv.position + t, z0, z1)
        : box(dv.position - t, dv.position + t, a0, a1, z0, z1),
    );
  });
}
