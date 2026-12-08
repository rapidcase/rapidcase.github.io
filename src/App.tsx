import { useCallback, useEffect, useState } from 'react';
import { store, useConfig } from './state/store';
import { setPrefs, usePrefs, type Layout, type Snap } from './state/prefs';
import { useGeometry } from './state/geometry';
import { dismiss, notify, useToasts } from './state/toast';
import { Viewer, type MeasureState } from './viewer/Viewer';
import { TopBar } from './ui/TopBar';
import { EnclosureSection, CornersSection } from './ui/sections/EnclosureSection';
import { LidSection } from './ui/sections/LidSection';
import { HolesSection } from './ui/sections/CutoutsSection';
import { VentsSection } from './ui/sections/VentsSection';
import { BoardsSection, DividersSection } from './ui/sections/PcbSection';
import { MountingSection } from './ui/sections/MountingSection';
import { ExtrasSection, MarksSection, SealSection } from './ui/sections/ExtrasSection';
import { formatLength, unitLabel } from './model/units';

function useShortcuts(onEscape: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && !t.hasAttribute('data-num') && (t as HTMLInputElement).type === 'text');
      if (e.key === 'Escape' && !typing) {
        onEscape();
        return;
      }
      if (!(e.ctrlKey || e.metaKey)) return;
      // Leave text editing to the browser in free-text fields.
      if (typing) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        store.undo();
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        store.redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onEscape]);
}

const LAYOUTS: { value: Layout; label: string; title: string }[] = [
  { value: 'assembled', label: 'Assembled', title: 'Lid closed on the base' },
  { value: 'exploded', label: 'Exploded', title: 'Lid lifted above the base' },
  { value: 'side', label: 'Side by side', title: 'Lid upside down next to the base' },
];

const SNAPS: { value: Snap; label: string; title: string }[] = [
  { value: 'vertex', label: 'Vertex', title: 'Snap to the nearest corner point' },
  { value: 'face', label: 'Face', title: 'A point on a flat face; two parallel faces also give the gap between them' },
  { value: 'center', label: 'Center', title: 'Centre of a face, or of a hole or rounded edge' },
];

export default function App() {
  const cfg = useConfig();
  const prefs = usePrefs();
  const geo = useGeometry(cfg);
  const toasts = useToasts();
  const [resetToken, setResetToken] = useState(0);
  const [showWarnings, setShowWarnings] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const [clearToken, setClearToken] = useState(0);
  const [m, setM] = useState<MeasureState>({ a: null, b: null, result: null });
  const units = prefs.units;
  const f = (mm: number) => `${formatLength(mm, units)} ${unitLabel(units)}`;

  const onEscape = useCallback(() => {
    if (!measuring) return;
    if (m.a) setClearToken((t) => t + 1);
    else setMeasuring(false);
  }, [measuring, m.a]);
  useShortcuts(onEscape);

  useEffect(() => {
    if (store.startupNotice) notify('info', store.startupNotice);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
  }, [prefs.theme]);

  const extras = geo.parts?.filter((p) => p.role === 'extra') ?? [];
  const toggleHidden = (name: string, visible: boolean) =>
    setPrefs({ hiddenParts: visible ? prefs.hiddenParts.filter((n) => n !== name) : [...prefs.hiddenParts, name] });
  const hasBoard = !!geo.parts?.some((p) => p.role === 'ghost');

  const describe = (p: MeasureState['a']) =>
    !p ? '–' : p.kind === 'center' && p.radius ? `Centre (Ø ${f(p.radius * 2)})` : p.kind === 'center' ? 'Face centre' : p.kind === 'face' ? 'Face' : 'Vertex';

  return (
    <div className="app">
      <TopBar parts={geo.parts} blocked={!!geo.error} />
      <div className="main">
        <aside className="panel" aria-label="Settings">
          <EnclosureSection />
          <CornersSection />
          <LidSection />
          <SealSection />
          <HolesSection />
          <VentsSection />
          <BoardsSection />
          <DividersSection />
          <MountingSection />
          <MarksSection />
          <ExtrasSection />
        </aside>
        <section className="viewer" aria-label="3D preview">
          <Viewer
            parts={geo.parts}
            show={{ base: prefs.showBase, lid: prefs.showLid, hidden: prefs.hiddenParts, board: prefs.showBoard }}
            layout={prefs.layout}
            theme={prefs.theme}
            resetToken={resetToken}
            height={geo.dims?.H ?? 30}
            measuring={measuring}
            showFaces={prefs.showFaces}
            boxSize={geo.dims ? { L: geo.dims.L, W: geo.dims.W, H: geo.dims.H } : null}
            snap={prefs.snap}
            clearToken={clearToken}
            onMeasure={setM}
            formatLength={f}
          />
          <div className="viewer-top">
          <div className="viewer-tools">
            <div className="segmented small glass" role="radiogroup" aria-label="Layout">
              {LAYOUTS.map((l) => (
                <button key={l.value} type="button" role="radio" aria-checked={prefs.layout === l.value} className={prefs.layout === l.value ? 'active' : ''} title={l.title} onClick={() => setPrefs({ layout: l.value })}>
                  {l.label}
                </button>
              ))}
            </div>
            <label className="chip">
              <input type="checkbox" checked={prefs.showBase} onChange={(e) => setPrefs({ showBase: e.target.checked })} /> Base
            </label>
            <label className="chip">
              <input type="checkbox" checked={prefs.showLid} onChange={(e) => setPrefs({ showLid: e.target.checked })} /> Lid
            </label>
            {extras.map((p) => (
              <label key={p.name} className="chip">
                <input type="checkbox" checked={!prefs.hiddenParts.includes(p.name)} onChange={(e) => toggleHidden(p.name, e.target.checked)} /> {p.label}
              </label>
            ))}
            {hasBoard && (
              <label className="chip">
                <input type="checkbox" checked={prefs.showBoard} onChange={(e) => setPrefs({ showBoard: e.target.checked })} /> Board
              </label>
            )}
            <button type="button" className={`tool-button${measuring ? ' toggled' : ''}`} aria-pressed={measuring} onClick={() => setMeasuring((v) => !v)} title="Measure distances on the model (Esc to clear)">
              📏 Measure
            </button>
          </div>
          {measuring && (
            <div className="measure-panel" role="region" aria-label="Measurement">
              <div className="segmented small" role="radiogroup" aria-label="Snap to">
                {SNAPS.map((s) => (
                  <button key={s.value} type="button" role="radio" aria-checked={prefs.snap === s.value} className={prefs.snap === s.value ? 'active' : ''} title={s.title} onClick={() => setPrefs({ snap: s.value })}>
                    {s.label}
                  </button>
                ))}
              </div>
              {!m.a && <div className="muted">Click a point on the model.</div>}
              {m.a && (
                <table>
                  <tbody>
                    <tr>
                      <th>A</th>
                      <td>{describe(m.a)}</td>
                    </tr>
                    <tr>
                      <th>B</th>
                      <td>{m.b ? describe(m.b) : <span className="muted">Click a second point</span>}</td>
                    </tr>
                    {m.result && (
                      <>
                        <tr className="big">
                          <th>Distance</th>
                          <td>{f(m.result.distance)}</td>
                        </tr>
                        {m.result.planeGap !== undefined && (
                          <tr className="big">
                            <th>Face gap</th>
                            <td>{f(m.result.planeGap)}</td>
                          </tr>
                        )}
                        <tr>
                          <th>ΔX / ΔY / ΔZ</th>
                          <td>
                            {formatLength(m.result.dx, units)} / {formatLength(m.result.dy, units)} / {formatLength(m.result.dz, units)}
                          </td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              )}
              <div className="measure-actions">
                <button type="button" onClick={() => setClearToken((t) => t + 1)} disabled={!m.a}>
                  Clear
                </button>
                <button type="button" onClick={() => setMeasuring(false)}>
                  Done
                </button>
              </div>
            </div>
          )}
          </div>
          <div className="view-corner">
            <label className="chip" title="Label the faces: front, back, left, right, top and bottom">
              <input type="checkbox" checked={prefs.showFaces} onChange={(e) => setPrefs({ showFaces: e.target.checked })} /> Face Labels
            </label>
            <button type="button" className="tool-button" onClick={() => setResetToken((t) => t + 1)} title="Fit the model in view">
              ⟲ Reset view
            </button>
          </div>
          <div className="viewer-status">
            {geo.busy && <span className="busy">Updating…</span>}
            {!geo.busy && !geo.error && geo.ms > 0 && <span className="ok">Built in {Math.round(geo.ms)} ms</span>}
          </div>
          {geo.error && (
            <div className="viewer-error" role="alert">
              <strong>Can't build this design.</strong> {geo.error}
              {geo.parts && <div className="muted">Showing the last valid model.</div>}
            </div>
          )}
          {geo.warnings.length > 0 && !geo.error && (
            <div className={`viewer-warnings${showWarnings ? ' open' : ''}`}>
              <button type="button" onClick={() => setShowWarnings((s) => !s)} aria-expanded={showWarnings}>
                ⚠ {geo.warnings.length} {geo.warnings.length === 1 ? 'warning' : 'warnings'}
              </button>
              {showWarnings && (
                <ul>
                  {geo.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="viewer-hint">Drag to orbit · Right-drag to pan · Scroll to zoom</div>
        </section>
      </div>
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`} onClick={() => dismiss(t.id)}>
            <strong>{t.title}</strong>
            {t.lines && (
              <ul>
                {t.lines.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
