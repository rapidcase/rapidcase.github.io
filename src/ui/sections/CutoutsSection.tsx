import { addItem, removeItem, store, updateItem, useConfig } from '../../state/store';
import type { Cutout } from '../../model/types';
import { cutoutFromPreset, makeCutout, newId } from '../../model/defaults';
import { CUTOUT_PRESETS, PRESET_GROUPS, findCutoutPreset } from '../../data/cutoutPresets';
import { AddMenu, type MenuGroup } from '../AddMenu';
import { Advanced, Empty, Grid, ItemCard, NumberField, Section, Segmented, SelectField, TextField } from '../controls';
import { FACE_OPTIONS, useDims } from '../hooks';
import { faceInfo } from '../../geometry/faces';

function CutoutCard({ c, index }: { c: Cutout; index: number }) {
  const set = (patch: Partial<Cutout>) => updateItem<Cutout>('cutouts', c.id, patch);
  return (
    <ItemCard
      title={`${index + 1}. ${c.label || 'Cutout'}`}
      onRemove={() => removeItem('cutouts', c.id)}
      onDuplicate={() => addItem('cutouts', { ...c, id: newId('c'), u: c.u + (c.shape === 'circle' ? c.d : c.w) + 3 })}
    >
      <Grid>
        <TextField label="Name" value={c.label} onChange={(v) => set({ label: v })} />
        <SelectField label="Face" value={c.face} options={FACE_OPTIONS} onChange={(v) => set({ face: v })} />
      </Grid>
      <Segmented
        value={c.shape}
        onChange={(v) => set({ shape: v })}
        options={[
          { value: 'circle', label: 'Circle' },
          { value: 'rect', label: 'Rectangle' },
        ]}
      />
      {c.shape === 'circle' ? (
        <NumberField label="Diameter" value={c.d} min={0.5} max={500} onChange={(v) => set({ d: v })} />
      ) : (
        <Grid cols={3}>
          <NumberField label="Width" value={c.w} min={0.5} max={1000} onChange={(v) => set({ w: v })} />
          <NumberField label="Height" value={c.h} min={0.5} max={1000} onChange={(v) => set({ h: v })} />
          <NumberField label="Corner R" value={c.r} min={0} max={500} onChange={(v) => set({ r: v })} />
        </Grid>
      )}
      <Grid>
        <NumberField label="Horizontal" value={c.u} min={-1000} max={1000} onChange={(v) => set({ u: v })} />
        <NumberField label="Vertical" value={c.v} min={-1000} max={1000} onChange={(v) => set({ v: v })} />
      </Grid>
      <Advanced label="Inside recess">
          <Grid>
            <NumberField label="Recess margin" value={c.recess} min={0} max={50} onChange={(v) => set({ recess: v })} hint="0 = none" />
            <NumberField label="Recess depth" value={c.recessDepth} min={0} max={20} onChange={(v) => set({ recessDepth: v })} />
          </Grid>
          <div className="field-hint">Thins the wall around the opening from the inside, so a display or button sits closer to the surface.</div>
        </Advanced>
    </ItemCard>
  );
}

const halfWidth = (c: Cutout) => (c.shape === 'circle' ? c.d : c.w) / 2;

const MENU: MenuGroup[] = [
  {
    label: 'Custom',
    items: [
      { id: 'custom-circle', label: 'Round hole' },
      { id: 'custom-rect', label: 'Rectangular cutout' },
    ],
  },
  ...PRESET_GROUPS.map((g) => ({
    label: g,
    items: CUTOUT_PRESETS.filter((p) => p.group === g).map((p) => ({ id: p.id, label: p.label, hint: p.note })),
  })),
];

function AddCutout() {
  const cfg = useConfig();
  const d = useDims(cfg);
  // Place a new cutout to the right of the others on the same face, so it does not land on top of them.
  const add = (c: Cutout) => {
    const others = store.getState().config.cutouts.filter((o) => o.face === c.face);
    if (others.length && d) {
      const right = Math.max(...others.map((o) => o.u + halfWidth(o)));
      const u = Math.round((right + 4 + halfWidth(c)) * 10) / 10;
      if (u + halfWidth(c) < faceInfo(c.face, d).width / 2 - 2) c = { ...c, u };
    }
    addItem('cutouts', c);
  };
  return (
    <AddMenu
      groups={MENU}
      onPick={(v) => {
        if (v === 'custom-circle') add(makeCutout({ face: 'front', shape: 'circle', label: 'Round hole' }));
        else if (v === 'custom-rect') add(makeCutout({ face: 'front', shape: 'rect', label: 'Rectangular cutout' }));
        else {
          const preset = findCutoutPreset(v);
          const panel = preset && preset.group !== 'Ports';
          add(cutoutFromPreset(v, 'front', panel ? 'panel' : 'hole'));
        }
      }}
    />
  );
}

export function HolesSection() {
  const cfg = useConfig();
  const n = cfg.cutouts.length;
  return (
    <Section id="holes" title="Holes, ports & panel" summary={n ? String(n) : undefined}>
      {n === 0 && <Empty>No holes, ports or panel parts yet.</Empty>}
      {cfg.cutouts.map((c, i) => (
        <CutoutCard key={c.id} c={c} index={i} />
      ))}
      <AddCutout />
      <div className="field-hint">
        Positions are offsets from the centre of the face, as seen from outside. Port and panel sizes are typical values: check them against your part's datasheet.
      </div>
    </Section>
  );
}
