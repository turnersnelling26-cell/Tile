// The work plan: which work on which day, what has to dry in between, and what must be on site. One crew does one thing after the other. How fast they are
// is only what they entered; how long to wait is only what the sheets of the products in the job say (waits.ts, wet.ts), and where a sheet is silent that is said.
import { liveParts, stoneFace, workGroups } from './amounts.ts';
import { bases } from './base.ts';
import { area } from './geometry.ts';
import { needsRecess, recessWords, type Curbless } from './curbless.ts';
import { TASKS, type Job, type Material, type Part, type Surface, type Task, type WorkPlan } from './job.ts';
import { blanksOf, madePrints, workshops, type Workshop } from './making.ts';
import { READY_NICHES } from './niches.ts';
import { tileWork, workIn, type Usual } from './price.ts';
import { setTight } from './raised.ts';
import { READY_SEATS, readSeat } from './seats.ts';
import { STEAM } from './steam.ts';
import { crossed, tileable } from './surface.ts';
import { tearoutOf } from './tearout.ts';
import { amountOf, jobTakeoff, type Purchase } from './takeoff.ts';
import { formatArea, formatCut, SQFT_MM2 } from './units.ts';
import { WAITS } from './waits.ts';
import { isFoot } from './wallBase.ts';
import { hasWet, WET_RULES, wetPlan } from './wet.ts';
import { plural } from './words.ts';

export { TASKS, type Task };
/** Each task in the words of the trade, and how its time is entered: by area in a day, in hours of work, or in hours that go by. */
export const TASK_WORDS: Record<Task, { name: string; by: 'area' | 'hours' | 'clock' }> = {
  demo: { name: 'Take out the old', by: 'area' }, prep: { name: 'Tear out and prepare', by: 'hours' }, recess: { name: 'Bring the floors level at the shower entrance', by: 'hours' }, level: { name: 'Prime and pour self-leveler', by: 'area' }, boards: { name: 'Hang backer board', by: 'area' }, bed: { name: 'Slope the shower floor', by: 'hours' }, wet: { name: 'Waterproof', by: 'area' }, test: { name: 'Water test', by: 'clock' },
  mat: { name: 'Set the mat on dry floors', by: 'area' }, walls: { name: 'Set wall tile', by: 'area' }, tops: { name: 'Tile benches, curbs and sills', by: 'area' }, 'wet-floors': { name: 'Set shower floor tile', by: 'area' }, floors: { name: 'Set floor tile', by: 'area' },
  grout: { name: 'Grout', by: 'area' }, seal: { name: 'Seal corners and joints', by: 'hours' }, stone: { name: 'Seal the stone', by: 'area' }, finish: { name: 'Fixtures, glass and clean up', by: 'hours' },
};
/** Once taking out the old is counted by itself, what is left of the first task is getting ready. */
export const taskName = (task: Task, all: { has: (t: Task) => boolean }): string => task === 'prep' && all.has('demo') ? 'Prepare walls and floors' : task === 'bed' && !all.has('wet-floors') ? 'Slope the floor to its drain' : TASK_WORDS[task].name;
/** The shower floor goes in before the curb and the bench, which stand on it; the same as in order.ts. */
const TILE: Task[] = ['walls', 'wet-floors', 'tops', 'floors'];
/** Base stands on the floor and is cut to it, so where base is all the tile there is on the walls, the floor comes first. */
const tileOrder = (job: Job): Task[] => job.layers.some(isFoot) && job.surfaces.every(s => tileWork(s) !== 'walls' || job.layers.filter(l => l.surface === s.id).every(isFoot)) ? ['wet-floors', 'tops', 'floors', 'walls'] : TILE;
export const newPlan = (usual?: Pick<Usual, 'pace' | 'calendar'>): WorkPlan => ({ start: null, weekends: false, hours: 8, times: [], ...structuredClone(usual?.pace ?? {}), ...usual?.calendar?.off.length ? { off: [...usual.calendar.off] } : {} });
/** What of a plan is the same on every job: the hours of a day, and the speed of work that is counted. Hours for one job are not. */
export const paceOf = (p: WorkPlan, was?: Usual['pace']): NonNullable<Usual['pace']> => { const now = p.times.filter(t => TASK_WORDS[t.task].by !== 'hours'); return { weekends: p.weekends, hours: p.hours, times: TASKS.flatMap(k => now.find(t => t.task === k) ?? was?.times.find(t => t.task === k) ?? []) }; };
export const withTime = (p: WorkPlan, task: Task, value: number | null): WorkPlan => ({ ...p, times: TASKS.flatMap(k => k === task ? value === null ? [] : [{ task, value }] : p.times.find(t => t.task === k) ?? []) });

/** Hours before a water test, the longest in the words of WET_RULES: HYDRO BAN takes 24 below 70 °F, and RedGard can take 12 to dry. */
const FLOOD: Record<string, number> = { 'schluter-kerdi': 24, 'schluter-kerdi-ds': 24, 'custom-redgard': 12, 'laticrete-hydro-ban': 24, 'laticrete-hydro-ban-sheet': 24, 'laticrete-hydro-ban-board': 24, 'custom-redgard-fabric': 24, 'mapei-aquadefense': 12 };

export type Wait = { /** What dries, and what it holds up. */ what: string; hours: number; /** As the sheet says it. */ says: string; source: string; /** When it is over, in hours from midnight before the first day. */ until: number };
export type Item = { name: string; amount: string };
export type Step = { task: Task; name: string; amount: string; /** Hours of work, or of standing water; null until it is entered. */ hours: number | null; from: number; to: number; /** What it had to wait for, the longest first. */ after: Wait[]; bring: Item[] };
export type Day = { /** 1 is the first day of work. */ number: number; /** Days since the first, with the free ones. */ at: number; date: string | null; work: { step: Step; begins: boolean; ends: boolean }[]; bring: Item[]; /** What goes on drying after this day's work. */ drying: Wait[] };
export type Days = { steps: Step[]; days: Day[]; /** When it can be used. */ ready: Wait[]; /** When steam may be turned on; empty where there is none, or no sheet says it. */ steam: Wait[]; /** What has to be done about the floor of a shower without a curb. */ recess: string[]; /** Tasks without a time: the plan is longer than it says. */ missing: Task[]; /** What no sheet says. */ open: string[]; /** Whether any work has a time of the crew's own. Without one only what dries is counted: the days then show the order, have no dates, and no day it is finished is named. */ timed: boolean; /** Decorated tile that is made before its wall is tiled. */ workshop: Workshop[] };

export const dateAt = (start: string, days: number): string => new Date(Date.parse(`${start}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10);
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
export const dayWords = (date: string): string => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
/** "Thursday, January 7", or "Day 4" while no first day is set. */
export const whenWords = (p: WorkPlan, days: number): string => p.start ? dayWords(dateAt(p.start, days)) : `Day ${days + 1}`;
export const hourWords = (h: number): string => h >= 48 && h % 24 === 0 ? `${h / 24} days` : h < 1 ? `${Math.round(h * 60)} minutes` : plural(+h.toFixed(1), 'hour');
const BEGIN = 8, EPS = 1e-6;

/** Showers without a curb whose floor has to be brought level with that of the room. */
const recesses = (job: Job): Curbless[] => bases(job).flatMap(b => b.curbless && needsRecess(b.curbless) ? [b.curbless] : []);
/** The work there is, and how much of it (mm²; null where hours are entered). */
export function tasksOf(job: Job): Map<Task, number | null> {
  const work = workIn(job), wet = wetPlan(job), parts = liveParts(job).filter(p => p.count > 0), out = new Map<Task, number | null>(), tiled = TILE.reduce((n, k) => n + work[k as 'walls'], 0);
  const put = (task: Task, n: number | null) => { if (n === null || n > 1) out.set(task, n); };
  if (tiled <= 1) return out;
  const old = tearoutOf(job); if (old) put('demo', old.walls + old.floors);
  put('prep', null); if (recesses(job).length) put('recess', null); put('level', work.leveling); put('boards', work.boards);
  if (parts.some(p => p.role === 'bed' || p.role === 'floor-bed' && p.count > 0)) put('bed', null);
  put('wet', work.waterproofing);
  if (out.has('wet') && hasWet(wet) && wet.rule && (wet.spots.some(s => s.kind === 'drain') || wet.faces.some(f => f.face.group === 'pan'))) put('test', null);
  put('mat', work.mats);
  for (const k of tileOrder(job)) put(k, work[k as 'walls']);
  // Stacked stone that is set tight takes no grout.
  put('grout', tiled - job.surfaces.filter(s => { const own = job.layers.filter(l => l.surface === s.id); return own.length > 0 && !crossed(job, s) && own.every(l => setTight(job, l)); }).reduce((n, s) => n + area(tileable(s)), 0)); put('seal', null);
  if (parts.some(p => p.role === 'sealer')) put('stone', job.surfaces.reduce((n, s) => n + stoneFace(job, s), 0));
  put('finish', null);
  return out;
}

/** A tub that is built in goes in before the board, which laps over its lip. One that stands free comes last, with the other fixtures. */
const builtIn = (p: Part): boolean => p.fixture?.slot === 'tub' && !/free-?standing/i.test(p.name);
/** Whether a ready-made seat stands on the floor of the shower: one that hangs has a front that ends above it. */
const stands = (job: Job, p: Part): boolean => { const own = job.surfaces.filter(s => s.ready && s.ready.product === p.counts?.niche?.product && s.ready.item === p.counts.niche.item && Math.abs(s.place.tiltDeg) < 10).map(s => readSeat(job, s.id)); return !own.length || own.some(s => !s || s.size.thick === 0); };
/** What each task needs, at the task that takes it first. Amounts are for the whole job. */
function brought(job: Job, there: Set<Task>): Map<Task, Item[]> {
  const out = new Map<Task, Item[]>(), first = (...of: Task[]): Task => of.find(t => there.has(t)) ?? 'prep', put = (task: Task, name: string, amount: string) => { const list = out.get(task) ?? [], had = list.find(x => x.name === name); if (had) had.amount += ` + ${amount}`; else out.set(task, [...list, { name, amount }]); };
  const tiles = TILE.filter(t => there.has(t)), wet = new Set(job.surfaces.filter(s => s.wet).flatMap(s => s.waterproofing ?? [])), at = (m: Material): Task => {
    if (m.type === 'grout') return 'grout'; if (m.type === 'sealant') return first('seal');
    if (m.type === 'waterproofing') return wet.has(m.id) ? first('wet') : first('mat', 'wet');
    if (m.type === 'strip' && WET_BAND.test(m.name)) return first('wet', ...tiles);
    const on = new Set(job.surfaces.filter(s => job.layers.some(l => l.surface === s.id && (JSON.stringify(l).includes(`"${m.id}"`)))).map(tileWork)); return tiles.find(t => on.has(t as 'walls')) ?? first(...tiles);
  };
  const old = tearoutOf(job); if (old?.bags) put('demo', 'Bags for debris', `${old.bags}`);
  // Blanks go to the kiln or the shop first: what comes to the site is the finished tile, without the tests and spares.
  const made = new Map<string, number>(); for (const p of madePrints(job)) if (p.work) for (const [id, n] of blanksOf(job, p)) made.set(id, (made.get(id) ?? 0) + n);
  const finished = (i: Purchase): string | null => { const n = made.get(i.material.id); return !n || i.unit !== 'tiles' ? null : n >= i.used ? plural(n, 'finished tile') : `${amountOf(i, 'need', job.units)}, ${n} of them finished`; };
  const list = jobTakeoff(job), from = new Map(list.parts.map(p => [p.part.id, p.shared]));
  for (const i of list.items) put(at(i.material), i.material.name, finished(i) ?? (i.shared ? i.shared : (i.unit === 'litres' || i.unit === 'area') && i.packs !== null ? `${plural(i.packs + (i.have ?? 0), i.material.pack.kind)} for ${amountOf(i, 'need', job.units)}` : amountOf(i, 'need', job.units)));
  for (const p of liveParts(job)) if (p.count > 0) {
    const many = from.get(p.id) ?? plural(p.count, p.unit), r = p.role ?? '', behind = /behind the wall/i.test(p.note);
    if (p.counts?.floor) { put(first('level'), p.name, many); continue; }
    if (r === 'sealer') { put(first('stone', 'finish'), p.name, many); continue; }
    if (p.heat) { put(first('mat', 'floors'), p.name, many); continue; }
    // A ready-made seat, bench or niche is part of what is waterproofed. What stands is set on the tray or bed, which is there by then, right before the membrane; what hangs or sits in the wall goes in with the boards.
    const seat = r.startsWith('ready-seat') || p.product in READY_SEATS;
    if (seat || p.product in READY_NICHES || /^(ready-niche|niche-sealant)/.test(r)) { put(seat && stands(job, p) ? first('wet', 'boards') : first('boards', 'wet'), p.name, many); continue; }
    put(p.fixture ? behind || builtIn(p) ? 'prep' : first('finish') : /board|screws|tape/.test(r) && !/band/.test(r) ? first('boards', 'wet', 'mat') : r === 'bed' || r === 'floor-bed' ? 'bed' : r === 'floor-drain' ? first('bed', 'mat', 'floors') : r === 'floor-grate' ? first('finish') : /^(drain|grate|tray|curb)/.test(r) ? r === 'grate' ? first('wet-floors', 'finish') : first('bed', 'wet') : /^mat-/.test(r) ? first('mat') : /membrane|band|corners|seals|joint-sealant|floor-mortar/.test(r) ? first('wet', 'mat', 'boards') : p.counts?.by === 'clips' || p.counts?.by === 'wedges' || p.counts?.by === 'spacers' ? first(...tiles) : first('finish'), p.name, many);
  }
  return out;
}
/** A strip that seals, and not one that shows. */
export const WET_BAND = /\bband\b|reinforcing|membrane|waterproof|sealing tape/i;

/** Whether the crew's own time is known for any work of the job. How long water stands is the inspector's time, and 0 hours only leaves work out. */
const timedAny = (plan: WorkPlan, tasks: Map<Task, unknown>): boolean => plan.times.some(t => tasks.has(t.task) && TASK_WORDS[t.task].by !== 'clock' && !!t.value);
/** The plan as its days can be named: without a first day while no work has a time. */
export const dated = (plan: WorkPlan, p: Pick<Days, 'timed'>): WorkPlan => p.timed || !plan.start ? plan : { ...plan, start: null };
/** `bring: false` leaves out what has to be on site, which takes the longest to work out. */
export function planDays(job: Job, given: WorkPlan = job.plan ?? newPlan(), { bring: carry = true }: { bring?: boolean } = {}): Days {
  const tasks = tasksOf(job), timed = timedAny(given, tasks), plan = dated(given, { timed }), bring = carry ? brought(job, new Set(tasks.keys())) : new Map<Task, Item[]>(), open = new Set<string>(), steps: Step[] = [], find = (id: string | null) => id === null ? undefined : job.materials.find(m => m.id === id);
  const works = (d: number) => { if (!plan.start) return true; const date = dateAt(plan.start, d); return !plan.off?.includes(date) && (plan.weekends || ![0, 6].includes(weekday(date))); }, end = BEGIN + plan.hours;
  /** The next moment of work from `t` on. A new task does not begin in the last hour of a day. */
  const next = (t: number, fresh = false): number => { let d = Math.floor(t / 24 + EPS), h = t - d * 24; if (h < BEGIN) h = BEGIN; if (h > end - (fresh ? 1 : 0) + EPS || h >= end - EPS) { d++; h = BEGIN; } while (!works(d)) { d++; h = BEGIN; } return d * 24 + h; };
  const after = (t: number, hours: number): number => { let left = hours; for (;;) { t = next(t); const room = Math.floor(t / 24 + EPS) * 24 + end - t; if (left <= room + EPS) return t + left; left -= room; t += room; } };
  const stop = (task: Task) => steps.find(s => s.task === task)?.to;
  /** What a product asks for, or a word that its sheet does not say. */
  const wait = (m: { name: string; product?: string | null; source: string } | undefined, kinds: (keyof typeof WAITS[string])[], since: number, what: string, silent: string): Wait[] => {
    if (!m) return []; const w = m.product ? WAITS[m.product] : undefined, kind = kinds.find(k => w?.[k]);
    if (!kind) { if (silent) open.add(m.product ? `The sheet of ${m.name}, as we read it, names no time ${silent}.` : `${m.name} is not a real product yet, so nobody can say how long to wait ${silent}.`); return []; }
    const [hours, says] = w![kind]!; return [{ what, hours, says: `${m.name}: ${says}`, source: m.source, until: since + hours }];
  };
  const layersOn = (task: Task): { s: Surface; mortar: string | null; grout: string }[] => job.surfaces.filter(s => tileWork(s) === task).flatMap(s => job.layers.filter(l => l.surface === s.id).map(l => ({ s, mortar: l.mortar, grout: l.grout })));
  const unique = (ids: (string | null)[]) => [...new Set(ids)].flatMap(id => find(id) ?? []), wet = tasks.has('wet') || tasks.has('test') ? wetPlan(job) : null, grouts = unique(TILE.flatMap(t => layersOn(t).map(l => l.grout)));

  const curbs = tasks.has('tops') && !!workGroups(job).groups.get('curb')?.length;
  const baseLast = tileOrder(job) !== TILE;
  let free = BEGIN;
  for (const [task, amount] of tasks) {
    const name = task === 'walls' && baseLast ? 'Set tile base' : task === 'tops' && !curbs ? 'Tile benches and sills' : taskName(task, tasks), { by } = TASK_WORDS[task], value = plan.times.find(t => t.task === task)?.value ?? null, hours = value === null ? null : by === 'area' ? value > 0 ? amount! / value * plan.hours : null : value; let waits: Wait[] = [];
    if (hours === 0) continue; // entered as nothing to do
    if (task === 'wet' && stop('bed') !== undefined) { const liquid = !!wet?.coats.length; for (const p of liveParts(job).filter(p => p.role === 'bed')) waits.push(...wait(p, liquid ? ['coverLiquid'] : ['cover'], stop('bed')!, 'The mortar bed, before it is covered', 'before the bed is covered')); }
    // The sloped bed of a room floor, before the mat or the tile goes on it.
    if (stop('bed') !== undefined && ['mat', 'floors'].includes(task) && !steps.some(s => ['mat', 'floors'].includes(s.task))) for (const p of liveParts(job).filter(p => p.role === 'floor-bed' && p.count > 0)) waits.push(...wait(p, ['cover'], stop('bed')!, 'The mortar bed, before it is covered', 'before the bed is covered'));
    // Whoever sets the base kneels on the new floor.
    if (task === 'walls' && baseLast && stop('floors') !== undefined) for (const m of unique(layersOn('floors').map(l => l.mortar))) waits.push(...wait(m, ['groutFloor'], stop('floors')!, 'Floor tile, before anyone kneels on it', 'before anyone kneels on the floor tile'));
    // What goes on the leveler first waits for it: board, mat, or tile.
    if (stop('level') !== undefined && ['boards', 'mat', 'floors'].includes(task) && !steps.some(s => ['boards', 'mat', 'floors'].includes(s.task))) for (const p of liveParts(job).filter(p => p.counts?.by === 'leveler' && p.count > 0)) waits.push(...wait(p, ['cover'], stop('level')!, 'The self-leveler, before anything goes on it', 'before the self-leveler is covered'));
    if (task === 'test' && wet?.rule) {
      const rule = wet.rule, id = Object.keys(WET_RULES).find(k => WET_RULES[k] === rule), m = unique(job.surfaces.filter(s => s.wet).map(s => s.waterproofing))[0], since = stop('wet') ?? free;
      if (id && FLOOD[id] !== undefined) waits.push({ what: 'The waterproofing, before the water test', hours: FLOOD[id], says: rule.flood, source: rule.source, until: since + FLOOD[id] }); else waits.push(...wait(m, ['flood'], since, 'The waterproofing, before the water test', 'before the water test'));
    }
    if (TILE.includes(task) && !steps.some(s => TILE.includes(s.task)) && tasks.has('wet') && !tasks.has('test') && wet?.rule && wet.coats.length) open.add(`Before tile goes on the membrane: ${wet.rule.tile}`);
    if (task === 'grout') for (const t of TILE) { const since = stop(t); if (since === undefined) continue; const on = layersOn(t), of = TASK_WORDS[t].name.replace(/^(Set|Tile) /, '').replace(/^./, c => c.toUpperCase());
      if (on.some(l => l.mortar === null)) open.add(`${of}: no mortar is chosen, so its time before grouting is not known.`);
      for (const m of unique(on.map(l => l.mortar))) waits.push(...wait(m, [t === 'walls' ? 'groutWall' : 'groutFloor'], since, `${of}, before grouting`, 'before grouting'));
      for (const g of unique(on.map(l => l.grout))) waits.push(...wait(g, ['before'], since, `${of}, before this grout`, '')); }
    if (task === 'seal' && stop('grout') !== undefined) for (const g of grouts) waits.push(...wait(g, ['walk'], stop('grout')!, 'The grout, before anyone steps on it', 'before anyone steps on it'));
    if (task === 'stone') {
      for (const p of liveParts(job).filter(p => p.role === 'sealer' && p.count > 0)) waits.push(...wait(p, ['sealer'], stop('grout') ?? free, 'The grout, before the stone is sealed', 'before the stone is sealed'));
      open.add('Whether the corners are caulked before the stone is sealed, as this plan has it, or after, is our own choice: go by the labels of the caulk and the sealer.');
    }
    waits = waits.sort((a, b) => b.until - a.until);
    const ready = Math.max(free, waits[0]?.until ?? 0);
    // Water is filled in and let out while someone is there; it stands through the night.
    const from = next(ready, by !== 'clock' && (hours ?? 0) > 1), to = hours === null ? from : by === 'clock' ? next(from + hours) : after(from, hours);
    steps.push({ task, name, amount: amount === null ? '' : formatArea(amount, job.units), hours, from, to, after: waits, bring: bring.get(task) ?? [] }); free = to;
  }

  const wetTile = job.surfaces.filter(s => s.wet), ready: Wait[] = [], grouted = stop('grout'), sealed = stop('seal'), stoned = stop('stone');
  if (grouted !== undefined && wetTile.length) {
    const seal = new Set(wetTile.flatMap(s => [...s.edges.map(e => e.sealant), ...s.movementJoints.map(j => j.sealant)]));
    ready.push(...unique(wetTile.flatMap(s => job.layers.filter(l => l.surface === s.id).map(l => l.grout))).flatMap(g => wait(g, ['water'], grouted, 'Water in the shower', 'before water')), ...unique([...seal]).flatMap(m => wait(m, ['water'], sealed ?? grouted, 'Water in the shower', 'before water')));
  }
  if (stoned !== undefined && wetTile.some(s => stoneFace(job, s) > 1)) for (const p of liveParts(job).filter(p => p.role === 'sealer' && p.count > 0)) ready.push(...wait(p, ['water'], stoned, 'Water in the shower', 'before water'));
  ready.sort((a, b) => b.until - a.until);
  // Steam comes later than water. Where a sheet is silent its maker has to be asked; nothing is guessed from the time before water.
  const hot = job.surfaces.filter(s => s.steam), silent = 'before steam is first used: ask its maker', hotter = (m: Material): Wait[] | null => { if (STEAM[m.product ?? '']?.steam !== 'no') return null; open.add(`${m.name} is ruled out for steam by its maker: choose another.`); return []; }, steam = grouted === undefined ? [] : [...unique(hot.flatMap(s => job.layers.filter(l => l.surface === s.id).map(l => l.grout))).flatMap(g => hotter(g) ?? wait(g, ['steam'], grouted, 'Steam in the shower', silent)), ...unique(hot.flatMap(s => [...s.edges.map(e => e.sealant), ...s.movementJoints.map(j => j.sealant)])).flatMap(m => hotter(m) ?? wait(m, ['steam'], sealed ?? grouted, 'Steam in the shower', silent))].sort((a, b) => b.until - a.until);
  const recess = recesses(job).flatMap(c => recessWords(c, mm => formatCut(mm, job.units)));

  const on = (t: number) => Math.floor(t / 24 + EPS), days: Day[] = [], all = steps.flatMap(s => s.after), date = (d: number) => plan.start ? dateAt(plan.start, d) : null;
  const last = Math.max(0, ...steps.map(s => on(s.to - EPS)));
  for (let d = 0; d <= last; d++) if (works(d)) {
    const evening = d * 24 + end, work = steps.filter(s => on(s.from) <= d && Math.max(on(s.from), on(s.to - EPS)) >= d).map(step => ({ step, begins: on(step.from) === d, ends: Math.max(on(step.from), on(step.to - EPS)) === d }));
    if (!work.length && !days.length) continue; // the first day was set on a free one
    const drying = all.filter(w => w.until - w.hours < evening && w.until > (work.length ? evening : d * 24 + BEGIN) + EPS);
    days.push({ number: days.length + 1, at: d, date: date(d), work, bring: work.filter(w => w.begins).flatMap(w => w.step.bring), drying: longest(drying) });
  }
  const workshop = job.prints?.length ? workshops(job, plan, id => { const s = job.surfaces.find(s => s.id === id), step = s && steps.find(x => x.task === tileWork(s)); return step ? on(step.from) : null; }, works) : [];
  return { steps, days, ready, steam, recess, workshop, timed, missing: steps.filter(s => s.hours === null).map(s => s.task), open: [...open] };
}
/** Of things that dry side by side, the one that takes longest for each reason. */
const longest = (all: Wait[]): Wait[] => [...Map.groupBy(all, w => w.what).values()].map(l => l.reduce((a, b) => b.until > a.until ? b : a));

/** When to begin in the workshop: a date, or so many days before the work on site. */
export const beginWords = (p: WorkPlan, day: number): string => p.start ? `by ${dayWords(dateAt(p.start, day))}` : day < 0 ? `at least ${plural(-day, 'day')} before Day 1` : `by Day ${day + 1}`;

/** Said in the place of the day the job is finished, while no work has a time. */
export const UNTIMED = 'When the job is finished is not known: no work has a time of your own yet.';
/** The whole plan in one line. */
export function daysLine(plan: WorkPlan, p: Days): string {
  if (!p.steps.length) return 'Lay some tile first.';
  const last = p.days.at(-1), use = p.ready[0], hot = p.steam[0], days = p.days.filter(d => d.work.some(w => w.step.task !== 'test')).length, early = p.missing.length ? ' at the earliest' : '';
  const begin = Math.min(...p.workshop.flatMap(w => w.begin ?? []));
  if (!p.timed && p.missing.length) return `${last && last.at > 0 ? `At least ${plural(last.at + 1, 'day')} go by, only for what has to dry. ` : ''}${UNTIMED}`;
  return `${begin < Infinity ? `Begin the decorated tile ${beginWords(plan, begin)}. ` : ''}${p.missing.length ? 'At least ' : ''}${plural(days, 'day')} of work${last ? `, done ${plan.start ? '' : 'on '}${whenWords(plan, last.at)}${early}` : ''}${use ? `. Water in the shower from ${whenWords(plan, Math.floor(use.until / 24 + EPS))}${early}` : ''}${hot ? `. Steam from ${whenWords(plan, Math.floor(hot.until / 24 + EPS))}${early}` : ''}.`;
}
/** Days off between the first and the last day of work, for whoever reads the plan. Those on a weekend that is free anyway are not named. */
export const daysOffIn = (plan: WorkPlan, p: Pick<Days, 'days'>): string[] => { const from = p.days[0]?.date, to = p.days.at(-1)?.date; return from && to ? (plan.off ?? []).filter(d => d > from && d < to && (plan.weekends || ![0, 6].includes(weekday(d)))) : []; };
/** Work on one day in words: "Set wall tile, begins". */
export const workWords = (w: Day['work'][number]): string => `${w.step.name}${w.begins && w.ends ? '' : w.begins ? ', begin' : w.ends ? ', finish' : ', go on'}`;

/** A speed as it is typed: so much area in a day, in sq ft or m². */
export const speedOf = (mm2: number, units: Job['units']): number => Math.round(mm2 / (units === 'in' ? SQFT_MM2 : 1e6) * 100) / 100;
export const speedFrom = (n: number, units: Job['units']): number => n * (units === 'in' ? SQFT_MM2 : 1e6);
export const unitOf = (task: Task, units: Job['units']): string => ({ area: units === 'in' ? 'sq ft a day' : 'm² a day', hours: 'hours', clock: 'hours standing' })[TASK_WORDS[task].by];

/** The plan as the client needs it: which part of the work is when, and from when they have their room back. */
const PHASES: [string, Task[]][] = [['Taking out the old, and preparing', ['demo', 'prep', 'recess', 'level', 'boards', 'bed']], ['Waterproofing and its water test', ['wet', 'test', 'mat']], ['Setting tile', TILE], ['Grout and sealant', ['grout', 'seal', 'stone']], ['Fixtures, glass and clean up', ['finish']]];
export function phases(p: Days): { name: string; from: number; to: number }[] {
  return PHASES.flatMap(([name, tasks]) => { const own = p.steps.filter(s => tasks.includes(s.task)); return own.length ? [{ name, from: Math.floor(Math.min(...own.map(s => s.from)) / 24 + EPS), to: Math.floor(Math.max(...own.map(s => Math.max(s.from, s.to - EPS))) / 24 + EPS) }] : []; });
}
