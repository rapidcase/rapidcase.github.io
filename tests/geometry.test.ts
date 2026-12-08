import { beforeAll, describe, expect, it } from 'vitest';
import { initManifold, scoped } from '../src/geometry/manifold';
import { buildModel } from '../src/geometry/build';
import { isWatertight, meshOf, parseBinaryStl, toBinaryStl } from '../src/geometry/mesh';
import {
  cutoutFromPreset,
  defaultConfig,
  makeBattery,
  makeBoard,
  makeDivider,
  makeMark,
  makeStandoff,
  makeVent,
  makeZipTie,
} from '../src/model/defaults';
import type { Config, FastenerType, LidType } from '../src/model/types';
import { validateConfig } from '../src/model/validate';
import { FONTS } from '../src/data/fonts';
import { registerFont } from '../src/geometry/fonts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

beforeAll(async () => {
  await initManifold();
  // Outline fonts are fetched by the worker in the app; here they come from node_modules.
  for (const f of FONTS) {
    if (!f.file) continue;
    const buf = readFileSync(fileURLToPath(new URL(`../node_modules/${f.file}`, import.meta.url)));
    registerFont(f.id, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
  }
});

interface PartReport {
  name: string;
  tris: number;
  watertight: boolean;
  stlWatertight: boolean;
  status: string;
  genus: number;
  minZ: number;
}

function exportAll(cfg: Config) {
  return scoped(() => {
    const model = buildModel(cfg);
    const reports: PartReport[] = model.parts
      .filter((p) => p.exportable)
      .map((p) => {
        const m = p.print();
        const mesh = meshOf(m);
        const stl = toBinaryStl(mesh);
        return {
          name: p.name,
          tris: mesh.indices.length / 3,
          watertight: isWatertight(mesh),
          stlWatertight: isWatertight(parseBinaryStl(stl)),
          status: m.status(),
          genus: m.genus(),
          minZ: m.boundingBox().min[2],
        };
      });
    return { reports, warnings: model.warnings };
  });
}

function expectPrintable(cfg: Config, expectedParts: string[]) {
  const { reports, warnings } = exportAll(cfg);
  expect(reports.map((r) => r.name).sort()).toEqual([...expectedParts].sort());
  for (const r of reports) {
    expect(r.status, `${r.name} status`).toBe('NoError');
    expect(r.tris, `${r.name} triangles`).toBeGreaterThan(12);
    expect(r.watertight, `${r.name} watertight`).toBe(true);
    expect(r.stlWatertight, `${r.name} STL watertight`).toBe(true);
    expect(Math.abs(r.minZ), `${r.name} rests on the bed`).toBeLessThan(1e-4);
  }
  return { reports, warnings };
}

const LIDS: LidType[] = ['screw', 'snap', 'slide', 'hinge'];

describe('lid types', () => {
  for (const type of LIDS) {
    it(`${type} lid exports watertight base and lid`, () => {
      const cfg = defaultConfig();
      cfg.lid.type = type;
      const { warnings } = expectPrintable(cfg, ['base', 'lid']);
      expect(warnings).toEqual([]);
    });
  }

  it('hinged lid with printed pin exports three parts', () => {
    const cfg = defaultConfig();
    cfg.lid.type = 'hinge';
    cfg.lid.pinDiameter = 3;
    cfg.lid.knuckleDiameter = 7;
    cfg.lid.exportPin = true;
    expectPrintable(cfg, ['base', 'lid', 'hinge-pin']);
  });

  it('sliding lid opening on the left', () => {
    const cfg = defaultConfig();
    cfg.lid.type = 'slide';
    cfg.lid.slideEnd = 'left';
    expectPrintable(cfg, ['base', 'lid']);
  });

  for (const size of ['M2', 'M3', 'M4'] as const) {
    it(`screw lid with ${size} nut traps at the top of the posts`, () => {
      const cfg = defaultConfig();
      cfg.fastening.lid = { type: 'nut', size };
      cfg.lid.nutPosition = 'top';
      expectPrintable(cfg, ['base', 'lid']);
    });
  }

  for (const face of ['front', 'back', 'left', 'right'] as const) {
    it(`snap-fit lid with a pry slot on the ${face} wall`, () => {
      const cfg = defaultConfig();
      cfg.lid.type = 'snap';
      cfg.lid.snapPrySlot = true;
      cfg.lid.snapPryFace = face;
      cfg.lid.pryWidth = 14;
      cfg.lid.pryDepth = 2;
      expectPrintable(cfg, ['base', 'lid']);
    });
  }

  for (const [l, w] of [[60, 60], [80, 110], [40, 30]] as const) {
    for (const face of ['front', 'left'] as const) {
      it(`snap-fit lid ${l} x ${w} with balanced snaps and a pry slot on the ${face} wall`, () => {
        const cfg = defaultConfig();
        cfg.box.length = l;
        cfg.box.width = w;
        cfg.lid.type = 'snap';
        cfg.lid.snapPrySlot = true;
        cfg.lid.snapPryFace = face;
        expectPrintable(cfg, ['base', 'lid']);
      });
    }
  }

  for (const pryWidth of [10, 30]) {
    it(`hinged lid that clicks shut with a ${pryWidth} mm pry slot (bumps either side)`, () => {
      const cfg = defaultConfig();
      cfg.lid.type = 'hinge';
      cfg.lid.hingeClick = true;
      cfg.lid.hingePrySlot = true;
      cfg.lid.pryWidth = pryWidth;
      const { warnings } = expectPrintable(cfg, ['base', 'lid']);
      expect(warnings).toEqual([]);
    });
  }

  for (const [count, pry] of [[3, false], [3, true]] as const) {
    it(`hinged lid with ${count} click-shut snaps${pry ? ' split around a pry slot' : ''}`, () => {
      const cfg = defaultConfig();
      cfg.lid.type = 'hinge';
      cfg.lid.hingeClick = true;
      cfg.lid.hingeClickCount = count;
      cfg.lid.hingePrySlot = pry;
      const { warnings } = expectPrintable(cfg, ['base', 'lid']);
      expect(warnings).toEqual([]);
    });
  }

  it('hinged lid that clicks shut, with a pry slot', () => {
    const cfg = defaultConfig();
    cfg.lid.type = 'hinge';
    cfg.lid.lip = false; // the click closure turns the lip on by itself
    cfg.lid.hingeClick = true;
    cfg.lid.hingePrySlot = true;
    cfg.lid.pryWidth = 12;
    const { warnings } = expectPrintable(cfg, ['base', 'lid']);
    expect(warnings).toEqual([]);
  });

  it('LiPo pouch compartment and a cable gland', () => {
    const cfg = defaultConfig();
    cfg.box.length = 100;
    cfg.box.width = 70;
    cfg.extras.batteries.push(makeBattery('LiPo', { count: 1, pouch: { length: 50, width: 34, thickness: 5, leadEnd: -1, leadOffset: 8, leadWidth: 6 } }));
    cfg.cutouts.push(cutoutFromPreset('pg7', 'right', 'hole'));
    const { warnings } = expectPrintable(cfg, ['base', 'lid']);
    expect(warnings).toEqual([]);
  });

  it('sliding lid with flex slots', () => {
    const cfg = defaultConfig();
    cfg.lid.type = 'slide';
    cfg.lid.slideFlexSlots = true;
    expectPrintable(cfg, ['base', 'lid']);
  });

  it('sliding lid without the click detent', () => {
    const cfg = defaultConfig();
    cfg.lid.type = 'slide';
    cfg.lid.slideDetent = false;
    expectPrintable(cfg, ['base', 'lid']);
  });

  it('zip-tie anchors of different sizes', () => {
    const cfg = defaultConfig();
    cfg.extras.zipTies.push(
      makeZipTie({ x: -20, height: 4 }),
      makeZipTie({ x: 0, height: 12, thickness: 3, depth: 8 }),
      makeZipTie({ x: 20, y: 10, rotation: 90, height: 6, thickness: 1.2, tieWidth: 2.5 }),
    );
    const { warnings } = expectPrintable(cfg, ['base', 'lid']);
    expect(warnings).toEqual([]);
  });

  for (const ft of ['selftap', 'insert', 'nut'] as FastenerType[]) {
    for (const size of ['M2', 'M2.5', 'M3', 'M4'] as const) {
      it(`screw lid with ${size} ${ft}`, () => {
        const cfg = defaultConfig();
        cfg.lid.type = 'screw';
        cfg.lid.screwHead = 'counterbore';
        cfg.box.lid = 3;
        cfg.fastening.lid = { type: ft, size };
        expectPrintable(cfg, ['base', 'lid']);
      });
    }
  }
});

describe('box options', () => {
  it('outer dimensions, sharp corners, chamfers', () => {
    const cfg = defaultConfig();
    cfg.box.dimMode = 'outer';
    cfg.box.cornerRadius = 0;
    cfg.box.chamferBottom = 1;
    cfg.box.chamferTop = 1;
    expectPrintable(cfg, ['base', 'lid']);
  });

  it('rejects impossible sizes with a message', () => {
    const cfg = defaultConfig();
    cfg.box.dimMode = 'outer';
    cfg.box.length = 6;
    expect(() => scoped(() => buildModel(cfg))).toThrow(/inside would be/);
  });
});

describe('everything at once', () => {
  for (const type of LIDS) {
    it(`${type} lid with every feature`, () => {
      const cfg = defaultConfig();
      cfg.lid.type = type;
      cfg.box.length = 100;
      cfg.box.width = 70;
      cfg.box.height = 35;
      cfg.box.wall = 3;
      cfg.cutouts.push(
        cutoutFromPreset('hdmi', 'back', 'hole'),
        { ...cutoutFromPreset('oled-096', 'lid', 'panel'), u: -20, recess: 1, recessDepth: 1 },
        { ...cutoutFromPreset('pb-12', 'right', 'panel') },
        { ...cutoutFromPreset('dc-panel', 'left', 'hole') },
        { ...cutoutFromPreset('led-5', 'lid', 'panel'), u: 30, v: 20 },
      );
      cfg.vents.push(
        makeVent({ face: 'lid', pattern: 'hex', size: 3, cols: 5, rows: 3, u: 25, v: -5 }),
        makeVent({ face: 'front', pattern: 'slots', orientation: 'vertical', size: 2, length: 10, cols: 6, rows: 1, u: 25 }),
        makeVent({ face: 'bottom', pattern: 'round', size: 3, cols: 4, rows: 4 }),
      );
      cfg.pcb.boards.push(makeBoard('rpi-zero', { y: -15, screw: { type: 'insert', size: 'M2.5' } }));
      cfg.pcb.standoffs.push(makeStandoff({ x: 35, y: 20, height: 6, screw: { type: 'nut', size: 'M3' } }));
      cfg.pcb.testPrint = true;
      cfg.dividers.push(makeDivider({ axis: 'y', position: 38, height: 12 }));
      cfg.dividers.push(makeDivider({ axis: 'x', position: 5, length: 20, offset: 35, height: 10 }));
      cfg.mounting.flanges.enabled = true;
      cfg.mounting.flanges.screwHead = 'countersunk';
      cfg.mounting.flanges.slotted = true;
      cfg.mounting.keyholes.headClearance = 4;
      cfg.mounting.feet.enabled = true;
      cfg.mounting.keyholes.enabled = true;
      cfg.mounting.keyholes.offset = 18;
      cfg.marks.push(
        makeMark('text', { face: 'lid', text: 'Hello 123', u: 0, v: 22, mode: 'emboss' }),
        makeMark('text', { face: 'front', text: 'Power', size: 5, u: -25, v: 0, font: 'oswald' }),
        makeMark('text', { face: 'back', text: 'SIMPLE 42', size: 5, font: 'simple' }),
        makeMark('logo', {
          face: 'lid',
          u: 25,
          v: 20,
          width: 12,
          mode: 'engrave',
          logo: { name: 'tri', aspect: 1, polygons: [[[-0.5, -0.4], [0.5, -0.4], [0, 0.5]], [[-0.2, -0.2], [0.2, -0.2], [0, 0.2]]] },
        }),
      );
      cfg.extras.zipTies.push(makeZipTie({ x: 40, y: -25, height: 8 }));
      cfg.extras.batteries.push(makeBattery('AAA', { x: 10, y: 18, count: 2 }));
      cfg.extras.gasket.enabled = type !== 'slide';
      const parts = ['base', 'lid', 'pcb-test', ...(type !== 'slide' ? ['gasket'] : [])];
      const { warnings } = expectPrintable(cfg, parts);
      // Warnings are allowed here, but print them for review.
      if (warnings.length) console.log(type, warnings);
    });
  }

  it('every board preset builds with its ports', async () => {
    const { BOARDS } = await import('../src/data/boards');
    for (const b of BOARDS) {
      const cfg = defaultConfig();
      cfg.cutouts = [];
      cfg.pcb.boards.push(makeBoard(b.id));
      cfg.box.length = b.length + 2 * 4;
      cfg.box.width = b.width + 2 * 4;
      cfg.box.height = 30;
      try {
        expectPrintable(cfg, ['base', 'lid']);
      } catch (e) {
        throw new Error(`${b.id}: ${(e as Error).message}`);
      }
    }
  });
});

describe('text fonts', () => {
  for (const f of FONTS) {
    it(`${f.label} engraves and embosses watertight`, () => {
      const cfg = defaultConfig();
      cfg.marks.push(makeMark('text', { face: 'lid', text: 'Hello 42\nQ&A', font: f.id, mode: 'engrave', size: 6, v: 5 }));
      cfg.marks.push(makeMark('text', { face: 'front', text: 'On/Off', font: f.id, mode: 'emboss', size: 5 }));
      expectPrintable(cfg, ['base', 'lid']);
    });
  }
});

describe('gasket and test print', () => {
  it('gasket fits inside the groove', () => {
    const cfg = defaultConfig();
    cfg.box.wall = 3;
    cfg.extras.gasket.enabled = true;
    const { reports } = expectPrintable(cfg, ['base', 'lid', 'gasket']);
    expect(reports.find((r) => r.name === 'gasket')!.tris).toBeGreaterThan(12);
  });
  it('two boards in one enclosure, with a test print', () => {
    const cfg = defaultConfig();
    cfg.box.length = 130;
    cfg.box.width = 70;
    cfg.box.height = 30;
    cfg.cutouts = [];
    cfg.pcb.boards.push(makeBoard('rpi-zero', { x: -25, y: -15 }), makeBoard('esp32-c3-supermini', { x: 40, y: 10 }));
    cfg.pcb.testPrint = true;
    expectPrintable(cfg, ['base', 'lid', 'pcb-test']);
  });

  it('PCB test print for a board without holes (corner guides)', () => {
    const cfg = defaultConfig();
    cfg.pcb.boards.push(makeBoard('esp32-devkitc'));
    cfg.pcb.testPrint = true;
    expectPrintable(cfg, ['base', 'lid', 'pcb-test']);
  });
});

describe('config validation', () => {
  it('accepts the default config', () => {
    const r = validateConfig(JSON.parse(JSON.stringify(defaultConfig())));
    expect(r.ok).toBe(true);
  });
  it('rejects wrong types with a path in the message', () => {
    const bad = JSON.parse(JSON.stringify(defaultConfig()));
    bad.box.length = 'long';
    bad.cutouts[0].face = 'side';
    const r = validateConfig(bad);
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toMatch(/box\.length/);
    expect(r.errors.join('\n')).toMatch(/cutouts\[0\]\.face/);
  });
  it('rejects non-RapidCase files', () => {
    expect(validateConfig({ hello: 1 }).ok).toBe(false);
    expect(validateConfig([]).ok).toBe(false);
  });
  it('converts a version 1 design with one board into the board list', () => {
    const v1 = JSON.parse(JSON.stringify(defaultConfig()));
    v1.version = 1;
    v1.fastening.pcb = { type: 'insert', size: 'M2.5' };
    v1.pcb = {
      board: 'rpi-4b',
      x: 3,
      y: -4,
      rotation: 90,
      standoffHeight: 7,
      standoffDiameter: 6.5,
      pcbThickness: 1.6,
      disabledPorts: ['eth'],
      showBoard: true,
      testPrint: false,
      standoffs: [{ id: 's1', x: 0, y: 0, height: 5, diameter: 6 }],
    };
    const r = validateConfig(v1);
    expect(r.ok).toBe(true);
    const b = r.config!.pcb.boards;
    expect(b.length).toBe(1);
    expect(b[0]).toMatchObject({ preset: 'rpi-4b', x: 3, y: -4, rotation: 90, standoffHeight: 7, disabledPorts: ['eth'] });
    // The single screw setting moves onto every board and standoff.
    expect(b[0].screw).toEqual({ type: 'insert', size: 'M2.5' });
    expect(r.config!.pcb.standoffs[0].screw).toEqual({ type: 'insert', size: 'M2.5' });
  });

  it('fills in missing settings from defaults', () => {
    const partial = JSON.parse(JSON.stringify(defaultConfig()));
    delete partial.mounting;
    const r = validateConfig(partial);
    expect(r.ok).toBe(true);
    expect(r.config!.mounting.feet.enabled).toBe(false);
  });
});
