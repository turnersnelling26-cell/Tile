import { BookPart } from './BookPart.tsx';
import { PaperActions } from './PdfButtons.tsx';
import { todayWords } from './today.ts';
import { useMemo, useRef, useState } from 'react';
import { formatArea } from '../core/units.ts';
import { area, poly } from '../core/geometry.ts';
import { Icon } from './icons.tsx';
import { onScreen, Rest, usePhone } from './narrow.tsx';
import { mainColor, Outline } from './Outline.tsx';
import { newId, type Job } from '../core/job.ts';
import { plural } from '../core/words.ts';
import { labelsHtml, packageHtml, sheets } from '../install/package.ts';
import { templateDxf, templateSvg } from '../make/cutfile.ts';
import { printTemplates } from '../make/paper.ts';
import { BehindPart, useBehind } from './BehindPart.tsx';
import { useCatalog } from './catalog.ts';
import { lateNow } from '../install/late.ts';
import { TapePart } from './TapePart.tsx';
import { DaysPart } from './DaysPart.tsx';
import { PaperButton, PaperChoice, usePaper } from './PaperButton.tsx';
import { download } from './files.ts';
import { print } from './print.ts';
import { FILE, SpeechChoice, useSpeech } from './SpeechChoice.tsx';

/** The job package as it will print: drawings with layout lines, cut lists, what to buy, and what to settle first. */
export function InstallView({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const [part, setPart] = useState<'sheets' | 'days'>('sheets');
  const list = useMemo(() => sheets(job), [job.surfaces, job.materials, job.layers, job.rules, job.units]);
  const late = useBehind(job), { catalog } = useCatalog(); // the page in view follows the drawing a moment later; what is printed is worked out when it is asked for
  const english = useMemo(() => packageHtml(job, new Date().toLocaleDateString('en-US', { dateStyle: 'long' }), list, false, late), [job, list, late]), { hear, say, speech } = useSpeech(job), { html, left } = useMemo(() => hear(english), [english, hear]);
  const [paper, setPaper] = usePaper(job);
  const shaped = useMemo(() => list.map(s => ({ s, own: s.cuts.cuts.filter(c => c.kind === 'shaped') })).filter(x => x.own.length).map(x => ({ ...x, plan: printTemplates(job, x.s.surface.name, x.own, paper) })), [job, list, paper]);
  const frame = useRef<HTMLIFrameElement>(null), phone = usePhone(), shown = useMemo(() => onScreen(html), [html]), [at, setAt] = useState('');
  const goTo = (id: string) => { const page = frame.current?.contentDocument; if (id) page?.querySelector(`[data-surface="${id}"]`)?.scrollIntoView(); else page?.defaultView?.scrollTo(0, 0); };
  // The list beside the paper follows what is being read.
  const follow = () => { const page = frame.current?.contentDocument; if (!page) return; const look = () => { let now = ''; for (const x of page.querySelectorAll<HTMLElement>('[data-surface]')) if (x.getBoundingClientRect().top < 160) now = x.dataset.surface!; setAt(now); }; look(); page.addEventListener('scroll', look, { passive: true }); };
  if (!list.length) return <p className="empty">Lay some tile first. The sheets for the installer are made from it.</p>;
  const name = (what: string, type: string) => `${newId(job.name, [])}-${newId(what, [])}.${type}`, cuts = list.reduce((n, s) => n + s.cuts.cuts.reduce((k, c) => k + c.pieces.length, 0), 0);
  const parts = <div className="parts" role="group" aria-label="What to show">{([['sheets', 'Sheets'], ['days', 'Work plan']] as const).map(([p, text]) => <button key={p} aria-pressed={part === p} onClick={() => setPart(p)}>{text}</button>)}</div>;
  if (part === 'days') return <DaysPart job={job} onEdit={onEdit} parts={parts} />;
  return <div className="install">
    <TapePart job={job} onEdit={onEdit} />
    <BehindPart job={job} onEdit={onEdit} />
    <BookPart job={job} first="installer" />
    <div className="actions">
      {parts}
      <PaperActions job={job} html={() => say(packageHtml(job, todayWords(), list, false, lateNow(job, catalog)))} pdf={() => say(packageHtml(job, todayWords(), list, true, lateNow(job, catalog)))} what="package" file={`package${FILE[speech]}`} />
      {phone && <label className="go-to">Go to <select aria-label="Go to" value="" onChange={e => goTo(e.target.value)}>
        <option value="" disabled>a surface</option>{list.map(s => <option key={s.surface.id} value={s.surface.id}>{s.number}. {s.surface.name}</option>)}</select></label>}
      <Rest>
      <button disabled={!cuts} onClick={() => print(say(labelsHtml(job, list)))}>Print {plural(cuts, 'label')}</button>
      <SpeechChoice />
      {shaped.length > 0 && <PaperChoice paper={paper} onChoose={setPaper} />}
      {shaped.map(({ s, own, plan }) => <span key={s.surface.id}>{s.surface.name}, templates for {plural(own.length, 'shaped cut')}: <button onClick={() => download(templateSvg(job, s.surface.name, own), name(`${s.surface.name} templates`, 'svg'), 'image/svg+xml')}>SVG</button> <button onClick={() => download(templateDxf(job, s.surface.name, own), name(`${s.surface.name} templates`, 'dxf'), 'application/dxf')}>DXF</button> <PaperButton plan={plan} what={`templates for ${s.surface.name}`} /></span>)}
      </Rest>
    </div>
    {speech !== 'en' && <p className="spoken">Put into Spanish by the app; the trade words follow makers’ Spanish sheets. No Spanish-speaking tile setter has read it yet, and the paper says so. {left.length ? <details><summary>{plural(left.length, 'phrase')} still in English</summary><ul>{left.map(l => <li key={l}>{l}</li>)}</ul></details> : 'Names of products and what you typed stay as they are.'}</p>}
    <div className="read">
      {!phone && <nav className="index" aria-label="Sheets of the package"><p>{plural(list.length, 'surface')}, {plural(cuts, 'cut piece')}</p>
        <button aria-current={at === '' || undefined} onClick={() => goTo('')}><i /><span><b>First page</b><small>Areas, what to settle, materials</small></span></button>
        {list.map(s => { const n = s.cuts.cuts.reduce((k, c) => k + c.pieces.length, 0); return <button key={s.surface.id} aria-current={at === s.surface.id || undefined} title={s.problems.length ? `${plural(s.problems.length, 'point')} to settle on this sheet` : undefined} onClick={() => goTo(s.surface.id)}><i>{s.number}</i><Outline surface={s.surface} color={mainColor(job, s.surface)} />
          <span><b>{s.surface.name}</b><small>{formatArea(s.layout?.net ?? area([poly(s.surface.outline)]), job.units)}, {plural(n, 'cut')}</small></span>{s.problems.length > 0 && <em><Icon name="warn" />{s.problems.length}</em>}</button>; })}</nav>}
      <iframe ref={frame} title="Job package" srcDoc={shown} sandbox="allow-same-origin" onLoad={follow} />
    </div>
  </div>;
}
