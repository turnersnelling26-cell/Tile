// Making the painted or printed tiles of one picture: who does it, blanks for tests and spares, hours and cost, and by when to begin. The numbers are in core/making.ts.
import { useMemo } from 'react';
import { dated, beginWords, hourWords, newPlan, planDays, whenWords } from '../core/days.ts';
import type { Job, Print } from '../core/job.ts';
import { estimateMaking, makingInEstimate, makingOf, newWork, withWork, workshopTime, type Work } from '../core/making.ts';
import { estimateFirings, inOwnKiln, jobFirings, firingInEstimate, withKiln } from '../core/myKiln.ts';
import { methodOf } from '../core/decorPlace.ts';
import { together } from '../core/prints.ts';
import { plural } from '../core/words.ts';
import { Choice, CountInput, DecimalInput, MoneyInput, Row } from './fields.tsx';
import { useKiln } from './KilnPart.tsx';

export function MakingPart({ job, p, onPut }: { job: Job; p: Print; onPut: (job: Job) => void }) {
  const head = together(job, p)[0], method = methodOf(head), work = head.work ?? newWork(method && !method.ownKiln ? 'shop' : 'self'), { my } = useKiln(), drawn = [job.layers, job.surfaces, job.materials, job.prints, job.artworks];
  const m = useMemo(() => makingOf(job, head), [...drawn, head]), own = job.plan ?? newPlan(), days = useMemo(() => head.work ? planDays(job, own) : undefined, [...drawn, job.plan, job.parts, job.build]), shown = days?.workshop.find(w => w.making.p.id === head.id), plan = days ? dated(own, days) : own;
  if (head !== p) return null;
  const set = (patch: Partial<Work>) => onPut(withWork(job, p.id, patch)), told = makingInEstimate(job, p), mine = work.by === 'self', kilned = mine && inOwnKiln(p);
  const ready = head.work && kilned && my ? withKiln(job, my) : job, fire = kilned && my ? jobFirings(ready, my) : null, next = (() => { const j = estimateMaking(ready); return fire && my ? estimateFirings(j, my) : j; })();
  const money = (n: number) => `${job.currency}${n.toFixed(2)}`;
  return <details className="making" open={!!head.work}><summary>Making the tiles: time, cost and spares</summary>
    <Row label="Made by"><Choice label="Who makes the tiles" value={work.by} options={[['self', 'You'], ['shop', 'A print shop or studio']]} onChange={by => set({ by })} /></Row>
    <Row label="Tiles for tests"><CountInput label="Tiles for tests" value={work.tests} onChange={tests => set({ tests })} /></Row>
    <Row label="Spares, %"><DecimalInput label="Spares in percent" min={0} max={300} value={work.spare} onChange={spare => set({ spare })} /></Row>
    <Row label={mine ? 'Hours for artwork and tests' : 'Your hours for artwork'}><DecimalInput label="Hours for artwork" min={0} max={2000} value={work.artwork} onChange={artwork => set({ artwork })} /></Row>
    {mine && <Row label="Minutes for one tile"><DecimalInput label="Minutes for one tile" min={0} max={1000} value={work.each} onChange={each => set({ each })} /></Row>}
    {(mine || !!work.artwork) && <Row label="An hour of your work"><MoneyInput label="Cost of an hour" currency={job.currency} value={work.rate} onChange={rate => set({ rate })} /></Row>}
    {mine ? <Row label="Colors, glaze, decals"><MoneyInput label="Cost of colors" currency={job.currency} value={work.colors} onChange={colors => set({ colors })} /></Row>
      : <><Row label="The shop asks"><MoneyInput label="Price of the shop" currency={job.currency} value={work.price} onChange={price => set({ price })} /></Row><Row label="Days until they are here"><CountInput label="Days of the shop" value={work.days} onChange={days => set({ days })} /></Row></>}
    {head.work && <>
      <p><b>{plural(m.made, 'tile')} to make</b>{m.made > m.tiles ? `, ${m.tiles} of them on the wall` : ''}.{m.hands ? ` ${hourWords(m.hands)} by hand.` : ''}{m.kiln ? ` ${hourWords(m.kiln)} in the kiln, day and night.` : ''}{m.cost !== null ? ` ${money(m.cost)}${fire ? `, and ${money(fire.cost)} for firing` : ''}.` : ''}</p>
      {shown && shown.begin !== null && <p className="begin"><b>Begin {beginWords(plan, shown.begin)}.</b> {workshopTime(shown).replace(/^./, c => c.toUpperCase())}. The wall is tiled on {whenWords(plan, shown.ready)}.</p>}
      {m.missing.length > 0 && <p className="hint">Still needed: {m.missing.join('; ')}.</p>}
      {next !== job && <button onClick={() => onPut(next)}>{told === null && (!fire || firingInEstimate(job) === null) && m.cost !== null ? 'Put time and cost into the job' : 'Bring the job up to date'}</button>}
      {next === job && told !== null && <p className="hint">The estimate and the work plan have these numbers. The blanks are on the buying list.</p>}</>}
    <p className="hint">Only what you type counts, and none of your hours or rates is on a client’s paper: the estimate has one line with the sum.</p>
  </details>;
}
