import { useEffect, useRef, useState } from 'react';
import { zipSync } from 'fflate';
import { store, useConfig, useHistory } from '../state/store';
import { setPrefs, usePrefs } from '../state/prefs';
import { notify } from '../state/toast';
import { exportParts } from '../state/geometry';
import { defaultConfig } from '../model/defaults';
import { validateConfig } from '../model/validate';
import { downloadBlob } from '../lib/download';
import type { PreviewPart } from '../geometry/protocol';
import { KOFI_URL } from '../config';
import { Logo } from './Logo';

interface Props {
  parts: PreviewPart[] | null;
  blocked: boolean;
}

export function TopBar({ parts, blocked }: Props) {
  const cfg = useConfig();
  const { canUndo, canRedo } = useHistory();
  const { units, theme } = usePrefs();
  const fileRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [menuOpen]);

  const exportable = (parts ?? []).filter((p) => p.role !== 'ghost');

  const doExport = async (which: string | 'zip') => {
    setMenuOpen(false);
    setExporting(true);
    try {
      const files = await exportParts(cfg);
      const bad = files.filter((f) => !f.watertight);
      if (bad.length) notify('error', 'Check before printing', bad.map((f) => `${f.label} may not be watertight. Try nudging overlapping features.`));
      if (which === 'zip') {
        const entries: Record<string, Uint8Array> = {};
        for (const f of files) entries[`rapidcase-${f.name}.stl`] = new Uint8Array(f.stl);
        entries['rapidcase-design.json'] = new TextEncoder().encode(JSON.stringify(cfg, null, 2));
        downloadBlob(zipSync(entries, { level: 6 }), 'rapidcase-parts.zip', 'application/zip');
      } else {
        const f = files.find((x) => x.name === which);
        if (!f) throw new Error('That part is not in the current design.');
        downloadBlob(f.stl, `rapidcase-${f.name}.stl`, 'model/stl');
      }
    } catch (e) {
      notify('error', 'Export failed', [(e as Error).message]);
    } finally {
      setExporting(false);
    }
  };

  const importFile = async (file: File) => {
    let raw: unknown;
    try {
      raw = JSON.parse(await file.text());
    } catch {
      notify('error', `Could not import ${file.name}`, ['The file is not valid JSON.']);
      return;
    }
    const r = validateConfig(raw);
    if (!r.ok || !r.config) {
      notify('error', `Could not import ${file.name}`, r.errors);
      return;
    }
    store.replace(r.config);
    notify('success', `Imported ${file.name}`, r.warnings.length ? r.warnings : undefined);
  };

  const exportConfig = () => {
    downloadBlob(JSON.stringify(cfg, null, 2), 'rapidcase-design.json', 'application/json');
  };

  const newDesign = () => {
    if (window.confirm('Start a new design? You can get the current one back with Undo.')) store.replace(defaultConfig());
  };

  return (
    <header className="topbar">
      <div className="brand">
        <Logo height={22} />
        <span className="wordmark">
          <b>Rapid</b>Case
        </span>
      </div>
      <div className="toolbar">
        <a className="kofi-button" href={KOFI_URL} target="_blank" rel="noopener noreferrer" title="Support RapidCase on Ko-fi">
          <svg className="kofi-cup" viewBox="0 0 24 24" width="18" height="18" aria-hidden>
            <path d="M8 2.5c-.6.8-.6 1.6 0 2.4M11 2c-.6.8-.6 1.7 0 2.5M14 2.5c-.6.8-.6 1.6 0 2.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M4 7h14v6.5a5.5 5.5 0 0 1-5.5 5.5h-3A5.5 5.5 0 0 1 4 13.5V7Z" fill="currentColor" />
            <path d="M18 9h1.2a2.8 2.8 0 0 1 0 5.6H17.6" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M11 15.6s-3-1.8-3-3.6a1.5 1.5 0 0 1 3-.4 1.5 1.5 0 0 1 3 .4c0 1.8-3 3.6-3 3.6Z" fill="#ff5e5b" />
            <rect x="3" y="20.5" width="16" height="1.8" rx=".9" fill="currentColor" />
          </svg>
          <span className="label">Support</span>
        </a>
        <div className="segmented small" role="radiogroup" aria-label="Units">
          {(['mm', 'in'] as const).map((u) => (
            <button key={u} type="button" role="radio" aria-checked={units === u} className={units === u ? 'active' : ''} onClick={() => setPrefs({ units: u })}>
              {u}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="theme-toggle"
          onClick={() => setPrefs({ theme: theme === 'dark' ? 'light' : 'dark' })}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? '☀' : '☾'}
        </button>
        <span className="sep" />
        <button type="button" onClick={store.undo} disabled={!canUndo} title="Undo (Ctrl+Z)">
          ↶ <span className="label">Undo</span>
        </button>
        <button type="button" onClick={store.redo} disabled={!canRedo} title="Redo (Ctrl+Y or Ctrl+Shift+Z)">
          ↷ <span className="label">Redo</span>
        </button>
        <span className="sep" />
        <button type="button" onClick={newDesign} title="Start again from the default design">
          <span className="label">New</span>
          <span className="icon-only">＋</span>
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} title="Open a saved design (.json)">
          <span className="label">Import config</span>
          <span className="icon-only">⤒</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) importFile(f);
          }}
        />
        <button type="button" onClick={exportConfig} title="Save this design as a .json file">
          <span className="label">Export config</span>
          <span className="icon-only">⤓</span>
        </button>
        <div className="menu-wrap" ref={menuRef}>
          <button
            type="button"
            className="primary"
            disabled={blocked || exporting || exportable.length === 0}
            onClick={() => setMenuOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            title={blocked ? 'Fix the design error first' : 'Download printable STL files'}
          >
            {exporting ? 'Exporting…' : 'Export STL ▾'}
          </button>
          {menuOpen && (
            <div className="menu" role="menu">
              <button type="button" role="menuitem" onClick={() => doExport('zip')}>
                All parts (.zip)
              </button>
              {exportable.map((p) => (
                <button type="button" role="menuitem" key={p.name} onClick={() => doExport(p.name)}>
                  {p.label} (.stl)
                </button>
              ))}
              <div className="menu-note">Millimetres, laid flat for printing.</div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
