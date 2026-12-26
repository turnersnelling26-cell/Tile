// The order of setting on paper: which surface comes after which, what each is cut to, and how long to wait before grout, sealant and water.
import { hourWords, planDays, type Wait } from '../core/days.ts';
import type { Job, Surface } from '../core/job.ts';
import { setOrder } from '../core/order.ts';
import { escape as e } from '../make/cutfile.ts';

export const ORDER_NOTES = ['This follows from the corners of the drawing: tile that runs behind goes first, and tile that stops against it or laps over it comes after and is cut to it.', 'Measure those cuts when the tile they meet is set.', 'Where the corners leave the order open, it is our own.'];
export const PART_WORDS = { all: '', upper: 'All but the lowest row, on a straight board fixed level.', lowest: 'The lowest row, cut down to the floor tile.' } as const;
export const LATER = 'Not set yet: hold a tile of it in place, with its joint, and cut to that.';

/** The same as lines of text. */
export const orderLines = (job: Job): string[] => setOrder(job).map((t, i) => `${i + 1}. ${t.surface.name}${t.part === 'all' ? '' : t.part === 'upper' ? ', all but the lowest row' : ', the lowest row'}${t.to.length ? `: cut to ${t.to.map(s => s.name).join('; ')}` : ''}${t.later.length ? ` (${t.later.map(s => s.name).join('; ')} comes later: hold a tile of it in place and cut to that)` : ''}`);

/** Nothing for a single surface: its own sheet says all. `list` holds the sheets with their numbers. */
export function orderSection(job: Job, list: { surface: Surface; number: number }[]): string {
  const number = new Map(list.map(s => [s.surface.id, s.number])), turns = setOrder(job).filter(t => number.has(t.surface.id)); if (turns.length < 2) return '';
  const { steps, ready, open } = planDays(job), after = (task: string): Wait[] => steps.find(s => s.task === task)?.after ?? [], seen = new Set<string>();
  const waits = ([['Grouting', after('grout')], ['Sealant', after('seal')], ['Sealing the stone', after('stone')], ['Water in the shower', ready]] as const).flatMap(([before, all]) => all.filter(w => { const key = `${before}/${w.says}`; return !seen.has(key) && !!seen.add(key); }).map(w => ({ before, w })));
  return `<section data-order=""><h2>Order of setting the tile</h2><p>${ORDER_NOTES.map(e).join(' ')}</p>
<table data-turns=""><tr><th>Done</th><th></th><th>What to set</th><th>Cut to the tile of</th><th class="n">Sheet</th></tr>${turns.map((t, i) => `<tr><td>☐</td><td>${i + 1}.</td><td><b>${e(t.surface.name)}</b>${PART_WORDS[t.part] ? `<br>${e(PART_WORDS[t.part])}` : ''}</td><td>${t.to.map(s => `<div>${e(s.name)}</div>`).join('')}${t.later.length ? `${t.later.map(s => `<div>${e(s.name)}</div>`).join('')}<div class="bad">${e(LATER)}</div>` : ''}</td><td class="n">${number.get(t.surface.id)}</td></tr>`).join('')}</table>
<div class="cut" style="border:0;padding:0"><h3>After the tile</h3>${waits.length ? `<table data-after=""><tr><th>Before</th><th>How long to wait</th><th>In the words of the sheet</th></tr>${waits.map(({ before, w }) => `<tr><td>${before}</td><td>${e(hourWords(w.hours))}</td><td>${e(w.says)}</td></tr>`).join('')}</table>` : ''}
${open.length ? `<ul class="soft">${open.map(t => `<li>${e(t)}</li>`).join('')}</ul>` : ''}<p>Grout stays out of the joints that get sealant. Fixtures, glass and door come last, by their makers’ instructions.</p></div></section>`;
}
