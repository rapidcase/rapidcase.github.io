import { addItem, removeItem, setPath, store, updateItem, useConfig } from '../../state/store';
import type { Divider, Rotation, Standoff } from '../../model/types';
import { makeDivider, makeStandoff, newId } from '../../model/defaults';
import { BOARDS, findBoard, isBoardFullyVerified } from '../../data/boards';
import { FASTENER_TYPES, SCREW_SIZES } from '../../data/fasteners';
import { boardPortPlacements } from '../../geometry/boardMath';
import { FACE_LABELS } from '../../geometry/faces';
import { fitBoxToBoard } from '../../model/boardFit';
import { formatLength, unitLabel } from '../../model/units';
import { usePrefs } from '../../state/prefs';
import { Advanced, Empty, Grid, ItemCard, Note, NumberField, Section, Segmented, SelectField, Toggle } from '../controls';
import { useDims } from '../hooks';

export function PcbSection() {
  const cfg = useConfig();
  const p = cfg.pcb;
  const d = useDims(cfg);
  const { units } = usePrefs();
  const board = p.board !== 'none' ? findBoard(p.board) : undefined;
  const placements = board && d ? boardPortPlacements({ ...cfg, pcb: { ...p, disabledPorts: [] } }, d, board) : [];

  const chooseBoard = (id: string) => {
    const b = findBoard(id);
    store.update((draft) => {
      draft.pcb.board = id;
      draft.pcb.disabledPorts = [];
      if (b) {
        draft.pcb.standoffHeight = b.standoffHeight;
        if (b.screw) draft.fastening.pcb.size = b.screw;
      }
    });
  };

  const fit = () => {
    const r = fitBoxToBoard(cfg);
    if (!r) return;
    store.update((draft) => {
      draft.box.dimMode = 'inner';
      draft.box.length = r.length;
      draft.box.width = r.width;
      draft.box.height = Math.max(r.height, 10);
      draft.pcb.x = r.x;
      draft.pcb.y = r.y;
    });
  };

  const summary = board ? board.name : p.standoffs.length ? `${p.standoffs.length} standoffs` : undefined;

  return (
    <Section id="pcb" title="PCB & board" summary={summary}>
      <SelectField
        label="Board preset"
        value={p.board}
        options={[{ value: 'none', label: 'None (custom standoffs only)' }, ...BOARDS.map((b) => ({ value: b.id, label: b.name }))]}
        onChange={chooseBoard}
      />
      {board && (
        <>
          <Note tone={isBoardFullyVerified(board) ? 'info' : 'warn'}>
            <strong>{isBoardFullyVerified(board) ? 'Verified dimensions.' : 'Some dimensions are unverified.'}</strong>{' '}
            Outline {board.verified.outline ? '✓' : '✗'} · Holes {board.holes.length === 0 ? 'none' : board.verified.holes ? '✓' : '✗'} · Connectors{' '}
            {board.verified.ports ? '✓' : '✗'}
            <br />
            {board.source}
          </Note>
          <button type="button" className="wide-button" onClick={fit}>
            Size the box to fit this board
          </button>
          <Grid cols={3}>
            <NumberField label="Position X" value={p.x} min={-1000} max={1000} onChange={(v) => setPath('pcb.x', v)} />
            <NumberField label="Position Y" value={p.y} min={-1000} max={1000} onChange={(v) => setPath('pcb.y', v)} />
            <SelectField<Rotation>
              label="Rotation"
              value={p.rotation}
              options={[0, 90, 180, 270].map((r) => ({ value: r as Rotation, label: `${r}°` }))}
              onChange={(v) => setPath('pcb.rotation', v)}
            />
          </Grid>
          <Grid>
            <NumberField label={board.holes.length ? 'Standoff height' : 'Ledge height'} value={p.standoffHeight} min={1} max={200} onChange={(v) => setPath('pcb.standoffHeight', v)} />
            {board.holes.length > 0 && <NumberField label="Standoff Ø" value={p.standoffDiameter} min={2} max={30} onChange={(v) => setPath('pcb.standoffDiameter', v)} />}
          </Grid>
          {board.holes.length === 0 && <div className="field-hint">This board has no mounting holes, so corner guides hold it on small ledges.</div>}
          <Toggle label="Show board in the preview" checked={p.showBoard} onChange={(v) => setPath('pcb.showBoard', v)} />
          {placements.length > 0 && (
            <div className="port-list">
              <div className="field-label">Port cutouts (follow the board)</div>
              {placements.map((pp) => {
                const enabled = !p.disabledPorts.includes(pp.id);
                const far = pp.gap > 3;
                return (
                  <label key={pp.id} className="port-row">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) =>
                        store.update((draft) => {
                          const set = new Set(draft.pcb.disabledPorts);
                          if (e.target.checked) set.delete(pp.id);
                          else set.add(pp.id);
                          draft.pcb.disabledPorts = [...set];
                        })
                      }
                    />
                    <span>{pp.label}</span>
                    <span className={`port-meta${far && enabled ? ' warn' : ''}`}>
                      {FACE_LABELS[pp.face]}
                      {far ? ` · ${formatLength(pp.gap, units)} ${unitLabel(units)} from wall` : ''}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
          <Advanced>
            <NumberField label="PCB thickness" value={p.pcbThickness} min={0.4} max={5} onChange={(v) => setPath('pcb.pcbThickness', v)} />
          </Advanced>
        </>
      )}

      <StandoffScrews />

      <h4 className="sub">Custom standoffs</h4>
      {p.standoffs.length === 0 && <Empty>None. Positions are measured from the centre of the box.</Empty>}
      {p.standoffs.map((s, i) => (
        <StandoffCard key={s.id} s={s} index={i} />
      ))}
      <button type="button" onClick={() => addItem('pcb.standoffs', makeStandoff({ height: p.standoffHeight, diameter: p.standoffDiameter }))}>
        + Standoff
      </button>

      <h4 className="sub">Test print</h4>
      <Toggle
        label="Export a PCB test-fit print"
        checked={p.testPrint}
        onChange={(v) => setPath('pcb.testPrint', v)}
        hint="A thin open plate with only the standoffs (or board guides), to check the board fits before printing the whole box."
      />
    </Section>
  );
}

/** Screw type and size for every standoff (board and custom). */
function StandoffScrews() {
  const cfg = useConfig();
  const f = cfg.fastening.pcb;
  const board = cfg.pcb.board !== 'none' ? findBoard(cfg.pcb.board) : undefined;
  if (cfg.pcb.standoffs.length === 0 && !(board && board.holes.length > 0)) return null;
  return (
    <>
      <h4 className="sub">Standoff screws</h4>
      <Segmented
        value={f.type}
        onChange={(v) => setPath('fastening.pcb.type', v)}
        options={FASTENER_TYPES.map((t) => ({ value: t.id, label: t.id === 'selftap' ? 'Self-tapping' : t.id === 'insert' ? 'Heat-set insert' : 'Nut trap' }))}
      />
      <Segmented value={f.size} onChange={(v) => setPath('fastening.pcb.size', v)} options={SCREW_SIZES.map((sz) => ({ value: sz, label: sz }))} />
    </>
  );
}

function StandoffCard({ s, index }: { s: Standoff; index: number }) {
  const set = (patch: Partial<Standoff>) => updateItem<Standoff>('pcb.standoffs', s.id, patch);
  return (
    <ItemCard
      title={`Standoff ${index + 1}`}
      onRemove={() => removeItem('pcb.standoffs', s.id)}
      onDuplicate={() => addItem('pcb.standoffs', { ...s, id: newId('s'), x: s.x + 10 })}
    >
      <Grid>
        <NumberField label="X" value={s.x} min={-1000} max={1000} onChange={(v) => set({ x: v })} />
        <NumberField label="Y" value={s.y} min={-1000} max={1000} onChange={(v) => set({ y: v })} />
        <NumberField label="Height" value={s.height} min={1} max={200} onChange={(v) => set({ height: v })} />
        <NumberField label="Outer Ø" value={s.diameter} min={2} max={30} onChange={(v) => set({ diameter: v })} />
      </Grid>
    </ItemCard>
  );
}

export function DividersSection() {
  const cfg = useConfig();
  const d = useDims(cfg);
  return (
    <Section id="dividers" title="Dividers" summary={cfg.dividers.length ? String(cfg.dividers.length) : undefined}>
      {cfg.dividers.length === 0 && <Empty>No internal walls yet.</Empty>}
      {cfg.dividers.map((dv, i) => (
        <DividerCard key={dv.id} dv={dv} index={i} />
      ))}
      <button type="button" onClick={() => addItem('dividers', makeDivider({ height: d ? Math.max(1, Math.round(d.iH - 2)) : 15 }))}>
        + Divider
      </button>
    </Section>
  );
}

function DividerCard({ dv, index }: { dv: Divider; index: number }) {
  const cfg = useConfig();
  const d = useDims(cfg);
  const span = { l: d?.iL ?? 50, w: d?.iW ?? 50 };
  const set = (patch: Partial<Divider>) => updateItem<Divider>('dividers', dv.id, patch);
  return (
    <ItemCard title={`Divider ${index + 1}`} onRemove={() => removeItem('dividers', dv.id)} onDuplicate={() => addItem('dividers', { ...dv, id: newId('d'), position: dv.position + 10 })}>
      <Segmented
        value={dv.axis}
        onChange={(v) => set({ axis: v })}
        options={[
          { value: 'y', label: 'Runs along Y' },
          { value: 'x', label: 'Runs along X' },
        ]}
      />
      <Grid cols={3}>
        <NumberField label={dv.axis === 'y' ? 'Position X' : 'Position Y'} value={dv.position} min={-1000} max={1000} onChange={(v) => set({ position: v })} />
        <NumberField label="Height" value={dv.height} min={1} max={1000} onChange={(v) => set({ height: v })} />
        <NumberField label="Thickness" value={dv.thickness} min={0.8} max={20} onChange={(v) => set({ thickness: v })} />
      </Grid>
      <Toggle
        label="Wall to wall"
        checked={dv.length === 0}
        onChange={(full) => set(full ? { length: 0 } : { length: Math.max(5, Math.round((dv.axis === 'x' ? span.l : span.w) / 2)), offset: 0 })}
      />
      {dv.length > 0 && (
        <Grid>
          <NumberField label="Length" value={dv.length} min={1} max={1000} onChange={(v) => set({ length: v })} />
          <NumberField label={dv.axis === 'y' ? 'Centre Y' : 'Centre X'} value={dv.offset} min={-1000} max={1000} onChange={(v) => set({ offset: v })} />
        </Grid>
      )}
    </ItemCard>
  );
}
