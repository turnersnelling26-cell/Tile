// Under Setting, for jobs with steps: how high each step is once the tile is on, the nosing on the treads, and tile that starts whole there.
import { useMemo, useState } from 'react';
import type { Job } from '../core/job.ts';
import { evenOut, finishesOf, flightLine, flightProblems, flightsOf, nosingOf, nosings, putNosing, STAIR_LIMITS, STAIR_SOURCE, startStairs, treadTile, usualNosing, wholeAtNosing, type Stairs, type StairUse } from '../core/stairs.ts';
import { stairSvg } from '../install/stairSheet.ts';
import { useCatalog } from './catalog.ts';
import { Choice, LengthInput, Row } from './fields.tsx';

export function StairsPart({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const { catalog, problem } = useCatalog(), flights = useMemo(() => flightsOf(job), [job]), [told, setTold] = useState<string[]>([]), [wish, setWish] = useState<string | null>(null);
  if (!flights.length) return null;
  const say = startStairs(job), thick = treadTile(job, flights), has = catalog && nosingOf(job, catalog, flights), all = catalog ? nosings(catalog) : [], product = has?.product.id ?? wish ?? usualNosing(flights[0]), p = all.find(x => x.id === product), finishes = p ? finishesOf(p, thick) : [], now = has?.item?.name.split(', ')[0] ?? finishes[0] ?? '';
  const set = (patch: Partial<Stairs>) => onEdit({ stairs: { ...say, ...patch } });
  const put = (id: string, finish?: string) => {
    const d = putNosing(job, catalog!, { product: id, finish }), whole = d.job === job ? d : wholeAtNosing(d.job);
    setTold([...d.said, ...whole === d ? [] : [...whole.said, ...whole.open], ...d.open]);
    if (whole.job !== job) onEdit({ surfaces: whole.job.surfaces, materials: whole.job.materials, layers: whole.job.layers });
  };
  const size = (label: string, k: 'foot' | 'top' | 'under', min: number) => <Row label={label}><LengthInput label={label} units={job.units} min={min} max={500} value={say[k]} onChange={v => set({ [k]: v })} /></Row>;
  return <section className="stairs-part" aria-label="Steps">
    <h2>Steps</h2>
    {flights.map(f => <div key={f.steps[0].riser.id} className="flight">
      <p>{flightLine(job, f)}.</p>
      <div className="stairs-picture" dangerouslySetInnerHTML={{ __html: stairSvg(job, f) }} />
      {flightProblems(job, f).map(t => <p key={t} className="problem">{t}</p>)}
      {evenOut(job, f).map(t => <p key={t}>{t}</p>)}
    </div>)}
    <Row label="Nosing"><Choice label="Nosing" value={product} options={all.map(x => [x.id, x.name] as const)} onChange={id => { if (has) put(id); else setWish(id); }} /></Row>
    {finishes.length > 0 && has && <Row label="Finish or color"><Choice label="Finish or color of the nosing" value={now} options={finishes.map(x => [x, x] as const)} onChange={x => put(product, x)} /></Row>}
    <div className="actions"><button className={has && !has.missing ? '' : 'main'} disabled={!catalog || !thick} onClick={() => put(product, has ? now : undefined)}>{has && !has.missing ? 'Start the tile whole at the nosing again' : 'Put it on every tread, tile whole at the nosing'}</button></div>
    {!thick && <p className="hint">Lay tile on the treads first: its thickness decides the height of the nosing.</p>}
    {problem && <p className="problem">{problem}</p>}
    {told.length > 0 && <ul aria-live="polite">{told.map(t => <li key={t}>{t}</li>)}</ul>}
    <Row label="Who uses them"><Choice label="Who uses the steps" value={say.use} options={Object.entries(STAIR_LIMITS).map(([k, v]) => [k as StairUse, v.name] as const)} onChange={use => set({ use })} /></Row>
    {size('Floor at the foot gets higher by', 'foot', -500)}
    {flights.some(f => !f.steps.at(-1)!.tread) && size('Floor on top gets higher by', 'top', -500)}
    {size('Mat or board under the tile', 'under', 0)}
    <p className="hint">The first step gets higher by the thickness of tile and mortar, the last one lower when the floor on top stays. {STAIR_SOURCE}</p>
  </section>;
}
