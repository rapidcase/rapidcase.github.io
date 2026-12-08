// Interface preferences (not part of the design, not in undo history).

import { useSyncExternalStore } from 'react';
import type { Units } from '../model/types';

export type Layout = 'assembled' | 'exploded' | 'side';
export type Theme = 'light' | 'dark';
export type Snap = 'vertex' | 'face' | 'center';

export interface Prefs {
  units: Units;
  theme: Theme;
  open: Record<string, boolean>;
  showBase: boolean;
  showLid: boolean;
  /** Names of extra parts (hinge pin, gasket, test print) hidden in the preview. */
  hiddenParts: string[];
  showBoard: boolean;
  showFaces: boolean;
  layout: Layout;
  snap: Snap;
}

const KEY = 'rapidcase:prefs';

function systemTheme(): Theme {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const DEFAULTS: Prefs = {
  units: 'mm',
  theme: 'light',
  open: { enclosure: true },
  showBase: true,
  showLid: true,
  hiddenParts: [],
  showBoard: true,
  showFaces: false,
  layout: 'assembled',
  snap: 'vertex',
};

const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);

function load(): Prefs {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (!raw) return { ...DEFAULTS, theme: systemTheme() };
    const p = JSON.parse(raw);
    return {
      ...DEFAULTS,
      ...p,
      units: pick(p.units, ['mm', 'in'], 'mm'),
      theme: pick(p.theme, ['light', 'dark'], systemTheme()),
      layout: pick(p.layout, ['assembled', 'exploded', 'side'], p.explode ? 'exploded' : 'assembled'),
      snap: pick(p.snap, ['vertex', 'face', 'center'], 'vertex'),
      open: { ...DEFAULTS.open, ...(p.open || {}) },
      hiddenParts: Array.isArray(p.hiddenParts) ? p.hiddenParts.filter((n: unknown) => typeof n === 'string') : [],
    };
  } catch {
    return DEFAULTS;
  }
}

let prefs = load();
const listeners = new Set<() => void>();

export function setPrefs(patch: Partial<Prefs>): void {
  prefs = { ...prefs, ...patch };
  listeners.forEach((l) => l());
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => prefs,
  );
}
