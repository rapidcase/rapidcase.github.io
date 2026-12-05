import { setPath, store, useConfig } from '../../state/store';
import { usePrefs } from '../../state/prefs';
import { formatLength, unitLabel } from '../../model/units';
import { DEFAULT_CLEARANCE, MIN_WALL } from '../../geometry/constants';
import { Advanced, Grid, NumberField, Section, Segmented } from '../controls';
import { useDims } from '../hooks';

export function EnclosureSection() {
  const cfg = useConfig();
  const { units } = usePrefs();
  const b = cfg.box;
  const d = useDims(cfg);
  const f = (mm: number) => formatLength(mm, units);
  const u = unitLabel(units);

  const switchMode = (mode: 'inner' | 'outer') => {
    if (mode === b.dimMode) return;
    // Keep the box the same physical size when switching.
    store.update((draft) => {
      const s = mode === 'outer' ? 1 : -1;
      draft.box.length = b.length + s * 2 * b.wall;
      draft.box.width = b.width + s * 2 * b.wall;
      draft.box.height = b.height + s * (b.floor + b.lid);
      draft.box.dimMode = mode;
    });
  };

  return (
    <Section id="enclosure" title="Enclosure" summary={d ? `${f(d.L)} × ${f(d.W)} × ${f(d.H)} ${u}` : undefined}>
      <Segmented
        label="Size measured"
        value={b.dimMode}
        onChange={switchMode}
        options={[
          { value: 'inner', label: 'Inside', title: 'The space available inside the box' },
          { value: 'outer', label: 'Outside', title: 'The overall size of the closed box' },
        ]}
      />
      <Grid cols={3}>
        <NumberField label="Length (X)" value={b.length} min={5} max={1000} onChange={(v) => setPath('box.length', v)} />
        <NumberField label="Width (Y)" value={b.width} min={5} max={1000} onChange={(v) => setPath('box.width', v)} />
        <NumberField label="Height (Z)" value={b.height} min={5} max={1000} onChange={(v) => setPath('box.height', v)} />
      </Grid>
      <Grid cols={3}>
        <NumberField label="Wall" value={b.wall} min={MIN_WALL} max={20} onChange={(v) => setPath('box.wall', v)} />
        <NumberField label="Floor" value={b.floor} min={MIN_WALL} max={20} onChange={(v) => setPath('box.floor', v)} />
        <NumberField label="Lid" value={b.lid} min={MIN_WALL} max={20} onChange={(v) => setPath('box.lid', v)} />
      </Grid>
      {d && (
        <div className="derived">
          {b.dimMode === 'inner' ? 'Outside' : 'Inside'}:{' '}
          {b.dimMode === 'inner' ? `${f(d.L)} × ${f(d.W)} × ${f(d.H)}` : `${f(d.iL)} × ${f(d.iW)} × ${f(d.iH)}`} {u}
        </div>
      )}
      <Advanced>
        <NumberField
          label="Fit clearance"
          value={cfg.print.clearance}
          min={0}
          max={1}
          step={units === 'mm' ? 0.05 : 0.002}
          onChange={(v) => setPath('print.clearance', v)}
          hint={`Gap between mating parts (lid lip, snaps, slide rails, hinge). Default ${DEFAULT_CLEARANCE} mm.`}
        />
      </Advanced>
    </Section>
  );
}

export function CornersSection() {
  const cfg = useConfig();
  const b = cfg.box;
  const { units } = usePrefs();
  return (
    <Section id="corners" title="Corners & edges" summary={`R ${formatLength(b.cornerRadius, units)}`}>
      <NumberField label="Corner radius" value={b.cornerRadius} min={0} max={200} onChange={(v) => setPath('box.cornerRadius', v)} hint="Rounds the vertical corners." />
      <Grid>
        <NumberField label="Bottom chamfer" value={b.chamferBottom} min={0} max={20} onChange={(v) => setPath('box.chamferBottom', v)} />
        <NumberField label="Top chamfer" value={b.chamferTop} min={0} max={20} onChange={(v) => setPath('box.chamferTop', v)} />
      </Grid>
      <div className="field-hint">A small bottom chamfer (0.4–0.6 mm) hides elephant's foot on the first layer.</div>
    </Section>
  );
}
