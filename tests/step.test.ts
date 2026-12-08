// STEP export is checked by reading the files back with OpenCascade (the CAD
// kernel used by FreeCAD and others) and comparing each solid's volume with
// the Manifold model it came from.

import { beforeAll, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { initManifold, scoped } from '../src/geometry/manifold';
import { buildModel } from '../src/geometry/build';
import { meshOf, type MeshData } from '../src/geometry/mesh';
import { toStep } from '../src/geometry/step';
import { cutoutFromPreset, defaultConfig, makeBoard, makeDivider, makeVent } from '../src/model/defaults';
import type { Config, LidType } from '../src/model/types';

const require = createRequire(import.meta.url);
interface OcctMesh {
  attributes: { position: { array: number[] } };
  index: { array: number[] };
}
let occt: { ReadStepFile: (data: Uint8Array, params: null) => { success: boolean; meshes: OcctMesh[] } };

beforeAll(async () => {
  await initManifold();
  occt = await require('occt-import-js')();
});

function meshVolume(pos: ArrayLike<number>, idx: ArrayLike<number>): number {
  let v = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    v +=
      (pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) -
        pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) +
        pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])) /
      6;
  }
  return v;
}

function checkStep(cfg: Config, mergeFaces: boolean) {
  const parts = scoped(() =>
    buildModel(cfg)
      .parts.filter((p) => p.exportable)
      .map((p) => {
        const m = p.print();
        return { name: p.name, mesh: meshOf(m) as MeshData, volume: m.volume() };
      }),
  );
  const step = toStep(parts, { mergeFaces, product: 'test' });
  expect(step.startsWith('ISO-10303-21;')).toBe(true);
  const res = occt.ReadStepFile(new TextEncoder().encode(step), null);
  expect(res.success).toBe(true);
  expect(res.meshes.length).toBe(parts.length);
  // OpenCascade may reorder solids, so compare the sorted volumes.
  const got = res.meshes.map((m) => Math.abs(meshVolume(m.attributes.position.array, m.index.array))).sort((a, b) => a - b);
  const want = parts.map((p) => p.volume).sort((a, b) => a - b);
  got.forEach((v, i) => expect(Math.abs(v - want[i]) / want[i], `solid ${i} volume`).toBeLessThan(0.005));
}

describe('STEP export', () => {
  for (const type of ['screw', 'snap', 'slide', 'hinge'] as LidType[]) {
    for (const merge of [true, false]) {
      it(`${type} lid, ${merge ? 'merged faces' : 'triangles'}`, () => {
        const cfg = defaultConfig();
        cfg.lid.type = type;
        checkStep(cfg, merge);
      });
    }
  }

  it('faces with holes, vents and internal features', () => {
    const cfg = defaultConfig();
    cfg.box.wall = 3;
    cfg.cutouts.push(cutoutFromPreset('hdmi', 'back', 'hole'), { ...cutoutFromPreset('oled-096', 'lid', 'panel'), u: -15 });
    cfg.vents.push(makeVent({ face: 'lid', pattern: 'hex', size: 3, cols: 4, rows: 3, u: 20 }));
    cfg.dividers.push(makeDivider({ axis: 'y', position: 20, height: 10 }));
    cfg.extras.gasket.enabled = true;
    cfg.pcb.boards.push(makeBoard('rpi-zero'));
    checkStep(cfg, true);
  });
});
