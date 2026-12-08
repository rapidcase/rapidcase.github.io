// Export dialog (STL or STEP), shown centred over the app. Every export is a
// ZIP with one file per selected part, laid flat for printing.

import { useEffect, useRef, useState } from 'react';
import { zipSync } from 'fflate';
import type { Config } from '../model/types';
import type { ExportOptions, PreviewPart } from '../geometry/protocol';
import { exportParts } from '../state/geometry';
import { notify } from '../state/toast';
import { downloadBlob } from '../lib/download';
import { Segmented } from './controls';
import { ALL_PARTS } from '../model/parts';

export type ExportFormat = 'stl' | 'step';

export function ExportDialog({
  format: initialFormat,
  parts,
  config,
  onClose,
}: {
  format: ExportFormat;
  parts: PreviewPart[];
  config: Config;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<ExportFormat>(initialFormat);
  const [selected, setSelected] = useState<string[]>(parts.map((p) => p.name));
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    dialogRef.current?.querySelector<HTMLElement>('button.primary')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  // Every possible part; those this design doesn't have are shown but can't be ticked.
  const listed = [...ALL_PARTS, ...parts.filter((p) => !ALL_PARTS.some((a) => a.name === p.name))].map((p) => ({
    name: p.name,
    label: parts.find((q) => q.name === p.name)?.label ?? p.label,
  }));

  const toggle = (name: string, on: boolean) => setSelected((s) => (on ? [...s, name] : s.filter((n) => n !== name)));

  const run = async () => {
    setBusy(true);
    try {
      const options: ExportOptions = {
        format,
        parts: parts.map((p) => p.name).filter((n) => selected.includes(n)),
        pose: 'print',
        mergeFaces: true,
        combine: false, // one file per part
      };
      const files = await exportParts(config, options);
      const bad = files.filter((f) => !f.watertight);
      if (bad.length) notify('error', 'Check before printing', bad.map((f) => `${f.label} may not be watertight. Try nudging overlapping features.`));
      const entries: Record<string, Uint8Array> = {};
      for (const f of files) entries[f.fileName] = new Uint8Array(f.data);
      downloadBlob(zipSync(entries, { level: 6 }), `rapidcase-${format}.zip`, 'application/zip');
      notify('success', `Exported ${files.length} ${format.toUpperCase()} file${files.length === 1 ? '' : 's'} (ZIP)`);
      onClose();
    } catch (e) {
      notify('error', 'Export failed', [(e as Error).message]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="export-title" ref={dialogRef}>
        <h2 id="export-title">Export</h2>
        <Segmented
          label="Format"
          value={format}
          onChange={setFormat}
          options={[
            { value: 'stl', label: 'STL' },
            { value: 'step', label: 'STEP' },
          ]}
        />

        <div className="field field-wide">
          <span className="field-label">Parts</span>
          <div className="modal-parts">
            {listed.map((p) => {
              const present = parts.some((q) => q.name === p.name);
              return (
                <label key={p.name} className={`toggle${present ? '' : ' disabled'}`} title={present ? undefined : 'Not in this design'}>
                  <input type="checkbox" disabled={!present} checked={present && selected.includes(p.name)} onChange={(e) => toggle(p.name, e.target.checked)} />
                  <span>{p.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="field-hint">Units: millimetres.</div>
        <div className="modal-actions">
          <button type="button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="primary" onClick={run} disabled={busy || selected.length === 0}>
            {busy ? 'Exporting…' : `Export ${format.toUpperCase()}`}
          </button>
        </div>
      </div>
    </div>
  );
}
