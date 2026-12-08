import { addItem, removeItem, setPath, store, updateItem, useConfig } from '../../state/store';
import type { Divider, Fastener, PlacedBoard, Rotation, Standoff } from '../../model/types';
import { makeBoard, makeDivider, makeStandoff, newId } from '../../model/defaults';
import { BOARDS, findBoard, isBoardFullyVerified } from '../../data/boards';
import { FASTENER_TYPES, SCREW_SIZES } from '../../data/fasteners';
import { boardHalfExtents, boardPortPlacements } from '../../geometry/boardMath';
import { FACE_LABELS } from '../../geometry/faces';
import { fitBoxToBoards } from '../../model/boardFit';
import { formatLength, unitLabel } from '../../model/units';
import { usePrefs } from '../../state/prefs';
import { AddMenu, type MenuGroup } from '../AddMenu';
import { Advanced, Grid, ItemCard, Note, NumberField, Section, Segmented, SelectField, Toggle } from '../controls';
import { useDims } from '../hooks';

/** Board presets grouped by maker for the Add menu. */
const BOARD_MENU: MenuGroup[] = ['Arduino', 'ESP32', 'Raspberry Pi'].map((maker) => ({
  label: maker,
  items: BOARDS.filter((b) => b.name.startsWith(maker)).map((b) => ({ id: b.id, label: b.name })),
}));

/** Custom standoffs and board presets, with the test-fit print. */
export function BoardsSection() {
  const cfg = useConfig();
  const p = cfg.pcb;

  const addBoard = (presetId: string) => {
    const preset = findBoard(presetId);
    if (!preset) return;
    store.update((draft) => {
      // Place a new board to the right of the existing ones so they don't overlap.
      let x = 0;
      for (const pl of draft.pcb.boards) {
        const b = findBoard(pl.preset);
        if (!b) continue;
        const [hx] = boardHalfExtents(pl, b);
        x = Math.max(x, pl.x + hx + 5 + preset.length / 2);
      }
      draft.pcb.boards.push(makeBoard(presetId, { x }));
    });
  };

  const fit = () => {
    const r = fitBoxToBoards(cfg);
    if (!r) return;
    store.update((draft) => {
      draft.box.dimMode = 'inner';
      draft.box.length = r.length;
      draft.box.width = r.width;
      draft.box.height = Math.max(r.height, 10);
      for (const pl of draft.pcb.boards) {
        pl.x = Math.round((pl.x + r.shiftX) * 100) / 100;
        pl.y = Math.round((pl.y + r.shiftY) * 100) / 100;
      }
    });
  };

  const count = p.standoffs.length + p.boards.length;

  return (
    <Section id="pcb" title="Standoffs and Board Presets" summary={count ? String(count) : undefined}>
      {p.standoffs.map((so, i) => (
        <StandoffCard key={so.id} s={so} index={i} />
      ))}
      {p.boards.map((pl, i) => (
        <BoardCard key={pl.id} pl={pl} index={i} />
      ))}
      <div className="button-row">
        <button type="button" onClick={() => addItem('pcb.standoffs', makeStandoff())}>
          + Standoff
        </button>
        <AddMenu label="+ Board Preset…" groups={BOARD_MENU} onPick={addBoard} />
      </div>
      {p.boards.length > 0 && (
        <>
          <button type="button" className="wide-button" onClick={fit}>
            {p.boards.length === 1 ? 'Size the box to fit this board' : 'Size the box to fit the boards'}
          </button>
          <Toggle label="Show boards in the preview" checked={p.showBoard} onChange={(v) => setPath('pcb.showBoard', v)} />
          <div className="field-hint">Board positions are the centre of each board, measured from the centre of the box.</div>
        </>
      )}

      <h4 className="sub">Test print</h4>
      <Toggle
        label="Export a PCB test-fit print"
        checked={p.testPrint}
        onChange={(v) => setPath('pcb.testPrint', v)}
      />
    </Section>
  );
}

/** Screw type and size for one standoff or one board's standoffs. */
function ScrewFields({ value, onChange }: { value: Fastener; onChange: (f: Fastener) => void }) {
  return (
    <>
      <Segmented
        label="Screw"
        value={value.type}
        onChange={(v) => onChange({ ...value, type: v })}
        options={FASTENER_TYPES.map((t) => ({ value: t.id, label: t.id === 'selftap' ? 'Self-tapping' : t.id === 'insert' ? 'Heat-set insert' : 'Nut trap' }))}
      />
      <Segmented value={value.size} onChange={(v) => onChange({ ...value, size: v })} options={SCREW_SIZES.map((sz) => ({ value: sz, label: sz }))} />
    </>
  );
}

function BoardCard({ pl, index }: { pl: PlacedBoard; index: number }) {
  const cfg = useConfig();
  const d = useDims(cfg);
  const { units } = usePrefs();
  const board = findBoard(pl.preset);
  const set = (patch: Partial<PlacedBoard>) => updateItem<PlacedBoard>('pcb.boards', pl.id, patch);
  if (!board) return null;
  const placements = d ? boardPortPlacements(pl, d, board, true) : [];

  const changePreset = (id: string) => {
    const b = findBoard(id);
    set({ preset: id, disabledPorts: [], standoffHeight: b?.standoffHeight ?? pl.standoffHeight, screw: { ...pl.screw, size: b?.screw ?? pl.screw.size } });
  };

  return (
    <ItemCard
      title={`${index + 1}. ${board.name}`}
      onRemove={() => removeItem('pcb.boards', pl.id)}
      onDuplicate={() => {
        const [hx] = boardHalfExtents(pl, board);
        addItem('pcb.boards', { ...pl, id: newId('p'), x: pl.x + 2 * hx + 5, screw: { ...pl.screw }, disabledPorts: [...pl.disabledPorts] });
      }}
    >
      <SelectField label="Board" value={pl.preset} options={BOARDS.map((b) => ({ value: b.id, label: b.name }))} onChange={changePreset} />
      <Note tone={isBoardFullyVerified(board) ? 'info' : 'warn'}>
        <strong>{isBoardFullyVerified(board) ? 'Verified dimensions.' : 'Some dimensions are unverified.'}</strong>{' '}
        Outline {board.verified.outline ? '✓' : '✗'} · Holes {board.holes.length === 0 ? 'none' : board.verified.holes ? '✓' : '✗'} · Connectors{' '}
        {board.verified.ports ? '✓' : '✗'}
        <br />
        {board.source}
      </Note>
      <Grid cols={3}>
        <NumberField label="Position X" value={pl.x} min={-1000} max={1000} onChange={(v) => set({ x: v })} />
        <NumberField label="Position Y" value={pl.y} min={-1000} max={1000} onChange={(v) => set({ y: v })} />
        <SelectField<Rotation>
          label="Rotation"
          value={pl.rotation}
          options={[0, 90, 180, 270].map((r) => ({ value: r as Rotation, label: `${r}°` }))}
          onChange={(v) => set({ rotation: v })}
        />
      </Grid>
      <Grid>
        <NumberField label={board.holes.length ? 'Standoff height' : 'Ledge height'} value={pl.standoffHeight} min={1} max={200} onChange={(v) => set({ standoffHeight: v })} />
        {board.holes.length > 0 && <NumberField label="Standoff Ø" value={pl.standoffDiameter} min={2} max={30} onChange={(v) => set({ standoffDiameter: v })} />}
      </Grid>
      {board.holes.length > 0 && <ScrewFields value={pl.screw} onChange={(screw) => set({ screw })} />}
      {board.holes.length === 0 && <div className="field-hint">This board has no mounting holes, so corner guides hold it on small ledges.</div>}
      {placements.length > 0 && (
        <div className="port-list">
          <div className="field-label">Port cutouts (follow the board)</div>
          {placements.map((pp) => {
            const enabled = !pl.disabledPorts.includes(pp.id);
            const far = pp.gap > 3;
            return (
              <label key={pp.id} className="port-row">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => {
                    const next = new Set(pl.disabledPorts);
                    if (e.target.checked) next.delete(pp.id);
                    else next.add(pp.id);
                    set({ disabledPorts: [...next] });
                  }}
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
        <NumberField label="PCB thickness" value={pl.pcbThickness} min={0.4} max={5} onChange={(v) => set({ pcbThickness: v })} />
      </Advanced>
    </ItemCard>
  );
}

function StandoffCard({ s, index }: { s: Standoff; index: number }) {
  const set = (patch: Partial<Standoff>) => updateItem<Standoff>('pcb.standoffs', s.id, patch);
  return (
    <ItemCard
      title={`Standoff ${index + 1}`}
      onRemove={() => removeItem('pcb.standoffs', s.id)}
      onDuplicate={() => addItem('pcb.standoffs', { ...s, id: newId('s'), x: s.x + 10, screw: { ...s.screw } })}
    >
      <ScrewFields value={s.screw} onChange={(screw) => set({ screw })} />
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
