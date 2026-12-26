// Was it worth it? The hours, receipts and leftovers of a job beside what was estimated, and what the next job should learn from that.
//
// For the contractor alone: nothing here goes on a paper for the client. Everything is worked out from what was written down; where something was not, that is
// said. The app knows no usual wages, speeds or rates of its own.
import { taskName, planDays, TASK_WORDS, tasksOf } from './days.ts';
import { isTile, newId, type Job, type Labor, type Spent, type SupplyOrder, type Task, TASKS, type WorkOf } from './job.ts';
import { agreedOf } from './orders.ts';
import { taxOf } from './bills.ts';
import { amountOfWork, PER_WORDS, priceOf, workIn, type Usual } from './price.ts';
import { ableBack, cameOf, creditsOf, goneOf, goodOf, many, needsOf, type Need, type SupplyLine } from './supply.ts';
import { haveWord, jobTakeoff, type Purchase } from './takeoff.ts';
import { SQFT_MM2 } from './units.ts';

const cents = (n: number) => Math.round(n * 100) / 100, sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
export const noSpent = (): Spent => ({ hours: [], receipts: [], left: [] });
/** The job with this written down; nothing is kept when all of it is empty again. */
export const withSpent = (job: Job, patch: Partial<Spent>): Pick<Job, 'spent'> => { const s = { ...job.spent ?? noSpent(), ...patch }; return { spent: s.hours.length || s.receipts.length || s.left.length ? s : undefined }; };
export const addHours = (job: Job, h: Omit<Spent['hours'][number], 'id'>): Pick<Job, 'spent'> => { const all = job.spent?.hours ?? []; return withSpent(job, { hours: [...all, { ...h, id: newId(`${h.task ?? 'other'} ${h.on}`, all.map(x => x.id)) }] }); };
export const addReceipt = (job: Job, r: Omit<Spent['receipts'][number], 'id'>): Pick<Job, 'spent'> => { const all = job.spent?.receipts ?? []; return withSpent(job, { receipts: [...all, { ...r, amount: cents(r.amount), id: newId(`receipt ${r.on}`, all.map(x => x.id)) }] }); };
/** Writes down what is over of a material; null takes it out again. */
export const setLeft = (job: Job, material: string, left: { count: number; bought: number | null } | null): Pick<Job, 'spent'> => {
  const all = job.spent?.left ?? [], name = job.materials.find(m => m.id === material)?.name ?? all.find(x => x.material === material)?.name ?? material, now = left && { material, name, ...left };
  return withSpent(job, { left: !now ? all.filter(x => x.material !== material) : all.some(x => x.material === material) ? all.map(x => x.material === material ? now : x) : [...all, now] });
};
/** What hours can be written down for: work that is there, and what has hours already. Water standing by itself is no work. */
export const loggable = (job: Job, tasks = tasksOf(job)): Task[] => TASKS.filter(t => t !== 'test' && tasks.has(t) || job.spent?.hours.some(h => h.task === t));

/** Which task a counted line of the estimate is for. Null: it is part of several, such as trim, or a line of the user's own. */
const TASK_OF: Partial<Record<WorkOf, Task>> = { floors: 'floors', 'wet-floors': 'wet-floors', walls: 'walls', tops: 'tops', boards: 'boards', leveling: 'level', 'old-walls': 'demo', 'old-floors': 'demo', 'old-things': 'demo', debris: 'demo', heat: 'mat', mats: 'mat', trim: 'walls', niches: 'walls', holes: 'walls' };
export const STAGES = [['out', 'Taking out, preparing, boards', ['demo', 'prep', 'level', 'boards', 'bed']], ['wet', 'Waterproofing and mats', ['wet', 'test', 'mat']], ['tile', 'Tile, grout and sealant', ['walls', 'tops', 'wet-floors', 'floors', 'grout', 'seal', 'stone']], ['end', 'Fixtures, glass and clean up', ['finish']]] as const satisfies readonly (readonly [string, string, readonly Task[]])[];
const stageOf = (t: Task) => STAGES.find(s => (s[2] as readonly Task[]).includes(t))![0];
/** The app's own words for a line that is typed (START in price.ts). Anything else is not guessed. */
const TYPED: [RegExp, Task][] = [[/^(tear out and haul away|dumpster and dump fees)$/i, 'demo'], [/^prep walls and floor$/i, 'prep'], [/^water test of the shower floor$/i, 'test'], [/^electrician for the floor warming$/i, 'mat'], [/^(protect and clean up|put back what was set aside)$/i, 'finish']];

export type Did = { task: Task | null; name: string; /** How much of it there is (mm²). */ amount: number | null; /** Hours of the crew in the work plan. */ planned: number | null; /** Hours with work going on, however many were there. */ crew: number; /** Hours of all people together. */ people: number; /** Fewest and most at once. */ of: [number, number];
  /** Area the crew does in one day of the plan (mm²), as it went here. */ speed: number | null; /** As the work plan has it. */ plannedSpeed: number | null };
export type Left = { material: string; name: string; /** What it is counted in. */ unit: string; bought: number | null; /** Bought as typed, not as the list says. */ typed: boolean; count: number; /** Used beyond what the drawing takes, in percent; below zero when offcuts were used again. Null when it cannot be told. */ beyond: number | null; tile: boolean; /** Of what is over, so many packs went back to the supplier. */ back: number };
export type RateNeeded = { labor: Labor; /** To bring in what an hour should. */ needed: number; per: string };
/** What a rate has to pay for: so much of the work, the hours of all people for it, and what other lines bring in for the same hours. */
export type Rated = { labor: Labor; amount: number; people: number; beside: number };
/** The rate at which an hour brings in `goal`, over one job or several. */
export const rateFor = (goal: number, on: Rated[]): number => cents(Math.max(0, sum(on.map(x => x.people)) * goal - sum(on.map(x => x.beside))) / sum(on.map(x => x.amount)));
export type Result = {
  /** What the client pays, without tax; null while nothing is priced. `agreed`: they agreed to it. */ income: number | null; agreed: boolean;
  materials: { /** By the buying list; what has no price is left out. */ planned: number; unpriced: number; /** By the receipts; null without one. */ paid: number | null }; /** Credits for what went back to suppliers: `got` lowers what the materials cost, `expected` of the ones `awaited` does not. */ credits: { got: number; awaited: number; expected: number }; other: number;
  /** What is left for the work, before wages. */ left: number | null; /** All hours of all people. */ hours: number; /** Hours that belong to no task. */ loose: number; /** What one of them brought in. */ perHour: number | null; /** What an hour should bring in, as the user said. */ goal: number | null; /** What all hours fall short of that; below zero when they are over. */ short: number | null;
  did: Did[]; stages: { id: string; name: string; charged: number; people: number; perHour: number | null }[]; /** Work charged that the app cannot give to a stage. */ unplaced: string[]; /** What the hours say about each rate, whatever an hour should bring in. */ rated: Rated[]; rates: RateNeeded[]; leftovers: Left[]; /** Beyond what the drawing takes, over all tile that was counted again. */ waste: number | null; /** So much tile that rests on (mm² of the drawing). */ wasteArea: number; finished: boolean; /** What makes the numbers less than sure. */ notes: string[];
};

/** Which purchase of the buying list a leftover is of, and how many of its units there are. */
const unitIn = (p: Purchase) => { const { pack } = p.material, tiles = p.unit === 'tiles' || p.unit === 'sheets' || p.unit === 'length'; return { tiles, bought: p.unit === 'tiles' && p.packs !== null && !pack.pieces ? /* boxes by area: how many pieces that is, is not known */ null : tiles ? p.packs !== null && pack.pieces && (p.unit !== 'length' || pack.kind === 'box') && !(p.unit === 'sheets' && pack.kind === 'sheet') ? p.packs * pack.pieces + (p.have ?? 0) : p.need > (p.have ?? 0) ? p.need : p.have : p.packs === null ? null : p.packs + (p.have ?? 0), /** How much of `used` one does. */ does: tiles ? 1 : p.unit === 'litres' ? pack.litres : p.unit === 'area' ? pack.area : null }; };
/** What can be left over, as the buying list counts it. Stone for inlay goes by slabs and is left out. */
export const leftable = (items: Purchase[]): { purchase: Purchase; unit: string; bought: number | null }[] => items.filter(p => p.unit !== 'stone' && !p.material.clay).map(purchase => ({ purchase, unit: haveWord(purchase), bought: unitIn(purchase).bought }));

/** Full packs in what is left, in the packs it was ordered in. Null: it cannot be told from a count of pieces. */
const packsIn = (p: Purchase, count: number): number | null => {
  const { pack } = p.material; if (!unitIn(p).tiles || p.packs === null || p.unit === 'sheets' && pack.kind === 'sheet' || p.unit === 'length' && pack.kind !== 'box') return Math.floor(count + 1e-6);
  return pack.pieces ? Math.floor(count / pack.pieces + 1e-6) : null;
};
export type MayGoBack = { order: SupplyOrder; line: SupplyLine; count: number; why: string };
/** What could go back to suppliers for a credit: full packs of what is written down as left over, less what went back of it already, and where nothing is written down, what came beyond what the drawing needs.
 *  Whether the packs are unopened, and whether the supplier takes them, a person has to see. `ask`: something is left, but how many full packs that is cannot be told. */
export function mayGoBack(job: Job, items: Purchase[] = jobTakeoff(job).items, needs: Need[] = needsOf(job)): { lines: MayGoBack[]; ask: string[] } {
  const orders = job.supply ?? [], lines: MayGoBack[] = [], ask: string[] = [], can = leftable(items);
  for (const [key, all] of Map.groupBy(orders.flatMap(order => order.lines.map(line => ({ order, line }))), x => x.line.key)) {
    const m = /^material\/([^/]+)$/.exec(key)?.[1], { name, unit } = all[0].line, over = m ? job.spent?.left.find(x => x.material === m) : undefined, back = all.reduce((n, x) => n + goneOf(x.order, key, b => b.why === 'over'), 0);
    let count = 0, why = ''; if (!all.some(x => ableBack(x.order, x.line) > 0)) continue;
    if (over) {
      const it = can.find(i => i.purchase.material.id === m), full = it ? packsIn(it.purchase, over.count) : null; if (!over.count) continue;
      if (full === null) { ask.push(`${name}: ${over.count} ${it?.unit ?? ''} left. Count the full ${many(unit)} among them.`.replace('  ', ' ')); continue; }
      count = full - back; why = `${over.count} ${it!.unit} left over${back ? `, ${back} ${back === 1 ? unit : many(unit)} of it back already` : ''}`;
    } else {
      const n = needs.find(n => n.key === key), kept = all.reduce((t, x) => t + cameOf(x.line) - goneOf(x.order, key), 0); if (!n || n.loose || n.unit !== unit || m && job.onHand.some(h => h.material === m && h.count)) continue;
      count = kept - n.count; const { waiting, lost, good } = goodOf(job, n); if (waiting + lost && good !== null) count = Math.min(count, Math.floor((kept * n.pieces!.box! - waiting - lost - n.pieces!.need) / n.pieces!.box! + 1e-6)); why = `${kept} here, and the drawing needs ${n.count}`;
    }
    for (const x of all.toReversed()) { const take = Math.min(count, Math.floor(ableBack(x.order, x.line))); if (take > 0) { lines.push({ ...x, count: take, why }); count -= take; } }
  }
  return { lines, ask };
}

export function resultOf(job: Job, goal: number | null): Result {
  const spent = job.spent ?? noSpent(), tasks = tasksOf(job), plan = job.plan ? planDays(job, job.plan) : null, dayHours = job.plan?.hours ?? 8, work = workIn(job), price = priceOf(job, work), takeoff = jobTakeoff(job), agreed = agreedOf(job), notes: string[] = [], finished = !!job.site.closing?.finished;
  const did = [...loggable(job, tasks), null].map((task): Did => {
    const own = spent.hours.filter(h => h.task === task), crew = sum(own.map(h => h.hours)), people = sum(own.map(h => h.hours * h.people)), amount = task === null ? null : tasks.get(task) ?? null, byArea = task !== null && TASK_WORDS[task].by === 'area', v = byArea ? job.plan?.times.find(t => t.task === task)?.value ?? null : null;
    return { task, name: task === null ? 'Driving, buying, meetings' : taskName(task, tasks), amount, planned: task === null ? null : plan?.steps.find(s => s.task === task)?.hours ?? null, crew, people, of: own.length ? [Math.min(...own.map(h => h.people)), Math.max(...own.map(h => h.people))] : [0, 0], speed: byArea && amount && crew ? amount / crew * dayHours : null, plannedSpeed: v };
  }).filter(d => d.task !== null || d.crew > 0);

  // ---- Money ----
  const hours = sum(did.map(d => d.people)), paid = spent.receipts.filter(r => r.kind === 'materials'), other = cents(sum(spent.receipts.filter(r => r.kind === 'other').map(r => r.amount)));
  const contract = agreed && agreed.total !== null ? cents(agreed.total - taxOf(job)) : null, priced = price.lines.some(l => l.amount) ? price.subtotal : null, income = contract ?? priced;
  // Where the client buys the materials, the estimate leaves them out, and so does this until there is a receipt.
  const planned = job.offer.materials ? takeoff.total : 0, unpriced = job.offer.materials ? takeoff.unpriced : 0, cost = paid.length ? cents(sum(paid.map(r => r.amount))) : planned;
  // Money that came back for returned goods, when the goods were the contractor's to pay.
  const back = creditsOf(job), ours = job.offer.materials || paid.length > 0, credits = { got: ours ? back.got : 0, awaited: back.awaited.length, expected: back.expected };
  const left = income === null ? null : cents(income - cost + credits.got - other), perHour = left === null || !hours ? null : cents(left / hours);
  if (income === null) notes.push('Nothing is priced yet, so nobody can say what the work brought in. Fill in the estimate, or record what the client agreed to.');
  else if (contract === null) notes.push('No price is agreed yet: this goes by the estimate as it is now.');
  if (!paid.length) notes.push(!job.offer.materials ? 'The estimate leaves the materials out, and there is no receipt for any: nothing is taken off for them.' : unpriced ? `No receipts for materials yet, and ${unpriced} on the buying list ${unpriced === 1 ? 'has' : 'have'} no price: materials cost more than is taken off here.` : 'No receipts for materials yet: the buying list stands in for them.');
  if (credits.awaited) notes.push(`${credits.awaited === 1 ? 'A credit for a return is' : `${credits.awaited} credits for returns are`} still awaited and not counted here.`);
  if (!ours && back.got) notes.push('The estimate leaves the materials out, and there is no receipt for any, so the credit for what went back is not counted either.');
  if (back.got && paid.some(r => r.amount < 0)) notes.push('Money back is written down as a receipt and as a credit on a return. If that is the same money, remove the receipt, or it counts twice.');
  if (!finished && hours) notes.push('The job is not marked as finished. Speeds are only right for work that is done.');

  // ---- Which work earned what ----
  const lineTask = (l: Labor): Task | null => l.of === 'typed' ? TYPED.find(([w]) => w.test(l.text.trim()))?.[1] ?? null : l.of === 'waterproofing' ? 'wet' : TASK_OF[l.of] ?? null;
  const lines = job.offer.labor.filter(l => !l.optional && l.rate !== null).map(l => ({ l, task: lineTask(l), amount: cents(amountOfWork(l, work) * l.rate!) })).filter(x => x.amount), peopleIn = (all: readonly Task[]) => sum(did.filter(d => d.task !== null && all.includes(d.task)).map(d => d.people));
  const stages = STAGES.map(([id, name, all]) => { const charged = cents(sum(lines.filter(x => x.task && stageOf(x.task) === id).map(x => x.amount))), people = peopleIn(all); return { id, name, charged, people, perHour: charged && people ? cents(charged / people) : null }; }).filter(s => s.charged || s.people);
  const unplaced = [...lines.filter(x => !x.task).map(x => x.l.text), ...job.offer.lines.filter(l => !l.optional && l.amount).map(l => l.text)];

  // ---- The rate it would take ----
  // Grout and sealant are in no line of their own, so the tile carries them, by area.
  const TILE: Task[] = ['walls', 'tops', 'wet-floors', 'floors'], tiled = sum(TILE.map(t => tasks.get(t) ?? 0)), after = peopleIn(['grout', 'seal', 'stone']), rated: Rated[] = [];
  for (const { l, task } of lines) {
    if (!task || !['walls', 'tops', 'wet-floors', 'floors', 'boards', 'level', 'wet'].includes(l.of === 'leveling' ? 'level' : l.of === 'waterproofing' ? 'wet' : l.of)) continue;
    const own = peopleIn([task]), area = tasks.get(task) ?? 0, n = amountOfWork(l, work); if (!own || !area || !n || lines.filter(x => x.l.of === l.of).length > 1) continue;
    // What trim, niches and holes bring in is part of setting wall tile.
    const beside = task === 'walls' ? sum(lines.filter(x => ['trim', 'niches', 'holes'].includes(x.l.of)).map(x => x.amount)) : 0, people = own + (TILE.includes(task) ? after * area / tiled : 0);
    rated.push({ labor: l, amount: n, people, beside });
  }
  const rates = goal ? rated.map((x): RateNeeded => ({ labor: x.labor, needed: rateFor(goal, [x]), per: PER_WORDS[x.labor.per] })) : [];

  // ---- What was over ----
  const items = leftable(takeoff.items), leftovers = spent.left.map((x): Left => {
    const it = items.find(i => i.purchase.material.id === x.material), back = (job.supply ?? []).reduce((n, o) => n + goneOf(o, `material/${x.material}`, b => b.why === 'over'), 0); if (!it) return { material: x.material, name: x.name, unit: '', bought: x.bought, typed: x.bought !== null, count: x.count, beyond: null, tile: false, back };
    const { purchase: p, unit } = it, { does } = unitIn(p), bought = x.bought ?? it.bought, used = bought === null ? null : bought - x.count;
    return { material: x.material, name: p.material.name, unit, bought, typed: x.bought !== null, count: x.count, tile: isTile(p.material), back, beyond: p.unit === 'length' || !does || used === null || used < 0 || !p.used ? null : (used * does / p.used - 1) * 100 };
  });
  for (const x of leftovers) if (x.bought !== null && x.count > x.bought) notes.push(`More of ${x.name} is left than was bought. Say how much you bought.`);
  for (const x of leftovers) if (x.back) { const p = items.find(i => i.purchase.material.id === x.material)?.purchase, full = p ? packsIn(p, x.count) : null; if (full !== null && x.back > full) notes.push(`More of ${x.name} went back to the supplier than is written down as left over. Count what went back too, or the waste comes out too high.`); }
  // Tile is weighed by what the drawing takes of each, so that a few pieces of an accent do not decide.
  const counted = leftovers.filter(x => x.tile && x.beyond !== null).map(x => { const p = items.find(i => i.purchase.material.id === x.material)!.purchase, face = p.material.size[0] * p.material.size[1]; return { area: p.used * face, beyond: x.beyond! }; }), whole = sum(counted.map(c => c.area));
  return { income, agreed: contract !== null, materials: { planned, unpriced, paid: paid.length ? cost : null }, credits, other, left, hours, loose: did.find(d => d.task === null)?.people ?? 0, perHour, goal, short: goal === null || left === null || !hours ? null : cents(goal * hours - left), did, stages, unplaced, rated, rates, leftovers, waste: whole ? sum(counted.map(c => c.beyond * c.area)) / whole : null, wasteArea: whole, finished, notes };
}

/** The speed of one task as it went here, among the ones that are kept. */
export const keepSpeed = (was: Usual, job: Job, d: Did): Usual => { if (d.task === null || d.speed === null) return was; const pace = was.pace ?? { weekends: job.plan?.weekends ?? false, hours: job.plan?.hours ?? 8, times: [] }, own = { task: d.task, value: d.speed / (job.plan?.hours ?? 8) * pace.hours }; return { ...was, pace: { ...pace, times: TASKS.flatMap(t => t === d.task ? own : pace.times.find(x => x.task === t) ?? []) } }; };
/** A rate for the next estimate, in the place of the one that is kept for the same work and unit. */
export const keepRate = (was: Usual, l: Labor, rate: number): Usual => { const { id: _, ...own } = l, had = was.labor.findIndex(x => x.of === l.of && x.per === l.per), now = { ...own, rate, optional: false }; return { ...was, labor: had < 0 ? [...was.labor, now] : was.labor.map((x, i) => i === had ? { ...x, rate } : x) }; };
/** Waste to allow next time: what it really took, rounded up to a whole percent, and never less than nothing. */
export const wasteToAllow = (r: Result): number | null => r.waste === null ? null : Math.max(0, Math.ceil(r.waste - 1e-6));
export const perArea = (mm2: number, units: Job['units']): number => Math.round(mm2 / (units === 'in' ? SQFT_MM2 : 1e6) * 10) / 10;
