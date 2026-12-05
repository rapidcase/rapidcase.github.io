import { setPath, useConfig } from '../../state/store';
import { Grid, NumberField, Section, Segmented, Toggle } from '../controls';

export function MountingSection() {
  const cfg = useConfig();
  const m = cfg.mounting;
  const on = [m.flanges.enabled && 'flanges', m.keyholes.enabled && 'keyholes', m.feet.enabled && 'feet'].filter(Boolean);
  return (
    <Section id="mounting" title="Mounting" summary={on.length ? on.join(', ') : undefined}>
      <Toggle label="Wall flanges" checked={m.flanges.enabled} onChange={(v) => setPath('mounting.flanges.enabled', v)} />
      {m.flanges.enabled && (
        <div className="indent">
          <Segmented
            value={m.flanges.sides}
            onChange={(v) => setPath('mounting.flanges.sides', v)}
            options={[
              { value: 'ends', label: 'On the ends' },
              { value: 'sides', label: 'On the sides' },
            ]}
          />
          <Grid cols={3}>
            <NumberField label="Width" value={m.flanges.width} min={3} max={100} onChange={(v) => setPath('mounting.flanges.width', v)} />
            <NumberField label="Thickness" value={m.flanges.thickness} min={1} max={20} onChange={(v) => setPath('mounting.flanges.thickness', v)} />
            <NumberField label="Hole Ø" value={m.flanges.holeDiameter} min={1} max={20} onChange={(v) => setPath('mounting.flanges.holeDiameter', v)} />
          </Grid>
          <Segmented
            label="Screw heads"
            value={m.flanges.screwHead}
            onChange={(v) => setPath('mounting.flanges.screwHead', v)}
            options={[
              { value: 'countersunk', label: 'Countersunk' },
              { value: 'counterbore', label: 'Recessed' },
              { value: 'flat', label: 'On top' },
            ]}
          />
          <Grid>
            {m.flanges.screwHead !== 'flat' && (
              <NumberField label="Head Ø" value={m.flanges.headDiameter} min={2} max={40} onChange={(v) => setPath('mounting.flanges.headDiameter', v)} />
            )}
            <NumberField label="Holes per flange" kind="count" value={m.flanges.holes} min={1} max={2} onChange={(v) => setPath('mounting.flanges.holes', v)} />
          </Grid>
          <Toggle label="Slotted holes" checked={m.flanges.slotted} onChange={(v) => setPath('mounting.flanges.slotted', v)} />
        </div>
      )}

      <Toggle label="Keyholes in the bottom" checked={m.keyholes.enabled} onChange={(v) => setPath('mounting.keyholes.enabled', v)} />
      {m.keyholes.enabled && (
        <div className="indent">
          <Grid cols={3}>
            <NumberField label="Count" kind="count" value={m.keyholes.count} min={1} max={2} onChange={(v) => setPath('mounting.keyholes.count', v)} />
            <NumberField label="Spacing" value={m.keyholes.spacing} min={10} max={1000} onChange={(v) => setPath('mounting.keyholes.spacing', v)} />
            <NumberField label="Offset Y" value={m.keyholes.offset} min={-500} max={500} onChange={(v) => setPath('mounting.keyholes.offset', v)} />
            <NumberField label="Head Ø" value={m.keyholes.headDiameter} min={3} max={20} onChange={(v) => setPath('mounting.keyholes.headDiameter', v)} />
            <NumberField label="Shank Ø" value={m.keyholes.shankDiameter} min={1.5} max={12} onChange={(v) => setPath('mounting.keyholes.shankDiameter', v)} />
            <NumberField label="Slide" value={m.keyholes.slotLength} min={3} max={40} onChange={(v) => setPath('mounting.keyholes.slotLength', v)} />
          </Grid>
          <Grid>
            <NumberField
              label="Head clearance (Z)"
              value={m.keyholes.headClearance}
              min={1}
              max={30}
              onChange={(v) => setPath('mounting.keyholes.headClearance', v)}
              hint="Room for the screw head above the floor"
            />
          </Grid>
          <div className="field-hint">The screw head slides towards the back face, so hang the box with the back face up.</div>
        </div>
      )}

      <Toggle label="Rubber feet recesses" checked={m.feet.enabled} onChange={(v) => setPath('mounting.feet.enabled', v)} />
      {m.feet.enabled && (
        <div className="indent">
          <Grid cols={3}>
            <NumberField label="Diameter" value={m.feet.diameter} min={2} max={40} onChange={(v) => setPath('mounting.feet.diameter', v)} />
            <NumberField label="Depth" value={m.feet.depth} min={0.2} max={10} onChange={(v) => setPath('mounting.feet.depth', v)} />
            <NumberField label="Inset" value={m.feet.inset} min={0} max={100} onChange={(v) => setPath('mounting.feet.inset', v)} />
          </Grid>
        </div>
      )}
    </Section>
  );
}
