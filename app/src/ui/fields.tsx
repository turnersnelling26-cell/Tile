import { useEffect, useState, type ReactNode } from 'react';
import { bounds, type Point, type Ring } from '../core/geometry.ts';
import { formatLength, parseLength, tidy, type Units } from '../core/units.ts';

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

/** The corners of an outline, to type. `name` is what the boxes are called: "Corner 1 across". */
export const Corners = ({ ring, units, name, onChange }: { ring: Ring; units: Units; name: string; onChange: (r: Ring) => void }) =>
  <ol className="corners">{ring.map((p, i) => {
    const put = (q: Point) => onChange(ring.map((o, k) => k === i ? q : o));
    return <li key={i}>
      <LengthInput label={`${name} ${i + 1} across`} units={units} value={p[0]} onChange={x => put([x, p[1]])} />
      <LengthInput label={`${name} ${i + 1} up`} units={units} value={p[1]} onChange={y => put([p[0], y])} />
      <button aria-label={`Remove ${name.toLowerCase()} ${i + 1}`} disabled={ring.length <= 3} onClick={() => onChange(ring.filter((_, k) => k !== i))}>×</button>
    </li>;
  })}</ol>;

/** Position and size of an outline of any shape. Changing the size stretches the shape. */
export function BoxFields({ ring, units, name, onChange }: { ring: Ring; units: Units; name: string; onChange: (r: Ring) => void }) {
  const b = bounds([ring]), w = tidy(b.x1 - b.x0), h = tidy(b.y1 - b.y0);
  const move = (x: number, y: number, width: number, height: number) =>
    onChange(ring.map(([px, py]) => [tidy(x + (px - b.x0) * width / (b.x1 - b.x0)), tidy(y + (py - b.y0) * height / (b.y1 - b.y0))]));
  return <>
    <Row label="From left"><LengthInput label={`${name} from left`} units={units} value={b.x0} onChange={v => move(v, b.y0, w, h)} /></Row>
    <Row label="From bottom"><LengthInput label={`${name} from bottom`} units={units} value={b.y0} onChange={v => move(b.x0, v, w, h)} /></Row>
    <Row label="Width"><LengthInput label={`${name} width`} units={units} min={1} value={w} onChange={v => move(b.x0, b.y0, v, h)} /></Row>
    <Row label="Height"><LengthInput label={`${name} height`} units={units} min={1} value={h} onChange={v => move(b.x0, b.y0, w, v)} /></Row>
  </>;
}

export function Choice<T extends string>({ value, options, onChange, label }: {
  value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string;
}) {
  return <select aria-label={label} value={value} onChange={e => onChange(e.target.value as T)}>
    {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
  </select>;
}
