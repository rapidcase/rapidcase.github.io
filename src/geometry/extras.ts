// Text and logos, zip-tie anchors, battery compartments, gasket groove and gasket.

import type { LogoData, Mark } from '../model/types';
import { BATTERIES } from '../data/batteries';
import { M, type CrossSection } from './manifold';
import type { BuildContext } from './context';
import { fmt } from './dims';
import { checkOnFace, faceInfo, faceToWorld } from './faces';
import { embossSolid, engraveCutter } from './faceCut';
import { box, circle, prism, rect, rrect, union2D } from './shapes';
import { textSection } from './text';
import { fontTextSection } from './fonts';

export function logoSection(logo: LogoData, width: number): CrossSection | null {
  const polys = logo.polygons
    .filter((c) => c.length >= 3)
    .map((c) => c.map(([x, y]) => [x * width, y * width] as [number, number]));
  if (polys.length === 0) return null;
  const cs = M().CrossSection.ofPolygons(polys, 'EvenOdd');
  return cs.isEmpty() ? null : cs;
}

function markSection(m: Mark): CrossSection | null {
  if (m.kind === 'text') {
    if (!m.text.trim()) return null;
    return m.font === 'simple' ? textSection(m.text, m.size) : fontTextSection(m.font, m.text, m.size);
  }
  return m.logo ? logoSection(m.logo, m.width) : null;
}

export function addMarks(ctx: BuildContext): void {
  const { d, cfg, warnings } = ctx;
  cfg.marks.forEach((m, i) => {
    const name = m.kind === 'text' ? `Text "${m.text.slice(0, 16)}"` : `Logo #${i + 1}`;
    if (m.kind === 'text' && m.size < 2) {
      warnings.push(`${name}: text smaller than 2 mm was skipped.`);
      return;
    }
    if (m.kind === 'text' && m.size < 4) warnings.push(`${name}: text under 4 mm may not print legibly.`);
    if (m.depth < 0.2) {
      warnings.push(`${name}: depth must be at least 0.2 mm.`);
      return;
    }
    let cs = markSection(m);
    if (!cs) return;
    if (m.rotation) cs = cs.rotate(m.rotation);
    cs = cs.translate([m.u, m.v]);
    const b = cs.bounds();
    const cu = (b.min[0] + b.max[0]) / 2;
    const cv = (b.min[1] + b.max[1]) / 2;
    const hw = (b.max[0] - b.min[0]) / 2;
    const hh = (b.max[1] - b.min[1]) / 2;
    checkOnFace(warnings, name, m.face, d, cu, cv, hw, hh);
    if (m.mode === 'engrave') {
      const t = faceInfo(m.face, d).thickness;
      const depth = Math.min(m.depth, t - 0.4);
      if (m.depth > t - 0.4) warnings.push(`${name}: engraving limited to ${fmt(depth)} deep.`);
      if (depth > 0) ctx.allSub.push(engraveCutter(cs, m.face, d, depth));
      return;
    }
    const solid = embossSolid(cs, m.face, d, m.depth);
    if (m.face === 'bottom') warnings.push(`${name}: embossing on the bottom stops the box from printing flat.`);
    if (m.face === 'lid') {
      ctx.lidAdd.push(solid);
      return;
    }
    // Side faces: attach to whichever part the mark sits on.
    const zTop = faceToWorld(m.face, d, 0, cv + hh)[2];
    const zBot = faceToWorld(m.face, d, 0, cv - hh)[2];
    const slide = cfg.lid.type === 'slide';
    if (!slide && zBot >= d.Hb) ctx.lidAdd.push(solid);
    else {
      if (!slide && zTop > d.Hb) warnings.push(`${name} crosses the joint between base and lid.`);
      ctx.baseAdd.push(solid);
    }
  });
}

export function addZipTies(ctx: BuildContext): void {
  const { d, cfg, warnings } = ctx;
  cfg.extras.zipTies.forEach((z, i) => {
    // An arch on the floor: two legs and a bridge. The tie passes through the
    // opening under the bridge, which gets taller as the anchor gets taller.
    const tw = z.tieWidth + 0.6;
    const t = Math.max(0.8, z.thickness);
    const depth = Math.max(2, z.depth);
    const height = Math.max(z.height, t + 1.2);
    if (z.height < t + 1.2) warnings.push(`Zip-tie anchor #${i + 1} raised to ${fmt(height)} so the tie fits under the bridge.`);
    if (z.thickness < 0.8) warnings.push(`Zip-tie anchor #${i + 1}: thickness raised to 0.8 mm.`);
    const slot0 = d.floor;
    const slot1 = d.floor + height - t;
    const across = tw + 2 * t;
    const alongX = z.rotation === 0;
    const hx = (alongX ? depth : across) / 2;
    const hy = (alongX ? across : depth) / 2;
    if (Math.abs(z.x) + hx > d.iL / 2 || Math.abs(z.y) + hy > d.iW / 2) warnings.push(`Zip-tie anchor #${i + 1} is outside the box.`);
    if (d.floor + height > d.Hb - d.c) warnings.push(`Zip-tie anchor #${i + 1} is taller than the inside.`);
    ctx.internals.push(box(z.x - hx, z.x + hx, z.y - hy, z.y + hy, d.floor - 0.01, d.floor + height));
    ctx.baseSub.push(
      alongX
        ? box(z.x - hx - 1, z.x + hx + 1, z.y - tw / 2, z.y + tw / 2, slot0, slot1)
        : box(z.x - tw / 2, z.x + tw / 2, z.y - hy - 1, z.y + hy + 1, slot0, slot1),
    );
  });
}

export function addBatteries(ctx: BuildContext): void {
  const { d, cfg, warnings } = ctx;
  cfg.extras.batteries.forEach((bat, i) => {
    const spec = BATTERIES[bat.type];
    if (!spec) return;
    const n = Math.max(1, Math.min(8, Math.round(bat.count)));
    const wall = 1.6;
    let inner: CrossSection;
    let frame: CrossSection;
    let height: number;
    let ribs: CrossSection | null = null;
    if (spec.shape === 'coin') {
      const pitch = spec.diameter + 0.5 + wall + 1;
      const rings: CrossSection[] = [];
      const holes: CrossSection[] = [];
      for (let k = 0; k < n; k++) {
        const x = (k - (n - 1) / 2) * pitch;
        rings.push(circle(spec.diameter + 0.5 + 2 * wall, x, 0));
        holes.push(circle(spec.diameter + 0.5, x, 0));
        // Finger notch to lift the cell out.
        holes.push(rect(x - 3, spec.diameter / 2 - 1, x + 3, spec.diameter / 2 + wall + 1));
      }
      inner = union2D(holes)!;
      frame = union2D(rings)!.subtract(inner);
      height = spec.height + 0.8;
    } else if (spec.shape === 'pouch') {
      // LiPo pouch cells side by side in a shallow tray, with a gap in one end
      // wall for the leads. Pouches swell, so leave the tray open on top.
      const pl = Math.max(5, bat.pouch.length);
      const pw = Math.max(5, bat.pouch.width);
      const pt = Math.max(1, bat.pouch.thickness);
      const iw = n * (pw + 0.6) + 0.4;
      const il = pl + 1;
      inner = rect(-il / 2, -iw / 2, il / 2, iw / 2);
      // Gap for the wires, at the chosen end and position along that wall.
      const gapHalf = Math.min(Math.max(1, bat.pouch.leadWidth) / 2, iw / 2);
      if (bat.pouch.leadWidth / 2 > iw / 2 + 1e-6) warnings.push(`Battery compartment #${i + 1}: the wire opening is as wide as the end wall.`);
      const maxOff = Math.max(0, iw / 2 - gapHalf - 0.5);
      if (Math.abs(bat.pouch.leadOffset) > maxOff + 1e-6) warnings.push(`Battery compartment #${i + 1}: the wire opening was moved back onto the end wall.`);
      // Positive offset moves the opening towards the back (left/right walls) or the right (front/back walls).
      const wanted = bat.rotation === 90 ? -bat.pouch.leadOffset : bat.pouch.leadOffset;
      const off = Math.max(-maxOff, Math.min(maxOff, wanted));
      const ex = bat.pouch.leadEnd === -1 ? -1 : 1;
      const xa = ex * (il / 2 - 0.1);
      const xb = ex * (il / 2 + wall + 1);
      const lead = rect(Math.min(xa, xb), off - gapHalf, Math.max(xa, xb), off + gapHalf);
      frame = rrect(il + 2 * wall, iw + 2 * wall, 1).subtract(inner).subtract(lead);
      height = Math.max(3, pt * 0.8);
      if (n > 1) {
        const r: CrossSection[] = [];
        for (let k = 1; k < n; k++) {
          const y = -iw / 2 + k * (pw + 0.6) + 0.2;
          r.push(rect(-il / 2 + 4, y - 0.5, il / 2 - 4, y + 0.5));
        }
        ribs = union2D(r);
      }
    } else {
      const cellW = spec.shape === 'cylinder' ? spec.diameter : spec.width;
      const iw = n * (cellW + 0.5) + 0.5;
      const il = spec.length + spec.contactAllowance;
      inner = rect(-il / 2, -iw / 2, il / 2, iw / 2);
      frame = rrect(il + 2 * wall, iw + 2 * wall, 1).subtract(inner);
      height = spec.shape === 'cylinder' ? spec.diameter * 0.75 : spec.height * 0.75;
      if (spec.shape === 'cylinder' && n > 1) {
        const r: CrossSection[] = [];
        for (let k = 1; k < n; k++) {
          const y = -iw / 2 + k * (cellW + 0.5) + 0.25;
          r.push(rect(-il / 2 + 6, y - 0.5, il / 2 - 6, y + 0.5));
        }
        ribs = union2D(r);
      }
    }
    if (bat.rotation === 90) {
      frame = frame.rotate(90);
      if (ribs) ribs = ribs.rotate(90);
    }
    frame = frame.translate([bat.x, bat.y]);
    const b = frame.bounds();
    if (b.min[0] < -d.iL / 2 || b.max[0] > d.iL / 2 || b.min[1] < -d.iW / 2 || b.max[1] > d.iW / 2) {
      warnings.push(`Battery compartment #${i + 1} (${spec.label}) does not fit inside the box.`);
    }
    if (d.floor + height > d.Hb) warnings.push(`Battery compartment #${i + 1} is taller than the inside.`);
    ctx.internals.push(prism(frame, d.floor - 0.01, d.floor + height));
    if (ribs) ctx.internals.push(prism(ribs.translate([bat.x, bat.y]), d.floor - 0.01, d.floor + height * 0.5));
  });
}

export function addGasket(ctx: BuildContext): void {
  const { d, cfg, warnings } = ctx;
  const g = cfg.extras.gasket;
  if (!g.enabled) return;
  if (cfg.lid.type === 'slide') {
    warnings.push('Gasket grooves are not available with sliding lids.');
    return;
  }
  if (d.wall < g.width + 1.2) {
    warnings.push(`Walls are too thin for a ${fmt(g.width)} gasket groove: use walls of at least ${fmt(g.width + 1.2)}.`);
    return;
  }
  if (g.depth > d.Hb - d.floor - 1) {
    warnings.push('Gasket groove is deeper than the walls are tall.');
    return;
  }
  const outer = rrect(d.L, d.W, d.R);
  const mid = d.wall / 2;
  const ringOf = (w: number) => outer.offset(-(mid - w / 2), 'Round').subtract(outer.offset(-(mid + w / 2), 'Round'));
  ctx.baseSub.push(prism(ringOf(g.width), d.Hb - g.depth, d.Hb + 1));

  // Matching gasket: a little narrower than the groove so it drops in, and
  // taller by the squeeze so the lid compresses it. Print in TPU.
  const gw = g.width - Math.max(d.c, 0.1);
  if (gw < 0.6) {
    warnings.push('The gasket groove is too narrow for a printed gasket (needs a gasket at least 0.6 mm wide).');
    return;
  }
  const gh = g.depth + Math.max(0, g.squeeze);
  const gasket = prism(ringOf(gw), d.Hb - g.depth, d.Hb - g.depth + gh);
  ctx.extraParts.push({
    name: 'gasket',
    label: 'Gasket (TPU)',
    manifold: gasket,
    print: gasket,
    color: '#e07a3a',
    place: 'between',
  });
}

export function addExtras(ctx: BuildContext): void {
  addMarks(ctx);
  addZipTies(ctx);
  addBatteries(ctx);
  addGasket(ctx);
}
