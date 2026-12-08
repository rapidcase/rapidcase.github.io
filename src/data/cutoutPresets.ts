// Presets for holes and cutouts: connector ports, cable glands and front-panel
// parts. To add one, append an entry; it appears in the matching "Add" menu.
//
// Port sizes are the opening for the connector receptacle face plus a small
// margin, not the cable plug. Enlarge the cutout if your plugs have bulky
// over-moulding. Panel part sizes are typical values from common parts:
// always check against your own part's datasheet.

export type PresetGroup =
  | 'Ports'
  | 'Cable glands'
  | 'Displays'
  | 'Buttons'
  | 'Switches'
  | 'LEDs';

export interface CutoutPreset {
  id: string;
  label: string;
  group: PresetGroup;
  shape: 'circle' | 'rect';
  /** Circle diameter. */
  d?: number;
  /** Rectangle width x height and corner radius. */
  w?: number;
  h?: number;
  r?: number;
  note?: string;
}

export const CUTOUT_PRESETS: CutoutPreset[] = [
  // Ports
  { id: 'usb-c', label: 'USB-C', group: 'Ports', shape: 'rect', w: 9.4, h: 3.6, r: 1.6, note: 'Receptacle 8.94 x 3.26 mm (USB-C spec)' },
  { id: 'micro-usb', label: 'Micro-USB', group: 'Ports', shape: 'rect', w: 8.2, h: 3.2, r: 0.8 },
  { id: 'mini-usb', label: 'Mini-USB', group: 'Ports', shape: 'rect', w: 8.4, h: 4.4, r: 0.6 },
  { id: 'usb-a', label: 'USB-A', group: 'Ports', shape: 'rect', w: 13.6, h: 6.2, r: 0.5 },
  { id: 'usb-a-dual', label: 'USB-A (dual stacked)', group: 'Ports', shape: 'rect', w: 14, h: 16, r: 0.5 },
  { id: 'usb-b', label: 'USB-B', group: 'Ports', shape: 'rect', w: 12.6, h: 11.4, r: 0.8 },
  { id: 'hdmi', label: 'HDMI (standard)', group: 'Ports', shape: 'rect', w: 15.6, h: 6.2, r: 0.6 },
  { id: 'mini-hdmi', label: 'Mini HDMI', group: 'Ports', shape: 'rect', w: 11.2, h: 3.8, r: 0.6 },
  { id: 'micro-hdmi', label: 'Micro HDMI', group: 'Ports', shape: 'rect', w: 7.4, h: 3.8, r: 0.6 },
  { id: 'dc-panel', label: 'DC barrel jack (panel mount, 8 mm)', group: 'Ports', shape: 'circle', d: 8.2, note: 'Threaded 5.5/2.1 mm panel jack' },
  { id: 'dc-pcb', label: 'DC barrel jack (PCB)', group: 'Ports', shape: 'rect', w: 9.6, h: 11.4, r: 0.8, note: 'Opening for a 5.5/2.1 mm PCB jack body' },
  { id: 'rj45', label: 'Ethernet (RJ45)', group: 'Ports', shape: 'rect', w: 16.6, h: 14, r: 0.5 },
  { id: 'sd', label: 'SD card slot', group: 'Ports', shape: 'rect', w: 26, h: 3.6, r: 0.8 },
  { id: 'microsd', label: 'microSD slot', group: 'Ports', shape: 'rect', w: 13, h: 3, r: 0.8 },
  { id: 'audio-35', label: '3.5 mm audio jack', group: 'Ports', shape: 'circle', d: 6.5 },


  // Cable glands (hole for the gland thread)
  { id: 'pg7', label: 'PG7 gland', group: 'Cable glands', shape: 'circle', d: 12.5 },
  { id: 'pg9', label: 'PG9 gland', group: 'Cable glands', shape: 'circle', d: 15.2 },
  { id: 'pg11', label: 'PG11 gland', group: 'Cable glands', shape: 'circle', d: 18.6 },
  { id: 'm12-gland', label: 'M12 gland', group: 'Cable glands', shape: 'circle', d: 12.2 },
  { id: 'm16-gland', label: 'M16 gland', group: 'Cable glands', shape: 'circle', d: 16.2 },
  { id: 'm20-gland', label: 'M20 gland', group: 'Cable glands', shape: 'circle', d: 20.2 },

  // Displays (visible window)
  { id: 'oled-091', label: '0.91" OLED 128x32', group: 'Displays', shape: 'rect', w: 23, h: 6.5, r: 0.5 },
  { id: 'oled-096', label: '0.96" OLED 128x64', group: 'Displays', shape: 'rect', w: 23, h: 12, r: 0.5 },
  { id: 'oled-130', label: '1.3" OLED 128x64', group: 'Displays', shape: 'rect', w: 30.5, h: 15.5, r: 0.5 },
  { id: 'lcd-1602', label: 'LCD 16x2 (1602)', group: 'Displays', shape: 'rect', w: 65, h: 15, r: 0.5 },
  { id: 'lcd-2004', label: 'LCD 20x4 (2004)', group: 'Displays', shape: 'rect', w: 77, h: 26, r: 0.5 },
  { id: 'tft-18', label: '1.8" TFT (portrait)', group: 'Displays', shape: 'rect', w: 29, h: 36, r: 0.5 },
  { id: 'tft-28', label: '2.8" TFT (landscape)', group: 'Displays', shape: 'rect', w: 58, h: 44, r: 0.5 },

  // Buttons
  { id: 'tact-6', label: '6x6 tactile switch', group: 'Buttons', shape: 'circle', d: 4.0, note: 'Hole for the 3.5 mm actuator' },
  { id: 'tact-12', label: '12x12 tactile (round cap)', group: 'Buttons', shape: 'circle', d: 12.5 },
  { id: 'pb-12', label: 'Panel push button 12 mm', group: 'Buttons', shape: 'circle', d: 12.2 },
  { id: 'pb-16', label: 'Panel push button 16 mm', group: 'Buttons', shape: 'circle', d: 16.2 },
  { id: 'pb-19', label: 'Panel push button 19 mm', group: 'Buttons', shape: 'circle', d: 19.2 },
  { id: 'pb-22', label: 'Panel push button 22 mm', group: 'Buttons', shape: 'circle', d: 22.4 },

  // Switches
  { id: 'toggle-6', label: 'Mini toggle switch (6 mm)', group: 'Switches', shape: 'circle', d: 6.2 },
  { id: 'toggle-12', label: 'Toggle switch (12 mm)', group: 'Switches', shape: 'circle', d: 12.2 },
  { id: 'rocker-kcd1', label: 'Rocker switch (KCD1)', group: 'Switches', shape: 'rect', w: 19.2, h: 13, r: 0.5 },
  { id: 'rocker-kcd11', label: 'Mini rocker switch (KCD11)', group: 'Switches', shape: 'rect', w: 13.2, h: 8.8, r: 0.5 },
  { id: 'slide-ss12', label: 'Slide switch (SS12D00)', group: 'Switches', shape: 'rect', w: 7, h: 3, r: 0.5 },
  { id: 'pot-7', label: 'Potentiometer / encoder (7 mm)', group: 'Switches', shape: 'circle', d: 7.2 },

  // LEDs
  { id: 'led-3', label: '3 mm LED', group: 'LEDs', shape: 'circle', d: 3.2 },
  { id: 'led-5', label: '5 mm LED', group: 'LEDs', shape: 'circle', d: 5.2 },
  { id: 'led-holder-5', label: '5 mm LED with panel holder', group: 'LEDs', shape: 'circle', d: 8.0 },
];

/** Order of the groups in the Add menu. */
export const PRESET_GROUPS: PresetGroup[] = ['Ports', 'Cable glands', 'Displays', 'Buttons', 'Switches', 'LEDs'];

export function findCutoutPreset(id: string): CutoutPreset | undefined {
  return CUTOUT_PRESETS.find((p) => p.id === id);
}
