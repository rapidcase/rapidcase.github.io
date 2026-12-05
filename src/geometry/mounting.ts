// External mounting: wall flanges, keyholes and rubber feet.

import type { BuildContext } from './context';
import type { Manifold } from './manifold';
import { M } from './manifold';
import { fmt } from './dims';
import { box, circle, cone, cyl, prism, rect, rrect, union, union2D } from './shapes';

export function addMounting(ctx: BuildContext): void {
  addFlanges(ctx);
  addFeet(ctx);
  addKeyholes(ctx);
}

function addFlanges(ctx: BuildContext): void {
  const { d, cfg, warnings } = ctx;
  const f = cfg.mounting.flanges;
  if (!f.enabled) return;
  if (f.width < 3 || f.thickness < 1) {
    warnings.push('Flanges need a width of at least 3 mm and a thickness of at least 1 mm.');
    return;
  }
  const hd = f.holeDiameter;
  const head = f.screwHead === 'flat' ? hd : Math.max(f.headDiameter, hd + 0.5);
  if (f.width < head + 3) warnings.push(`Flange holes leave little material: make the flanges at least ${fmt(head + 3)} wide.`);
  const ends = f.sides === 'ends';
  const t = f.thickness;
  const plate = rrect(ends ? d.L + 2 * f.width : d.L, ends ? d.W : d.W + 2 * f.width, Math.max(d.R, 2));
  ctx.baseAdd.push(prism(plate, 0, t));

  const along = ends ? d.W : d.L;
  const n = Math.max(1, Math.min(2, Math.round(f.holes)));
  const offsets = n === 1 ? [0] : [-1, 1].map((s) => s * Math.max(0, along / 2 - head / 2 - 3));
  const out = (ends ? d.L : d.W) / 2 + f.width / 2;
  // Slots run outwards from the box so the screw position can be adjusted.
  const slotTravel = f.slotted ? hd * 1.2 : 0;

  const cutters: Manifold[] = [];
  for (const s of [-1, 1]) {
    for (const o of offsets) {
      const cx = ends ? s * out : o;
      const cy = ends ? o : s * out;
      const ax = ends ? slotTravel / 2 : 0;
      const ay = ends ? 0 : slotTravel / 2;
      const ends2: [number, number][] = slotTravel > 0 ? [[cx - ax, cy - ay], [cx + ax, cy + ay]] : [[cx, cy]];
      // A round hole, or for slots the hull of the two end circles (a stadium).
      const shape = (dia: number) => (slotTravel > 0 ? M().CrossSection.hull(ends2.map(([x, y]) => circle(dia, x, y))) : circle(dia, cx, cy));
      cutters.push(prism(shape(hd), -1, t + 1));
      if (f.screwHead === 'countersunk') {
        const depth = (head - hd) / 2;
        if (depth > t - 0.6) warnings.push(`Flanges are too thin for countersunk heads: use at least ${fmt(depth + 0.6)} or a smaller head.`);
        // Start the 90° cone just inside the hole so its edge does not coincide with the hole wall.
        const cones = ends2.map(([x, y]) => cone(hd - 0.4, head + 1, x, y, t - depth - 0.2, t + 0.5));
        cutters.push(cones.length > 1 ? M().Manifold.hull(cones) : cones[0]);
      } else if (f.screwHead === 'counterbore') {
        const depth = Math.min(t - 1.2, Math.max(1.5, hd * 0.7));
        if (depth < hd * 0.6) warnings.push('Flanges are too thin to fully sink the screw heads.');
        if (depth > 0.2) cutters.push(prism(shape(head + 0.6), t - depth, t + 1));
      }
    }
  }
  ctx.baseSub.push(union(cutters)!);
}

function addFeet(ctx: BuildContext): void {
  const { d, cfg, warnings } = ctx;
  const f = cfg.mounting.feet;
  if (!f.enabled) return;
  const depth = Math.min(f.depth, d.floor - 0.6);
  if (f.depth > d.floor - 0.6) warnings.push(`Feet recesses limited to ${fmt(Math.max(depth, 0))} deep to keep 0.6 mm of floor.`);
  if (depth <= 0) return;
  const x = d.L / 2 - f.inset - f.diameter / 2;
  const y = d.W / 2 - f.inset - f.diameter / 2;
  if (x <= 0 || y <= 0) {
    warnings.push('Feet recesses do not fit on the bottom.');
    return;
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) ctx.baseSub.push(cyl(f.diameter, sx * x, sy * y, -1, depth));
}

function addKeyholes(ctx: BuildContext): void {
  const { d, cfg, warnings } = ctx;
  const k = cfg.mounting.keyholes;
  if (!k.enabled) return;
  if (d.floor < 1.6) warnings.push('Keyholes need a floor at least 1.6 mm thick to hold a screw head.');
  if (k.shankDiameter >= k.headDiameter - 1) {
    warnings.push('Keyhole: the screw head must be at least 1 mm wider than the shank.');
    return;
  }
  if (k.headClearance < 1) {
    warnings.push('Keyhole: the head clearance must be at least 1 mm.');
    return;
  }
  const n = Math.max(1, Math.min(2, Math.round(k.count)));
  const xs = n === 1 ? [0] : [-k.spacing / 2, k.spacing / 2];
  const hd = k.headDiameter + 0.4;
  const sd = k.shankDiameter + 0.4;
  const headRoom = k.headClearance;
  const cap = 2;
  if (d.floor + headRoom + cap > d.Hb - d.c) warnings.push('Keyhole pads are taller than the inside: reduce the head clearance.');
  const y0 = k.offset - k.slotLength / 2;
  const y1 = k.offset + k.slotLength / 2;
  for (const x of xs) {
    if (Math.abs(x) + hd / 2 + 2.4 > d.iL / 2 || Math.abs(y0) + hd / 2 > d.iW / 2 || Math.abs(y1) + hd / 2 + 2.4 > d.iW / 2) {
      warnings.push('A keyhole does not fit inside the box.');
    }
    ctx.internals.push(box(x - hd / 2 - 2.4, x + hd / 2 + 2.4, y0 - hd / 2 - 2.4, y1 + hd / 2 + 2.4, d.floor - 0.01, d.floor + headRoom + cap));
    // Built from 2D outlines stacked on each other so the head hole and the
    // channel share exactly the same edge (no near-coincident faces).
    const through = union2D([circle(hd, x, y0), rect(x - sd / 2, y0, x + sd / 2, y1), circle(sd, x, y1)])!;
    const channel = union2D([circle(hd, x, y0), rect(x - hd / 2, y0, x + hd / 2, y1), circle(hd, x, y1)])!;
    ctx.baseSub.push(prism(through, -1, d.floor).add(prism(channel, d.floor, d.floor + headRoom)));
  }
}
