// The enclosure body and the four lid types.

import { M, type CrossSection, type Manifold } from "./manifold";
import type { BuildContext } from "./context";
import { UserError, fmt, type Dims } from "./dims";
import {
  BIG,
  box,
  circle,
  cone,
  cyl,
  cylX,
  cylY,
  hexagon,
  hullRings,
  poly,
  prism,
  rect,
  rrect,
  union,
  union2D,
} from "./shapes";
import { SCREWS, bossHoleDiameter, minBossDiameter } from "../data/fasteners";

export interface Shells {
  base: Manifold;
  lid: Manifold;
  /** Region inside the cavity the lid occupies (internals are cut back from it). */
  keepout: Manifold | null;
}

/** The outer shape of the closed box: rounded corners and chamfered edges. */
export function envelope(d: Dims): Manifold {
  const full = rrect(d.L, d.W, d.R);
  const rings: { cs: CrossSection; z: number }[] = [];
  if (d.cb > 0) {
    rings.push({
      cs: rrect(d.L - 2 * d.cb, d.W - 2 * d.cb, Math.max(d.R - d.cb, 0)),
      z: 0,
    });
    rings.push({ cs: full, z: d.cb });
  } else rings.push({ cs: full, z: 0 });
  if (d.ct > 0) {
    rings.push({ cs: full, z: d.H - d.ct });
    rings.push({
      cs: rrect(d.L - 2 * d.ct, d.W - 2 * d.ct, Math.max(d.R - d.ct, 0)),
      z: d.H,
    });
  } else rings.push({ cs: full, z: d.H });
  return hullRings(rings);
}

export function cavitySection(d: Dims): CrossSection {
  return rrect(d.iL, d.iW, d.ri);
}

const below = (m: Manifold, z: number) =>
  m.intersect(box(-BIG, BIG, -BIG, BIG, -BIG, z));
const above = (m: Manifold, z: number) =>
  m.intersect(box(-BIG, BIG, -BIG, BIG, z, BIG));

/** Extrude a section drawn in the (Y, Z) plane along X from x0 to x1. */
function prismX(cs: CrossSection, x0: number, x1: number): Manifold {
  return cs
    .extrude(Math.abs(x1 - x0))
    .rotate([90, 0, 90])
    .translate([Math.min(x0, x1), 0, 0]);
}

function lipSolid(ctx: BuildContext, avoid: CrossSection | null): Manifold {
  const { d, cfg } = ctx;
  const outer = cavitySection(d).offset(-d.c);
  let ring = outer.subtract(outer.offset(-cfg.lid.lipThickness));
  if (avoid) ring = ring.subtract(avoid.offset(d.c, "Round"));
  return prism(ring, d.Hb - cfg.lid.lipHeight, d.Hb + 0.01);
}

function lipKeepout(ctx: BuildContext): Manifold {
  const { d, cfg } = ctx;
  const cav = cavitySection(d);
  const band = cav.subtract(cav.offset(-(cfg.lid.lipThickness + 2 * d.c)));
  return prism(band, d.Hb - cfg.lid.lipHeight - d.c, d.H + 1);
}

function checkLip(ctx: BuildContext): void {
  const { d, cfg } = ctx;
  if (cfg.lid.lipThickness < 0.8)
    throw new UserError(`Lip thickness must be at least ${fmt(0.8)}.`);
  if (cfg.lid.lipHeight > d.iH - 1)
    throw new UserError(
      `Lip height must be less than the inside height minus 1 mm (${fmt(d.iH - 1)}).`,
    );
  if (cfg.lid.lipThickness * 2 + 2 * d.c > Math.min(d.iL, d.iW) - 2)
    throw new UserError("Lip is too thick for this box size.");
}

export function buildShells(ctx: BuildContext, env: Manifold): Shells {
  switch (ctx.cfg.lid.type) {
    case "screw":
      return screwLid(ctx, env);
    case "snap":
      return snapLid(ctx, env);
    case "slide":
      return slideLid(ctx, env);
    case "hinge":
      return hingeLid(ctx, env);
    default:
      throw new UserError("Unknown lid type.");
  }
}

function openBox(ctx: BuildContext, env: Manifold): Manifold {
  const { d } = ctx;
  return below(env, ctx.d.Hb).subtract(
    prism(cavitySection(d), d.floor, d.H + 1),
  );
}

// ---------------------------------------------------------------- screw-on

function screwLid(ctx: BuildContext, env: Manifold): Shells {
  const { d, cfg, warnings } = ctx;
  const f = cfg.fastening.lid;
  const s = SCREWS[f.size];
  const holeD = bossHoleDiameter(f.type, f.size);
  const bossD = minBossDiameter(f.type, f.size);
  const need = 2 * bossD + 4;
  if (d.iL < need || d.iW < need) {
    throw new UserError(
      `The inside is too small for ${f.size} corner screws (needs at least ${fmt(need)} each way). Use a smaller screw or another lid type.`,
    );
  }
  // Bosses overlap the walls slightly so no surfaces just touch.
  const cx = d.iL / 2 - bossD / 2 + 0.3;
  const cy = d.iW / 2 - bossD / 2 + 0.3;
  const corners: [number, number][] = [
    [cx, cy],
    [-cx, cy],
    [cx, -cy],
    [-cx, -cy],
  ];
  const fp = union2D(
    corners.flatMap(([x, y]) => {
      const ex = Math.sign(x) * (d.iL / 2 + d.wall / 2);
      const ey = Math.sign(y) * (d.iW / 2 + d.wall / 2);
      return [
        circle(bossD, x, y),
        rect(
          Math.min(x, ex),
          Math.min(y, ey),
          Math.max(x, ex),
          Math.max(y, ey),
        ),
      ];
    }),
  )!;
  ctx.bossFootprint = fp;

  let base = openBox(ctx, env).add(
    prism(fp, d.floor - 0.01, d.Hb).intersect(env),
  );

  const holes: Manifold[] = [];
  for (const [x, y] of corners) {
    if (f.type === "selftap")
      holes.push(cyl(holeD, x, y, d.floor + 0.6, d.Hb + 1));
    else if (f.type === "insert") {
      holes.push(cyl(holeD, x, y, d.Hb - s.insertDepth - 0.8, d.Hb + 1));
      holes.push(cyl(s.clearance, x, y, d.floor + 0.6, d.Hb));
    } else {
      holes.push(cyl(s.clearance, x, y, -1, d.Hb + 1));
      holes.push(
        prism(
          hexagon(s.nutAF + 0.3).translate([x, y]),
          -1,
          s.nutThickness + 0.3,
        ),
      );
    }
  }
  base = base.subtract(union(holes)!);
  if (f.type === "nut" && d.floor + 1 < s.nutThickness + 0.3) {
    warnings.push(
      "Nut traps reach into the corner posts; that is fine, but check your screw length.",
    );
  }
  if (d.iH < 6 && f.type === "selftap")
    warnings.push(
      "Corner posts are short: self-tapping screws may have little to grip.",
    );

  let lid = above(env, d.Hb);
  if (cfg.lid.lip) {
    checkLip(ctx);
    lid = lid.add(lipSolid(ctx, fp));
  }
  const lidHoles: Manifold[] = [];
  for (const [x, y] of corners) {
    lidHoles.push(cyl(s.clearance, x, y, d.Hb - 1, d.H + 1));
    if (cfg.lid.screwHead === "countersunk") {
      const depth = (s.headDiameter + 0.4 - s.clearance) / 2;
      if (depth > d.lidT - 0.4) {
        warnings.push(
          `The lid is too thin for countersunk ${f.size} heads; use at least ${fmt(depth + 0.4)} or flat heads.`,
        );
      }
      lidHoles.push(
        cone(
          s.clearance,
          s.headDiameter + 0.4 + 1,
          x,
          y,
          d.H - depth,
          d.H + 0.5,
        ),
      );
    } else if (cfg.lid.screwHead === "counterbore") {
      const depth = Math.min(s.headHeight + 0.2, d.lidT - 0.6);
      if (depth < s.headHeight)
        warnings.push(
          `The lid is too thin to fully sink ${f.size} screw heads.`,
        );
      lidHoles.push(cyl(s.headDiameter + 0.6, x, y, d.H - depth, d.H + 1));
    }
  }
  lid = lid.subtract(union(lidHoles)!);
  return { base, lid, keepout: cfg.lid.lip ? lipKeepout(ctx) : null };
}

// ---------------------------------------------------------------- snap-fit

function snapLid(ctx: BuildContext, env: Manifold): Shells {
  const { d, cfg, warnings } = ctx;
  const L = cfg.lid;
  checkLip(ctx);
  const sd = L.snapDepth;
  if (sd < 0.2 || sd > 2)
    throw new UserError("Snap depth must be between 0.2 and 2 mm.");
  if (L.lipHeight < 2 * sd + 2)
    throw new UserError(
      `Snap-fit lids need a lip at least ${fmt(2 * sd + 2)} tall.`,
    );
  if (d.wall < sd + 0.8)
    warnings.push(
      `Walls are thin for ${fmt(sd)} snaps; use at least ${fmt(sd + 0.8)}.`,
    );
  const n = Math.max(1, Math.round(L.snapCount));
  const sl = Math.min(L.snapLength, d.iL / n - 4);
  if (sl < 2) throw new UserError("Too many snaps for this length.");

  const zb = d.Hb - L.lipHeight + sd + 0.8;
  const yo = d.iW / 2 - d.c;
  const xo = d.iL / 2 - d.c;
  const bumps: Manifold[] = [];
  const grooves: Manifold[] = [];
  const slits: Manifold[] = [];
  const slitW = 0.8;
  for (let i = 0; i < n; i++) {
    const x = -d.iL / 2 + ((i + 0.5) * d.iL) / n;
    for (const sy of [-1, 1]) {
      bumps.push(cylX(2 * sd, x, sy * (yo + 0.05), zb, sl));
      grooves.push(cylX(2 * (sd + d.c), x, sy * yo, zb, sl + 2 * d.c));
      for (const sx of [-1, 1]) {
        const xs = x + sx * (sl / 2 + 1.5);
        const y0 = sy * (yo - L.lipThickness - 0.1);
        const y1 = sy * (yo + 0.1);
        slits.push(
          box(
            xs - slitW / 2,
            xs + slitW / 2,
            Math.min(y0, y1),
            Math.max(y0, y1),
            d.Hb - L.lipHeight - 0.1,
            d.Hb,
          ),
        );
      }
    }
  }
  if (L.snapEnds) {
    const sle = Math.min(L.snapLength, d.iW - 8);
    if (sle >= 2) {
      for (const sx of [-1, 1]) {
        bumps.push(cylY(2 * sd, sx * (xo + 0.05), 0, zb, sle));
        grooves.push(cylY(2 * (sd + d.c), sx * xo, 0, zb, sle + 2 * d.c));
        for (const sy of [-1, 1]) {
          const ys = sy * (sle / 2 + 1.5);
          const x0 = sx * (xo - L.lipThickness - 0.1);
          const x1 = sx * (xo + 0.1);
          slits.push(
            box(
              Math.min(x0, x1),
              Math.max(x0, x1),
              ys - slitW / 2,
              ys + slitW / 2,
              d.Hb - L.lipHeight - 0.1,
              d.Hb,
            ),
          );
        }
      }
    }
  }
  const lipWithSnaps = lipSolid(ctx, null)
    .add(union(bumps)!)
    .subtract(union(slits)!);
  const lid = above(env, d.Hb).add(lipWithSnaps);
  const base = openBox(ctx, env).subtract(union(grooves)!);
  return { base, lid, keepout: lipKeepout(ctx) };
}

// ---------------------------------------------------------------- sliding

function slideLid(ctx: BuildContext, env: Manifold): Shells {
  const { d, cfg } = ctx;
  const L = cfg.lid;
  const s = L.slideEnd === "right" ? 1 : -1;
  const dv = L.dovetail;
  if (dv < 0.4)
    throw new UserError(`Dovetail depth must be at least ${fmt(0.4)}.`);
  if (dv > d.wall - 0.8)
    throw new UserError(
      `Dovetail depth must leave at least 0.8 mm of wall: use at most ${fmt(d.wall - 0.8)}, or thicker walls.`,
    );
  if (d.lidT < 1.2)
    throw new UserError(`Sliding lids need a lid at least ${fmt(1.2)} thick.`);

  const a = d.iW / 2;
  const b = d.iW / 2 + dv;
  const zt = d.H;
  const zb = d.H - d.lidT;
  const lidCS = poly([
    [-a, zt],
    [a, zt],
    [b, zb],
    [-b, zb],
  ]);
  const grooveCS = lidCS.offset(d.c, "Miter", 4);
  const xBack = -s * (d.iL / 2 + dv);
  const xFront = s * (d.L / 2 + 1);
  const lidPrism = prismX(lidCS, xBack, xFront);
  const groove = prismX(grooveCS, xBack - s * d.c, xFront);
  // The dovetail runs right to the open end: the side walls keep their full
  // height with the groove through them, and the lid ends flush with the box.
  let lid = lidPrism.intersect(env);
  let base = env
    .subtract(prism(cavitySection(d), d.floor, d.H + 1))
    .subtract(groove);

  if (L.slideDetent) {
    // Click detent: a small ramped bump on each dovetail flank near the open
    // end rides into the groove during the last few millimetres of travel
    // (the side walls flex out slightly) and drops into a matching dimple when
    // the lid is fully closed. Optional slots make the lid edges springier.
    const trap = (ta: number, tb: number, z0: number, z1: number) =>
      poly([
        [-ta, z1],
        [ta, z1],
        [tb, z0],
        [-tb, z0],
      ]);
    const slice = (cs: ReturnType<typeof poly>, x: number) =>
      prismX(cs, x - 0.005, x + 0.005);
    const interference = L.slideFlexSlots ? 0.3 : 0.2;
    const h = d.c + interference; // bump height beyond the lid flank
    const bumpLen = 5;
    const xEnd = s * (d.L / 2);
    const xb = xEnd - s * 4; // bump centre, 4 mm in from the lid's end
    const bump = M().Manifold.hull([
      slice(lidCS, xb - bumpLen / 2),
      slice(trap(a + h, b + h, zb, zt), xb),
      slice(lidCS, xb + bumpLen / 2),
    ]);
    lid = lid.add(bump.intersect(env));
    // The dimple's ends and bottom sit well inside the groove so its surfaces
    // cross the groove cleanly instead of nearly touching it.
    const zd = zb - d.c / 2;
    const dimple = M().Manifold.hull([
      slice(trap(a, b, zd, zt + 1), xb - bumpLen / 2 - d.c),
      slice(trap(a + h + d.c, b + h + d.c, zd, zt + 1), xb),
      slice(trap(a, b, zd, zt + 1), xb + bumpLen / 2 + d.c),
    ]);
    base = base.subtract(dimple);
    // Optional spring slots: 1 mm wide, 1.6 mm inside the top edge, open at the lid's end.
    if (L.slideFlexSlots) {
      const slotLen = 18;
      const slotW = 1;
      const strip = 1.6;
      const sx0 = xEnd - s * slotLen;
      const slots: Manifold[] = [];
      for (const sy of [-1, 1]) {
        const y0 = sy * (a - strip);
        const y1 = sy * (a - strip - slotW);
        slots.push(
          box(
            Math.min(sx0, xEnd + s),
            Math.max(sx0, xEnd + s),
            Math.min(y0, y1),
            Math.max(y0, y1),
            zb - 1,
            zt + 1,
          ),
        );
      }
      lid = lid.subtract(union(slots)!);
    }
  }
  if (L.grip && d.lidT >= 1.5) {
    const grooves: Manifold[] = [];
    for (let k = 0; k < 3; k++) {
      const x = s * (d.iL / 2 - 4 - 2.5 * k);
      grooves.push(
        box(x - 0.6, x + 0.6, -d.iW / 4, d.iW / 4, d.H - 0.5, d.H + 1),
      );
    }
    lid = lid.subtract(union(grooves)!);
  }
  return { base, lid, keepout: null };
}

// ---------------------------------------------------------------- hinged

export function hingeGeometry(d: Dims, knuckleDiameter: number) {
  const r = knuckleDiameter / 2;
  return {
    r,
    ya: d.W / 2 + r + d.c,
    za: d.H - r,
    span: d.L - 2 * Math.max(d.R, 1) - 2,
  };
}

function hingeLid(ctx: BuildContext, env: Manifold): Shells {
  const { d, cfg } = ctx;
  const L = cfg.lid;
  const { r, ya, za, span } = hingeGeometry(d, L.knuckleDiameter);
  const p = L.pinDiameter;
  if (p < 1) throw new UserError(`Hinge pin must be at least ${fmt(1)}.`);
  if (p > 2 * r - 1.6)
    throw new UserError(
      `Hinge pin is too big for the knuckles: use knuckles at least ${fmt(p + 1.6)} across.`,
    );
  if (za - 2 * r < d.floor)
    throw new UserError(`The box is too low for ${fmt(2 * r)} hinge knuckles.`);
  const n = Math.max(3, Math.round(L.knuckles) | 1);
  const seg = (span - (n - 1) * d.c) / n;
  if (seg < 3) throw new UserError("Too many hinge knuckles for this length.");

  const baseK: Manifold[] = [];
  const lidK: Manifold[] = [];
  for (let i = 0; i < n; i++) {
    const x0 = -span / 2 + i * (seg + d.c);
    const x1 = x0 + seg;
    const cx = (x0 + x1) / 2;
    const c = cylX(2 * r, cx, ya, za, seg);
    if (i % 2 === 0) {
      const plate = box(
        x0,
        x1,
        d.W / 2 - 1,
        d.W / 2,
        za - 2 * r,
        Math.min(za, d.Hb),
      );
      baseK.push(M().Manifold.hull([c, plate]));
    } else {
      const plate = box(x0, x1, d.W / 2 - 1, d.W / 2, d.Hb, d.H);
      lidK.push(M().Manifold.hull([c, plate]));
    }
  }
  const pinLen = span + 2;
  const base = openBox(ctx, env)
    .add(union(baseK)!)
    .subtract(cylX(p + d.c, 0, ya, za, pinLen));
  let lid = above(env, d.Hb).add(union(lidK)!);
  if (L.lip) {
    checkLip(ctx);
    lid = lid.add(lipSolid(ctx, null));
  }
  lid = lid.subtract(cylX(p + 2 * d.c, 0, ya, za, pinLen));

  if (L.exportPin) {
    const pin = cylX(p - 0.1, 0, ya, za, span - 0.4);
    ctx.extraParts.push({
      name: "hinge-pin",
      label: "Hinge pin",
      manifold: pin,
      print: pin,
      color: "#e0a040",
      place: "lid",
    });
  }
  return { base, lid, keepout: L.lip ? lipKeepout(ctx) : null };
}
