// Validation for imported (and autosaved) configurations. The default config
// acts as the schema: every value must have the same type as its default.
// Missing settings are filled in from the defaults so older files keep working.

import { findBoard } from '../data/boards';
import { DEFAULT_FONT, findFont } from '../data/fonts';
import { BATTERY_TYPES } from '../data/batteries';
import { CONFIG_VERSION, type Config } from './types';
import {
  defaultConfig,
  makeBattery,
  makeBoard,
  makeCutout,
  makeDivider,
  makeMark,
  makeStandoff,
  makeVent,
  makeZipTie,
  newId,
} from './defaults';

const FACES = ['front', 'back', 'left', 'right', 'lid', 'bottom'];
const FASTENER = ['selftap', 'insert', 'nut'];
const SIZES = ['M2', 'M2.5', 'M3', 'M4'];

/** Allowed values, keyed by path with array indices written as []. */
const ENUMS: Record<string, readonly (string | number)[]> = {
  'box.dimMode': ['inner', 'outer'],
  'lid.type': ['screw', 'snap', 'slide', 'hinge'],
  'lid.screwHead': ['countersunk', 'counterbore', 'flat'],
  'lid.nutPosition': ['bottom', 'top'],
  'lid.snapPryFace': ['front', 'back', 'left', 'right'],
  'lid.slideEnd': ['right', 'left'],
  'fastening.lid.type': FASTENER,
  'fastening.lid.size': SIZES,
  'cutouts[].category': ['hole', 'panel'],
  'cutouts[].face': FACES,
  'cutouts[].shape': ['circle', 'rect'],
  'vents[].face': FACES,
  'vents[].pattern': ['slots', 'round', 'hex'],
  'vents[].orientation': ['horizontal', 'vertical'],
  'pcb.boards[].rotation': [0, 90, 180, 270],
  'pcb.boards[].screw.type': FASTENER,
  'pcb.boards[].screw.size': SIZES,
  'pcb.standoffs[].screw.type': FASTENER,
  'pcb.standoffs[].screw.size': SIZES,
  'dividers[].axis': ['x', 'y'],
  'mounting.flanges.sides': ['ends', 'sides'],
  'mounting.flanges.screwHead': ['countersunk', 'counterbore', 'flat'],
  'marks[].kind': ['text', 'logo'],
  'marks[].face': FACES,
  'marks[].mode': ['emboss', 'engrave'],
  'extras.zipTies[].rotation': [0, 90],
  'extras.batteries[].type': BATTERY_TYPES,
  'extras.batteries[].rotation': [0, 90],
  'extras.batteries[].pouch.leadEnd': [1, -1],
};

const ITEMS: Record<string, () => unknown> = {
  cutouts: () => makeCutout(),
  vents: () => makeVent(),
  'pcb.standoffs': () => makeStandoff(),
  'pcb.boards': () => makeBoard('arduino-uno'),
  'pcb.boards[].disabledPorts': () => '',
  dividers: () => makeDivider(),
  marks: () => makeMark('text'),
  'extras.zipTies': () => makeZipTie(),
  'extras.batteries': () => makeBattery(),
};

/** Numbers that may be negative (positions and angles). */
const SIGNED = new Set(['u', 'v', 'x', 'y', 'position', 'offset', 'rotation']);
const MAX_ABS = 5000;

export interface ValidationResult {
  ok: boolean;
  config?: Config;
  errors: string[];
  warnings: string[];
}

function typeName(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'a list';
  return typeof v === 'object' ? 'an object' : `a ${typeof v}`;
}

function validateLogo(v: unknown, path: string, errors: string[]): unknown {
  if (v === null) return null;
  const o = v as Record<string, unknown>;
  if (!o || typeof o !== 'object' || !Array.isArray(o.polygons)) {
    errors.push(`${path}: expected logo data or null.`);
    return null;
  }
  const ok = o.polygons.every(
    (c) => Array.isArray(c) && c.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n))),
  );
  if (!ok) {
    errors.push(`${path}.polygons: contains invalid points.`);
    return null;
  }
  return {
    name: typeof o.name === 'string' ? o.name : 'logo',
    polygons: o.polygons,
    aspect: typeof o.aspect === 'number' && Number.isFinite(o.aspect) ? o.aspect : 1,
  };
}

function walk(value: unknown, template: unknown, path: string, key: string, schemaPath: string, errors: string[]): unknown {
  if (schemaPath.endsWith('.logo')) return validateLogo(value, path, errors);
  const allowed = ENUMS[schemaPath];
  if (typeof template === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      errors.push(`${path}: expected a number, got ${typeName(value)}.`);
      return template;
    }
    if (allowed && !allowed.includes(value)) {
      errors.push(`${path}: must be one of ${allowed.join(', ')}.`);
      return template;
    }
    if (Math.abs(value) > MAX_ABS) errors.push(`${path}: ${value} is out of range.`);
    else if (value < 0 && !SIGNED.has(key)) errors.push(`${path}: must not be negative.`);
    return value;
  }
  if (typeof template === 'string') {
    if (typeof value !== 'string') {
      errors.push(`${path}: expected text, got ${typeName(value)}.`);
      return template;
    }
    if (allowed && !allowed.includes(value)) {
      errors.push(`${path}: "${value}" is not valid; use one of ${allowed.join(', ')}.`);
      return template;
    }
    return value;
  }
  if (typeof template === 'boolean') {
    if (typeof value !== 'boolean') {
      errors.push(`${path}: expected true or false, got ${typeName(value)}.`);
      return template;
    }
    return value;
  }
  if (Array.isArray(template)) {
    if (!Array.isArray(value)) {
      errors.push(`${path}: expected a list, got ${typeName(value)}.`);
      return template;
    }
    const make = ITEMS[schemaPath];
    if (!make) return template;
    return value.map((item, i) => {
      const t = make();
      const out = walk(item, t, `${path}[${i}]`, key, `${schemaPath}[]`, errors);
      if (out && typeof out === 'object' && 'id' in (out as object)) {
        const o = out as { id: unknown };
        if (typeof o.id !== 'string' || !o.id) o.id = newId();
      }
      return out;
    });
  }
  if (template && typeof template === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      errors.push(`${path || 'file'}: expected an object, got ${typeName(value)}.`);
      return template;
    }
    const out: Record<string, unknown> = {};
    const v = value as Record<string, unknown>;
    for (const k of Object.keys(template as object)) {
      const t = (template as Record<string, unknown>)[k];
      const p = path ? `${path}.${k}` : k;
      const sp = schemaPath ? `${schemaPath}.${k}` : k;
      out[k] = k in v ? walk(v[k], t, p, k, sp, errors) : t;
    }
    return out;
  }
  return value;
}

/** Upgrade older config versions to the current one. */
function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  const out = { ...raw };
  // Version 1 -> 2: a single board ("pcb.board" and its settings) became a list of placed boards.
  if ((raw.version as number) < 2 && raw.pcb && typeof raw.pcb === 'object') {
    const p = raw.pcb as Record<string, unknown>;
    const boards: unknown[] = [];
    if (typeof p.board === 'string' && p.board !== 'none') {
      boards.push({
        id: newId('p'),
        preset: p.board,
        x: p.x,
        y: p.y,
        rotation: p.rotation,
        standoffHeight: p.standoffHeight,
        standoffDiameter: p.standoffDiameter,
        pcbThickness: p.pcbThickness,
        disabledPorts: p.disabledPorts,
      });
    }
    out.pcb = { ...p, boards };
  }
  // One screw setting for all standoffs ("fastening.pcb") became a setting on each standoff and board.
  const f = (raw.fastening as Record<string, unknown> | undefined)?.pcb;
  const p = out.pcb as Record<string, unknown> | undefined;
  if (f && typeof f === 'object' && p && typeof p === 'object') {
    const give = (list: unknown) =>
      Array.isArray(list) ? list.map((it) => (it && typeof it === 'object' && !('screw' in it) ? { ...it, screw: { ...f } } : it)) : list;
    out.pcb = { ...p, boards: give(p.boards), standoffs: give(p.standoffs) };
  }
  return out;
}

export function validateConfig(raw: unknown): ValidationResult {
  const warnings: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['This is not a RapidCase configuration file.'], warnings };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.version !== 'number' || !obj.box) {
    return { ok: false, errors: ['This is not a RapidCase configuration file (missing "version" or "box").'], warnings };
  }
  if (obj.version > CONFIG_VERSION) {
    return { ok: false, errors: [`This file was made by a newer version of RapidCase (format ${obj.version}).`], warnings };
  }
  const errors: string[] = [];
  const migrated = migrate(obj);
  const cfg = walk(migrated, defaultConfig(), '', '', '', errors) as Config;
  cfg.version = CONFIG_VERSION;
  for (const b of cfg.pcb.boards.filter((pb) => !findBoard(pb.preset))) warnings.push(`Unknown board "${b.preset}" was removed.`);
  cfg.pcb.boards = cfg.pcb.boards.filter((pb) => findBoard(pb.preset));
  for (const m of cfg.marks) {
    if (!findFont(m.font)) {
      warnings.push(`Unknown font "${m.font}" was replaced with the default.`);
      m.font = DEFAULT_FONT;
    }
  }
  for (const m of cfg.marks) if (m.kind === 'logo' && !m.logo) warnings.push('A logo without image data was kept but will not appear.');
  if (errors.length) return { ok: false, errors: errors.slice(0, 12).concat(errors.length > 12 ? [`…and ${errors.length - 12} more.`] : []), warnings };
  return { ok: true, config: cfg, errors, warnings };
}
