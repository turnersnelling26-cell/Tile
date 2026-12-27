// From the client's yes to the finished book: whether the design is still the one that was approved, what the book lacks before anybody is asked, and what a book that was made says about itself.
// Only a person approves. server/issues.ts makes the books, share/book.ts what is in them.
import { bounds } from './geometry.ts';
import { liveParts } from './amounts.ts';
import { approve, approvedJob } from './approve.ts';
import { behindWords, outOfDate } from './assembly.ts';
import { designOnly } from './changes.ts';
import { planDays } from './days.ts';
import { findings, tryLayout } from './findings.ts';
import { fixtureProblems } from './fixtures.ts';
import { type Approval, type Job, type Material } from './job.ts';
import { FormatError } from './schema.ts';
import { agreements, jobMarks, standing } from './marks.ts';
import { agreedOf, compare, dateWords } from './orders.ts';
import { priceOf } from './price.ts';
import type { Catalog } from './products.ts';
import { isStandIn } from './sheeted.ts';
import { tapeFirst } from './taped.ts';
import { jobTakeoff } from './takeoff.ts';
import { usedIn } from './warranty.ts';
import { money, plural } from './words.ts';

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

/** The square in the middle of four slopes is the drain itself. */
const allDrain = (s: Job['surfaces'][number]): boolean => { const b = bounds([s.outline]); return s.openings.some(o => { if (o.type !== 'drain') return false; const d = bounds([o.outline]); return d.x0 <= b.x0 + 1 && d.y0 <= b.y0 + 1 && d.x1 >= b.x1 - 1 && d.y1 >= b.y1 - 1; }); };
/** What the build-up of a job really has, by kind: a dry backsplash on drywall has no boards and no membrane, and a page to approve must not say so. */
function behindThere(job: Job): string {
  const roles = job.parts.flatMap(p => p.role && p.count > 0 ? [p.role] : []), used = usedIn(job) as Material[], sealed = job.surfaces.some(s => s.waterproofing) || roles.some(r => /membrane|waterproof/.test(r));
  const there = [[roles.some(r => /board/.test(r) && !/screw|tape/.test(r)), 'boards'], [sealed, 'membrane'], [used.some(m => m.type === 'mortar'), 'mortar'], [used.some(m => m.type === 'grout'), 'grout']].filter(([has]) => has).map(([, name]) => name as string);
  return there.length ? `${there.length > 1 ? `${there.slice(0, -1).join(', ')} and ${there.at(-1)}` : there[0]} ${there.length > 1 ? 'are' : 'is'}`.replace(/^./, c => c.toUpperCase()) : 'What it needs is';
}
/** The steps of a job in the order they are done, each with what is there or what is still missing. */
export function bookNeeds(job: Job, c: Catalog): Need[] {
  const out: Need[] = [], add = (step: string, state: Need['state'], text: string, tool: string, who: Need['who'] = 'app') => { out.push({ step, state, text, tool, who }); };
  if (!job.surfaces.length) { add('Space', 'missing', 'No surfaces yet.', 'add_space'); return out; }
  const tape = tapeFirst(job), laid = new Set(job.layers.map(l => l.surface)), bare = job.surfaces.filter(s => !laid.has(s.id) && s.type !== 'countertop' && !allDrain(s));
  if (tape) add('Space', 'open', tape, 'renovation', 'user');
  else if (!job.site.sizes.length) add('Space', 'open', `${plural(job.surfaces.length, 'surface')}, by the sizes that were entered. No size is noted as measured on site.`, 'measure_space', 'user');
  else add('Space', 'done', `${plural(job.surfaces.length, 'surface')}, with sizes measured on site.`, 'measure_space');
  if (!laid.size) { add('Design', 'missing', 'No tile is laid yet.', 'lay_tile'); return out; }
  add('Design', bare.length ? 'open' : 'done', bare.length ? `Without tile: ${few(bare.map(s => s.name))}.` : 'Every surface has its tile.', 'lay_tile');
  const generic = (usedIn(job) as Material[]).filter(isStandIn);
  add('Products', generic.length ? 'open' : 'done', generic.length ? `Still stand-ins and not real products: ${few(generic.map(m => m.name))}.` : 'Every material is a product that somebody chose.', 'find_products');
  let stale = ''; try { const b = outOfDate(job, c); if (b) stale = [b.lines.length ? `Not counted yet, because it was drawn later: ${behindWords(b)}.` : '', b.extra.length ? `Still counted, though it is no longer in the drawing: ${b.extra.map(x => x.name).join(', ')}.` : ''].filter(Boolean).join(' '); } catch { /* what cannot be laid out is said under Checks */ }
  add('Behind the tile', !job.build || stale ? 'open' : 'done', !job.build ? 'What goes between the framing and the tile is not chosen.' : stale || `${behindThere(job)} chosen and counted.`, 'build_up');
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
export type Shelf = { /** Newest first. */ issues: Issue[]; /** The folder they are in. */ folder: string; /** The papers for the client's approval, newest first. */ papers: Paper[]; /** The folder those are in. */ sent: string };
/** The newest finished book, and whether the job is still what it shows. Null when none was made. */
export function newest(job: Job, issues: Issue[], yes = approvalNow(job)): { issue: Issue; current: boolean } | null { const issue = issues.find(i => i.state === 'ready'); return issue ? { issue, current: yes?.id === issue.agreement } : null; }

/** How the client gave their answer to a paper they had at home. */
export const HOWS = { person: 'in person', message: 'by text or email', signed: 'on the signed paper', phone: 'by phone' } as const;
export type How = keyof typeof HOWS;
/** What the client said to a paper, written down by a person. */
export type Answer = { said: 'yes' | 'changes'; by: string; /** The day they said it: 2026-12-25. */ on: string; how: How; /** In their own words; may be empty after a yes. */ words: string; /** The approval in the job that a yes became; null for changes. */ approval: string | null };
/** “For your approval” as it was made: a short PDF for the client, with the job of that moment kept beside it. The app sends nothing, so whether it went out is only known from an answer. */
export type Paper = { number: number; version: string; /** The day on it. */ on: string; made: string | null; state: 'making' | 'ready' | 'failed'; problem: string; file: string; pages: number; /** The price a yes agrees to; null when it has none, or not all of it. */ total: number | null; answer: Answer | null };
/** Whether the client sees a price: somebody worked one out, and it is not switched off. */
export const showsPrice = (job: Job): boolean => job.offer.showPrice && (job.offer.labor.length > 0 || job.offer.lines.length > 0);
/** The price a client can say yes to: shown, and with nothing left out of it. Null when there is none, and a yes is one to the design alone. */
export function askedPrice(job: Job): number | null { if (!showsPrice(job)) return null; const p = priceOf(job); return p.missing.length || p.gaps.length ? null : p.total; }
/** What is different between the job on a paper and the job now, as the client would see it. Empty when a yes to that paper is a yes to the job as it is. */
export function sincePaper(was: Job, now: Job): string[] {
  const out = differs(was, now).changes, [a, b] = [was, now].map(j => showsPrice(j) ? money(priceOf(j).total, j.currency) : 'none shown');
  if (a !== b) out.push(`Price: ${a} → ${b}`);
  for (const [k, words] of [['excludes', 'What is not included'], ['terms', 'The conditions']] as const) if (was.offer[k].trim() !== now.offer[k].trim()) out.push(`${words}: written differently`);
  return out;
}
/** Why no paper can go to the client for this job, in words for the contractor; empty when one can. */
export function noPaper(job: Job, marks = jobMarks(job)): string {
  const broken = [...marks].filter(([, m]) => !m).map(([id]) => job.surfaces.find(s => s.id === id)!.name);
  return !marks.size ? 'No tile is laid yet, so there is nothing to ask the client about.' : broken.length ? `Cannot be laid out, so the client cannot be asked yet: ${few(broken)}.`
    // A design that was approved before it had a price can go out once more, for the price.
    : approvalNow(job) && (agreedOf(job)?.total != null || askedPrice(job) === null) ? 'The design is approved already as it is.' : agreedOf(job)?.total != null ? 'A price was agreed on already, so a change needs a change order, which has a paper of its own.' : '';
}
/** The answer to a paper, checked. */
export function readAnswer(x: unknown, today: string): Pick<Answer, 'said' | 'by' | 'on' | 'how' | 'words'> {
  const a = (typeof x === 'object' && x || {}) as Record<string, unknown>, text = (k: string, most: number) => { const v = a[k] ?? ''; if (typeof v !== 'string' || v.length > most) throw new FormatError(`${k}: must be text of at most ${most} letters`); return v.trim(); };
  const said = a.said, how = text('how', 20), by = text('by', 200), on = text('on', 10), words = text('words', 4000);
  if (said !== 'yes' && said !== 'changes') throw new FormatError('said: must be yes or changes');
  if (!Object.hasOwn(HOWS, how)) throw new FormatError(`how: must be one of ${Object.keys(HOWS).join(', ')}`);
  if (!by) throw new FormatError('Write down who answered.');
  if (!/^\d{4}-\d\d-\d\d$/.test(on) || Number.isNaN(Date.parse(on))) throw new FormatError('Enter the day they answered.');
  if (on > today) throw new FormatError('That day has not come yet.');
  if (said === 'changes' && !words) throw new FormatError('Write down what they want changed.');
  return { said, by, on, how: how as How, words };
}
/** The job with the client's answer in it. A yes is the approval of the job that was on the paper, whatever the job is now. Changes go to the notes of the job, where the work on it goes on and where no copy for others shows them. */
export function answered(now: Job, was: Job, paper: Pick<Paper, 'version' | 'number' | 'total'>, a: Pick<Answer, 'said' | 'by' | 'on' | 'how' | 'words'>): { job: Job; answer: Answer } {
  if (a.said === 'changes') return { job: { ...now, notes: `${now.notes.trim() ? `${now.notes.trimEnd()}\n\n` : ''}The client wants changes (${a.by}, ${dateWords(a.on)}, ${HOWS[a.how]}, about version ${paper.version}):\n${a.words}` }, answer: { ...a, approval: null } };
  if (agreedOf(now)?.total != null) throw new FormatError('A price was agreed on already. Write what is different as a change order.');
  const yes = approve({ ...was, approvals: now.approvals }, { by: a.by, role: 'client', on: a.on, note: `Said yes ${HOWS[a.how]} to version ${paper.version}, paper ${paper.number}${a.words ? `: ${a.words}` : ''}`, total: paper.total, surfaces: [...jobMarks(was).keys()] });
  return { job: { ...now, approvals: [...now.approvals, yes] }, answer: { ...a, approval: yes.id } };
}
/** Whether the client's yes to this paper still stands: a person can take an approval out of the job again. */
export const saidYes = (job: Job, p: Paper): boolean => p.answer?.said === 'yes' && job.approvals.some(a => a.id === p.answer!.approval);

/** Where the client stands with the papers they had at home, for whoever drives the app: which one is the newest, what is different since, and what they said, in their words. */
export function papersSaid(job: Job, { papers, sent }: Pick<Shelf, 'papers' | 'sent'>, since: string[]): string {
  const p = papers.find(x => x.state === 'ready'), top = papers[0], no = noPaper(job), name = (x: Paper) => `Paper ${x.number}, version ${x.version}, made ${x.on}`;
  const heard = (x: Paper) => !x.answer ? 'No answer is written down.' : x.answer.said === 'yes' ? `${x.answer.by} said yes ${HOWS[x.answer.how]} on ${x.answer.on}${x.answer.words ? `: “${x.answer.words}”` : ''}.${saidYes(job, x) ? '' : ' That approval was taken out of the job again.'}` : `${x.answer.by} WANTS CHANGES, ${HOWS[x.answer.how]} on ${x.answer.on}: “${x.answer.words}”`;
  return ['', 'PAPER FOR THE CLIENT AT HOME', ...!papers.length ? [no ? `None. ${no}` : 'None yet. “paper” makes it, when the client decides at home.'] : [],
    ...top?.state === 'making' ? ['One is being made now. Ask again in half a minute.'] : top?.state === 'failed' ? [`The last one could not be made: ${top.problem} Try again with “paper”.`] : [],
    ...p ? [`${name(p)}, ${plural(p.pages, 'page')}: ${sent}, folder ${p.number}, ${p.file}. The app sends nothing: ask the user whether they passed it on.`, heard(p), ...!p.answer ? ['When the client has answered, the user writes it down on the approval page or under Client. You cannot.'] : p.answer.said === 'changes' ? ['Their words are in the notes of the job too. Make the changes, then make a new paper.'] : [], ...since.length ? ['Different in the job since that paper:', ...since.slice(0, 12).map(c => `- ${c}`)] : p.answer?.said === 'yes' ? [] : ['The job is still what the paper shows.']] : [],
    ...papers.filter(x => x.state === 'ready' && x !== p).map(x => `Older: ${name(x)}. ${heard(x)}`)].join('\n');
}
