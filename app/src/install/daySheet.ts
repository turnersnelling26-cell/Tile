// The work plan on paper: each day with its work, what to bring and what dries; for the client only which part is when.
import { workshopTime, type Workshop } from '../core/making.ts';
import { beginWords, dated, daysOffIn, dayWords, hourWords, phases, planDays, daysLine, TASK_WORDS, whenWords, workWords, type Days, type Wait } from '../core/days.ts';
import type { Job, WorkPlan } from '../core/job.ts';
import { plural } from '../core/words.ts';
import { escape as e } from '../make/cutfile.ts';

export const PLAN_NOTES = ['One crew, one thing after the other. The speeds are the ones you entered.', 'Waiting times are the longest that the maker’s sheet names, mostly for about 70 °F. Cold and damp make them longer: the sheet and the feel of the work decide, not this plan.'];
const day = (t: number) => Math.floor(t / 24 + 1e-6);
/** Seen from the evening of day `at`. */
export const waitWords = (w: Wait, plan: WorkPlan, at: number): string => `${w.what}: ${hourWords(w.hours)}, until ${day(w.until) === at ? 'late that evening' : whenWords(plan, day(w.until))}`;
/** What is still to be typed for tile that is painted or printed. */
export const makingGaps = (p: Days): string[] => p.workshop.flatMap(w => w.making.missing.length ? [`${w.making.p.name}, before the tile can be made in time: ${w.making.missing.join('; ')}.`] : []);
/** A line for each decorated tile: when it has to be begun, and when it has to be there. */
export const workshopRow = (w: Workshop, plan: WorkPlan): { name: string; begin: string; time: string; ready: string } => ({ name: `${w.making.p.name}, ${w.making.made} tiles`, begin: w.begin === null ? 'Not known yet' : beginWords(plan, w.begin).replace(/^./, c => c.toUpperCase()), time: w.begin === null ? '' : workshopTime(w), ready: `Before work on ${whenWords(plan, w.ready)}` });
export const WORKSHOP_NOTE = 'Made before the tile on site is set. Whoever paints is taken to have time for it beside the work on site. Leave more time: a test that fails is made again. Have the blanks and the colors there when it begins.';
/** What has to be entered or found out before the plan can be trusted. */
export const planGaps = (p: Days): string[] => [...p.missing.length ? [`No time is entered for: ${p.missing.map(t => (p.steps.find(s => s.task === t)?.name ?? TASK_WORDS[t].name).toLowerCase()).join(', ')}. ${p.timed ? 'The plan counts none, so it takes longer than it says.' : 'The days here only show the order of the work and what has to dry.'}`] : [], ...makingGaps(p), ...p.open];

export function planSection(job: Job, given: WorkPlan): string {
  const p = planDays(job, given), plan = dated(given, p), gaps = planGaps(p), said = [...new Map([...p.steps.flatMap(s => s.after), ...p.ready, ...p.steam].map(w => [`${w.what}/${w.says}`, w])).values()];
  if (!p.steps.length) return '';
  return `<section data-plan=""><h2>Work plan</h2><p><b>${e(daysLine(plan, p))}</b></p>${PLAN_NOTES.map(t => `<p class="soft">${e(t)}</p>`).join('')}${gaps.length ? `<ul class="bad">${gaps.map(t => `<li>${e(t)}</li>`).join('')}</ul>` : ''}
${p.recess.length ? `<h3>Entrance without a curb</h3><ul data-recess="">${p.recess.map(t => `<li>${e(t)}</li>`).join('')}</ul>` : ''}
${p.workshop.length ? `<h3>Decorated tile, made beforehand</h3><table data-workshop=""><tr><th>Tile</th><th>Begin</th><th>It takes</th><th>To be ready</th><th>Done</th></tr>${p.workshop.map(w => { const r = workshopRow(w, plan); return `<tr><td>${e(r.name)}</td><td><b>${e(r.begin)}</b></td><td>${e(r.time)}</td><td>${e(r.ready)}</td><td>☐</td></tr>`; }).join('')}</table><p class="soft">${WORKSHOP_NOTE}</p>` : ''}
<table data-days=""><tr><th>Day</th><th>Work</th><th>On site that morning</th><th>Dries after it</th><th>Done</th></tr>${p.days.map(d => `<tr><td style="white-space:nowrap;padding-right:5mm"><b>${d.number}</b>${d.date ? `<br>${e(dayWords(d.date)).replace(', ', ',<br>')}` : ''}</td><td>${d.work.map(w => e(workWords(w))).join('<br>') || '<span class="soft">Nothing to do on this job</span>'}</td><td>${d.bring.map(b => `<div style="padding-left:3mm;text-indent:-3mm">${e(b.name)}: <b>${e(b.amount)}</b></div>`).join('')}</td><td>${d.drying.map(w => e(waitWords(w, plan, d.at))).join('<br>')}</td><td>☐</td></tr>`).join('')}</table>
${said.length ? `<h3>Where the waiting times come from</h3><table data-waits=""><tr><th>What waits</th><th>In the words of the sheet</th><th>Read in</th></tr>${said.map(w => `<tr><td>${e(w.what)}</td><td>${e(w.says)}</td><td>${e(w.source)}</td></tr>`).join('')}</table>` : ''}
${offWords(plan, p) ? `<p data-off="">${e(offWords(plan, p))}</p>` : ''}<p class="soft">Amounts are for the whole job, at the day a product is first needed.</p></section>`;
}

/** Said under the days; empty where nobody has a day off in them. */
export const offWords = (plan: WorkPlan, p: Pick<Days, 'days'>): string => { const off = daysOffIn(plan, p); return off.length ? `Days off, on which nobody works: ${off.map(dayWords).join('; ')}.` : ''; };
/** Whether the client can be told days: they need a first day, and every time. */
export const tellable = (plan: WorkPlan, p: Days): boolean => !!plan.start && !p.missing.length && p.days.length > 0;
/** The days in one line for the client; null while the plan has gaps. Days on which something only dries are not working days, and a first day on a weekend is not one either. */
export function daysToClient(job: Job): string | null {
  const plan = job.plan, p = plan ? planDays(job, plan, { bring: false }) : null; if (!plan || !p || p.missing.length || !p.days.length) return null;
  const n = p.days.filter(d => d.work.length).length, first = p.days[0], last = p.days.at(-1)!, water = p.ready[0];
  return `${plural(n, 'working day')}${!plan.start ? ', with the first day still to be agreed' : n === 1 ? `, ${whenWords(plan, first.at)}` : `, starting ${whenWords(plan, first.at)}, done ${whenWords(plan, last.at)}`}${plan.start && water ? `. Water in the shower from ${whenWords(plan, day(water.until))}` : ''}`;
}
export function clientPlan(job: Job, plan: WorkPlan): string {
  const p = planDays(job, plan);
  if (!tellable(plan, p)) return '<p class="bad">The days are not set yet.</p>';
  const from = (t: number) => e(whenWords(plan, t)), still = p.days.filter(d => !d.work.length), water = p.ready[0], steam = p.steam[0], hot = job.surfaces.some(s => s.steam);
  return `<h2>When we work</h2><table data-phases=""><tr><th>Work</th><th>Days</th></tr>${p.workshop.flatMap(w => w.begin === null ? [] : [`<tr><td>Making your tile: ${e(w.making.p.name)}</td><td>${from(w.begin)}${w.ready - 1 > w.begin ? ` to ${from(w.ready - 1)}` : ''}</td></tr>`]).join('')}${phases(p).map(x => `<tr><td>${e(x.name)}</td><td>${from(x.from)}${x.to > x.from ? ` to ${from(x.to)}` : ''}</td></tr>`).join('')}</table>
${water ? `<p><b>Please keep water out of the shower until ${from(day(water.until))}.</b> The grout and sealant need that time to cure.</p>` : ''}${steam ? `<p><b>Please do not turn on the steam before ${from(day(steam.until))}.</b> The grout needs longer for steam than for water.</p>` : hot ? '<p><b>Please do not turn on the steam before we tell you that you can.</b></p>' : ''}${still.length ? `<p>Something has to dry on ${still.map(d => from(d.at)).join(' and ')}: nobody works then.</p>` : ''}${offWords(plan, p) ? `<p>${e(offWords(plan, p))}</p>` : ''}
<p class="soft">These days are our plan, not a promise: mortar, membrane and grout dry more slowly when it is cold or damp, and what is found behind old tile can take longer.</p>`;
}
