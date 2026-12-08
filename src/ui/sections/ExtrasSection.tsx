import { useRef } from 'react';
import { addItem, removeItem, setPath, updateItem, useConfig } from '../../state/store';
import type { Battery, Mark, ZipTie } from '../../model/types';
import { makeBattery, makeMark, makeZipTie, newId } from '../../model/defaults';
import { BATTERIES, BATTERY_TYPES } from '../../data/batteries';
import { FONTS } from '../../data/fonts';
import { parseSvgLogo } from '../../lib/svgLogo';
import { notify } from '../../state/toast';
import { Empty, Grid, ItemCard, NumberField, Section, Segmented, SelectField, TextField, Toggle, Note } from '../controls';
import { FACE_OPTIONS } from '../hooks';

function MarkCard({ m, index }: { m: Mark; index: number }) {
  const set = (patch: Partial<Mark>) => updateItem<Mark>('marks', m.id, patch);
  return (
    <ItemCard
      title={`${index + 1}. ${m.kind === 'text' ? `Text: ${m.text.slice(0, 20) || '(empty)'}` : `Logo: ${m.logo?.name ?? '(missing)'}`}`}
      onRemove={() => removeItem('marks', m.id)}
      onDuplicate={() => addItem('marks', { ...m, id: newId('m'), v: m.v - (m.kind === 'text' ? m.size * 1.6 : m.width) })}
    >
      {m.kind === 'text' && (
        <>
          <TextField label="Text" value={m.text} multiline onChange={(v) => set({ text: v })} />
          <SelectField label="Font" value={m.font} options={FONTS.map((f) => ({ value: f.id, label: f.label }))} onChange={(v) => set({ font: v })} />
        </>
      )}
      <Grid>
        <SelectField label="Face" value={m.face} options={FACE_OPTIONS} onChange={(v) => set({ face: v })} />
        <Segmented
          value={m.mode}
          onChange={(v) => set({ mode: v })}
          options={[
            { value: 'engrave', label: 'Engrave' },
            { value: 'emboss', label: 'Emboss' },
          ]}
        />
      </Grid>
      <Grid cols={3}>
        {m.kind === 'text' ? (
          <NumberField label="Letter height" value={m.size} min={2} max={200} onChange={(v) => set({ size: v })} />
        ) : (
          <NumberField label="Width" value={m.width} min={2} max={500} onChange={(v) => set({ width: v })} />
        )}
        <NumberField label="Depth" value={m.depth} min={0.2} max={10} onChange={(v) => set({ depth: v })} />
        <NumberField label="Rotation" kind="angle" value={m.rotation} min={-360} max={360} onChange={(v) => set({ rotation: v })} />
      </Grid>
      <Grid>
        <NumberField label="Horizontal" value={m.u} min={-1000} max={1000} onChange={(v) => set({ u: v })} />
        <NumberField label="Vertical" value={m.v} min={-1000} max={1000} onChange={(v) => set({ v: v })} />
      </Grid>
    </ItemCard>
  );
}

export function MarksSection() {
  const cfg = useConfig();
  const fileRef = useRef<HTMLInputElement>(null);
  const onFile = async (file: File) => {
    try {
      const text = await file.text();
      const logo = parseSvgLogo(text, file.name.replace(/\.svg$/i, ''));
      addItem('marks', makeMark('logo', { logo, width: 20, mode: 'engrave', depth: 0.6 }));
      notify('success', `Imported ${file.name}`);
    } catch (e) {
      notify('error', 'Could not import the SVG', [(e as Error).message]);
    }
  };
  return (
    <Section id="marks" title="Text & logos" summary={cfg.marks.length ? String(cfg.marks.length) : undefined}>
      {cfg.marks.length === 0 && <Empty>No text or logos yet.</Empty>}
      {cfg.marks.map((m, i) => (
        <MarkCard key={m.id} m={m} index={i} />
      ))}
      <div className="button-row">
        <button type="button" onClick={() => addItem('marks', makeMark('text'))}>
          + Text
        </button>
        <button type="button" onClick={() => fileRef.current?.click()}>
          + SVG logo…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".svg,image/svg+xml"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) onFile(f);
          }}
        />
      </div>
    </Section>
  );
}

function ZipTieCard({ z, index }: { z: ZipTie; index: number }) {
  const set = (patch: Partial<ZipTie>) => updateItem<ZipTie>('extras.zipTies', z.id, patch);
  return (
    <ItemCard title={`Zip-tie anchor ${index + 1}`} onRemove={() => removeItem('extras.zipTies', z.id)} onDuplicate={() => addItem('extras.zipTies', { ...z, id: newId('z'), x: z.x + 10 })}>
      <Grid cols={3}>
        <NumberField label="X" value={z.x} min={-1000} max={1000} onChange={(v) => set({ x: v })} />
        <NumberField label="Y" value={z.y} min={-1000} max={1000} onChange={(v) => set({ y: v })} />
        <NumberField label="Tie width" value={z.tieWidth} min={1.5} max={10} onChange={(v) => set({ tieWidth: v })} />
      </Grid>
      <Grid cols={3}>
        <NumberField label="Height" value={z.height} min={2} max={200} onChange={(v) => set({ height: v })} hint="Taller = bigger opening" />
        <NumberField label="Thickness" value={z.thickness} min={0.8} max={20} onChange={(v) => set({ thickness: v })} hint="Legs and bridge" />
        <NumberField label="Depth" value={z.depth} min={2} max={50} onChange={(v) => set({ depth: v })} hint="Along the tie" />
      </Grid>
      <Segmented
        label="Tie runs"
        value={z.rotation}
        onChange={(v) => set({ rotation: v })}
        options={[
          { value: 0, label: 'Along length' },
          { value: 90, label: 'Along width' },
        ]}
      />
    </ItemCard>
  );
}

/** Which side of the box a LiPo pouch's wires point to, from its direction and lead end. */
function wireSide(b: Battery): 'left' | 'right' | 'front' | 'back' {
  if (b.rotation === 90) return b.pouch.leadEnd === 1 ? 'back' : 'front';
  return b.pouch.leadEnd === 1 ? 'right' : 'left';
}

function BatteryCard({ b, index }: { b: Battery; index: number }) {
  const set = (patch: Partial<Battery>) => updateItem<Battery>('extras.batteries', b.id, patch);
  return (
    <ItemCard title={`Battery ${index + 1}: ${b.count} × ${BATTERIES[b.type].label}`} onRemove={() => removeItem('extras.batteries', b.id)}>
      <Grid>
        <SelectField label="Type" value={b.type} options={BATTERY_TYPES.map((t) => ({ value: t, label: BATTERIES[t].label }))} onChange={(v) => set({ type: v })} />
        <NumberField label="Cells" kind="count" value={b.count} min={1} max={8} onChange={(v) => set({ count: v })} />
        <NumberField label="X" value={b.x} min={-1000} max={1000} onChange={(v) => set({ x: v })} />
        <NumberField label="Y" value={b.y} min={-1000} max={1000} onChange={(v) => set({ y: v })} />
      </Grid>
      {b.type === 'LiPo' && (
        <>
          <Grid cols={3}>
            <NumberField label="Cell length" value={b.pouch.length} min={5} max={300} onChange={(v) => set({ pouch: { ...b.pouch, length: v } })} />
            <NumberField label="Cell width" value={b.pouch.width} min={5} max={300} onChange={(v) => set({ pouch: { ...b.pouch, width: v } })} />
            <NumberField label="Thickness" value={b.pouch.thickness} min={1} max={30} onChange={(v) => set({ pouch: { ...b.pouch, thickness: v } })} />
          </Grid>
          {/* One choice sets both the cells' direction and the wall with the wire opening. */}
          <SelectField
            label="Wires point to the"
            value={wireSide(b)}
            onChange={(v) => set({ rotation: v === 'left' || v === 'right' ? 0 : 90, pouch: { ...b.pouch, leadEnd: v === 'right' || v === 'back' ? 1 : -1 } })}
            options={[
              { value: 'left', label: 'Left' },
              { value: 'right', label: 'Right' },
              { value: 'front', label: 'Front' },
              { value: 'back', label: 'Back' },
            ]}
          />
          <Grid>
            <NumberField
              label="Wire opening width"
              value={b.pouch.leadWidth}
              min={1}
              max={300}
              onChange={(v) => set({ pouch: { ...b.pouch, leadWidth: v } })}
            />
            <NumberField
              label="Wire opening offset"
              value={b.pouch.leadOffset}
              min={-300}
              max={300}
              onChange={(v) => set({ pouch: { ...b.pouch, leadOffset: v } })}
            />
          </Grid>
        </>
      )}
      {b.type !== 'LiPo' && (
        <Segmented
          label="Cells lie along"
          value={b.rotation}
          onChange={(v) => set({ rotation: v })}
          options={[
            { value: 0, label: 'Length' },
            { value: 90, label: 'Width' },
          ]}
        />
      )}
    </ItemCard>
  );
}

export function ExtrasSection() {
  const cfg = useConfig();
  const e = cfg.extras;
  const count = e.zipTies.length + e.batteries.length;
  return (
    <Section id="extras" title="Extras" summary={count ? String(count) : undefined}>
      <h4 className="sub">Zip-tie anchors</h4>
      {e.zipTies.map((z, i) => (
        <ZipTieCard key={z.id} z={z} index={i} />
      ))}
      <button type="button" onClick={() => addItem('extras.zipTies', makeZipTie())}>
        + Zip-tie anchor
      </button>

      <h4 className="sub">Battery compartments</h4>
      {e.batteries.length === 0 && <Empty>Open-top holders on the floor, sized with room for contacts.</Empty>}
      {e.batteries.map((b, i) => (
        <BatteryCard key={b.id} b={b} index={i} />
      ))}
      <button type="button" onClick={() => addItem('extras.batteries', makeBattery('AA'))}>
        + Battery compartment
      </button>
    </Section>
  );
}

/** Gasket groove in the wall top and the matching printable gasket. */
export function SealSection() {
  const cfg = useConfig();
  const g = cfg.extras.gasket;
  const slide = cfg.lid.type === 'slide';
  return (
    <Section id="seal" title="Seal" summary={g.enabled ? (slide ? 'Off (sliding lid)' : 'Gasket') : undefined}>
      <Toggle label="Gasket groove on the wall top" checked={g.enabled} onChange={(v) => setPath('extras.gasket.enabled', v)} />
      {slide && <Note tone="warn">Gasket grooves aren't available with sliding lids.</Note>}
      {g.enabled && !slide && (
        <>
          <Grid cols={3}>
            <NumberField label="Groove width" value={g.width} min={0.6} max={10} onChange={(v) => setPath('extras.gasket.width', v)} />
            <NumberField label="Groove depth" value={g.depth} min={0.4} max={10} onChange={(v) => setPath('extras.gasket.depth', v)} />
            <NumberField label="Squeeze" value={g.squeeze} min={0} max={3} onChange={(v) => setPath('extras.gasket.squeeze', v)} hint="Above wall top" />
          </Grid>
        </>
      )}
    </Section>
  );
}
