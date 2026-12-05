import { addItem, removeItem, updateItem, useConfig } from '../../state/store';
import type { Vent } from '../../model/types';
import { makeVent, newId } from '../../model/defaults';
import { Empty, Grid, ItemCard, NumberField, Section, Segmented, SelectField } from '../controls';
import { FACE_OPTIONS } from '../hooks';

const PATTERN_LABEL: Record<Vent['pattern'], string> = { slots: 'Slots', round: 'Round holes', hex: 'Hexagons' };

function VentCard({ v, index }: { v: Vent; index: number }) {
  const set = (patch: Partial<Vent>) => updateItem<Vent>('vents', v.id, patch);
  return (
    <ItemCard title={`${index + 1}. ${PATTERN_LABEL[v.pattern]}`} onRemove={() => removeItem('vents', v.id)} onDuplicate={() => addItem('vents', { ...v, id: newId('v') })}>
      <SelectField label="Face" value={v.face} options={FACE_OPTIONS} onChange={(x) => set({ face: x })} />
      <Segmented
        value={v.pattern}
        onChange={(x) => set({ pattern: x })}
        options={[
          { value: 'slots', label: 'Slots' },
          { value: 'round', label: 'Round' },
          { value: 'hex', label: 'Hex' },
        ]}
      />
      {v.pattern === 'slots' && (
        <Segmented
          value={v.orientation}
          onChange={(x) => set({ orientation: x })}
          options={[
            { value: 'horizontal', label: 'Horizontal' },
            { value: 'vertical', label: 'Vertical' },
          ]}
        />
      )}
      <Grid cols={3}>
        <NumberField label={v.pattern === 'slots' ? 'Slot width' : v.pattern === 'round' ? 'Hole Ø' : 'Hex size'} value={v.size} min={0.8} max={100} onChange={(x) => set({ size: x })} />
        {v.pattern === 'slots' && <NumberField label="Slot length" value={v.length} min={1} max={500} onChange={(x) => set({ length: x })} />}
        <NumberField label="Spacing" value={v.spacing} min={0.4} max={100} onChange={(x) => set({ spacing: x })} hint="Gap between" />
      </Grid>
      <Grid>
        <NumberField label="Columns" kind="count" value={v.cols} min={1} max={100} onChange={(x) => set({ cols: x })} />
        <NumberField label="Rows" kind="count" value={v.rows} min={1} max={100} onChange={(x) => set({ rows: x })} />
      </Grid>
      <Grid>
        <NumberField label="Horizontal" value={v.u} min={-1000} max={1000} onChange={(x) => set({ u: x })} />
        <NumberField label="Vertical" value={v.v} min={-1000} max={1000} onChange={(x) => set({ v: x })} />
      </Grid>
    </ItemCard>
  );
}

export function VentsSection() {
  const cfg = useConfig();
  return (
    <Section id="vents" title="Vents" summary={cfg.vents.length ? String(cfg.vents.length) : undefined}>
      {cfg.vents.length === 0 && <Empty>No vents yet.</Empty>}
      {cfg.vents.map((v, i) => (
        <VentCard key={v.id} v={v} index={i} />
      ))}
      <div className="button-row">
        <button type="button" onClick={() => addItem('vents', makeVent({ pattern: 'slots' }))}>
          + Slots
        </button>
        <button type="button" onClick={() => addItem('vents', makeVent({ pattern: 'round', size: 3, spacing: 2, cols: 6, rows: 4 }))}>
          + Round holes
        </button>
        <button type="button" onClick={() => addItem('vents', makeVent({ pattern: 'hex', size: 4, spacing: 1.2, cols: 7, rows: 4 }))}>
          + Hex pattern
        </button>
      </div>
      <div className="field-hint">The pattern is centred on the position, measured from the face centre.</div>
    </Section>
  );
}
