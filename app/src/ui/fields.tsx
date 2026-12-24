import { useEffect, useState, type ReactNode } from 'react';
import { formatLength, parseLength, type Units } from '../core/units.ts';

export const Row = ({ label, children }: { label: string; children: ReactNode }) => <label className="row"><span>{label}</span>{children}</label>;

/** A text box that only changes the job when the user has typed something valid, on Enter or when leaving it. */
function Typed<T>({ value, show, read, onChange, label }: {
  value: T; show: (v: T) => string; read: (text: string) => T | null; onChange: (v: T) => void; label: string;
}) {
  const shown = show(value);
  const [text, setText] = useState(shown), [bad, setBad] = useState(false);
  useEffect(() => { setText(shown); setBad(false); }, [shown]);
  const commit = () => {
    if (text === shown) { setBad(false); return; } // untouched: keep the exact stored value, not the rounded text
    const v = read(text);
    if (v === null) { setBad(true); return; }
    setBad(false);
    onChange(v);
    setText(show(v));
  };
  return <input aria-label={label} aria-invalid={bad} title={bad ? 'Not understood. Try 12 3/8, 5\' 6", or 120 mm.' : undefined} value={text}
    onChange={e => setText(e.target.value)} onBlur={commit}
    onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setText(shown); setBad(false); } }} />;
}

export const LengthInput = ({ value, units, onChange, label, min = -Infinity }: {
  value: number; units: Units; onChange: (mm: number) => void; label: string; min?: number;
}) => <Typed value={value} label={label} onChange={onChange} show={v => formatLength(v, units)}
  read={t => { const v = parseLength(t, units); return v === null || v < min || v > 1e5 ? null : v; }} />;

export const NumberInput = ({ value, onChange, label, min = -360, max = 360, unit = '' }: {
  value: number; onChange: (n: number) => void; label: string; min?: number; max?: number; unit?: string;
}) => <Typed value={value} label={label} onChange={onChange} show={v => `${Math.round(v * 1000) / 1000}${unit}`}
  read={t => { const v = Number(t.replace(unit, '').trim() || NaN); return Number.isFinite(v) && v >= min && v <= max ? v : null; }} />;

export const TextInput = ({ value, onChange, label }: { value: string; onChange: (s: string) => void; label: string }) =>
  <Typed value={value} label={label} onChange={onChange} show={v => v} read={t => t.trim() || null} />;

export function Choice<T extends string>({ value, options, onChange, label }: {
  value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string;
}) {
  return <select aria-label={label} value={value} onChange={e => onChange(e.target.value as T)}>
    {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
  </select>;
}
