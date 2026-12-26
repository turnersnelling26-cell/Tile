// Under Setting: a bathroom for a wheelchair user or for growing old in. The kind of shower that is asked for, and what is drawn beside the published limits: what does not fit first, then what
// nobody knows yet, with what to change or to measure.
import { useMemo } from 'react';
import { ACCESS_KINDS, ACCESS_SOURCE, ACCESS_WORDS, accessOf, accessSum, sectionUrl, type AccessKind, type AccessLine, type AccessState } from '../core/access.ts';
import type { Job } from '../core/job.ts';
import { accessHtml, heightsSvg } from '../install/accessSheet.ts';
import { Choice, Row } from './fields.tsx';
import { SheetButtons } from './SpeechChoice.tsx';

const TONE: Record<AccessState, string> = { not: 'problem', open: 'caution', fits: 'good' };
function Lines({ lines }: { lines: AccessLine[] }) {
  return <ul className="access-lines">{lines.map(l => <li key={l.id} data-state={l.state}>
    <b className={TONE[l.state]}>{ACCESS_WORDS[l.state]}</b>
    <div><h4>{l.what}</h4><p>{l.here}</p>{l.fix && <p className="to-do">{l.fix}</p>}</div>
    <small>{l.limit}. <a href={sectionUrl(l.sections[0])} target="_blank" rel="noreferrer">Section {l.sections[0]}</a></small></li>)}</ul>;
}

export function AccessPart({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const a = useMemo(() => accessOf(job), [job]), on = job.access !== undefined, start = a.kind;
  if (!on && !a.shower) return null; // nothing of a shower is drawn
  const put = (v: AccessKind | '') => onEdit({ access: v || undefined }), fits = a.lines.filter(l => l.state === 'fits');
  return <section className="access-part" aria-label="Accessible bathroom">
    <div className="lead"><div><h2>Accessible bathroom</h2><p>{on ? `${accessSum(a)}. A sheet with the heights to build to goes into the installer’s package.` : 'For a client in a wheelchair, or one who wants to grow old in this house: compares shower, floor, door, toilet and basin with the 2010 ADA Standards, and says what to change or measure.'}</p></div>
      <div className="actions">{on ? <SheetButtons job={job} html={() => accessHtml(job, new Date().toLocaleDateString('en-US', { dateStyle: 'long' }))} what="access sheet" file="accessible-bathroom" /> : <button onClick={() => put(start)}>Compare it</button>}</div></div>
    {on && <>
      <Row label="Kind of shower"><Choice label="Kind of accessible shower" value={a.kind as AccessKind | ''} options={[...Object.entries(ACCESS_KINDS).map(([k, x]) => [k as AccessKind, x.name] as const), ['', 'Not asked for in this job']]} onChange={put} /></Row>
      <p className="hint">{ACCESS_KINDS[a.kind].about}</p>
      {a.notes.slice(0, 3).map((t, i) => <p key={t} className={i ? 'hint' : 'caution'}>{t}</p>)}{a.notes.slice(3).map(t => <p key={t} className="caution">{t}</p>)}
      <div className="access-two"><Lines lines={a.lines.filter(l => l.state !== 'fits')} /><figure><div className="paper" dangerouslySetInnerHTML={{ __html: heightsSvg(job, a, true) }} /><figcaption>Heights to build to, over the finished floor</figcaption></figure></div>
      {fits.length > 0 && <details><summary>What fits already ({fits.length})</summary><Lines lines={fits} /></details>}
      <details><summary>What no drawing shows ({a.asks.length})</summary><ul>{a.asks.map(x => <li key={x.text}>{x.text} <a href={sectionUrl(x.section)} target="_blank" rel="noreferrer">Section {x.section}</a></li>)}</ul></details>
      <p className="hint">{ACCESS_SOURCE.name}, read on {ACCESS_SOURCE.read} at <a href={ACCESS_SOURCE.url} target="_blank" rel="noreferrer">access-board.gov</a>.</p>
    </>}
  </section>;
}
