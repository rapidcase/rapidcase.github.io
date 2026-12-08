// Every part a design can export, in the order they are listed in the export dialog.
// Base and lid are always built; the others only when their option is on.

export const ALL_PARTS: { name: string; label: string }[] = [
  { name: 'base', label: 'Base' },
  { name: 'lid', label: 'Lid' },
  { name: 'hinge-pin', label: 'Hinge pin' },
  { name: 'gasket', label: 'Gasket (TPU)' },
  { name: 'pcb-test', label: 'PCB test print' },
];
