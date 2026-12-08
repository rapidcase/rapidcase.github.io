import { DEFAULT_CLEARANCE, PCB_THICKNESS } from '../geometry/constants';
import { findCutoutPreset } from '../data/cutoutPresets';
import { findBoard } from '../data/boards';
import { DEFAULT_FONT } from '../data/fonts';
import {
  CONFIG_VERSION,
  type Battery,
  type BatteryType,
  type Config,
  type Cutout,
  type Divider,
  type Face,
  type Mark,
  type PlacedBoard,
  type Standoff,
  type Vent,
  type ZipTie,
} from './types';

let counter = 0;
export function newId(prefix = 'i'): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

export function makeCutout(partial: Partial<Cutout> = {}): Cutout {
  return {
    id: newId('c'),
    category: 'hole',
    label: 'Hole',
    face: 'front',
    shape: 'circle',
    u: 0,
    v: 0,
    d: 5,
    w: 10,
    h: 5,
    r: 0.5,
    recess: 0,
    recessDepth: 1,
    ...partial,
  };
}

export function cutoutFromPreset(presetId: string, face: Face, category: Cutout['category']): Cutout {
  const p = findCutoutPreset(presetId);
  if (!p) return makeCutout({ face, category });
  return makeCutout({
    category,
    label: p.label,
    face,
    shape: p.shape,
    d: p.d ?? 5,
    w: p.w ?? 10,
    h: p.h ?? 5,
    r: p.r ?? 0.5,
  });
}

export function makeVent(partial: Partial<Vent> = {}): Vent {
  return {
    id: newId('v'),
    face: 'lid',
    pattern: 'slots',
    u: 0,
    v: 0,
    size: 2,
    length: 20,
    spacing: 2,
    cols: 1,
    rows: 6,
    orientation: 'horizontal',
    ...partial,
  };
}

export function makeBoard(preset: string, partial: Partial<PlacedBoard> = {}): PlacedBoard {
  const b = findBoard(preset);
  return {
    id: newId('p'),
    preset,
    x: 0,
    y: 0,
    rotation: 0,
    standoffHeight: b?.standoffHeight ?? 5,
    standoffDiameter: 6,
    screw: { type: 'selftap', size: b?.screw ?? 'M3' },
    pcbThickness: PCB_THICKNESS,
    disabledPorts: [],
    ...partial,
  };
}

export function makeStandoff(partial: Partial<Standoff> = {}): Standoff {
  return { id: newId('s'), x: 0, y: 0, height: 5, diameter: 6, screw: { type: 'selftap', size: 'M3' }, ...partial };
}

export function makeDivider(partial: Partial<Divider> = {}): Divider {
  return { id: newId('d'), axis: 'y', position: 0, length: 0, offset: 0, height: 15, thickness: 1.6, ...partial };
}

export function makeMark(kind: Mark['kind'], partial: Partial<Mark> = {}): Mark {
  return {
    id: newId('m'),
    kind,
    face: 'lid',
    u: 0,
    v: 0,
    rotation: 0,
    mode: 'engrave',
    depth: 0.6,
    font: DEFAULT_FONT,
    text: 'RapidCase',
    size: 6,
    width: 20,
    logo: null,
    ...partial,
  };
}

export function makeZipTie(partial: Partial<ZipTie> = {}): ZipTie {
  return { id: newId('z'), x: 0, y: 0, rotation: 0, tieWidth: 3.6, height: 4, thickness: 2, depth: 5, ...partial };
}

export function makeBattery(type: BatteryType = 'AA', partial: Partial<Battery> = {}): Battery {
  return { id: newId('b'), type, count: 2, x: 0, y: 0, rotation: 0, pouch: { length: 50, width: 34, thickness: 5, leadEnd: 1, leadOffset: 0, leadWidth: 10 }, ...partial };
}

/** The design shown on first load and after "New design". */
export function defaultConfig(): Config {
  return {
    version: CONFIG_VERSION,
    box: {
      dimMode: 'inner',
      length: 80,
      width: 50,
      height: 25,
      wall: 2,
      floor: 2,
      lid: 2,
      cornerRadius: 3,
      chamferBottom: 0,
      chamferTop: 0.6,
    },
    lid: {
      type: 'screw',
      screwHead: 'countersunk',
      nutPosition: 'bottom',
      lip: true,
      lipHeight: 4,
      lipThickness: 1.2,
      snapCount: 2,
      snapEnds: true,
      snapPrySlot: false,
      snapPryFace: 'front',
      pryWidth: 10,
      pryDepth: 1.5,
      snapDepth: 0.6,
      snapLength: 8,
      slideEnd: 'right',
      dovetail: 1,
      grip: true,
      slideDetent: true,
      slideFlexSlots: false,
      knuckles: 5,
      knuckleDiameter: 6,
      pinDiameter: 1.75,
      exportPin: false,
      hingeClick: false,
      hingeClickCount: 1,
      hingePrySlot: false,
    },
    fastening: {
      lid: { type: 'selftap', size: 'M3' },
    },
    cutouts: [cutoutFromPreset('usb-c', 'front', 'hole')],
    vents: [],
    pcb: {
      boards: [],
      showBoard: true,
      testPrint: false,
      standoffs: [],
    },
    dividers: [],
    mounting: {
      flanges: { enabled: false, sides: 'ends', width: 10, thickness: 3, holeDiameter: 4.5, holes: 1, slotted: false, screwHead: 'flat', headDiameter: 8 },
      keyholes: { enabled: false, count: 2, spacing: 50, offset: 0, headDiameter: 8, shankDiameter: 4, slotLength: 8, headClearance: 3 },
      feet: { enabled: false, diameter: 8, depth: 1, inset: 3 },
    },
    marks: [],
    extras: {
      zipTies: [],
      batteries: [],
      gasket: { enabled: false, width: 1.6, depth: 1.2, squeeze: 0.4 },
    },
    print: { clearance: DEFAULT_CLEARANCE },
  };
}
