/// <reference lib="webworker" />
// Builds geometry off the main thread so the interface stays responsive.

import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { initManifold, scoped } from './manifold';
import { buildModel } from './build';
import { UserError } from './dims';
import { isWatertight, meshOf, toBinaryStl } from './mesh';
import { toStep } from './step';
import type { WorkerRequest, WorkerResponse, PreviewPart, ExportFile } from './protocol';
import type { Config } from '../model/types';
import { hasFont, registerFont } from './fonts';
import { FONT_URLS } from './fontUrls';

/** Fetch any outline fonts the design uses that are not loaded yet. */
async function ensureFonts(config: Config): Promise<void> {
  const ids = new Set(config.marks.filter((m) => m.kind === 'text' && m.font !== 'simple').map((m) => m.font));
  for (const id of ids) {
    if (hasFont(id)) continue;
    const url = FONT_URLS[id];
    if (!url) continue; // buildModel reports the unknown font
    const res = await fetch(url);
    if (!res.ok) throw new UserError(`Could not load the font "${id}".`);
    registerFont(id, await res.arrayBuffer());
  }
}

const ready = initManifold(wasmUrl);

function post(msg: WorkerResponse, transfer: Transferable[] = []) {
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg, transfer);
}

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const req = e.data;
  try {
    await ready;
  } catch (err) {
    post({ id: req.id, kind: 'error', message: `Could not load the geometry engine: ${(err as Error).message}`, userError: false });
    return;
  }
  const t0 = performance.now();
  try {
    await ensureFonts(req.config);
    if (req.kind === 'preview') {
      const result = scoped(() => {
        const model = buildModel(req.config);
        const parts: PreviewPart[] = model.parts.map((p) => ({
          name: p.name,
          label: p.label,
          role: p.role,
          color: p.color,
          place: p.place ?? null,
          ...meshOf(p.manifold),
        }));
        return { parts, warnings: model.warnings, dims: model.dims };
      });
      const transfer = result.parts.flatMap((p) => [p.positions.buffer, p.indices.buffer]);
      post({ id: req.id, kind: 'preview', ...result, ms: performance.now() - t0 }, transfer);
    } else {
      const o = req.options;
      const files = scoped(() => {
        const model = buildModel(req.config);
        const chosen = model.parts
          .filter((p) => p.exportable && o.parts.includes(p.name))
          .map((p) => {
            const m = o.pose === 'print' ? p.print() : p.manifold.simplify(1e-4);
            return { name: p.name, label: p.label, mesh: meshOf(m) };
          });
        if (o.format === 'stl') {
          return chosen.map(
            (p): ExportFile => ({
              fileName: `rapidcase-${p.name}.stl`,
              label: p.label,
              data: toBinaryStl(p.mesh, `RapidCase ${p.label}`),
              watertight: isWatertight(p.mesh),
            }),
          );
        }
        const enc = new TextEncoder();
        const stepFile = (list: typeof chosen, fileName: string, label: string): ExportFile => ({
          fileName,
          label,
          data: enc.encode(toStep(list, { mergeFaces: o.mergeFaces, product: fileName.replace(/.step$/, '') })).buffer as ArrayBuffer,
          watertight: list.every((p) => isWatertight(p.mesh)),
        });
        if (o.combine) return [stepFile(chosen, 'rapidcase.step', 'All parts')];
        return chosen.map((p) => stepFile([p], `rapidcase-${p.name}.step`, p.label));
      });
      post({ id: req.id, kind: 'export', files }, files.map((f) => f.data));
    }
  } catch (err) {
    const userError = err instanceof UserError;
    post({ id: req.id, kind: 'error', message: (err as Error).message || String(err), userError });
  }
};
