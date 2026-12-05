// Loads the Manifold WebAssembly module and manages its memory.
//
// Manifold objects live in WebAssembly memory and must be freed with
// .delete(). Rather than freeing every intermediate result by hand, every
// Manifold/CrossSection created inside `scoped()` is tracked and deleted
// when the scope ends.

import Module from 'manifold-3d';
import type { ManifoldToplevel, Manifold, CrossSection } from 'manifold-3d';

export type { Manifold, CrossSection };

let wasm: ManifoldToplevel | null = null;
let loading: Promise<ManifoldToplevel> | null = null;
let tracked: Set<{ delete(): void; isDeleted?(): boolean }> | null = null;

function isHandle(x: unknown): x is { delete(): void; isDeleted(): boolean } {
  return !!x && typeof x === 'object' && typeof (x as { isDeleted?: unknown }).isDeleted === 'function';
}

function track(result: unknown): void {
  if (!tracked) return;
  if (Array.isArray(result)) result.forEach(track);
  else if (isHandle(result)) tracked.add(result);
}

function wrapFunctions(target: Record<string, unknown>): void {
  for (const name of Object.getOwnPropertyNames(target)) {
    if (name.startsWith('_') || name === 'constructor' || name === 'delete' || name === 'prototype') continue;
    const desc = Object.getOwnPropertyDescriptor(target, name);
    if (!desc || typeof desc.value !== 'function') continue;
    const fn = desc.value as (...a: unknown[]) => unknown;
    target[name] = function (this: unknown, ...args: unknown[]) {
      const r = fn.apply(this, args);
      track(r);
      return r;
    };
  }
}

function instrument(w: ManifoldToplevel): void {
  const sampleM = w.Manifold.cube(1);
  const sampleC = w.CrossSection.square(1);
  wrapFunctions(Object.getPrototypeOf(sampleM));
  wrapFunctions(Object.getPrototypeOf(sampleC));
  wrapFunctions(w.Manifold as unknown as Record<string, unknown>);
  wrapFunctions(w.CrossSection as unknown as Record<string, unknown>);
  sampleM.delete();
  sampleC.delete();
}

/** Load Manifold once. `wasmUrl` is needed in the browser; Node finds the file itself. */
export function initManifold(wasmUrl?: string): Promise<ManifoldToplevel> {
  if (wasm) return Promise.resolve(wasm);
  if (!loading) {
    const opts = wasmUrl ? { locateFile: () => wasmUrl } : {};
    loading = (Module as unknown as (o: object) => Promise<ManifoldToplevel>)(opts).then((w) => {
      w.setup();
      instrument(w);
      wasm = w;
      return w;
    });
  }
  return loading;
}

export function M(): ManifoldToplevel {
  if (!wasm) throw new Error('Geometry engine not loaded yet');
  return wasm;
}

/** Run `fn`, then free every Manifold object created while it ran. Extract plain data inside `fn`. */
export function scoped<T>(fn: () => T): T {
  const outer = tracked;
  const mine = new Set<{ delete(): void; isDeleted?(): boolean }>();
  tracked = mine;
  try {
    return fn();
  } finally {
    tracked = outer;
    for (const h of mine) {
      try {
        if (!(h as { isDeleted(): boolean }).isDeleted()) h.delete();
      } catch {
        /* already freed */
      }
    }
  }
}
