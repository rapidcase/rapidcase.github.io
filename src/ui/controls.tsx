// Reusable form controls. Length fields show the current unit but always
// read and write millimetres.

import { useEffect, useId, useState, type ReactNode } from 'react';
import { fromDisplay, formatLength, lengthStep, toDisplay, unitLabel } from '../model/units';
import { setPrefs, usePrefs } from '../state/prefs';

type NumKind = 'length' | 'angle' | 'count' | 'plain';

export interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
  kind?: NumKind;
  /** Limits in stored units (mm for lengths). */
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
  title?: string;
}

export function NumberField({ label, value, onChange, kind = 'length', min, max, step, hint, title }: NumberFieldProps) {
  const { units } = usePrefs();
  const id = useId();
  const isLen = kind === 'length';
  const integer = kind === 'count';
  const display = isLen ? formatLength(value, units) : String(Number(value.toFixed(3)));
  const [text, setText] = useState(display);
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!focused) {
      setText(display);
      setError(null);
    }
  }, [display, focused]);

  const limitText = (mm: number) => (isLen ? `${formatLength(mm, units)} ${unitLabel(units)}` : kind === 'angle' ? `${mm}°` : String(mm));

  const commit = (raw: string) => {
    setText(raw);
    const t = raw.trim().replace(',', '.');
    if (t === '' || t === '-' || t === '.') {
      setError('Enter a number');
      return;
    }
    const n = Number(t);
    if (!Number.isFinite(n)) {
      setError('Not a number');
      return;
    }
    if (integer && !Number.isInteger(n)) {
      setError('Whole numbers only');
      return;
    }
    const v = isLen ? fromDisplay(n, units) : n;
    if (min !== undefined && v < min - 1e-9) {
      setError(`Minimum is ${limitText(min)}`);
      return;
    }
    if (max !== undefined && v > max + 1e-9) {
      setError(`Maximum is ${limitText(max)}`);
      return;
    }
    setError(null);
    if (v !== value) onChange(v);
  };

  const bump = (dir: 1 | -1) => {
    const s = step ?? (isLen ? lengthStep(units) : integer ? 1 : kind === 'angle' ? 15 : 0.1);
    const cur = isLen ? toDisplay(value, units) : value;
    const next = Math.round((cur + dir * s) * 1e6) / 1e6;
    commit(String(next));
  };

  const unit = isLen ? unitLabel(units) : kind === 'angle' ? '°' : '';

  return (
    <div className={`field${error ? ' has-error' : ''}`} title={title}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="field-input">
        <input
          id={id}
          data-num
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(e) => commit(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              bump(1);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              bump(-1);
            } else if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
        />
        {unit && <span className="field-unit">{unit}</span>}
      </div>
      {error && <div className="field-error">{error}</div>}
      {hint && !error && <div className="field-hint">{hint}</div>}
    </div>
  );
}

export function SelectField<T extends string | number>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="field-input">
        <select
          id={id}
          value={String(value)}
          onChange={(e) => {
            const o = options.find((x) => String(x.value) === e.target.value);
            if (o) onChange(o.value);
          }}
        >
          {options.map((o) => (
            <option key={String(o.value)} value={String(o.value)}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      {hint && <div className="field-hint">{hint}</div>}
    </div>
  );
}

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label?: string;
  value: T;
  options: { value: T; label: string; title?: string }[];
  onChange: (v: T) => void;
  hint?: string;
}) {
  return (
    <div className="field field-wide">
      {label && <span className="field-label">{label}</span>}
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            type="button"
            key={String(o.value)}
            role="radio"
            aria-checked={o.value === value}
            className={o.value === value ? 'active' : ''}
            title={o.title}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {hint && <div className="field-hint">{hint}</div>}
    </div>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <div className="field field-wide">
      <label className="toggle">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span>{label}</span>
      </label>
      {hint && <div className="field-hint">{hint}</div>}
    </div>
  );
}

export function TextField({ label, value, onChange, multiline, hint }: { label: string; value: string; onChange: (v: string) => void; multiline?: boolean; hint?: string }) {
  const id = useId();
  return (
    <div className="field field-wide">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="field-input">
        {multiline ? (
          <textarea id={id} rows={2} value={value} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input id={id} type="text" value={value} onChange={(e) => onChange(e.target.value)} />
        )}
      </div>
      {hint && <div className="field-hint">{hint}</div>}
    </div>
  );
}

export function Grid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) {
  return <div className={`grid grid-${cols}`}>{children}</div>;
}

export function Section({ id, title, summary, children }: { id: string; title: string; summary?: string; children: ReactNode }) {
  const prefs = usePrefs();
  const open = !!prefs.open[id];
  return (
    <section className={`section${open ? ' open' : ''}`}>
      <button
        type="button"
        className="section-header"
        aria-expanded={open}
        onClick={() => setPrefs({ open: { ...prefs.open, [id]: !open } })}
      >
        <span className="chevron" aria-hidden>
          ▸
        </span>
        <span className="section-title">{title}</span>
        {summary && <span className="section-summary">{summary}</span>}
      </button>
      {open && <div className="section-body">{children}</div>}
    </section>
  );
}

export function Advanced({ children, label = 'Advanced' }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="advanced">
      <button type="button" className="link-button" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? '▾' : '▸'} {label}
      </button>
      {open && <div className="advanced-body">{children}</div>}
    </div>
  );
}

export function ItemCard({
  title,
  onRemove,
  onDuplicate,
  children,
}: {
  title: ReactNode;
  onRemove: () => void;
  onDuplicate?: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div className={`item-card${open ? '' : ' collapsed'}`}>
      <div className="item-head">
        <button type="button" className="item-toggle" aria-expanded={open} title={open ? 'Collapse' : 'Expand'} onClick={() => setOpen(!open)}>
          <span className="chevron" aria-hidden>
            ▸
          </span>
          <span className="item-title">{title}</span>
        </button>
        <span className="item-actions">
          {onDuplicate && (
            <button type="button" className="icon-button" title="Duplicate" aria-label="Duplicate" onClick={onDuplicate}>
              ⧉
            </button>
          )}
          <button type="button" className="icon-button danger" title="Remove" aria-label="Remove" onClick={onRemove}>
            ✕
          </button>
        </span>
      </div>
      {open && children}
    </div>
  );
}

export function Note({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' }) {
  return <div className={`note note-${tone}`}>{children}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
