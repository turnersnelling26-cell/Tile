import { lazy, Suspense, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { bounds, type Point, type Ring } from '../core/geometry.ts';
import type { Job, Surface } from '../core/job.ts';
import { formatLength, parseLength, type Units } from '../core/units.ts';
import { buildWalk, doubt, neededOf, PARTS, planWalk, refuse, sketchOf, WALKS, type Sketch, type Step, type Walk, type WalkKind } from '../install/walk.ts';
import { plural } from '../core/words.ts';
import { Icon } from './icons.tsx';
import { SpaceArt } from './SpaceArt.tsx';

const Preview = lazy(() => import('./Preview.tsx'));
/** What a number without a unit means: lasers often send only the number. */
const BARE = [['in', 'inches'], ['ft', 'feet'], ['m', 'metres'], ['mm', 'mm']] as const;
type Bare = typeof BARE[number][0];
const BARE_KEY = 'tile-laser-unit', heldKey = (job: Job) => `tile-walk-${job.id}`;
/** Measurements of a visit are kept in this browser until they are used, so a tablet that goes to sleep loses none. */
const held = (job: Job): Walk | null => { try { const w = JSON.parse(localStorage.getItem(heldKey(job)) ?? 'null') as Walk | null; return w && WALKS.some(([k]) => k === w.kind) && w.answers && typeof w.name === 'string' ? w : null; } catch { return null; } };
const nameOf = (kind: WalkKind) => WALKS.find(([k]) => k === kind)![1];

/** Measuring a space on site: one size at a time in a field that can be read from across the room, with the place to measure on a picture. */
export function WalkView({ job, kind, onBuild, onCancel }: { job: Job; kind: WalkKind | null; onBuild: (made: Surface[]) => void; onCancel: () => void }) {
  const { units } = job, [walk, setWalk] = useState<Walk | null>(() => held(job) ?? (kind && { kind, name: nameOf(kind), answers: {} }));
  const [at, setAt] = useState<string | null>(null); // a step gone back to
  useEffect(() => { try { if (walk && Object.keys(walk.answers).length) localStorage.setItem(heldKey(job), JSON.stringify(walk)); } catch { /* storage is full or off */ } }, [walk]);
  useEffect(() => { document.querySelector('.walk [aria-current]')?.scrollIntoView({ block: 'nearest' }); });
  const drop = () => { try { localStorage.removeItem(heldKey(job)); } catch { /* nothing kept */ } };
  const begin = (k: WalkKind) => { drop(); setAt(null); setWalk({ kind: k, name: nameOf(k), answers: {} }); };
  const plan = useMemo(() => walk && planWalk(walk, units), [walk, units]), built = useMemo(() => walk && buildWalk(walk, job), [walk, job]);
  if (!walk || !plan || !built) return <main className="walk pick"><h1>What are you measuring?</h1><div className="spaces">{WALKS.map(([k, words]) => <button key={k} className="card" onClick={() => begin(k)}><SpaceArt kind={k} /><b>{words}</b></button>)}</div><button onClick={onCancel}>Cancel</button></main>;

  const { steps } = plan, next = steps.find(s => walk.answers[s.key] === undefined) ?? null, step = steps.find(s => s.key === at) ?? next, i = step ? steps.indexOf(step) : steps.length, sketch = sketchOf(walk, job, built, step), needed = neededOf(walk, units);
  const answer = (s: Step, value: number | string | null) => {
    setWalk({ ...walk, answers: { ...walk.answers, [s.key]: value } });
    setAt(null); // on to whatever is still open, also after a correction
  };
  const shown = (s: Step) => { const v = walk.answers[s.key]; return v === undefined ? '' : s.type === 'choice' ? s.options.find(([o]) => o === v)?.[1] ?? '' : typeof v === 'number' ? formatLength(v, units) : s.usual === null ? 'not measured' : `${formatLength(s.usual, units)}, taken`; };
  const parts = steps.reduce<{ part: Step['part']; steps: Step[] }[]>((all, s) => { const last = all.at(-1); if (last?.part === s.part) last.steps.push(s); else all.push({ part: s.part, steps: [s] }); return all; }, []);

  return <main className="walk" aria-label="Measure step by step">
    <aside aria-label="Sizes so far">
      <h2>{nameOf(walk.kind)}</h2>
      <p className="hint">Sizes are to the bare board or wall, before tile. {Object.keys(walk.answers).length > 0 && 'Tap a line to change it.'}</p>
      {parts.map((p, n) => <section key={n}><h3>{PARTS[p.part]}</h3><ol>{p.steps.map(s => <li key={s.key}><button className="bare" aria-current={s === step ? 'step' : undefined} disabled={walk.answers[s.key] === undefined && s !== next} onClick={() => setAt(s === next ? null : s.key)}><span>{s.ask}</span><b className={walk.answers[s.key] === null ? 'taken' : ''}>{shown(s)}</b></button></li>)}</ol></section>)}
      <div className="actions"><button onClick={onCancel}>Leave, keep the sizes</button><button className="remove" onClick={() => { if (confirm('Throw away these sizes and start again?')) { drop(); setAt(null); setWalk(null); } }}>Start again</button></div>
    </aside>
    {step ? <section className="measure">
      {step.part === 'plan' ? <div className="whole"><SpaceArt kind={walk.kind} /></div> : <Face sketch={sketch} units={units} label={step.type === 'length' && step.along ? step.ask : ''} />}
      <Ask key={step.key} step={step} units={units} value={walk.answers[step.key]} words={shown(step)} of={`${PARTS[step.part]}, ${i + 1} of ${steps.length}`} found={next && steps.some(s => typeof walk.answers[s.key] === 'number' && s.like) ? built.found.filter(f => !f.startsWith('Without')) : []} onAnswer={v => answer(step, v)} onBack={i > 0 ? () => setAt(steps[i - 1].key) : null} />
      {built.problems.length > 0 && <p className="problem" role="alert">{built.problems[0]}</p>}
    </section> : <section className="measure done">
      <Suspense fallback={<p className="empty">Loading the 3D view</p>}><Preview job={{ ...job, surfaces: built.surfaces, layers: [], things: [] }} /></Suspense>
      <div className="says"><h1>That is everything</h1>
        <ul>{built.found.map(f => <li key={f}><Icon name="site" />{f}</li>)}</ul>
        {built.problems.map(p => <p key={p} className="problem" role="alert">{p}</p>)}{built.notes.map(n => <p key={n} className="caution">{n}</p>)}
        {needed.length > 0 && <p className="problem" role="alert">Still needed: {needed.map(s => s.ask.toLowerCase()).join(', ')}.</p>}
        <div className="actions"><button onClick={() => setAt(steps.at(-1)!.key)}>Back</button><button className="main" disabled={!built.surfaces.length || needed.length > 0} onClick={() => { drop(); onBuild(built.surfaces); }}>Draw it, {plural(built.surfaces.length, 'surface')}</button></div></div>
    </section>}
  </main>;
}

/** One question. A length is typed, tapped or sent by a laser; Enter or Tab takes it and goes on. */
function Ask({ step, units, value, words, of, found, onAnswer, onBack }: { step: Step; units: Units; value: number | string | null | undefined; words: string; of: string; /** What the sizes so far say. */ found: string[]; onAnswer: (v: number | string | null) => void; onBack: (() => void) | null }) {
  const [text, setText] = useState(typeof value === 'number' ? formatLength(value, units) : ''), [says, setSays] = useState<{ words: string; bad: boolean; sure?: string } | null>(null), box = useRef<HTMLInputElement>(null);
  const [bare, setBare] = useState<Bare>(() => { const b = localStorage.getItem(BARE_KEY) as Bare | null; return BARE.some(([k]) => k === b) ? b! : units; });
  useEffect(() => { box.current?.focus(); box.current?.select(); }, []);
  const take = () => {
    const t = text.trim(), plain = /^\d*\.?\d+$/.test(t), size = plain ? parseLength(`${t} ${bare}`, units) : parseLength(t, units);
    if (!t || size === null) { setSays({ bad: true, words: t ? 'That cannot be read as a size. Try 5\' 3 1/2", 63.5 or 1613 mm.' : step.skip ? 'Type the size, or use the button to pass it over.' : 'This size is needed.' }); box.current?.select(); return; }
    const no = refuse(step, size), odd = doubt(step, size, units);
    if (no) { setSays({ bad: true, words: no }); box.current?.select(); return; }
    if (odd && says?.sure !== t) { setSays({ bad: false, words: `${odd} Measure again, or press Enter once more to keep it.`, sure: t }); box.current?.select(); return; }
    onAnswer(size);
  };
  const key = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === 'Tab' && !e.shiftKey && text.trim() && document.activeElement === box.current) { e.preventDefault(); take(); } };
  /** Tapped keys go where the cursor is, in place of what is selected. */
  const tap = (k: string) => { const b = box.current!, [from, to] = [b.selectionStart ?? text.length, b.selectionEnd ?? text.length], frac = k.includes('/'), before = text.slice(0, from), put = frac && /\d$/.test(before) ? ` ${k}` : k;
    const [head, tail] = k === 'del' ? [from === to ? before.slice(0, -1) : before, ''] : [before, put], now = head + tail + text.slice(to); setText(now); setSays(null); b.focus(); requestAnimationFrame(() => b.setSelectionRange(head.length + tail.length, head.length + tail.length)); };
  const read = parseLength(/^\d*\.?\d+$/.test(text.trim()) ? `${text.trim()} ${bare}` : text, units), same = text.trim() === (read === null ? '' : formatLength(read, units));
  return <div className="ask">
    <div className="words"><small>{of}</small><h1 id="walk-ask">{step.ask}</h1><p>{step.how}</p>{found.length > 0 && <ul>{found.map(f => <li key={f}>{f}</li>)}</ul>}</div>
    {step.type === 'choice' ? <div className="options" role="group" aria-labelledby="walk-ask">{step.options.map(([v, w]) => <button key={v} autoFocus={v === (value ?? step.usual)} aria-pressed={value === v} onClick={() => onAnswer(v)}>{w}</button>)}</div> : <div className="entry">
      <div className="box"><input ref={box} aria-labelledby="walk-ask" inputMode="none" autoComplete="off" value={text} placeholder={value === null ? words : units === 'in' ? '0 in' : '0 mm'} aria-invalid={says?.bad ?? false} onChange={e => { setText(e.target.value); setSays(null); }} onKeyDown={key} />
        <button className="main" onClick={take}>Next</button></div>
      <p className={says ? says.bad ? 'problem' : 'caution' : 'hint'} role={says ? 'alert' : undefined}>{says?.words ?? (text.trim() && read !== null && !same ? `Read as ${formatLength(read, units)}` : units === 'in' ? 'Type 63 1/2 or 5\' 3 1/2", or send it from a laser.' : 'Type it in mm, or send it from a laser.')}</p>
      <div className="keys" aria-label="Keypad">{(units === 'in' ? ['7', '8', '9', '1/8', '1/4', '4', '5', '6', '3/8', '1/2', '1', '2', '3', '5/8', '3/4', '0', "'", '.', '7/8', '1/16'] : ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', ' cm']).map(k => <button key={k} className={k.includes('/') ? 'part' : ''} aria-label={k === "'" ? 'feet' : k.trim()} onMouseDown={e => e.preventDefault()} onClick={() => tap(k === "'" ? "' " : k)}>{k === "'" ? 'ft' : k.trim()}</button>)}
        <button aria-label="Delete" className="wide" onMouseDown={e => e.preventDefault()} onClick={() => tap('del')}>Delete</button></div>
    </div>}
    <div className="actions">{onBack && <button onClick={onBack}>Back</button>}{step.type === 'length' && step.skip && <button onClick={() => onAnswer(null)}>{step.skip}</button>}
      {step.type === 'length' && <label className="bare-unit">A number alone is in <select aria-label="A number alone is in" value={bare} onChange={e => { setBare(e.target.value as Bare); try { localStorage.setItem(BARE_KEY, e.target.value); } catch { /* only for now */ } box.current?.focus(); }}>{BARE.map(([v, w]) => <option key={v} value={v}>{w}</option>)}</select></label>}</div>
  </div>;
}

const path = (r: Ring) => r.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${-y}`).join('') + 'Z';
/** The face from in front, with the tape along what is asked. */
function Face({ sketch: { ring, inside, tape, under, known }, units, label }: { sketch: Sketch; units: Units; label: string }) {
  const b = bounds(under ? [ring, under] : [ring]), w = b.x1 - b.x0, h = b.y1 - b.y0, u = Math.max(w / 100, h / 50), pad = 8 * u;
  const end = ([x, y]: Point, [p, q]: Point) => { const l = Math.hypot(p - x, q - y) || 1, nx = -(q - y) / l * 1.8 * u, ny = (p - x) / l * 1.8 * u; return `M${x - nx} ${-(y - ny)}L${x + nx} ${-(y + ny)}`; };
  return <svg className="face" viewBox={`${b.x0 - pad} ${-b.y1 - pad} ${w + 2 * pad} ${h + 2 * pad}`} role="img" aria-label={label ? `Where to measure: ${label}` : 'The space so far'}>
    {under && <path className="under" d={path(under)} />}<path className="wall" d={path(ring)} />{inside.map((x, i) => <path key={i} className={x.now ? 'thing now' : 'thing'} data-type={x.type} d={path(x.ring)} />)}
    {tape && <g className="tape"><path d={`M${tape[0][0]} ${-tape[0][1]}L${tape[1][0]} ${-tape[1][1]}`} /><path d={end(tape[0], tape[1]) + end(tape[1], tape[0])} /></g>}
    {known.map(k => { const x = (k.from[0] + k.to[0]) / 2, y = -(k.from[1] + k.to[1]) / 2, sideways = k.side === 'left' || k.side === 'right', off = (k.side === 'top' || k.side === 'left' ? -1.6 : 1.6) * u;
      return <text key={k.side} x={sideways ? x + off : x} y={sideways ? y : k.side === 'top' ? y + off : y + 4 * u} fontSize={3 * u} textAnchor={k.side === 'left' ? 'end' : k.side === 'right' ? 'start' : 'middle'} dominantBaseline={sideways ? 'middle' : 'auto'}>{formatLength(k.size, units, false)}</text>; })}
    <title>{`${formatLength(Math.round(w), units)} x ${formatLength(Math.round(h), units)}`}</title>
  </svg>;
}
