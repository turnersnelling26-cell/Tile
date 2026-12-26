// How the colors of a picture came out on test tiles: what is proven, what still needs a test, the form to write a result down, and the switch that shows the job in the fired colors.
import { useMemo, useState } from 'react';
import { newId, type Job, type Print } from '../core/job.ts';
import { firedColors, firedWords, NEAR_SAYS, stateWords, testPlan, type ColorState } from '../core/fired.ts';
import { CONES } from '../core/kiln.ts';
import { METHOD_IDS, METHODS } from '../core/decorMethods.ts';
import type { MyKiln } from '../core/myKiln.ts';
import { cameOut, colorName, dayOfTest, firedAs, goodWords, hexOf, readTest, type TestTile } from '../core/testTiles.ts';
import { together } from '../core/prints.ts';
import { plural } from '../core/words.ts';
import { showFired } from '../view/fired.ts';
import { Choice, DayInput, DecimalInput, Row, TextInput, Words } from './fields.tsx';
import { useFired } from './FiredNote.tsx';
import { today } from './today.ts';

type Change = (patch: (now: MyKiln) => MyKiln) => void;
const CONE_LIST: [string, string][] = [['', 'Not known'], ...CONES.map(([c]): [string, string] => [c, `Cone ${c}`])], WAYS: [string, string][] = [['', 'Not noted'], ...METHOD_IDS.filter(id => METHODS[id].ownKiln).map((id): [string, string] => [id, METHODS[id].name])];
const STATE = { good: 'Good', bad: 'Not good', open: 'Not judged', other: 'Not tested so', none: 'Not tested' } as const;
/** A color to pick or type, which may stay empty. */
const ColorField = ({ label, name, value, onChange }: { label: string; name: string; value: string | null; onChange: (c: string | null) => void }) => <Row label={label}><span className="test-color">
  <input type="color" aria-label={`${name}: pick`} data-empty={value === null} value={value ?? '#ffffff'} onChange={e => onChange(e.target.value)} /><TextInput label={name} optional placeholder="not entered" value={value ?? ''} onChange={t => { const c = hexOf(t); if (!t || c) onChange(c); }} /></span></Row>;

/** One result, kept only when the user says so. */
function TestForm({ start, isNew, onKeep, onClose }: { start: TestTile; isNew: boolean; onKeep: (t: TestTile) => void; onClose: () => void }) {
  const [t, setT] = useState(start), [bad, setBad] = useState(''), set = (patch: Partial<TestTile>) => { setBad(''); setT(now => ({ ...now, ...patch })); };
  const keep = () => { if (!t.name.trim()) return setBad('Type the name of the color as it stands on the jar.'); try { onKeep(readTest(t)); } catch (e) { setBad((e as Error).message); } };
  return <section className="test-form" aria-label={isNew ? 'How a test came out' : `Test of ${start.name}`}>
    <Row label="Color on the jar"><TextInput label="Test: name of the color" optional value={t.name} onChange={name => set({ name })} /></Row>
    <Row label="Maker"><TextInput label="Test: maker" optional value={t.maker} onChange={maker => set({ maker })} /></Row>
    <Row label="Number"><TextInput label="Test: number" optional value={t.number} onChange={number => set({ number })} /></Row>
    <ColorField label="Meant to be" name="Test: color it was meant to be" value={t.meant} onChange={meant => set({ meant })} />
    <Row label="Made by"><Choice label="Test: how it was made" value={t.method ?? ''} options={WAYS} onChange={v => set({ method: v || null })} /></Row>
    <Row label="Cone"><Choice label="Test: cone" value={t.cone ?? ''} options={CONE_LIST} onChange={v => set({ cone: v || null })} /></Row>
    <Row label="Hold, minutes"><DecimalInput label="Test: hold in minutes" min={0} max={6000} value={t.hold} onChange={hold => set({ hold })} /></Row>
    <Row label="Clear glaze"><TextInput label="Test: clear glaze" optional placeholder="none, or its name" value={t.glaze} onChange={glaze => set({ glaze })} /></Row>
    <ColorField label="Came out" name="Test: color that came out" value={t.out} onChange={out => set({ out })} />
    <Row label="In words"><TextInput label="Test: in words" optional placeholder="greener, crawled at the edge" value={t.words} onChange={words => set({ words })} /></Row>
    <Row label="Use it?"><Choice label="Test: good or not" value={t.good === null ? '' : t.good ? 'yes' : 'no'} options={[['', 'Not judged yet'], ['yes', 'Good'], ['no', 'Not good']]} onChange={v => set({ good: v === '' ? null : v === 'yes' })} /></Row>
    <Row label="Fired on"><DayInput label="Test: day" value={t.date} onChange={date => set({ date })} /></Row>
    <Row label="Note"><Words label="Test: note" rows={2} placeholder="coats, place in the kiln, blank" value={t.note} onChange={note => set({ note })} /></Row>
    {bad && <p className="problem" role="alert">{bad}</p>}
    <span className="order"><button className="primary" onClick={keep}>Keep this test</button><button onClick={onClose}>Cancel</button></span>
    <p className="hint">Hold the fired tile beside the screen in daylight to pick the color that came out. A photo or a screen is never exact.</p>
  </section>;
}

export function TestTiles({ job, p, my, onChange }: { job: Job; p: Print; my: MyKiln; onChange: Change }) {
  const plan = useMemo(() => testPlan(job, p, my), [p, my.tests, job.prints, job.artworks, job.layers]), changed = useMemo(() => firedColors(job, p, my).size, [p, my.tests, job.prints, job.artworks, job.layers]), [form, setForm] = useState<{ t: TestTile; at: string; isNew: boolean } | null>(null), on = useFired(job) > 0, [all, setAll] = useState(false);
  const cones = [...new Set((together(job, p)[0].firings ?? []).flatMap(f => f.cone ?? []))];
  const fresh = (s?: ColorState): TestTile => ({ id: newId('test', my.tests.map(t => t.id)), name: s?.name ?? '', maker: '', number: '', meant: s?.hex ?? null, method: p.method, cone: cones.length === 1 ? cones[0] : null, hold: null, glaze: '', out: null, words: '', good: null, date: today(), note: '' });
  const open = (t: TestTile, at: string, isNew: boolean) => setForm({ t, at, isNew });
  const keep = (t: TestTile) => { onChange(k => ({ ...k, tests: form!.isNew ? [...k.tests, { ...t, id: newId('test', k.tests.map(x => x.id)) }] : k.tests.map(x => x.id === t.id ? t : x) })); setForm(null); };
  const filled = form && <TestForm key={`${form.at}/${form.t.id}`} start={form.t} isNew={form.isNew} onKeep={keep} onClose={() => setForm(null)} />, few = all ? plan.states : plan.states.slice(0, 6);
  return <div className="tests">
    <h4>Test tiles: how the colors came out</h4>
    <p>{plan.line}</p>
    {plan.warnings.map(w => <p key={w} className="problem">{w}</p>)}
    {plan.states.length > 0 && <label className="tick"><input type="checkbox" checked={on} disabled={!on && !changed} onChange={() => showFired(on ? null : { job: job.id, my })} />Show it as it came out of my kiln</label>}
    {on ? <p className="caution"><b>Shown as fired, not as drawn.</b> {firedWords(job, my)} The artwork, the files and the papers keep the drawn colors.</p> : plan.states.length > 0 && !changed && <p className="hint">Possible once a color has a good test at this cone with the color that came out.</p>}
    {plan.states.length > 0 && <ul className="test-list">{few.map(s => { const out = s.state !== 'other' ? s.test?.out : null; return <li key={s.hex}>
      <div><i style={{ background: s.hex }} title={`Drawn ${s.hex}`} />{out && <><span aria-hidden="true">→</span><i style={{ background: out }} title={`Came out ${out}`} /></>}<span className="what"><b data-state={s.state}>{STATE[s.state]}</b><small>{s.name ?? s.hex}</small></span><button aria-label={`Write down a test of ${s.name ?? s.hex}`} onClick={() => open(fresh(s), s.hex, true)}>{s.test ? 'New test' : 'Test'}</button></div>
      {s.test && <p>{stateWords(job, p, s)}</p>}{form?.at === s.hex && filled}</li>; })}</ul>}
    {plan.states.length > 6 && <button onClick={() => setAll(!all)}>{all ? 'Fewer colors' : `All ${plan.states.length} colors`}</button>}
    <details><summary>All my test tiles: {my.tests.length}</summary>
      {my.tests.length > 0 && <ul className="test-list">{my.tests.toReversed().map(t => <li key={t.id}><div><i style={{ background: t.meant ?? 'transparent' }} title={t.meant ? `Meant to be ${t.meant}` : 'Not said what it was meant to be'} />{t.out && <><span aria-hidden="true">→</span><i style={{ background: t.out }} title={`Came out ${t.out}`} /></>}<span className="what"><b data-state={t.good === null ? 'open' : t.good ? 'good' : 'bad'}>{colorName(t)}</b></span>
        <button aria-label={`Change the test of ${t.name}, ${dayOfTest(t)}`} onClick={() => open(t, t.id, false)}>Change</button><button aria-label={`Forget the test of ${t.name}, ${dayOfTest(t)}`} title="Forget this test, for all jobs" onClick={() => confirm(`Forget the test of ${colorName(t)} of ${dayOfTest(t)}? It is gone for all jobs.`) && onChange(k => ({ ...k, tests: k.tests.filter(x => x.id !== t.id) }))}>×</button></div>
        <p>{dayOfTest(t)}, {t.method ? METHODS[t.method as keyof typeof METHODS].name.toLowerCase() : 'way not noted'}, {firedAs(t)}: {cameOut(t)}, {goodWords(t)}.{t.note && ` ${t.note}`}</p>{form?.at === t.id && filled}</li>)}</ul>}
      {form?.at === 'new' ? filled : <button onClick={() => open(fresh(), 'new', true)}>Write down another test</button>}
      <p className="hint">{plural(my.tests.length, 'test')} kept with your kiln, for all your jobs. {NEAR_SAYS}</p></details>
  </div>;
}
