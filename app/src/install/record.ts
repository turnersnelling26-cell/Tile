// The as-built record on paper: approvals, sizes measured on site, work done, lots used, and the punch list. All of it as the user entered it.
import type { Approval, Job } from '../core/job.ts';
import { agreements, jobMarks, standing, type Standing } from '../core/marks.ts';
import { judge } from '../core/flat.ts';
import { plural } from '../core/words.ts';
import { escape as e } from '../make/cutfile.ts';
import { siteSizes } from './setout.ts';
import { short } from './sheet.ts';

export const ROLE_WORDS: Record<Approval['role'], string> = { client: 'client', designer: 'designer', installer: 'installer', other: 'other' };
const STATE_WORDS: Record<Standing['state'], string> = { same: 'As approved', changed: 'Changed since approval', gone: 'Removed since approval', new: 'Not part of the approval', broken: 'Cannot be laid out now' };
/** One line for each way the surfaces of an approval stand today. */
export const standingLines = (list: Standing[]): { state: Standing['state']; text: string }[] =>
  (['same', 'changed', 'broken', 'gone', 'new'] as const).flatMap(state => { const own = list.filter(s => s.state === state); return own.length ? [{ state, text: `${STATE_WORDS[state]}: ${own.map(s => s.name).join(', ')}.` }] : []; });

export function agreedHtml(job: Job): string {
  if (!job.approvals.length) return '';
  // Once a change order was agreed on an approval, the surfaces are held against the latest of them.
  const marks = jobMarks(job), later = (a: Approval) => (job.orders ?? []).filter(o => o.contract === a.id && o.state === 'agreed'), all = job.approvals.flatMap(a => { const own = later(a).sort((x, y) => x.number - y.number); return [{ a, last: !own.length }, ...own.map((o, i) => ({ a: agreements(job).find(x => x.id === o.id)!, last: i === own.length - 1 }))]; });
  return `<ul>${all.map(({ a, last }) => `<li>${e(a.by)} (${ROLE_WORDS[a.role]}), ${a.on}.${a.note ? ` ${e(a.note)}` : ''}${(last ? standingLines(standing(job, a, marks)) : []).map(l => `<br><span${l.state === 'same' ? '' : ' class="bad"'}>${e(l.text)}</span>`).join('')}</li>`).join('')}</ul><p class="soft">As recorded in the job file. That is a note of what was said, not a signature.</p>`;
}

export type SizeRow = { surface: string; what: string; /** What the drawing says now; null when it no longer has this size. */ drawn: number | null; measured: number; /** The drawing said something else when this was measured. */ moved: boolean };
/** Every measured size next to the drawing as it is now. */
export const measuredSizes = (job: Job): SizeRow[] => job.surfaces.flatMap(s => {
  const known = siteSizes(s);
  return job.site.sizes.filter(m => m.surface === s.id).map(m => { const now = known.find(k => k.check === m.check); return { surface: s.name, what: now?.what ?? `${m.check} (no longer in the drawing)`, drawn: now?.size ?? null, measured: m.measured, moved: !now || Math.abs(now.size - m.drawn) > 0.05 }; });
});
export const isRecorded = (job: Job): boolean => Object.values(job.site).some(l => Array.isArray(l) ? l.length > 0 : l.finished !== null || l.promise.trim() !== '');

export function recordHtml(job: Job): string {
  const u = job.units, { work, lots, punch, level, photos } = job.site, sizes = measuredSizes(job), where = (id: string | null) => e(id === null ? 'Whole job' : job.surfaces.find(s => s.id === id)!.name);
  const table = (head: string[], rows: string[][], none: string) => rows.length ? `<table><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>` : `<p>${none}</p>`;
  const open = punch.filter(p => p.done === null).length, difference = (d: number) => Math.abs(d) < 0.05 ? 'none' : `${short(Math.abs(d), u)} ${d > 0 ? 'more' : 'less'}`;
  return `<h3>Measured on site (${u})</h3>${table(['Surface', 'Size', 'In the drawing', 'Measured', 'Difference'], sizes.map(s => [e(s.surface), `${e(s.what)}${s.moved ? ' <span class="bad">drawing changed since</span>' : ''}`, s.drawn === null ? '' : short(s.drawn, u), short(s.measured, u), s.drawn === null ? '' : difference(s.measured - s.drawn)]), 'Nothing measured yet.')}
${level.length ? `<h3>Flat and level</h3>${table(['Date', 'Where', 'Found', `Your limit (${u})`, ''], level.map(r => { const j = judge(job, r); return [r.on, where(r.surface), e(j.what), j.limit === null ? '' : short(j.limit, u), j.over ? '<span class="bad">over the limit</span>' : j.limit === null ? '' : 'within it']; }), '')}` : ''}
<h3>Work done</h3>${table(['Date', 'Where', 'What', 'By', 'Note'], work.toSorted((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : 0).map(w => [w.on, where(w.surface), e(w.what), e(w.by), e(w.note)]), 'Nothing entered yet.')}
<h3>Materials used</h3>${table(['Material', 'Lot or shade', 'Note'], lots.map(l => [e(job.materials.find(m => m.id === l.material)!.name), e(l.lot), e(l.note)]), 'No lot numbers entered yet.')}
<h3>Punch list${punch.length ? `: ${open ? `${plural(open, 'point')} open` : 'all done'}` : ''}</h3>${table(['Where', 'What', 'For', 'Found', 'Done'], punch.map(p => [where(p.surface), e(p.text), e(p.by), p.found, p.done ?? '<span class="write"></span>']), 'Nothing on it.')}${photos.length ? `\n<h3>Photos</h3><div class="photos">${photos.map(p => `<figure><img src="${p.jpeg}" alt=""><figcaption>${p.on}. ${where(p.surface)}.${p.note ? ` ${e(p.note)}` : ''}</figcaption></figure>`).join('')}</div>` : ''}`;
}
