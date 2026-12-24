import { useMemo, useRef } from 'react';
import { newId, type Job } from '../core/job.ts';
import { plural } from '../core/words.ts';
import { labelsHtml, packageHtml, sheets } from '../install/package.ts';
import { templateDxf, templateSvg } from '../make/cutfile.ts';
import { download } from './files.ts';

/** Prints a page without leaving the app. */
function print(html: string) {
  const frame = document.createElement('iframe');
  Object.assign(frame.style, { position: 'fixed', width: '0', height: '0', border: '0' });
  frame.onload = () => { const w = frame.contentWindow!; w.onafterprint = () => frame.remove(); w.focus(); w.print(); };
  frame.srcdoc = html;
  document.body.append(frame);
}

/** The job package as it will print: drawings with layout lines, cut lists, what to buy, and what to settle first. */
export function InstallView({ job }: { job: Job }) {
  const list = useMemo(() => sheets(job), [job.surfaces, job.materials, job.layers, job.rules, job.units]);
  const html = useMemo(() => packageHtml(job, new Date().toLocaleDateString('en-US', { dateStyle: 'long' }), list), [job, list]);
  const frame = useRef<HTMLIFrameElement>(null);
  if (!list.length) return <p className="empty">Lay some tile first. The sheets for the installer are made from it.</p>;
  const name = (what: string, type: string) => `${newId(job.name, [])}-${newId(what, [])}.${type}`, cuts = list.reduce((n, s) => n + s.cuts.cuts.reduce((k, c) => k + c.pieces.length, 0), 0);
  const shaped = list.map(s => ({ s, own: s.cuts.cuts.filter(c => c.kind === 'shaped') })).filter(x => x.own.length);
  return <div className="install">
    <div className="actions">
      <button className="main" onClick={() => print(html)}>Print the package</button>
      <button onClick={() => download(html, name('package', 'html'), 'text/html')}>Save it as a web page</button>
      <button disabled={!cuts} onClick={() => print(labelsHtml(job, list))}>Print {plural(cuts, 'label')}</button>
      <label>Go to <select aria-label="Go to" value="" onChange={e => frame.current?.contentDocument?.querySelector(`[data-surface="${e.target.value}"]`)?.scrollIntoView()}>
        <option value="" disabled>a surface</option>{list.map(s => <option key={s.surface.id} value={s.surface.id}>{s.number}. {s.surface.name}</option>)}</select></label>
      {shaped.map(({ s, own }) => <span key={s.surface.id}>{s.surface.name}, templates for {plural(own.length, 'shaped cut')}: <button onClick={() => download(templateSvg(job, s.surface.name, own), name(`${s.surface.name} templates`, 'svg'), 'image/svg+xml')}>SVG</button> <button onClick={() => download(templateDxf(job, s.surface.name, own), name(`${s.surface.name} templates`, 'dxf'), 'application/dxf')}>DXF</button></span>)}
    </div>
    <iframe ref={frame} title="Job package" srcDoc={html} sandbox="allow-same-origin" />
  </div>;
}
