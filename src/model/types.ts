// The design configuration. Every length is stored in millimetres, whatever
// unit the interface displays, so switching units never changes a value.

export const CONFIG_VERSION = 2;

export type Units = 'mm' | 'in';
export type Face = 'front' | 'back' | 'left' | 'right' | 'lid' | 'bottom';
export type SideFace = 'front' | 'back' | 'left' | 'right';
export type LidType = 'screw' | 'snap' | 'slide' | 'hinge';
export type FastenerType = 'selftap' | 'insert' | 'nut';
export type ScrewSize = 'M2' | 'M2.5' | 'M3' | 'M4';
export type Rotation = 0 | 90 | 180 | 270;

export interface BoxSettings {
  /** Whether length/width/height describe the inside cavity or the outside. */
  dimMode: 'inner' | 'outer';
  length: number;
  width: number;
  height: number;
  wall: number;
  floor: number;
  lid: number;
  cornerRadius: number;
  chamferBottom: number;
  chamferTop: number;
}

export interface LidSettings {
  type: LidType;
  // Screw-on
  screwHead: 'countersunk' | 'counterbore' | 'flat';
  /** Nut traps for lid screws: at the bottom of the base, or near the top of the post (short screws). */
  nutPosition: 'bottom' | 'top';
  // Alignment lip (screw-on and hinged; always present on snap-fit)
  lip: boolean;
  lipHeight: number;
  lipThickness: number;
  // Snap-fit
  snapCount: number;
  snapEnds: boolean;
  /** Pry slot: a notch in a wall top for levering the lid off (snap-fit). */
  snapPrySlot: boolean;
  snapPryFace: SideFace;
  /** Pry slot size (snap-fit and hinged lids). */
  pryWidth: number;
  pryDepth: number;
  snapDepth: number;
  snapLength: number;
  // Sliding
  slideEnd: 'right' | 'left';
  dovetail: number;
  grip: boolean;
  /** Ridge under the lid that clicks past the end wall when fully inserted. */
  slideDetent: boolean;
  /** Slots beside the detent bumps that make the lid edges springier. */
  slideFlexSlots: boolean;
  // Hinged
  knuckles: number;
  knuckleDiameter: number;
  pinDiameter: number;
  exportPin: boolean;
  /** Hinged lid clicks shut: a bump on the front of the lip snaps into the front wall. */
  hingeClick: boolean;
  /** Number of click-shut snaps along the front (split either side of a pry slot). */
  hingeClickCount: number;
  /** Hinged lid pry slot, in the front wall (opposite the hinge). */
  hingePrySlot: boolean;
}

export interface Fastener {
  type: FastenerType;
  size: ScrewSize;
}

export interface FasteningSettings {
  lid: Fastener;
}

/** A hole or cutout on one face. u/v are measured from the face centre, as seen from outside. */
export interface Cutout {
  id: string;
  category: 'hole' | 'panel';
  label: string;
  face: Face;
  shape: 'circle' | 'rect';
  u: number;
  v: number;
  /** Circle diameter. */
  d: number;
  /** Rectangle width (horizontal on the face) and height. */
  w: number;
  h: number;
  /** Rectangle corner radius. */
  r: number;
  /** Optional recess from the inside around the cutout (display modules, etc.). 0 = none. */
  recess: number;
  recessDepth: number;
}

export interface Vent {
  id: string;
  face: Face;
  pattern: 'slots' | 'round' | 'hex';
  u: number;
  v: number;
  /** Slot width, hole diameter or hexagon size (across flats). */
  size: number;
  /** Slot length. */
  length: number;
  /** Gap between openings. */
  spacing: number;
  cols: number;
  rows: number;
  orientation: 'horizontal' | 'vertical';
}

export interface Standoff {
  id: string;
  x: number;
  y: number;
  height: number;
  diameter: number;
  screw: Fastener;
}

/** One board preset placed in the enclosure. */
export interface PlacedBoard {
  id: string;
  /** Board preset id from data/boards.ts. */
  preset: string;
  /** Centre of the board, from the centre of the box. */
  x: number;
  y: number;
  rotation: Rotation;
  standoffHeight: number;
  standoffDiameter: number;
  /** Screws for this board's standoffs. */
  screw: Fastener;
  pcbThickness: number;
  disabledPorts: string[];
}

export interface PcbSettings {
  boards: PlacedBoard[];
  /** Show the boards in the preview. */
  showBoard: boolean;
  /** Also export a thin test plate carrying just the standoffs, to check the boards fit. */
  testPrint: boolean;
  standoffs: Standoff[];
}

export interface Divider {
  id: string;
  /** 'x': the wall runs along the length (X) and sits at Y = position. 'y': runs along the width. */
  axis: 'x' | 'y';
  position: number;
  /** Length of the wall; 0 = the full inside length or width. */
  length: number;
  /** Centre of the wall along its run (used when length > 0). */
  offset: number;
  height: number;
  thickness: number;
}

export interface MountingSettings {
  flanges: {
    enabled: boolean;
    sides: 'ends' | 'sides';
    width: number;
    thickness: number;
    holeDiameter: number;
    holes: number;
    slotted: boolean;
    screwHead: 'countersunk' | 'counterbore' | 'flat';
    headDiameter: number;
  };
  keyholes: {
    enabled: boolean;
    count: number;
    spacing: number;
    offset: number;
    headDiameter: number;
    shankDiameter: number;
    slotLength: number;
    /** Height of the channel the screw head slides in, above the floor. */
    headClearance: number;
  };
  feet: {
    enabled: boolean;
    diameter: number;
    depth: number;
    inset: number;
  };
}

export interface LogoData {
  name: string;
  /** Contours normalised to a width of 1, centred on the origin, Y up. */
  polygons: number[][][];
  aspect: number; // height / width
}

export interface Mark {
  id: string;
  kind: 'text' | 'logo';
  face: Face;
  u: number;
  v: number;
  rotation: number;
  mode: 'emboss' | 'engrave';
  depth: number;
  /** Font id from data/fonts.ts ('simple' = built-in stroke font). */
  font: string;
  text: string;
  /** Text cap height. */
  size: number;
  /** Logo width. */
  width: number;
  logo: LogoData | null;
}

export interface ZipTie {
  id: string;
  x: number;
  y: number;
  rotation: 0 | 90;
  tieWidth: number;
  /** Overall anchor height above the floor. The opening under the bridge grows with it. */
  height: number;
  /** Material thickness of the two legs and the bridge. */
  thickness: number;
  /** Size of the anchor along the tie. */
  depth: number;
}

export type BatteryType = 'AA' | 'AAA' | '18650' | '9V' | 'CR2032' | 'LiPo';

export interface Battery {
  id: string;
  type: BatteryType;
  count: number;
  x: number;
  y: number;
  rotation: 0 | 90;
  /** Size of a LiPo pouch cell (used when type is 'LiPo'). */
  pouch: {
    length: number;
    width: number;
    thickness: number;
    /** Which end wall has the gap for the wires (+1 or -1 along the cells' length). */
    leadEnd: 1 | -1;
    /** Position of the wire gap along that end wall, from its centre. */
    leadOffset: number;
    /** Width of the wire gap. */
    leadWidth: number;
  };
}

export interface ExtrasSettings {
  zipTies: ZipTie[];
  batteries: Battery[];
  /** Groove in the wall top plus a matching printed gasket (TPU). */
  gasket: { enabled: boolean; width: number; depth: number; squeeze: number };
}

export interface PrintSettings {
  /** Gap between mating parts. Defaults to DEFAULT_CLEARANCE. */
  clearance: number;
}

export interface Config {
  version: number;
  box: BoxSettings;
  lid: LidSettings;
  fastening: FasteningSettings;
  cutouts: Cutout[];
  vents: Vent[];
  pcb: PcbSettings;
  dividers: Divider[];
  mounting: MountingSettings;
  marks: Mark[];
  extras: ExtrasSettings;
  print: PrintSettings;
}
