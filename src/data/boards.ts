// Development board presets. To add a board, append an entry.
//
// Board coordinates: origin at the board's lower-left corner, X along the
// long edge, Y along the short edge, viewed from the component side. Edges are
// named x0 (left, X = 0), x1 (right), y0 (bottom, Y = 0) and y1 (top).
//
// `verified` records which values were checked against an official
// mechanical drawing. Anything unverified is flagged in the interface so the
// user knows to measure their own board.

export type BoardEdge = 'x0' | 'x1' | 'y0' | 'y1';

export interface BoardPort {
  id: string;
  label: string;
  /** Cutout preset id from cutoutPresets.ts. */
  preset: string;
  edge: BoardEdge;
  /** Position of the connector centre along the edge, from the board origin. */
  pos: number;
  /** Height of the connector centre above the top of the PCB (negative = underside). */
  z: number;
  /** How far the connector sticks out past the board edge. */
  overhang: number;
}

export interface BoardPreset {
  id: string;
  name: string;
  length: number;
  width: number;
  /** Mounting holes. Boards without holes get corner guides instead of standoffs. */
  holes: { x: number; y: number; d: number }[];
  ports: BoardPort[];
  /** Suggested standoff height (taller for boards with pin headers underneath). */
  standoffHeight: number;
  /** Suggested screw size for the mounting holes. */
  screw?: 'M2' | 'M2.5' | 'M3';
  verified: { outline: boolean; holes: boolean; ports: boolean };
  source: string;
}

const PI_HOLES_85x56 = [
  { x: 3.5, y: 3.5, d: 2.7 },
  { x: 61.5, y: 3.5, d: 2.7 },
  { x: 3.5, y: 52.5, d: 2.7 },
  { x: 61.5, y: 52.5, d: 2.7 },
];

export const BOARDS: BoardPreset[] = [
  {
    id: 'arduino-uno',
    name: 'Arduino Uno R3',
    length: 68.6,
    width: 53.3,
    holes: [
      { x: 13.97, y: 2.54, d: 3.2 },
      { x: 15.24, y: 50.8, d: 3.2 },
      { x: 66.04, y: 7.62, d: 3.2 },
      { x: 66.04, y: 35.56, d: 3.2 },
    ],
    ports: [
      { id: 'usb', label: 'USB-B', preset: 'usb-b', edge: 'x0', pos: 38.1, z: 5.5, overhang: 6.3 },
      { id: 'power', label: 'DC barrel jack', preset: 'dc-pcb', edge: 'x0', pos: 7.6, z: 5.5, overhang: 1.9 },
    ],
    standoffHeight: 5,
    screw: 'M3',
    verified: { outline: true, holes: true, ports: false },
    source: 'Arduino Uno Rev3 board drawing (holes at 0.1" grid positions). Connector positions are approximate.',
  },
  {
    id: 'arduino-mega',
    name: 'Arduino Mega 2560',
    length: 101.6,
    width: 53.34,
    holes: [
      { x: 13.97, y: 2.54, d: 3.2 },
      { x: 15.24, y: 50.8, d: 3.2 },
      { x: 66.04, y: 7.62, d: 3.2 },
      { x: 66.04, y: 35.56, d: 3.2 },
      { x: 90.17, y: 50.8, d: 3.2 },
      { x: 96.52, y: 2.54, d: 3.2 },
    ],
    ports: [
      { id: 'usb', label: 'USB-B', preset: 'usb-b', edge: 'x0', pos: 38.1, z: 5.5, overhang: 6.3 },
      { id: 'power', label: 'DC barrel jack', preset: 'dc-pcb', edge: 'x0', pos: 7.6, z: 5.5, overhang: 1.9 },
    ],
    standoffHeight: 5,
    screw: 'M3',
    verified: { outline: true, holes: true, ports: false },
    source: 'Arduino Mega 2560 Rev3 board drawing (holes on the 0.05" grid; the first four match the Uno). Connector positions are approximate.',
  },
  {
    id: 'arduino-nano',
    name: 'Arduino Nano (V3)',
    length: 43.18,
    width: 17.78,
    holes: [
      { x: 1.27, y: 1.27, d: 1.7 },
      { x: 41.91, y: 1.27, d: 1.7 },
      { x: 1.27, y: 16.51, d: 1.7 },
      { x: 41.91, y: 16.51, d: 1.7 },
    ],
    ports: [{ id: 'usb', label: 'Mini-USB', preset: 'mini-usb', edge: 'x0', pos: 8.89, z: 2, overhang: 1.5 }],
    standoffHeight: 10,
    screw: 'M2',
    verified: { outline: true, holes: false, ports: false },
    source: 'Outline 0.7" x 1.7" from the Arduino Nano datasheet. Hole positions and USB height not verified: measure your board.',
  },
  {
    id: 'esp32-devkitc',
    name: 'ESP32-DevKitC V4',
    length: 54.4,
    width: 27.9,
    holes: [],
    ports: [{ id: 'usb', label: 'Micro-USB', preset: 'micro-usb', edge: 'x0', pos: 13.95, z: 1.5, overhang: 1 }],
    standoffHeight: 10,
    verified: { outline: false, holes: true, ports: false },
    source: 'No mounting holes; held by corner guides. Outline and USB position not verified against an Espressif drawing.',
  },
  {
    id: 'esp32-s3-devkitc',
    name: 'ESP32-S3-DevKitC-1',
    length: 62.7,
    width: 25.4,
    holes: [],
    ports: [
      { id: 'usb-uart', label: 'USB (UART)', preset: 'usb-c', edge: 'x0', pos: 6.5, z: 1.6, overhang: 1 },
      { id: 'usb-otg', label: 'USB (OTG)', preset: 'usb-c', edge: 'x0', pos: 18.9, z: 1.6, overhang: 1 },
    ],
    standoffHeight: 10,
    verified: { outline: false, holes: true, ports: false },
    source: 'No mounting holes; held by corner guides. Outline and USB positions not verified (board v1.1 with USB-C).',
  },
  {
    id: 'esp32-doit-v1',
    name: 'ESP32 DevKit V1 (DOIT, 30-pin)',
    length: 51.5,
    width: 28.3,
    holes: [],
    ports: [{ id: 'usb', label: 'Micro-USB', preset: 'micro-usb', edge: 'x0', pos: 14.15, z: 1.5, overhang: 1 }],
    standoffHeight: 10,
    verified: { outline: false, holes: true, ports: false },
    source: 'Clone boards vary. No mounting holes; held by corner guides. Measure your board.',
  },
  {
    id: 'esp32-c3-supermini',
    name: 'ESP32-C3 SuperMini',
    length: 22.52,
    width: 18,
    holes: [],
    ports: [{ id: 'usb', label: 'USB-C', preset: 'usb-c', edge: 'x0', pos: 9, z: 1.6, overhang: 0.8 }],
    standoffHeight: 10,
    verified: { outline: false, holes: true, ports: false },
    source: 'Clone boards vary. No mounting holes; held by corner guides. Outline and USB position not verified: measure your board.',
  },
  {
    id: 'rpi-5',
    name: 'Raspberry Pi 5',
    length: 85,
    width: 56,
    holes: PI_HOLES_85x56,
    ports: [
      { id: 'power', label: 'USB-C power', preset: 'usb-c', edge: 'y0', pos: 11.2, z: 1.6, overhang: 1 },
      { id: 'hdmi0', label: 'Micro HDMI 0', preset: 'micro-hdmi', edge: 'y0', pos: 25.8, z: 1.6, overhang: 1 },
      { id: 'hdmi1', label: 'Micro HDMI 1', preset: 'micro-hdmi', edge: 'y0', pos: 39.2, z: 1.6, overhang: 1 },
      { id: 'eth', label: 'Ethernet', preset: 'rj45', edge: 'x1', pos: 10.2, z: 6.8, overhang: 2.5 },
      { id: 'usb3', label: 'USB 3.0 (dual)', preset: 'usb-a-dual', edge: 'x1', pos: 29.1, z: 8, overhang: 2.1 },
      { id: 'usb2', label: 'USB 2.0 (dual)', preset: 'usb-a-dual', edge: 'x1', pos: 47, z: 8, overhang: 2.1 },
      { id: 'sd', label: 'microSD', preset: 'microsd', edge: 'x0', pos: 28, z: -2.4, overhang: 2.5 },
    ],
    standoffHeight: 5,
    screw: 'M2.5',
    verified: { outline: true, holes: true, ports: false },
    source: 'Outline and holes from the Raspberry Pi 5 mechanical drawing. Connector positions are approximate.',
  },
  {
    id: 'rpi-4b',
    name: 'Raspberry Pi 4 Model B',
    length: 85,
    width: 56,
    holes: PI_HOLES_85x56,
    ports: [
      { id: 'power', label: 'USB-C power', preset: 'usb-c', edge: 'y0', pos: 11.2, z: 1.6, overhang: 1 },
      { id: 'hdmi0', label: 'Micro HDMI 0', preset: 'micro-hdmi', edge: 'y0', pos: 26, z: 1.6, overhang: 1 },
      { id: 'hdmi1', label: 'Micro HDMI 1', preset: 'micro-hdmi', edge: 'y0', pos: 39.5, z: 1.6, overhang: 1 },
      { id: 'audio', label: '3.5 mm audio', preset: 'audio-35', edge: 'y0', pos: 53.5, z: 3, overhang: 2.5 },
      { id: 'usb2', label: 'USB 2.0 (dual)', preset: 'usb-a-dual', edge: 'x1', pos: 9, z: 8, overhang: 2.1 },
      { id: 'usb3', label: 'USB 3.0 (dual)', preset: 'usb-a-dual', edge: 'x1', pos: 27, z: 8, overhang: 2.1 },
      { id: 'eth', label: 'Ethernet', preset: 'rj45', edge: 'x1', pos: 45.75, z: 6.8, overhang: 2.5 },
      { id: 'sd', label: 'microSD', preset: 'microsd', edge: 'x0', pos: 28, z: -2.4, overhang: 2.5 },
    ],
    standoffHeight: 5,
    screw: 'M2.5',
    verified: { outline: true, holes: true, ports: false },
    source: 'Outline and holes from the Raspberry Pi 4 Model B mechanical drawing. Connector positions follow the drawing; heights are approximate.',
  },
  {
    id: 'rpi-3b',
    name: 'Raspberry Pi 3 Model B / B+',
    length: 85,
    width: 56,
    holes: PI_HOLES_85x56,
    ports: [
      { id: 'power', label: 'Micro-USB power', preset: 'micro-usb', edge: 'y0', pos: 10.6, z: 1.5, overhang: 1 },
      { id: 'hdmi', label: 'HDMI', preset: 'hdmi', edge: 'y0', pos: 32, z: 3, overhang: 1 },
      { id: 'audio', label: '3.5 mm audio', preset: 'audio-35', edge: 'y0', pos: 53.5, z: 3, overhang: 2.5 },
      { id: 'eth', label: 'Ethernet', preset: 'rj45', edge: 'x1', pos: 10.25, z: 6.8, overhang: 2.5 },
      { id: 'usb-a', label: 'USB (dual) 1', preset: 'usb-a-dual', edge: 'x1', pos: 29, z: 8, overhang: 2.1 },
      { id: 'usb-b', label: 'USB (dual) 2', preset: 'usb-a-dual', edge: 'x1', pos: 47, z: 8, overhang: 2.1 },
      { id: 'sd', label: 'microSD', preset: 'microsd', edge: 'x0', pos: 28, z: -2.4, overhang: 2.5 },
    ],
    standoffHeight: 5,
    screw: 'M2.5',
    verified: { outline: true, holes: true, ports: false },
    source: 'Outline and holes from the Raspberry Pi 3 Model B+ mechanical drawing. Connector positions follow the drawing; heights are approximate.',
  },
  {
    id: 'rpi-zero',
    name: 'Raspberry Pi Zero / Zero W / Zero 2 W',
    length: 65,
    width: 30,
    holes: [
      { x: 3.5, y: 3.5, d: 2.75 },
      { x: 61.5, y: 3.5, d: 2.75 },
      { x: 3.5, y: 26.5, d: 2.75 },
      { x: 61.5, y: 26.5, d: 2.75 },
    ],
    ports: [
      { id: 'hdmi', label: 'Mini HDMI', preset: 'mini-hdmi', edge: 'y0', pos: 12.4, z: 1.7, overhang: 0.5 },
      { id: 'usb', label: 'Micro-USB (data)', preset: 'micro-usb', edge: 'y0', pos: 41.4, z: 1.3, overhang: 1 },
      { id: 'power', label: 'Micro-USB (power)', preset: 'micro-usb', edge: 'y0', pos: 54, z: 1.3, overhang: 1 },
      { id: 'sd', label: 'microSD', preset: 'microsd', edge: 'x0', pos: 16.9, z: 0.7, overhang: 2 },
    ],
    standoffHeight: 4,
    screw: 'M2.5',
    verified: { outline: true, holes: true, ports: false },
    source: 'Outline and holes from the Raspberry Pi Zero mechanical drawing. Connector heights are approximate.',
  },
  {
    id: 'rpi-pico',
    name: 'Raspberry Pi Pico / Pico W',
    length: 51,
    width: 21,
    holes: [
      { x: 2, y: 4.8, d: 2.1 },
      { x: 2, y: 16.2, d: 2.1 },
      { x: 49, y: 4.8, d: 2.1 },
      { x: 49, y: 16.2, d: 2.1 },
    ],
    ports: [{ id: 'usb', label: 'Micro-USB', preset: 'micro-usb', edge: 'x0', pos: 10.5, z: 1.5, overhang: 1.3 }],
    standoffHeight: 10,
    screw: 'M2',
    verified: { outline: true, holes: true, ports: false },
    source: 'Outline and holes from the Raspberry Pi Pico datasheet (2.1 mm holes, 47 x 11.4 mm apart). USB height is approximate.',
  },
];

export function findBoard(id: string): BoardPreset | undefined {
  return BOARDS.find((b) => b.id === id);
}

export function isBoardFullyVerified(b: BoardPreset): boolean {
  return b.verified.outline && b.verified.holes && b.verified.ports;
}
