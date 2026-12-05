// Design state with undo/redo history and autosave to localStorage.

import { produce, type Draft } from 'immer';
import { useSyncExternalStore } from 'react';
import type { Config } from '../model/types';
import { defaultConfig } from '../model/defaults';
import { validateConfig } from '../model/validate';

const STORAGE_KEY = 'rapidcase:design';
const MAX_HISTORY = 200;
/** Edits to the same field within this window merge into one undo step. */
const COALESCE_MS = 800;

interface State {
  config: Config;
  past: Config[];
  future: Config[];
}

type Listener = () => void;

function loadSaved(): { config: Config; notice?: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { config: defaultConfig() };
    const r = validateConfig(JSON.parse(raw));
    if (r.ok && r.config) return { config: r.config };
    return { config: defaultConfig(), notice: 'Your saved design could not be restored, so a new one was started.' };
  } catch {
    return { config: defaultConfig() };
  }
}

class DesignStore {
  private state: State;
  private listeners = new Set<Listener>();
  private lastKey: string | null = null;
  private lastTime = 0;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  readonly startupNotice?: string;

  constructor() {
    const { config, notice } = typeof localStorage !== 'undefined' ? loadSaved() : { config: defaultConfig(), notice: undefined };
    this.state = { config, past: [], future: [] };
    this.startupNotice = notice;
  }

  getState = (): State => this.state;

  subscribe = (l: Listener): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  private set(next: State): void {
    this.state = next;
    this.listeners.forEach((l) => l());
    this.scheduleSave();
  }

  /** Change the design. `key` groups rapid edits of one field into a single undo step. */
  update = (recipe: (draft: Draft<Config>) => void, key?: string): void => {
    const prev = this.state.config;
    const next = produce(prev, recipe);
    if (next === prev) return;
    const now = Date.now();
    const coalesce = !!key && key === this.lastKey && now - this.lastTime < COALESCE_MS;
    this.lastKey = key ?? null;
    this.lastTime = now;
    const past = coalesce ? this.state.past : [...this.state.past, prev].slice(-MAX_HISTORY);
    this.set({ config: next, past, future: [] });
  };

  /** Replace the whole design (import, new design) as one undoable step. */
  replace = (config: Config): void => {
    this.lastKey = null;
    this.set({ config, past: [...this.state.past, this.state.config].slice(-MAX_HISTORY), future: [] });
  };

  undo = (): void => {
    const { past, config, future } = this.state;
    if (!past.length) return;
    this.lastKey = null;
    this.set({ config: past[past.length - 1], past: past.slice(0, -1), future: [config, ...future] });
  };

  redo = (): void => {
    const { past, config, future } = this.state;
    if (!future.length) return;
    this.lastKey = null;
    this.set({ config: future[0], past: [...past, config], future: future.slice(1) });
  };

  private scheduleSave(): void {
    if (typeof localStorage === 'undefined') return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(this.flush, 400);
  }

  /** Write the design to localStorage now (also called when the page is hidden or closed). */
  flush = (): void => {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state.config));
    } catch {
      /* storage full or disabled: autosave is best effort */
    }
  };
}

export const store = new DesignStore();

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', store.flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') store.flush();
  });
}

export function useConfig(): Config {
  return useSyncExternalStore(store.subscribe, () => store.getState().config);
}

export function useHistory(): { canUndo: boolean; canRedo: boolean } {
  const canUndo = useSyncExternalStore(store.subscribe, () => store.getState().past.length > 0);
  const canRedo = useSyncExternalStore(store.subscribe, () => store.getState().future.length > 0);
  return { canUndo, canRedo };
}

/** Set a value by dotted path, e.g. set('box.length', 80). */
export function setPath(path: string, value: unknown): void {
  store.update((draft) => {
    const keys = path.split('.');
    let o = draft as unknown as Record<string, unknown>;
    for (const k of keys.slice(0, -1)) o = o[k] as Record<string, unknown>;
    o[keys[keys.length - 1]] = value;
  }, path);
}

/** Update one item of a list by id, e.g. updateItem('cutouts', id, { u: 3 }). */
export function updateItem<T extends { id: string }>(listPath: string, id: string, patch: Partial<T>): void {
  store.update(
    (draft) => {
      const list = getList(draft as unknown as Config, listPath) as unknown as T[];
      const item = list.find((x) => x.id === id);
      if (item) Object.assign(item, patch);
    },
    `${listPath}:${id}:${Object.keys(patch).join(',')}`,
  );
}

export function getList(cfg: Config, listPath: string): { id: string }[] {
  let o: unknown = cfg;
  for (const k of listPath.split('.')) o = (o as Record<string, unknown>)[k];
  return o as { id: string }[];
}

export function addItem<T extends { id: string }>(listPath: string, item: T): void {
  store.update((draft) => {
    (getList(draft as unknown as Config, listPath) as unknown as T[]).push(item);
  });
}

export function removeItem(listPath: string, id: string): void {
  store.update((draft) => {
    const list = getList(draft as unknown as Config, listPath);
    const i = list.findIndex((x) => x.id === id);
    if (i >= 0) list.splice(i, 1);
  });
}
