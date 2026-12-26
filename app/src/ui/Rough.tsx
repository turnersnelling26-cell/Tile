// A rough price while the client is still on the phone: spaces by their pictures, a few sizes, and a range that moves with every number. What it rests on can be changed in place and is kept.
import { useEffect, useMemo, useState } from 'react';
import { readJob, writeJob, type Labor } from '../core/job.ts';
import { noUsual, PER_WORDS, type Usual } from '../core/price.ts';
import { jobFrom, newRough, noCosts, pastOf, rangeWords, readSize, ROUGH_KINDS, ROUGH_SIZES, roughMessage, roughOf, told, withRate, type Past, type Rough as Priced, type RoughCosts, type RoughKind, type RoughSpace } from '../core/rough.ts';
import type { Units } from '../core/units.ts';
import { money, plural } from '../core/words.ts';
import { DecimalInput, MoneyInput, NumberInput, Row, SaidInput, TextInput } from './fields.tsx';
import { atHome, keepNew, listJobs, readKept } from './home.ts';
import { Icon } from './icons.tsx';
import { SpaceArt } from './SpaceArt.tsx';
import { today } from './today.ts';
import { usual } from './usual.ts';
import './rough.css';

const KINDS = Object.entries(ROUGH_KINDS) as [RoughKind, string][], ART = { shower: 'shower', tub: 'tub', floor: 'room', backsplash: 'backsplash', fireplace: 'fireplace', steps: 'steps', patio: 'patio' } as const;
/** Agreed prices of the own jobs, worked out once for each state of a job. */
const known = new Map<string, { at: string; past: Past | null }>();
async function readPast(on: () => boolean): Promise<Past[]> {
  if (!await atHome()) return [];
  const all: Past[] = [];
  for (const j of await listJobs()) {
    if (!on()) break; let had = known.get(j.id);
    if (had?.at !== j.at) { try { const { text } = await readKept(j.id); had = { at: j.at, past: /"approvals":\s*\[\s*\{/.test(text) ? pastOf(readJob(text), j.id) : null }; } catch { had = { at: j.at, past: null }; } known.set(j.id, had); }
    if (had.past) all.push(had.past);
  }
  return all;
}
const whole = (n: number, currency: string) => `${currency}${Math.round(n).toLocaleString('en-US')}`;

function Space({ s, units, costs, currency, n, many, onChange, onRemove }: { s: RoughSpace; units: Units; costs: RoughCosts; currency: string; n: number; many: boolean; onChange: (s: RoughSpace) => void; onRemove: () => void }) {
  const [picking, setPicking] = useState(true), [width, depth, height] = ROUGH_SIZES[s.kind], put = (patch: Partial<RoughSpace>) => onChange({ ...s, ...patch }), of = (label: string) => many ? `${label}, space ${n}` : label;
  const size = (label: string, key: 'width' | 'depth' | 'height') => <Row label={label}><SaidInput label={of(label)} value={s[key]} show={mm => told(mm, units)} read={t => readSize(t, units, s, key)} onChange={v => put({ [key]: v })} /></Row>, wet = s.kind === 'shower' || s.kind === 'tub';
  return <fieldset className="rough-space"><legend>{ROUGH_KINDS[s.kind]}</legend>
    {picking ? <div className="kinds" role="group" aria-label={of('Kind of space')}>{KINDS.map(([k, words]) => <button key={k} aria-pressed={k === s.kind} onClick={() => { if (k !== s.kind) onChange({ ...newRough(k, units), out: s.out }); setPicking(false); }}><SpaceArt kind={ART[k]} /><small>{words}</small></button>)}</div>
      : <button className="picked" aria-label={`Change the kind of ${many ? `space ${n}` : 'space'}`} onClick={() => setPicking(true)}><SpaceArt kind={ART[s.kind]} /><span>Change</span></button>}
    <div><div className="sizes">{size(width, 'width')}{depth && size(depth, 'depth')}{height && size(height, 'height')}
      {s.kind === 'steps' && <Row label="Steps"><NumberInput label="Steps" min={1} max={40} value={s.count} onChange={v => put({ count: Math.min(40, Math.max(1, Math.round(v))) })} /></Row>}
      {wet && <div className="row"><span>Niches</span><div className="count" role="group" aria-label={of('Niches')}>{[0, 1, 2, 3].map(c => <button key={c} aria-pressed={c === s.niches} onClick={() => put({ niches: c })}>{c}</button>)}</div></div>}</div>
    <div className="ticks">{s.kind === 'shower' && <label className="tick"><input type="checkbox" checked={s.bench} onChange={e => put({ bench: e.target.checked })} /> Bench</label>}
      <label className="tick"><input type="checkbox" checked={s.out} onChange={e => put({ out: e.target.checked })} /> Tear-out needed</label>{many && <label className="tick"><input type="checkbox" checked={!!s.tile} onChange={e => put({ tile: e.target.checked ? costs.tile ?? [0, 0] : null })} /> Tile at another price</label>}{many && <button className="bare" onClick={onRemove}>Remove this space</button>}</div>
    {s.tile && <div className="sizes"><Row label={`Cheapest, a ${PER_WORDS[costs.per]}`}><MoneyInput label={of('Cheapest tile')} currency={currency} value={s.tile[0] || null} onChange={v => put({ tile: [v ?? 0, Math.max(v ?? 0, s.tile![1])] })} /></Row><Row label={`Dearest, a ${PER_WORDS[costs.per]}`}><MoneyInput label={of('Dearest tile')} currency={currency} value={s.tile[1] || null} onChange={v => put({ tile: [Math.min(v ?? 0, s.tile![0] || (v ?? 0)), v ?? 0] })} /></Row></div>}</div>
  </fieldset>;
}

export function Rough({ units, onClose, onOpen }: { units: Units; onClose: () => void; onOpen: (id: string) => void }) {
  const [spaces, setSpaces] = useState<RoughSpace[]>(() => [newRough('shower', units)]), [extra, setExtra] = useState<number | null>(null), [rates, setRates] = useState<Usual | null>(null), [past, setPast] = useState<Past[] | null>(null), [name, setName] = useState(''), [said, setSaid] = useState(''), [wrote, setWrote] = useState<string | null>(null);
  useEffect(() => { let on = true; const look = () => void usual.read().then(u => { if (on) setRates(u); }, e => { if (on) { setRates(noUsual()); setSaid(`Your usual rates could not be read. ${(e as Error).message}`); } }); look(); void readPast(() => on).then(p => { if (on) setPast(p); }, () => { if (on) setPast([]); }); const stop = usual.hear(look); return () => { on = false; stop(); }; }, []);
  const costs: RoughCosts = rates?.rough ?? noCosts(units), per = PER_WORDS[costs.per], currency = past?.[0]?.currency ?? '$';
  const { r, problem } = useMemo((): { r: Priced | null; problem: string } => { if (!rates) return { r: null, problem: '' }; try { return { r: roughOf(spaces, units, rates, costs, extra, past ?? [], currency), problem: '' }; } catch (e) { return { r: null, problem: (e as Error).message }; } }, [spaces, units, rates, extra, past]);
  // Shown at once, and kept in the same moment for the next call.
  const keep = (how: (was: Usual) => Usual) => { setRates(was => was && how(was)); void usual.change(how).then(setRates, e => setSaid(`Not kept. ${(e as Error).message}`)); }, cost = (patch: Partial<RoughCosts>) => keep(was => ({ ...was, rough: { ...was.rough ?? noCosts(units), ...patch } }));
  const tile = costs.tile, wet = spaces.some(s => s.kind === 'shower' || s.kind === 'tub'), dry = spaces.some(s => s.kind !== 'shower' && s.kind !== 'tub'), message = r && rates && roughMessage(r, spaces, units, costs, rates, extra, currency), text = wrote ?? message;
  useEffect(() => setWrote(null), [message]);
  const copy = async () => { try { await navigator.clipboard.writeText(text!); setSaid('Copied. Paste it into a message or an email.'); } catch { setSaid('It could not be copied. Select the words and copy them.'); } };
  const begin = async () => { if (!r) return; try { onOpen((await keepNew(writeJob(jobFrom(r, spaces, units, `${name.trim() ? `${name.trim()}, ${ROUGH_KINDS[r.kind].toLowerCase()}` : ROUGH_KINDS[r.kind]}`, name.trim(), today(), currency)))).id); } catch (e) { setSaid(`The job could not be started. ${(e as Error).message}`); } };
  const mine = r?.past, money0 = (label: string, value: number | null, set: (v: number | null) => void) => <Row key={label} label={label}><MoneyInput label={label} currency={currency} value={value} onChange={set} /></Row>;
  const box = { low: () => money0(`Tile, cheapest, a ${per}`, tile?.[0] ?? null, v => cost({ tile: v === null ? null : [v, Math.max(v, tile?.[1] ?? v)] })), high: () => money0(`Tile, dearest, a ${per}`, tile?.[1] ?? null, v => cost({ tile: v === null ? null : [Math.min(v, tile?.[0] ?? v), v] })), wet: () => money0(`Board to grout, shower or tub, a ${per}`, costs.wet, v => cost({ wet: v })), dry: () => money0(`Mortar, grout, mat, a ${per}`, costs.dry, v => cost({ dry: v })) };
  const lacks = { tile: !tile && spaces.some(s => !s.tile), wet: wet && costs.wet === null, dry: dry && costs.dry === null }, labor = (l: Labor, value: number | null) => <MoneyInput label={`${l.text}, a ${PER_WORDS[l.per]}`} currency={currency} value={value} onChange={v => keep(was => withRate(was, l, v))} />;
  const begins = <section aria-label="Start the job"><h2>They want you to come and measure</h2><div className="begin"><TextInput label="Client’s name" placeholder="Client’s name (optional)" value={name} onChange={setName} optional /><button onClick={() => void begin()}>Start this job</button></div><p className="hint">Draws these spaces as told. The rough price goes into the job’s notes, which the client does not see.</p></section>;
  return <div className="rough"><div>
    <div className="actions"><button className="bare" onClick={onClose}>Back to the start page</button></div>
    <h1>Rough price</h1><p className="hint">For the first call, before you have measured. It uses your own rates and says what is missing.</p>
    <div className="rough-in"><div>
      {spaces.map((s, i) => <Space key={i} n={i + 1} many={spaces.length > 1} s={s} units={units} costs={costs} currency={currency} onChange={x => setSpaces(spaces.map((o, k) => k === i ? x : o))} onRemove={() => setSpaces(spaces.filter((_, k) => k !== i))} />)}
      <div className="actions">{spaces.length < 6 && <button onClick={() => setSpaces([...spaces, newRough('floor', units)])}><Icon name="plus" />Add another space</button>}</div>
      <div className="extra"><Row label="Glass, fixtures and the like"><MoneyInput label="Glass, fixtures and the like" currency={currency} value={extra} onChange={setExtra} /></Row></div>
      <section aria-label="What things cost you"><h2>What things cost you</h2><p className="hint">Kept for the next call. What you buy, before your markup, by the {per} of tile.</p><div className="sizes">
        {!lacks.tile && <>{box.low()}{box.high()}</>}{wet && !lacks.wet && box.wet()}{dry && !lacks.dry && box.dry()}
        {money0('Least you come out for', costs.least, v => cost({ least: v }))}<Row label="Allowance for surprises, %"><DecimalInput label="Allowance for surprises, %" min={0} max={100} value={costs.room} onChange={v => cost({ room: v ?? 0 })} /></Row></div>
        <p className="hint">“Board to grout” is all you buy for a shower besides tile: board, waterproofing, pan and drain, mortar, grout.{r?.goodsBefore && ` On your own jobs it came to ${money(Math.round(r.goodsBefore[0] * 100) / 100, currency)} to ${money(Math.round(r.goodsBefore[1] * 100) / 100, currency)} a ${per}.`}</p></section>
    </div>
    <div className="rough-out">
      <div className="rough-sum" aria-live="polite">{r?.range ? <><small>Tell the client, for {r.lines[0].detail.split(' and ')[0]} of tile</small><b>{rangeWords(r.range, currency)}</b><button onClick={() => void copy()}>Copy a message</button></> : <><small>{rates ? 'No price yet' : 'Reading your rates'}</small>{r && <b className="short">{plural(r.missing.length, 'number')} missing</b>}</>}</div>
      {problem && <p className="problem" role="alert">{problem}</p>}
      {r && <>
        {!!r.missing.length && <section aria-label="What is still missing"><h2>Fill these in once</h2><p className="hint">What you pay for materials, before your markup, and what you charge for the work. All of it is kept.</p><div className="sizes">{lacks.tile && <>{box.low()}{box.high()}</>}{lacks.wet && box.wet()}{lacks.dry && box.dry()}{r.open.map(l => <Row key={`${l.of} ${l.text}`} label={`${l.text}, a ${PER_WORDS[l.per]}`}>{labor(l, null)}</Row>)}</div></section>}
        {begins}
        {r.lines.some(l => l.high > 0) && <details open={!!r.range}><summary>How it adds up</summary><table aria-label="How it adds up"><tbody>{r.lines.map(l => <tr key={l.text}><td>{l.text}{l.labor ? <span className="at">{l.detail && <small>{l.detail.split(' at ')[0]} at</small>}{labor(l.labor, l.labor.rate)}</span> : l.detail && <small>{l.detail}</small>}</td><td className="n">{Math.round(l.low) === Math.round(l.high) ? whole(l.high, currency) : `${whole(l.low, currency)} to ${whole(l.high, currency)}`}</td></tr>)}</tbody></table><ul className="hint">{r.assumed.map(a => <li key={a}>{a}</li>)}</ul></details>}
        <section aria-label="Your own jobs"><h2>Your own jobs</h2>{!past ? <p className="hint">Looking through your jobs.</p> : mine ? <><p>{plural(mine.jobs.length, 'client')} agreed to {ROUGH_KINDS[r.kind].toLowerCase()} jobs{mine.range ? <> at a rate that makes <b>{rangeWords(mine.range, currency)}</b> for this one.{mine.jobs.length === 1 && ' One job alone can mislead.'}</> : '. They are not held against this price, because it has spaces of several kinds.'}</p><ul>{mine.jobs.slice(0, 4).map(p => <li key={p.id}>{p.name}: {whole(p.total, p.currency)}, {money(Math.round(p.total / p.area * (costs.per === 'm2' ? 1e6 : 92903.04) * 100) / 100, p.currency)} a {per}{p.fixtures && ', may hold glass or fixtures'}</li>)}</ul></> : <p className="hint">No client has agreed to a price for a job of this kind yet. Once their yes is recorded under Client, it shows here.</p>}</section>
        {text !== null && <section aria-label="For the client"><h2>For the client</h2><textarea aria-label="Message for the client" rows={11} value={text} onChange={e => setWrote(e.target.value)} /><div className="actions"><button className="main" onClick={() => void copy()}>Copy the message</button>{said.startsWith('Copied') && <span role="status">Copied</span>}</div></section>}
      </>}
      {said && <p role="status" className="said">{said}</p>}
    </div></div>
  </div></div>;
}

/** On the start page, beside the other ways to begin. */
export function RoughPart({ units, onOpen }: { units: Units; onOpen: (id: string) => void }) {
  const [shown, setShown] = useState(false);
  useEffect(() => { if (!shown) return; const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setShown(false); }; addEventListener('keydown', esc); return () => removeEventListener('keydown', esc); }, [shown]);
  return <><button className="card scan-in" onClick={() => setShown(true)}><Icon name="phone" /><span><b>Rough price</b><small>Somebody on the phone? A range from a few sizes and your own rates</small></span></button>
    {shown && <div className="over-all" role="dialog" aria-modal="true" aria-label="Rough price"><Rough units={units} onClose={() => setShown(false)} onOpen={onOpen} /></div>}</>;
}
