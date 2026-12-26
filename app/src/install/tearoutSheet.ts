// Taking out the old, on paper: what comes out of where, how heavy it is, what to look out for, and the order of work with boxes to tick.
import type { Job } from '../core/job.ts';
import { tapeFirst } from '../core/taped.ts';
import { BEHIND_WORDS, COVER_WORDS, HAUL_WORDS, TEAROUT_NOTES, tearoutAsks, tearoutOf, tearoutSteps, weightWords, type Gain, type OldRow, type TearoutSum } from '../core/tearout.ts';
import { formatArea, formatCut, formatLength } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { escape as e } from '../make/cutfile.ts';

export const oldWords = (r: OldRow): string => [r.cover === 'none' ? '' : COVER_WORDS[r.cover].name, r.behind === 'stays' ? '' : BEHIND_WORDS[r.behind].name.toLowerCase()].filter(Boolean).join(' on ') || 'nothing comes out';
/** The whole of it in one line. */
export function tearoutLine(job: Job, s: TearoutSum): string {
  const u = job.units, t = job.tearout!, parts = [s.walls > 0 ? `${formatArea(s.walls, u)} of wall` : '', s.floors > 0 ? `${formatArea(s.floors, u)} of floor` : '', s.out.length ? s.out.map(x => x.count > 1 ? `${x.count} × ${x.name.toLowerCase()}` : x.name.toLowerCase()).join(', ') : ''].filter(Boolean);
  if (!parts.length) return 'Nothing comes out yet.';
  return `${parts.join(', ')}: about ${weightWords(s.kg, u)}${s.bags ? `, ${plural(s.bags, 'bag')} of up to ${weightWords(t.bag, u)}` : ''}.`;
}
/** How a wall moves, or two walls apart from each other. */
export function gainRow(job: Job, g: Gain): [string, string, string, string] {
  const len = (mm: number) => `${mm < 0 ? '−' : ''}${formatCut(Math.abs(mm), job.units)}`;
  return [g.name, g.now === null ? '' : len(g.now), len(g.open), g.done === null ? '' : len(g.done)];
}
export const BOARD_WORDS = 'Measure when the new board is up, before any tile is cut.';
/** Whether the drawing ends at the old tile or at the new board. */
const drawnTo = (job: Job) => { const all = job.scans ?? [], n = all.filter(s => s.board).length; return !n ? 'The drawings end at the old tile.' : n === all.length ? 'The drawings end at the new board.' : `The drawings end at the new board in ${all.filter(s => s.board).map(s => s.name).join(', ')}, and at the old tile elsewhere.`; };
export const GAIN_HEAD = ['', 'Now, tile to tile', 'With the old out', 'With the new tile on'] as const;

/** One sentence before anything that is cut or ordered by, while sizes are only from a video. */
export const tapeHtml = (job: Job): string => { const t = tapeFirst(job); return t ? `<p class="bad" data-tape-first="">${e(t)}</p>` : ''; };

export function tearoutSection(job: Job): string {
  const t = job.tearout, s = tearoutOf(job); if (!t || !s) return '';
  const u = job.units, len = (mm: number) => formatLength(mm, u);
  return `<section data-tearout=""><h2>Taking out the old</h2><p><b>${e(tearoutLine(job, s))}</b> ${HAUL_WORDS[t.haul]}.</p>${s.unweighed.length ? `<p class="soft">Not in the weight, because it is not known: ${e(s.unweighed.join(', '))}.</p>` : ''}
${s.warnings.map(w => `<p class="bad">${e(w.text)} <span class="soft">${e(w.source)}</span></p>`).join('')}${(asks => asks.length ? `<h3>To settle first</h3><ul class="bad" data-asks="">${asks.map(x => `<li>☐ ${e(x)}</li>`).join('')}</ul>` : '')(tearoutAsks(job, t))}
<table><tr><th>Where</th><th>What comes out</th><th class="n">Area</th><th class="n">Thickness</th><th class="n">Weight, about</th><th>Found when opened</th></tr>${s.rows.map(r => `<tr><td>${e(r.name)}</td><td>${e(oldWords(r))}</td><td class="n">${formatArea(r.now, u)}</td><td class="n">${len(r.deep)}</td><td class="n">${r.kg === null ? 'not known' : weightWords(r.kg, u)}</td><td><span class="write"></span></td></tr>`).join('')}</table>
${s.out.length + s.kept.length ? `<h3>Fixtures</h3><table><tr><th>What</th><th class="n">How many</th><th>What happens to it</th></tr>${[...s.kept, ...s.out].map(x => `<tr><td>${e(x.name)}</td><td class="n">${x.count}</td><td>${x.keep ? 'Set aside and put back' : 'Goes out'}</td></tr>`).join('')}</table>` : ''}
${s.gains.length ? `<h3>How the room changes</h3><table data-gains=""><tr>${GAIN_HEAD.map((h, i) => `<th${i ? ' class="n"' : ''}>${h}</th>`).join('')}</tr>${s.gains.map(g => `<tr>${gainRow(job, g).map((c, i) => `<td${i ? ' class="n"' : ''}>${e(c)}</td>`).join('')}</tr>`).join('')}</table><p class="soft">Reckoned with a new board of ${len(t.board)}. ${e(drawnTo(job))} ${BOARD_WORDS}</p>` : ''}
<h3>In this order</h3><ol>${tearoutSteps(t, s).map(x => `<li>☐ ${e(x)}</li>`).join('')}</ol>
<p>Found behind the old tile, to be repaired: <span class="write"></span></p>${TEAROUT_NOTES.map(n => `<p class="soft">${e(n)}</p>`).join('')}</section>`;
}
