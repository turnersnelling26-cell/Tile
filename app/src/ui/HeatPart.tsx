// Floor warming under Cutting: a floor with the runs of its cable, the thermostat put on a wall by a click, and what the cable goes round.
import { useMemo, type MouseEvent } from 'react';
import { bounds } from '../core/geometry.ts';
import { cablesFor, coldFloor, HEAT_RULES, HEAT_SYSTEMS, heatPlans, heatProblems, KEEP_WORDS, thermostatsOf, wallAt, warmable, warmFloor, type HeatPlan, type HeatWish, type Keep, type KeepKind } from '../core/heat.ts';
import { newId, type Job } from '../core/job.ts';
import { formatArea, formatRun, inches } from '../core/units.ts';
import { heatFacts, heatNotes, heatSteps, heatSvg } from '../install/heatSheet.ts';
import { heatHtml } from '../install/package.ts';
import { useCatalog } from './catalog.ts';
import { Choice, LengthInput, Row, TextInput } from './fields.tsx';
import { download } from './files.ts';
import { print } from './print.ts';

const WAYS = [['best', 'Whichever warms more'], ['across', 'Across'], ['up', 'Up and down']] as const;
/** What is added with one click, with starting sizes of our own (in). */
const ADD: [KeepKind, string, [number, number]][] = [['cabinet', 'Vanity', [36, 21]], ['cabinet', 'Cabinets', [96, 24]], ['cabinet', 'Tub', [60, 30]], ['toilet', 'Toilet', [15, 24]], ['drain', 'Floor register', [12, 4]], ['heat', 'Fireplace', [36, 6]]];

export function HeatPart({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const { catalog, problem } = useCatalog(), plans = useMemo(() => heatPlans(job), [job]), floors = warmable(job), cold = floors.filter(s => !plans.some(p => p.surface.id === s.id));
  if (!floors.length) return null;
  const put = (next: Job) => onEdit({ heat: next.heat, parts: next.parts, materials: next.materials, surfaces: next.surfaces });
  const warm = (surface: string, wish: HeatWish = {}) => { if (catalog) put(warmFloor(job, catalog, surface, wish)); };
  const html = () => heatHtml(job, new Date().toLocaleDateString('en-US', { dateStyle: 'long' }));
  return <section className="boards" aria-label="Floor warming">
    <div className="lead"><div><h2>Floor warming</h2><p>{plans.length ? 'One cable goes round everything that stands on the floor and never crosses itself. It cannot be cut, so the app takes the longest one that fits.' : 'A heating cable under the tile of a dry floor: its runs drawn, a real cable that fits, thermostat, mat, watts and amps.'}</p></div>
      <div className="actions">{plans.length > 0 && <><button className="main" onClick={() => print(html())}>Print the floor warming sheet</button><button onClick={() => download(html(), `${newId(job.name, [])}-floor-warming.html`, 'text/html')}>Save as a web page</button></>}
        {cold.map(s => <button key={s.id} className={plans.length ? '' : 'main'} disabled={!catalog} onClick={() => warm(s.id)}>{floors.length > 1 ? `Warm ${s.name}` : 'Warm this floor'}</button>)}</div></div>
    {problem && <p className="problem">{problem}</p>}
    {plans.map(p => <Floor key={p.surface.id} job={job} plan={p} onWarm={w => warm(p.surface.id, w)} onCold={() => put({ ...coldFloor(job, p.surface.id), heat: coldFloor(job, p.surface.id).heat })} catalog={catalog} />)}
    {plans.length > 0 && <p className="hint">{heatNotes(plans).join(' ')}</p>}
  </section>;
}

function Floor({ job, plan, catalog, onWarm, onCold }: { job: Job; plan: HeatPlan; catalog: ReturnType<typeof useCatalog>['catalog']; onWarm: (w: HeatWish) => void; onCold: () => void }) {
  const { heat, surface: s } = plan, units = job.units, name = s.name, b = bounds([s.outline]), problems = heatProblems(job, plan), typed = new Set(heat.keep.map(k => k.id)), drawn = plan.zones.filter(z => !z.keep || !typed.has(z.keep));
  /** A click on the drawing hangs the thermostat on the wall next to it. */
  const hang = (e: MouseEvent<HTMLDivElement>) => { const svg = e.currentTarget.querySelector('svg'), m = svg?.getScreenCTM(); if (!m) return; const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()), { side, along } = wallAt(s, [q.x, -q.y]); const step = units === 'in' ? 25.4 : 10; onWarm({ wall: { side, along: Math.round(along / step) * step } }); };
  const keep = (next: Keep[]) => onWarm({ keep: next }), change = (id: string, patch: Partial<Keep>) => keep(heat.keep.map(k => k.id === id ? { ...k, ...patch } : k));
  const add = ([kind, words, size]: typeof ADD[number]) => keep([...heat.keep, { id: newId(words, heat.keep.map(k => k.id)), name: words, kind, at: [b.x0, b.y0], size: [Math.min(inches(size[0]), b.x1 - b.x0), Math.min(inches(size[1]), b.y1 - b.y0)] }]);
  const cables = useMemo(() => catalog ? cablesFor(catalog, heat.system, heat.volts) : [], [catalog, heat.system, heat.volts]), one = heat.cables.length === 1 ? heat.cables[0].sku : heat.cables.length ? 'two' : '';
  return <div className="heat" data-heat-floor={s.id}>
    <figure className="board-face"><figcaption><b>{name}</b> <span>{formatArea(plan.warm, units)} warmed of {formatArea(plan.floor, units)}</span></figcaption>
      <div className="paper pick" title="Click beside a wall to hang the thermostat there" onClick={hang} dangerouslySetInnerHTML={{ __html: heatSvg(job, plan, 1.15) }} />
      <p className="hint">Click beside a wall to hang the thermostat (T) there. The dashed line is the cold lead, the ring the far end.</p></figure>
    <div>
      {problems.map(t => <p key={t} className="caution">{t}</p>)}
      <table aria-label={`Floor warming of ${name}`} className="facts"><tbody>{heatFacts(job, plan).map(([a, v]) => <tr key={a}><th>{a}</th><td>{v}</td></tr>)}</tbody></table>
      <Row label="System"><Choice label={`System for ${name}`} value={heat.system} options={HEAT_SYSTEMS.map(y => [y, `${HEAT_RULES[y].maker} ${HEAT_RULES[y].mat.replace(' Mat', '')}`] as const)} onChange={system => onWarm({ system })} /></Row>
      <Row label="Power supply"><Choice label={`Volts for ${name}`} value={String(heat.volts)} options={[['120', '120 V'], ['240', '240 V']]} onChange={v => onWarm({ volts: Number(v) as 120 | 240 })} /></Row>
      <Row label="Cable"><Choice label={`Cable for ${name}`} value={one} options={[...one === '' ? [['', 'None fits'] as const] : one === 'two' ? [['two', heat.cables.map(c => c.sku).join(' + ')] as const] : [], ...cables.map(c => [c.sku, `${c.sku}, ${formatRun(c.length, units)}, ${formatArea(c.area, units)}${c.length > plan.room ? ' (too long)' : ''}`] as const)]} onChange={sku => { if (sku && sku !== 'two') onWarm({ cables: [sku] }); }} /></Row>
      <Row label="Thermostat"><Choice label={`Thermostat for ${name}`} value={heat.thermostat} options={catalog ? thermostatsOf(catalog, heat.system).map(({ p, i }) => [i.sku!, `${p.id.endsWith('rs1') ? 'E-RS1, ' : ''}${i.name.replace(/, bright white$/, '')}`] as const) : [[heat.thermostat, heat.thermostat]]} onChange={thermostat => onWarm({ thermostat })} /></Row>
      <Row label="Runs"><Choice label={`Runs on ${name}`} value={heat.way ?? 'best'} options={WAYS} onChange={way => onWarm({ way })} /></Row>
      <Row label="Thermostat, along its wall"><LengthInput label={`Thermostat on ${name}, along its wall`} units={units} min={0} max={1e6} value={heat.wall.along} onChange={along => onWarm({ wall: { ...heat.wall, along } })} /></Row>
      <h3>What the cable goes round</h3>
      {drawn.length > 0 && <p className="hint">From the drawing: {drawn.map(z => z.name).join(', ')}.</p>}
      {heat.keep.length > 0 && <ul className="keeps" aria-label={`Kept clear on ${name}`}>{heat.keep.map(k => <li key={k.id}>
        <TextInput label={`${k.name}, name`} value={k.name} onChange={v => change(k.id, { name: v })} />
        <Choice label={`${k.name}, what it is`} value={k.kind} options={Object.entries(KEEP_WORDS) as [KeepKind, string][]} onChange={kind => change(k.id, { kind })} />
        <button aria-label={`Remove ${k.name}`} onClick={() => keep(heat.keep.filter(x => x !== k))}>×</button>
        <div className="sizes">
          {([0, 1] as const).map(i => <label key={`at${i}`}>{['From left', 'Up'][i]}<LengthInput label={`${k.name}, ${['from the left', 'up'][i]}`} units={units} min={-1e5} max={1e5} value={k.at[i] - [b.x0, b.y0][i]} onChange={v => change(k.id, { at: i ? [k.at[0], v + b.y0] : [v + b.x0, k.at[1]] })} /></label>)}
          {([0, 1] as const).map(i => <label key={`size${i}`}>{['Width', 'Depth'][i]}<LengthInput label={`${k.name}, ${['width', 'depth'][i]}`} units={units} min={10} max={1e5} value={k.size[i]} onChange={v => change(k.id, { size: i ? [k.size[0], v] : [v, k.size[1]] })} /></label>)}
        </div></li>)}</ul>}
      <p className="adds">{ADD.map(a => <button key={a[1]} onClick={() => add(a)}>+ {a[1]}</button>)}</p>
      <details><summary>In this order</summary><ol className="wet-steps">{heatSteps(job, plan).map(t => <li key={t}>{t}</li>)}</ol></details>
      <p><button onClick={onCold}>Take the floor warming out</button></p>
      {plan.modules > 0 && plan.rules.module(heat.thermostat) && <p className="hint">More than one thermostat carries ({plan.rules.amps} A), so {plan.modules === 1 ? 'a power module is' : `${plan.modules} power modules are`} on the buying list.</p>}
    </div>
  </div>;
}
