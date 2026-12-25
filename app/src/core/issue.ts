// From the client's yes to the finished book: whether the design is still the one that was approved, what the book lacks before anybody is asked, and what a book that was made says about itself.
// Only a person approves. server/issues.ts makes the books, share/book.ts what is in them.
import { liveParts } from './amounts.ts';
import { approvedJob } from './approve.ts';
import { behind, behindWords } from './assembly.ts';
import { designOnly } from './changes.ts';
import { planDays } from './days.ts';
import { findings, tryLayout } from './findings.ts';
import { fixtureProblems } from './fixtures.ts';
import { type Approval, type Job, type Material } from './job.ts';
import { agreements, jobMarks, standing } from './marks.ts';
import { agreedOf, compare } from './orders.ts';
import { priceOf } from './price.ts';
import type { Catalog } from './products.ts';
import { isStandIn } from './sheeted.ts';
import { tapeFirst } from './taped.ts';
import { jobTakeoff } from './takeoff.ts';
import { usedIn } from './warranty.ts';
import { plural } from './words.ts';

/** What a client would see as different between two designs, and the surfaces it is on. */
export const differs = (was: Job, now: Job) => compare(designOnly(was), designOnly(now));

/** What the client said yes to, the first time first. A change order counts from the approval it was written on. */
const yeses = (job: Job): Approval[] => { const all = agreements(job).filter(a => a.role === 'client'), orders = job.orders ?? [], own = (id: string) => orders.filter(o => o.contract === id).map(o => o.id); return job.approvals.flatMap(a => { const later = own(a.id); return all.filter(x => x.id === a.id || later.includes(x.id)); }); };
/** The client's latest yes, when the whole design still answers to it: every surface piece by piece, the products, the fixtures and the work. Null when something is different, new or gone.
 *  A design they had agreed to before that is not approved any more; only a yes to some of the surfaces takes nothing back. */
export function approvalNow(job: Job): Approval | null {
  const all = yeses(job); if (!all.length) return null;
  const marks = jobMarks(job); if (!marks.size) return null;
  for (const a of all.toReversed()) {
    try {
      const was = approvedJob(a);
      if (standing(job, a, marks).every(s => s.state === 'same') && !differs(was, job).changes.length) return a;
      if (new Set(was.layers.map(l => l.surface)).size === a.surfaces.length) return null;
    } catch { return null; }
  }
  return null;
}
/** What changed since the client last said yes; null when they never did, empty when nothing did. */
export function sinceYes(job: Job, now = approvalNow(job)): { approval: Approval; changes: string[] } | null {
  if (now) return { approval: now, changes: [] };
  const last = yeses(job).at(-1); if (!last) return null;
  let changes: string[]; try { changes = differs(approvedJob(last), job).changes; } catch { changes = []; }
  return { approval: last, changes: changes.length ? changes : ['Pieces of tile fall differently, or not every surface was part of the approval'] };
}
/** The sum the client agreed to, where the price worked out today is another one: rates or prices changed, or tile was bought. */
export function otherPrice(job: Job): { agreed: number; now: number } | null {
  const agreed = agreedOf(job)?.total ?? null, now = priceOf(job).total;
  return agreed === null || Math.abs(agreed - now) < 0.005 ? null : { agreed, now };
}

/** A step from a blank job to a book worth approving. `open`: the book can be made, and says that this is not settled. */
export type Need = { step: string; state: 'done' | 'open' | 'missing'; text: string; /** Who can answer it: only the user, or whoever works in the app. */ who: 'user' | 'app'; /** The MCP tool for it. */ tool: string };
const few = (names: string[], most = 4) => names.length > most ? `${names.slice(0, most).join('; ')}; and ${names.length - most} more` : names.join('; ');

/** The steps of a job in the order they are done, each with what is there or what is still missing. */
export function bookNeeds(job: Job, c: Catalog): Need[] {
  const out: Need[] = [], add = (step: string, state: Need['state'], text: string, tool: string, who: Need['who'] = 'app') => { out.push({ step, state, text, tool, who }); };
  if (!job.surfaces.length) { add('Space', 'missing', 'No surfaces yet.', 'add_space'); return out; }
  const tape = tapeFirst(job), laid = new Set(job.layers.map(l => l.surface)), bare = job.surfaces.filter(s => !laid.has(s.id));
  if (tape) add('Space', 'open', tape, 'renovation', 'user');
  else if (!job.site.sizes.length) add('Space', 'open', `${plural(job.surfaces.length, 'surface')}, by the sizes that were entered. No size is noted as measured on site.`, 'measure_space', 'user');
  else add('Space', 'done', `${plural(job.surfaces.length, 'surface')}, with sizes measured on site.`, 'measure_space');
  if (!laid.size) { add('Design', 'missing', 'No tile is laid yet.', 'lay_tile'); return out; }
  add('Design', bare.length ? 'open' : 'done', bare.length ? `Without tile: ${few(bare.map(s => s.name))}.` : 'Every surface has its tile.', 'lay_tile');
  const generic = (usedIn(job) as Material[]).filter(isStandIn);
  add('Products', generic.length ? 'open' : 'done', generic.length ? `Still stand-ins and not real products: ${few(generic.map(m => m.name))}.` : 'Every material is a product that somebody chose.', 'find_products');
  let stale = ''; try { const b = behind(job, c); if (b) stale = `Not counted yet, because it was drawn later: ${behindWords(b)}.`; } catch { /* what cannot be laid out is said under Checks */ }
  add('Behind the tile', !job.build || stale ? 'open' : 'done', !job.build ? 'What goes between the framing and the tile is not chosen.' : stale || 'Boards, membrane, mortar and grout are chosen and counted.', 'build_up');
  if (job.surfaces.some(s => s.wet)) { const chosen = liveParts(job).some(p => p.fixture && p.count > 0); add('Fixtures and glass', chosen ? 'done' : 'open', chosen ? 'Chosen, with their holes in the tile.' : 'No valve, shower head or glass is chosen. Leave it so when the client brings their own.', 'choose_fixtures', chosen ? 'app' : 'user'); }
  const wrong = job.surfaces.flatMap(s => findings(job, s, tryLayout(job, s)).wrong.map(t => `${s.name}: ${t}`)).filter(t => !t.endsWith('See Client.')), loose = fixtureProblems(job).filter(x => x.surface === null).map(x => x.text), gaps = jobTakeoff(job).gaps, all = [...wrong, ...loose, ...gaps];
  add('Checks', all.length ? 'open' : 'done', all.length ? `${plural(all.length, 'point')} to settle. ${few(all.map(t => t.replace(/\.$/, '')), 3)}.` : 'Nothing found to correct.', 'check_job');
  const priced = job.offer.labor.length > 0 || job.offer.lines.length > 0, price = priced ? priceOf(job) : null;
  add('Price', !price || price.missing.length ? 'open' : 'done', !price ? 'No price yet. It needs the contractor’s own rates and the prices of the materials.' : price.missing.length ? `Without a price: ${few(price.missing)}.` : 'Every line has its price.', 'price_job', 'user');
  const plan = job.plan, days = plan ? planDays(job, plan) : null, when = !!plan?.start && !days?.missing.length;
  add('Days', when ? 'done' : 'open', when ? 'The days are planned.' : !plan ? 'No work plan yet: it needs the first day and the speed of the crew.' : !plan.start ? 'The work plan has no first day.' : 'Some work in the plan has no time yet.', 'work_plan', 'user');
  const said: [string, string][] = [['the client’s name', job.client], ['the contractor’s name and address', job.offer.from], ['what is not included', job.offer.excludes], ['the conditions', job.offer.terms]], blank = said.filter(([, v]) => !v.trim()).map(([k]) => k);
  add('Names and conditions', blank.length ? 'open' : 'done', blank.length ? `Not entered: ${blank.join(', ')}.` : 'Client, contractor, conditions and what is not included are there.', blank.includes('the client’s name') ? blank.length > 1 ? 'edit_job for the client and price_job for the rest' : 'edit_job' : 'price_job', 'user');
  return out;
}

export const COPIES = ['complete', 'client', 'installer', 'buyer'] as const;
export type CopyOf = typeof COPIES[number];
/** A book as it was made after an approval. It is never changed: a later approval makes the next one. */
export type Issue = { number: number; /** The approval or change order it was made for. */ agreement: string; by: string; /** The day of the approval: 2026-12-25. */ on: string; version: string; /** When it was made, as an ISO time; null until it is. */ made: string | null; state: 'making' | 'ready' | 'failed'; problem: string; files: { copy: CopyOf; name: string; pages: number }[] };
export type Shelf = { /** Newest first. */ issues: Issue[]; /** The folder they are in. */ folder: string };
/** The newest finished book, and whether the job is still what it shows. Null when none was made. */
export function newest(job: Job, issues: Issue[], yes = approvalNow(job)): { issue: Issue; current: boolean } | null { const issue = issues.find(i => i.state === 'ready'); return issue ? { issue, current: yes?.id === issue.agreement } : null; }
