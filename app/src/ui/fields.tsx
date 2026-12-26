import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { bounds, type Point, type Ring } from '../core/geometry.ts';
import { holeRing, type Round } from '../core/round.ts';
import { formatArea, formatLength, parseArea, parseLength, parseVolume, tidy, type Units } from '../core/units.ts';
import { money } from '../core/words.ts';

export const Row = ({ label, children }: { label: string; children: ReactNode }) => <label className="row"><span>{label}</span>{children}</label>;

/** `read` gives undefined for text it does not understand. A text box that only changes the job when the user has typed something valid, on Enter or when leaving it. */
function Typed<T>({ value, show, read, onChange, label, hint = 'Not understood. Try 12 3/8, 5\' 6", or 120 mm.', placeholder }: {
  value: T; show: (v: T) => string; read: (text: string) => T | undefined; onChange: (v: T) => void; label: string; hint?: string; placeholder?: string;
}) {
  const shown = show(value);
  const [text, setText] = useState(shown), [bad, setBad] = useState(false), before = useRef<string | null>(null); // what stood there when the user began to type
  // Before the screen is drawn, so a box never shows a size the job no longer has, not even for a moment.
  useLayoutEffect(() => { before.current = null; setText(shown); setBad(false); }, [shown]);
  const commit = () => {
    // Untouched: keep the exact stored value, not the rounded text. When the box has come to stand for something else, what was typed is not for that.
    if (text === shown || before.current !== shown) { before.current = null; setText(shown); setBad(false); return; }
    const v = read(text);
    if (v === undefined) { setBad(true); return; }
    setBad(false); before.current = null;
    onChange(v);
    setText(show(v));
  };
  return <input aria-label={label} aria-invalid={bad} title={bad ? hint : undefined} placeholder={placeholder} value={text}
    onChange={e => { before.current ??= shown; setText(e.target.value); }} onBlur={commit}
    onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { before.current = null; setText(shown); setBad(false); } }} />;
}

export const LengthInput = ({ value, units, onChange, label, min = -Infinity, max = 1e5 }: {
  value: number; units: Units; onChange: (mm: number) => void; label: string; min?: number; max?: number;
}) => <Typed value={value} label={label} onChange={onChange} show={v => formatLength(v, units)}
  read={t => { const v = parseLength(t, units); return v === null || v < min || v > max ? undefined : v; }} />;

/** A size somebody tells: shown and read in the caller's own way. */
export const SaidInput = ({ show, read, ...p }: { value: number; onChange: (mm: number) => void; label: string; show: (mm: number) => string; read: (text: string) => number | null }) => <Typed {...p} show={show} read={t => { const v = read(t); return v === null || v < 1 || v > 1e5 ? undefined : v; }} />;

export const NumberInput = ({ value, onChange, label, min = -360, max = 360, unit = '' }: {
  value: number; onChange: (n: number) => void; label: string; min?: number; max?: number; unit?: string;
}) => <Typed value={value} label={label} onChange={onChange} show={v => `${Math.round(v * 1000) / 1000}${unit}`} hint={`Enter a number from ${min} to ${max}.`}
  read={t => { const v = Number(t.replace(unit, '').trim() || NaN); return Number.isFinite(v) && v >= min && v <= max ? v : undefined; }} />;

export const TextInput = ({ value, onChange, label, optional = false, placeholder }: { value: string; onChange: (s: string) => void; label: string; optional?: boolean; placeholder?: string }) =>
  <Typed value={value} label={label} onChange={onChange} show={v => v} read={t => t.trim() || (optional ? '' : undefined)} hint="This cannot be empty." placeholder={placeholder} />;

/** Several lines of text, kept when leaving the box. */
export function Words({ value, onChange, label, rows = 3, placeholder }: { value: string; onChange: (v: string) => void; label: string; rows?: number; placeholder?: string }) {
  const [text, setText] = useState(value);
  useLayoutEffect(() => setText(value), [value]);
  return <textarea aria-label={label} rows={rows} placeholder={placeholder} value={text} onChange={e => setText(e.target.value)} onBlur={() => { if (text !== value) onChange(text); }} />;
}

/** A day, kept when leaving the box: while a year is typed the browser reports days in the year 2 and 20. */
export function DayInput({ value, onChange, label }: { value: string; onChange: (day: string) => void; label: string }) {
  const [day, setDay] = useState(value);
  useEffect(() => setDay(value), [value]);
  return <input type="date" aria-label={label} value={day} onChange={e => setDay(e.target.value)} onBlur={() => { if (/^\d{4}-\d\d-\d\d$/.test(day)) { if (day !== value) onChange(day); } else setDay(value); }} />;
}

/** Boxes that may be left empty, for things the user does not know yet. */
type Maybe = { value: number | null; onChange: (n: number | null) => void; label: string };
const maybe = (parse: (t: string) => number | null, min: number, max: number) => (t: string) => {
  if (!t.trim()) return null;
  const v = parse(t);
  return v === null || !(v >= min && v <= max) ? undefined : v;
};
export const CountInput = (p: Maybe) => <Typed {...p} placeholder="not entered" hint="Enter a whole number." show={v => v === null ? '' : String(v)} read={maybe(t => /^\d+$/.test(t.trim()) ? Number(t) : null, 1, 1e6)} />;
export const MaybeLengthInput = ({ units, placeholder = 'not measured', ...p }: Maybe & { units: Units; placeholder?: string }) => <Typed {...p} placeholder={placeholder} show={v => v === null ? '' : formatLength(v, units)} read={maybe(t => parseLength(t, units), 0, 1e7)} />;
export const DecimalInput = ({ min, max, ...p }: Maybe & { min: number; max: number }) => <Typed {...p} placeholder="not entered" hint={`Enter a number from ${min} to ${max}.`}
  show={v => v === null ? '' : String(v)} read={maybe(t => /^(\d+\.?\d*|\.\d+)$/.test(t.trim()) ? Number(t) : null, min, max)} />;
export const AreaInput = ({ units, ...p }: Maybe & { units: Units }) => <Typed {...p} placeholder="not entered" hint="Not understood. Try 10.76 sq ft or 1 m²."
  show={v => v === null ? '' : formatArea(v, units)} read={maybe(t => parseArea(t, units), 1, 1e10)} />;
export const VolumeInput = (p: Maybe) => <Typed {...p} placeholder="not entered" hint="Not understood. Try 6 litres, 0.22 cu ft or 1.5 gal."
  show={v => v === null ? '' : `${+v.toFixed(3)} litres`} read={maybe(parseVolume, 0.001, 1e5)} />;
export const MoneyInput = ({ currency, ...p }: Maybe & { currency: string }) => <Typed {...p} placeholder="not entered" hint="Enter an amount, such as 4.99."
  show={v => v === null ? '' : money(v, currency)} read={maybe(t => { const n = t.replace(currency, '').replace(/,(?=\d{3})/g, '').trim(); return /^(\d+\.?\d*|\.\d+)$/.test(n) ? Number(n) : null; }, 0, 1e7)} />;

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

/** Middle and size of a hole for a pipe. */
export function RoundFields({ round, units, onChange }: { round: Round; units: Units; onChange: (r: Ring) => void }) {
  const { at: [x, y], d, square } = round;
  return <>
    <Row label="Middle from left"><LengthInput label="Hole from left" units={units} value={x} onChange={v => onChange(holeRing({ ...round, at: [v, y] }))} /></Row>
    <Row label="Middle from bottom"><LengthInput label="Hole from bottom" units={units} value={y} onChange={v => onChange(holeRing({ ...round, at: [x, v] }))} /></Row>
    <Row label="Across"><LengthInput label="Hole across" units={units} min={3} value={d} onChange={v => onChange(holeRing({ ...round, d: v }))} /></Row>
    <label className="tick" title="For a valve whose square guard comes through the tile"><input type="checkbox" checked={!!square} onChange={e => onChange(holeRing({ at: [x, y], d, ...e.target.checked ? { square: true } : {} }))} /> Square hole</label>
  </>;
}

export function Choice<T extends string>({ value, options, onChange, label }: {
  value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string;
}) {
  return <select aria-label={label} value={value} onChange={e => onChange(e.target.value as T)}>
    {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
  </select>;
}
