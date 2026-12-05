// Talks to the geometry worker: debounced previews and STL/STEP exports.

import { useEffect, useRef, useState } from 'react';
import type { Config } from '../model/types';
import type { Dims } from '../geometry/dims';
import type { ExportFile, ExportOptions, PreviewPart, WorkerRequest, WorkerResponse } from '../geometry/protocol';

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, (r: WorkerResponse) => void>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../geometry/worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const cb = pending.get(e.data.id);
      pending.delete(e.data.id);
      cb?.(e.data);
    };
    worker.onerror = (e) => {
      const msg = e.message || 'The geometry worker crashed.';
      for (const [id, cb] of pending) cb({ id, kind: 'error', message: msg, userError: false });
      pending.clear();
      worker?.terminate();
      worker = null;
    };
  }
  return worker;
}

/** A worker request without its id (Omit applied to each member of the union). */
type RequestBody = WorkerRequest extends infer T ? (T extends unknown ? Omit<T, 'id'> : never) : never;

function request(msg: RequestBody): Promise<WorkerResponse> {
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    getWorker().postMessage({ ...msg, id });
  });
}

export interface GeometryState {
  parts: PreviewPart[] | null;
  warnings: string[];
  error: string | null;
  busy: boolean;
  dims: Dims | null;
  ms: number;
}

/** Rebuild the preview whenever the config changes (debounced; at most one build in flight). */
export function useGeometry(config: Config, debounceMs = 150): GeometryState {
  const [state, setState] = useState<GeometryState>({ parts: null, warnings: [], error: null, busy: true, dims: null, ms: 0 });
  const inflight = useRef(false);
  const queued = useRef<Config | null>(null);
  const first = useRef(true);

  useEffect(() => {
    const run = (cfg: Config) => {
      if (inflight.current) {
        queued.current = cfg;
        return;
      }
      inflight.current = true;
      setState((s) => ({ ...s, busy: true }));
      request({ kind: 'preview', config: cfg }).then((res) => {
        inflight.current = false;
        const next = queued.current;
        queued.current = null;
        if (res.kind === 'preview') {
          setState({ parts: res.parts, warnings: res.warnings, error: null, busy: !!next, dims: res.dims, ms: res.ms });
        } else if (res.kind === 'error') {
          setState((s) => ({ ...s, error: res.message, busy: !!next }));
        }
        if (next) run(next);
      });
    };
    const delay = first.current ? 0 : debounceMs;
    first.current = false;
    const t = setTimeout(() => run(config), delay);
    return () => clearTimeout(t);
  }, [config, debounceMs]);

  return state;
}

export async function exportParts(config: Config, options: ExportOptions): Promise<ExportFile[]> {
  const res = await request({ kind: 'export', config, options });
  if (res.kind === 'export') return res.files;
  if (res.kind === 'error') throw new Error(res.message);
  throw new Error('Unexpected response from the geometry worker.');
}
