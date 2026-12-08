import { setPath, useConfig } from '../../state/store';
import type { LidType } from '../../model/types';
import { SIDE_FACE_OPTIONS } from '../hooks';
import { FASTENER_TYPES, SCREW_SIZES } from '../../data/fasteners';
import { Grid, NumberField, Section, Segmented, Toggle, SelectField } from '../controls';

const LID_TYPES: { value: LidType; label: string; title: string }[] = [
  { value: 'screw', label: 'Screw-on', title: 'Flat lid held by four corner screws' },
  { value: 'snap', label: 'Snap-fit', title: 'Lid with a lip that clicks into grooves' },
  { value: 'slide', label: 'Sliding', title: 'Lid slides in dovetail rails from one end' },
  { value: 'hinge', label: 'Hinged', title: 'Lid on a pin hinge along the back' },
];

function LipFields({ always }: { always?: boolean }) {
  const cfg = useConfig();
  const L = cfg.lid;
  return (
    <>
      {!always && <Toggle label="Alignment lip" checked={L.lip} onChange={(v) => setPath('lid.lip', v)} />}
      {(always || L.lip) && (
        <Grid>
          <NumberField label="Lip height" value={L.lipHeight} min={1} max={50} onChange={(v) => setPath('lid.lipHeight', v)} />
          <NumberField label="Lip thickness" value={L.lipThickness} min={0.8} max={10} onChange={(v) => setPath('lid.lipThickness', v)} />
        </Grid>
      )}
    </>
  );
}

/** Width and depth of a pry slot (shared by snap-fit and hinged lids). */
function PrySize() {
  const L = useConfig().lid;
  return (
    <Grid>
      <NumberField label="Slot width" value={L.pryWidth} min={1} max={200} onChange={(v) => setPath('lid.pryWidth', v)} />
      <NumberField label="Slot depth" value={L.pryDepth} min={0.4} max={20} onChange={(v) => setPath('lid.pryDepth', v)} />
    </Grid>
  );
}

export function LidSection() {
  const cfg = useConfig();
  const L = cfg.lid;
  return (
    <Section id="lid" title="Lid" summary={LID_TYPES.find((t) => t.value === L.type)?.label}>
      <Segmented value={L.type} options={LID_TYPES} onChange={(v) => setPath('lid.type', v)} />

      {L.type === 'screw' && (
        <>
          <Segmented
            label="Screw heads"
            value={L.screwHead}
            onChange={(v) => setPath('lid.screwHead', v)}
            options={[
              { value: 'countersunk', label: 'Countersunk' },
              { value: 'counterbore', label: 'Recessed' },
              { value: 'flat', label: 'On top' },
            ]}
          />
          <h4 className="sub">Lid screws</h4>
          <Segmented
            value={cfg.fastening.lid.type}
            onChange={(v) => setPath('fastening.lid.type', v)}
            options={FASTENER_TYPES.map((t) => ({ value: t.id, label: t.id === 'selftap' ? 'Self-tapping' : t.id === 'insert' ? 'Heat-set insert' : 'Nut trap' }))}
          />
          <Segmented value={cfg.fastening.lid.size} onChange={(v) => setPath('fastening.lid.size', v)} options={SCREW_SIZES.map((sz) => ({ value: sz, label: sz }))} />
          {cfg.fastening.lid.type === 'nut' && (
            <Segmented
              label="Nut position"
              value={L.nutPosition}
              onChange={(v) => setPath('lid.nutPosition', v)}
              options={[
                { value: 'bottom', label: 'Bottom of base' },
                { value: 'top', label: 'Top of post' },
              ]}
            />
          )}
          <LipFields />
        </>
      )}

      {L.type === 'snap' && (
        <>
          <LipFields always />
          <Grid>
            <NumberField label="Snaps per long side" kind="count" value={L.snapCount} min={1} max={6} onChange={(v) => setPath('lid.snapCount', v)} />
            <NumberField label="Snap depth" value={L.snapDepth} min={0.2} max={2} onChange={(v) => setPath('lid.snapDepth', v)} />
            <NumberField label="Snap length" value={L.snapLength} min={2} max={50} onChange={(v) => setPath('lid.snapLength', v)} />
          </Grid>
          <Toggle
            label="Snaps on the short ends"
            checked={L.snapEnds}
            onChange={(v) => setPath('lid.snapEnds', v)}
          />
          <Toggle
            label="Pry slot"
            checked={L.snapPrySlot}
            onChange={(v) => setPath('lid.snapPrySlot', v)}
          />
          {L.snapPrySlot && (
            <>
              <SelectField label="Pry slot wall" value={L.snapPryFace} options={SIDE_FACE_OPTIONS} onChange={(v) => setPath('lid.snapPryFace', v)} />
              <PrySize />
            </>
          )}
        </>
      )}

      {L.type === 'slide' && (
        <>
          <Segmented
            label="Opens at"
            value={L.slideEnd}
            onChange={(v) => setPath('lid.slideEnd', v)}
            options={[
              { value: 'right', label: 'Right end' },
              { value: 'left', label: 'Left end' },
            ]}
          />
          <NumberField label="Dovetail depth" value={L.dovetail} min={0.4} max={10} onChange={(v) => setPath('lid.dovetail', v)} />
          <Toggle label="Finger grip grooves" checked={L.grip} onChange={(v) => setPath('lid.grip', v)} />
          <Toggle
            label="Click into place when closed"
            checked={L.slideDetent}
            onChange={(v) => setPath('lid.slideDetent', v)}
          />
          {L.slideDetent && (
            <Toggle
              label="Flex slots (softer click)"
              checked={L.slideFlexSlots}
              onChange={(v) => setPath('lid.slideFlexSlots', v)}
              hint="Cuts a slot beside each bump so the lid edge springs. Try this if the click is too stiff."
            />
          )}
        </>
      )}

      {L.type === 'hinge' && (
        <>
          <Grid cols={3}>
            <NumberField label="Knuckles" kind="count" value={L.knuckles} min={3} max={15} onChange={(v) => setPath('lid.knuckles', v % 2 === 0 ? v + 1 : v)} hint="Odd number" />
            <NumberField label="Knuckle Ø" value={L.knuckleDiameter} min={3} max={20} onChange={(v) => setPath('lid.knuckleDiameter', v)} />
            <NumberField label="Pin Ø" value={L.pinDiameter} min={1} max={10} onChange={(v) => setPath('lid.pinDiameter', v)} />
          </Grid>
          <Toggle label="Export hinge pin" checked={L.exportPin} onChange={(v) => setPath('lid.exportPin', v)} />
          <Toggle
            label="Click shut"
            checked={L.hingeClick}
            onChange={(v) => setPath('lid.hingeClick', v)}
          />
          {/* Click shut uses the lip, so its size sits right under this option. */}
          {L.hingeClick && <LipFields always />}
          {L.hingeClick && (
            <Grid cols={3}>
              <NumberField label="Snaps" kind="count" value={L.hingeClickCount} min={1} max={6} onChange={(v) => setPath('lid.hingeClickCount', v)} />
              <NumberField label="Snap depth" value={L.snapDepth} min={0.2} max={2} onChange={(v) => setPath('lid.snapDepth', v)} />
              <NumberField label="Snap length" value={L.snapLength} min={2} max={200} onChange={(v) => setPath('lid.snapLength', v)} />
            </Grid>
          )}
          <Toggle
            label="Pry slot"
            checked={L.hingePrySlot}
            onChange={(v) => setPath('lid.hingePrySlot', v)}
          />
          {L.hingePrySlot && <PrySize />}
          {!L.hingeClick && <LipFields />}
        </>
      )}
    </Section>
  );
}
