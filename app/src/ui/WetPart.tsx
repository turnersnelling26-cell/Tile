// Waterproofing under Cutting: strips, laps, bands and seals on every wall and floor, how the roll is cut, how much liquid goes where, and the order to work in.
import { useMemo } from 'react';
import type { Job } from '../core/job.ts';
import { formatArea, formatCut, formatRun } from '../core/units.ts';
import { hasWet, runRows, wetPlan, type Way, type WetFace, type WetPlan } from '../core/wet.ts';
import { plural } from '../core/words.ts';
import { wetHtml } from '../install/package.ts';
import { isDrawnWet, nicheSvg, openedNiches, pailWords, rollSvg, runWords, stripRows, WET_NOTES, wetLines, wetSteps, wetSvg } from '../install/wetSheet.ts';
import { Choice, Row } from './fields.tsx';
import { SheetButtons } from './SpeechChoice.tsx';

const WAYS: [Way | 'best', string][] = [['best', 'Least off the roll'], ['up', 'Upright'], ['across', 'Across']];
export const useWet = (job: Job): WetPlan => useMemo(() => wetPlan(job), [job.surfaces, job.materials, job.parts, job.build, job.layers]);

/** Changes which way the strips of one face run; nothing kept means that the app chooses. */
export const withWay = (job: Job, surface: string, way: Way | 'best'): Partial<Job> => {
  if (!job.build) return {};
  const { membrane = [], ...rest } = job.build, next = [...membrane.filter(x => x.surface !== surface && job.surfaces.some(s => s.id === x.surface)), ...way === 'best' ? [] : [{ surface, way }]];
  return { build: next.length ? { ...rest, membrane: next } : rest };
};

export function WetPart({ job, plan, onEdit, onSystem }: { job: Job; plan: WetPlan; onEdit: (patch: Partial<Job>) => void; onSystem: () => void }) {
  if (!hasWet(plan)) return null;
  const units = job.units, len = (mm: number) => formatCut(mm, units, false), rows = runRows(plan), html = () => wetHtml(job, new Date().toLocaleDateString('en-US', { dateStyle: 'long' })), drawn = plan.faces.filter(x => isDrawnWet(x.face)), open = plan.faces.every(x => x.how === 'open');
  const card = (x: WetFace) => { const strips = plan.sheets.flatMap(s => s.faces).find(f => f.face === x.face); return <figure key={x.face.id} className="board-face" data-wet-face={x.face.id}>
    <figcaption><b>{x.face.name}</b> <span>{strips ? plural(strips.strips.length, 'strip') : x.how === 'ready' ? 'waterproof itself' : x.how === 'open' ? 'nothing chosen' : 'coated'}</span></figcaption>
    <div className="paper" dangerouslySetInnerHTML={{ __html: wetSvg(job, plan, x.face, 1.5) }} />
    {strips && job.build && <div className="board-set"><Row label="Strips"><Choice label={`Strips on ${x.face.name}`} value={job.build.membrane?.find(m => x.face.surfaces.some(s => s.id === m.surface))?.way ?? 'best'} options={WAYS} onChange={w => onEdit(withWay(job, x.face.id, w))} /></Row></div>}
  </figure>; };
  return <section className="boards" aria-label="Waterproofing">
    <div className="lead"><div><h2>Waterproofing</h2>{open ? <p>These surfaces get wet, and nothing keeps them dry yet. Choose a system, and its strips, coats, corners and seals are laid out here.</p> : <ul className="wet-lines">{wetLines(job, plan).map(t => <li key={t}>{t}</li>)}</ul>}</div>
      <div className="actions">{open ? <button className="main" onClick={onSystem}>Choose the waterproofing</button> : <><SheetButtons job={job} html={html} what="waterproofing sheets" file="waterproofing" /></>}</div></div>
    {plan.problems.map(p => <p key={p} className="caution">{p}</p>)}
    {!open && <>
      <div className="board-faces">{drawn.map(card)}{openedNiches(job, plan).map(x => <figure key={x.back.id} className="board-face" data-wet-niche={x.back.id}>
        <figcaption><b>{x.name}</b> <span>opened out flat</span></figcaption>
        <div className="paper" dangerouslySetInnerHTML={{ __html: nicheSvg(job, plan, x, 1.5) }} />
      </figure>)}</div>
      <p className="hint"><span className="key lap" /> laps <span className="key band" /> {plan.rule?.kind === 'sheet' ? 'band' : 'coated first'} <span className="key in" /> inside corner <span className="key out" /> outside corner. Numbers at the edges say where each strip begins.</p>
      <div className="wet-two">
        <div><h3>In this order</h3><ol className="wet-steps">{wetSteps(job, plan).map(t => <li key={t}>{t}</li>)}</ol></div>
        <div><h3>Corners, edges and seams</h3>
          <table aria-label="Corners, edges and seams"><thead><tr><th>No.</th><th>What</th><th>Where</th><th className="number">Length</th></tr></thead><tbody>{rows.map(r => <tr key={r.label}><td><b>{r.label}</b></td><td>{r.count > 1 ? `${r.count} × ` : ''}{runWords(r, units)}</td><td>{r.where}</td><td className="number">{formatRun(r.length, units)}</td></tr>)}</tbody></table></div>
      </div>
      {plan.sheets.map(s => <div key={s.material.id}><h3>How to cut {s.material.name}</h3>
        <div className="wet-rolls">{s.rolls.map((r, i) => <figure key={i}><figcaption>Roll {i + 1}: {formatRun(r.used, units)} of {formatRun(s.roll[0], units)}</figcaption><div className="paper" dangerouslySetInnerHTML={{ __html: rollSvg(job, s, r, i + 1) }} /></figure>)}</div>
        <table aria-label="Membrane strips"><thead><tr><th>Strip</th><th>Goes on</th><th>Width × height, {units}</th><th>Roll</th></tr></thead><tbody>{stripRows(s).map(({ strip, roll }) => <tr key={strip.label}><td><b>{strip.label}</b></td><td>{strip.face.name}</td><td className="number">{len(strip.size[0])} × {len(strip.size[1])}{strip.cut ? ', cut to the drawing' : ''}</td><td className="number">{roll}</td></tr>)}</tbody></table></div>)}
      {plan.coats.map(c => <div key={c.material.id}><h3>{c.material.name}</h3>
        <table aria-label={`Coats of ${c.material.name}`}><thead><tr><th>Goes on</th><th>Area</th>{c.litres !== null && <><th>Each coat</th><th>In all</th></>}</tr></thead><tbody>{c.faces.map(f => <tr key={f.face.id}><td>{f.face.name}</td><td className="number">{formatArea(f.area, units)}</td>{f.litres !== null && <><td className="number">{pailWords(f.litres / Math.max(1, c.rule.coats), job)}</td><td className="number">{pailWords(f.litres, job)}</td></>}</tr>)}</tbody></table></div>)}
      <p className="hint">{WET_NOTES.join(' ')} {plan.rule?.height}{plan.rule?.source ? ` Read in: ${plan.rule.source}.` : ''}</p>
    </>}
  </section>;
}
