// Tile the user decorates and fires alone: the firings of one picture, the loads their kiln needs for it, and the page My kiln, which is kept for all jobs.
import { WEB } from './home.ts';
import { useEffect, useMemo, useState } from 'react';
import type { Job, Print } from '../core/job.ts';
import { heatUnknown, unknownHeatWords } from '../core/blankHeat.ts';
import { CONES, KILN_CARE, loadLine } from '../core/kiln.ts';
import { estimateFirings, firingInEstimate, firingPlan, jobFirings, kilnLine, newMyKiln, readMyKiln, writeMyKiln, type MyKiln } from '../core/myKiln.ts';
import { clayWords, ownClay } from '../core/ownClay.ts';
import type { Units } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { kilnHtml } from '../install/kilnPage.ts';
import { Choice, CountInput, DecimalInput, MaybeLengthInput, MoneyInput, Row, TextInput } from './fields.tsx';
import { PaperActions } from './PdfButtons.tsx';
import { shared } from './shared.ts';
import { TestTiles } from './TestTiles.tsx';
import { todayWords } from './today.ts';

const kept = shared<MyKiln>('kiln', 'tile-kiln', newMyKiln, readMyKiln, writeMyKiln, here => here);
export function useKiln(): { my: MyKiln | null; problem: string; change: (patch: (now: MyKiln) => MyKiln) => void } {
  const [my, setMy] = useState<MyKiln | null>(null), [problem, setProblem] = useState(''), fail = (e: unknown) => setProblem((e as Error).message);
  useEffect(() => { let on = true; const read = () => void kept.read().then(k => { if (on) { setMy(k); setProblem(''); } }, e => { if (on) fail(e); }); read(); const stop = kept.hear(read); return () => { on = false; stop(); }; }, []);
  return { my, problem, change: patch => { setMy(k => k && patch(k)); void kept.change(patch).then(setMy, fail); } };
}
const CONE_LIST: [string, string][] = [['', 'Not known yet'], ...CONES.map(([c, at]): [string, string] => [c, `Cone ${c}, about ${Math.round(at * 1.8 + 32)} °F`])];

/** Every line blank until the user fills it in. */
export function KilnForm({ my, units, currency, onChange }: { my: MyKiln; units: Units; currency: string; onChange: (patch: (now: MyKiln) => MyKiln) => void }) {
  const k = my.kiln, round = k.shape === 'round', set = (patch: Partial<MyKiln['kiln']>) => onChange(m => ({ ...m, kiln: { ...m.kiln, ...patch } })), shelf = (patch: Partial<MyKiln['kiln']['shelf']>) => onChange(m => ({ ...m, kiln: { ...m.kiln, shelf: { ...m.kiln.shelf, ...patch } } })), setter = (patch: Partial<MyKiln['setter']>) => onChange(m => ({ ...m, setter: { ...m.setter, ...patch } })), own = (patch: Partial<MyKiln>) => onChange(m => ({ ...m, ...patch }));
  const length = (label: string, value: number | null, onValue: (v: number | null) => void) => <Row label={label}><MaybeLengthInput label={`Kiln: ${label.toLowerCase()}`} units={units} placeholder="not entered" value={value} onChange={onValue} /></Row>;
  return <div className="kiln">
    <Row label="Name"><TextInput label="Kiln: name" value={k.name} onChange={name => set({ name })} /></Row>
    <Row label="Seen from above"><Choice label="Kiln: shape" value={k.shape ?? ''} options={[['', 'Not entered'], ['round', 'Round, or many-sided'], ['rect', 'With corners']]} onChange={v => set({ shape: v || null })} /></Row>
    {k.shape && <>
      <h4>Inside</h4>{round ? length('Diameter', k.diameter, diameter => set({ diameter })) : <>{length('Width', k.width, width => set({ width }))}{length('Depth', k.depth, depth => set({ depth }))}</>}{length('Height', k.height, height => set({ height }))}
      <h4>Shelves</h4>{round ? length('Shelf diameter', k.shelf.diameter, diameter => shelf({ diameter })) : <>{length('Shelf width', k.shelf.width, width => shelf({ width }))}{length('Shelf depth', k.shelf.depth, depth => shelf({ depth }))}</>}{length('Shelf thickness', k.shelf.thick, thick => shelf({ thick }))}{length('Shortest posts', k.post, post => set({ post }))}
      <Row label="How many shelves"><CountInput label="Kiln: how many shelves" value={k.shelves} onChange={shelves => set({ shelves })} /></Row></>}
    <Row label="Highest cone"><Choice label="Kiln: highest cone" value={k.cone ?? ''} options={CONE_LIST} onChange={v => set({ cone: v || null })} /></Row>
    <Row label="Controlled by"><Choice label="Kiln: controlled by" value={k.control ?? ''} options={[['', 'Not entered'], ['controller', 'A controller'], ['sitter', 'A kiln sitter'], ['manual', 'Hand']]} onChange={v => set({ control: v || null })} /></Row>
    <Row label="Volts"><CountInput label="Kiln: volts" value={k.volts} onChange={volts => set({ volts })} /></Row>
    <h4>How you load and fire</h4>
    <Row label="Tiles lie"><Choice label="Kiln: how tiles lie" value={my.way} options={[['flat', 'Flat on the shelf'], ['setters', 'In tile setters']]} onChange={way => own({ way })} /></Row>
    {my.way === 'setters' && <><Row label="Tiles in a setter"><CountInput label="Kiln: tiles in a setter" value={my.setter.tiles} onChange={tiles => setter({ tiles })} /></Row>{length('Setter height, full', my.setter.height, height => setter({ height }))}{length('Setter width', my.setter.width, width => setter({ width }))}{length('Setter depth', my.setter.depth, depth => setter({ depth }))}</>}
    {length('Between two tiles', my.gap, gap => own({ gap }))}
    <Row label="Spares, %"><DecimalInput label="Kiln: spares in percent" min={0} max={300} value={my.spare} onChange={spare => own({ spare })} /></Row>
    <Row label="Hours to heat"><DecimalInput label="Kiln: hours to heat" min={0} max={200} value={my.heat} onChange={heat => own({ heat })} /></Row>
    <Row label="Hours to cool"><DecimalInput label="Kiln: hours to cool" min={0} max={200} value={my.cool} onChange={cool => own({ cool })} /></Row>
    <Row label="Cost of a firing"><MoneyInput label="Kiln: cost of a firing" currency={currency} value={my.cost} onChange={cost => own({ cost })} /></Row>
    <p className="hint">{WEB ? 'Kept for all jobs of the company.' : 'Kept for all your jobs, on this PC.'} Nothing is assumed: what is blank is named in the plan.</p>
  </div>;
}

export function KilnPart({ job, p, onFirings, onEstimate }: { job: Job; p: Print; onFirings: (firings: NonNullable<Print['firings']>) => void; onEstimate: (offer: Job['offer']) => void }) {
  const { my, problem, change } = useKiln(), firings = p.firings ?? [], plan = useMemo(() => my && firingPlan(job, p, my), [my, p, job.layers, job.surfaces, job.materials, job.artworks]);
  if (!my || !plan) return problem ? <p className="problem" role="alert">Your kiln could not be read. {problem}</p> : null;
  const whole = jobFirings(job, my), told = firingInEstimate(job);
  const put = (i: number, patch: Partial<typeof firings[number]>) => onFirings(firings.map((f, k) => k === i ? { ...f, ...patch } : f));
  return <section className="firing" aria-label="In your kiln">
    <h4>In your kiln</h4>
    {firings.map((f, i) => <span key={i} className="order"><TextInput label={`Firing ${i + 1}`} value={f.what} onChange={what => what.trim() && put(i, { what })} /><Choice label={`Cone of firing ${i + 1}`} value={f.cone ?? ''} options={CONE_LIST} onChange={v => put(i, { cone: v || null })} /><button aria-label={`Leave out ${f.what}`} onClick={() => onFirings(firings.filter((_, k) => k !== i))}>×</button></span>)}
    <button onClick={() => onFirings([...firings, { what: firings.length ? `Firing ${firings.length + 1}` : 'Glaze firing', cone: null }])}>Add a firing</button>
    {plan.load.loads !== null && <p><b>{loadLine(plan.load)}</b>{plan.firings.length > 0 && ` Hottest first: ${plan.firings.map(f => `${f.what}${f.cone ? `, cone ${f.cone}` : ''}`).join('; then ')}.`}{plan.days !== null && ` Busy for about ${plural(Math.ceil(plan.days), 'day')}.`}{plan.cost !== null && ` ${job.currency}${plan.cost.toFixed(2)} for firing.`}</p>}
    {whole && (told === whole.cost ? <p className="hint">The estimate has {job.currency}{told.toFixed(2)} for firing.</p> : <button onClick={() => onEstimate(estimateFirings(job, my).offer)}>{told === null ? 'Put the firing into the estimate' : `The estimate has ${job.currency}${told.toFixed(2)}: change it to ${job.currency}${whole.cost.toFixed(2)}`}</button>)}
    {plan.missing.length > 0 && <p className="hint">Still needed: {plan.missing.join('; ')}.</p>}
    {[...plan.load.problems, ...plan.warnings].map(t => <p key={t} className="problem">{t}</p>)}
    {firings.length > 0 && heatUnknown(job, p).length > 0 && <p className="hint">{unknownHeatWords(heatUnknown(job, p))}</p>}
    {ownClay(job, p).length > 0 && <details open><summary>From your own clay</summary><ul>{clayWords(job, p).map(t => <li key={t}>{t}</li>)}</ul></details>}
    <TestTiles job={job} p={p} my={my} onChange={change} />
    <details><summary>My kiln</summary><p className="hint">{kilnLine(my, job.units)}</p><KilnForm my={my} units={job.units} currency={job.currency} onChange={change} /></details>
    <details><summary>What to mind at the kiln</summary><ul>{KILN_CARE.map((c, i) => <li key={i}>{c.says} <a href={c.source} target="_blank" rel="noreferrer">Source</a></li>)}</ul></details>
    <span className="order"><PaperActions job={job} html={() => kilnHtml(job, my, todayWords()) ?? ''} what="paper for the kiln" file="kiln" /></span>
    {problem && <p className="problem" role="alert">{problem}</p>}
  </section>;
}
