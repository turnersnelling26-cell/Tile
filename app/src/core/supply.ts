// Orders to suppliers, and what came: which lines of the buying list went to whom, what is still on its way, and whether the boxes are of one shade.
//
// An order says once what it says. What the job needs is counted from the drawing each time, so the two are compared: a drawing that changed after the order shows as too little or too much.
// The app writes the order and nothing more: sending it is up to a person.
import { newId, type Job, type SupplyOrder } from './job.ts';
import { withLot } from './closing.ts';
import { FormatError } from './schema.ts';
import { haveWord, jobTakeoff, type JobTakeoff } from './takeoff.ts';
import { plural } from './words.ts';

export const SHELVES = { tile: 'Tile and stone', setting: 'Setting materials and systems', fixtures: 'Fixtures and glass' } as const;
export type Shelf = keyof typeof SHELVES;
/** Something the job has to buy, in the packs it is sold in. */
export type Need = { /** The same for the same thing whenever it is counted. */ key: string; name: string; maker: string; sku: string; count: number; /** One of them, in a word. */ unit: string; shelf: Shelf; /** Fired or quarried in lots that differ, so it should come from one. */ lots: boolean; /** What has to be settled before it can be ordered. */ loose: string };

/** More than one of them: boxes, tiles or slabs. */
export const many = (unit: string): string => unit === 'tile or slab' ? 'tiles or slabs' : plural(2, unit).slice(2);
const one = (words: string) => words.replace(/s$/, '');
/** What there is to buy, by the piece or pack. What is on hand is taken off already; lines that come out of the bags of another line are left out. */
export function needsOf(job: Job, list: Pick<JobTakeoff, 'items' | 'parts'> = jobTakeoff(job)): Need[] {
  const out = list.items.flatMap((p): Need[] => {
    const m = p.material, tile = m.type === 'tile' || m.type === 'stone' || m.type === 'set' || m.type === 'glass'; if (p.shared || m.clay) return [];
    const byPack = p.packs !== null, whole = p.unit === 'tiles' || p.unit === 'sheets' || p.unit === 'length' || p.unit === 'stone', count = byPack ? p.packs! : whole ? Math.max(0, Math.ceil(p.need - (p.have ?? 0) - 1e-6)) : 0;
    if (!count && (byPack || whole)) return []; // enough is there
    return [{ key: `material/${m.id}${p.unit === 'stone' ? '/stone' : ''}`, name: m.name, maker: m.maker, sku: m.sku ?? '', count, unit: byPack ? m.pack.kind : p.unit === 'stone' ? 'tile or slab' : whole ? one(haveWord(p)) : m.pack.kind, shelf: tile ? 'tile' : 'setting', lots: tile || m.type === 'grout', loose: byPack || whole ? '' : `How many: enter what one ${m.pack.kind} holds under Materials.` }];
  });
  for (const { part: p, shared } of list.parts) if (!shared && p.count > 0) out.push({ key: `part/${p.id}`, name: p.name, maker: p.maker, sku: p.sku, count: p.count, unit: p.unit, shelf: p.fixture ? 'fixtures' : 'setting', lots: false, loose: '' });
  return out;
}

export type SupplyLine = SupplyOrder['lines'][number];
export const cameOf = (l: SupplyLine): number => l.came.reduce((n, c) => n + c.count, 0);
export const orderedOf = (job: Job, key: string): number => (job.supply ?? []).reduce((n, o) => n + o.lines.filter(l => l.key === key).reduce((n, l) => n + l.count, 0), 0);
export const lotsOf = (job: Job, key: string): string[] => [...new Set((job.supply ?? []).flatMap(o => o.lines.filter(l => l.key === key).flatMap(l => l.came.map(c => c.lot.trim()))).filter(Boolean))];

export type SupplyState = {
  /** Needed and on no order yet, or not enough of it. */ open: (Need & { ordered: number; missing: number })[];
  /** On its way. */ due: { order: SupplyOrder; line: SupplyLine; missing: number }[];
  /** What a person should know, worst first: too much or too little after a change, two shades of one tile. */ says: string[];
};
export function supplyOf(job: Job, needs: Need[] = needsOf(job)): SupplyState {
  const orders = job.supply ?? [], says: string[] = [], known = new Map(needs.map(n => [n.key, n])), lines = orders.flatMap(o => o.lines);
  const open = needs.map(n => { const ordered = orderedOf(job, n.key); return { ...n, ordered, missing: Math.max(0, n.count - ordered) }; }).filter(n => n.missing > 0 || n.loose && !n.ordered);
  for (const [key, of] of Map.groupBy(lines, l => l.key)) {
    const n = known.get(key), ordered = of.reduce((t, l) => t + l.count, 0), { name, unit } = of[0], lots = lotsOf(job, key);
    if (!n) says.push(`${name}: ${plural(ordered, unit)} ordered, but the job has no need of it now. The drawing changed, or you have it already.`);
    else if (n.unit !== unit && !n.loose) says.push(`${name}: ordered by the ${unit}, and counted by the ${n.unit} now. Compare them by hand.`);
    else if (ordered < n.count) says.push(`${name}: ${plural(ordered, unit)} ordered, and the drawing needs ${n.count} now.`);
    else if (!n.loose && ordered > n.count) says.push(`${name}: ${plural(ordered, unit)} ordered, ${ordered - n.count} more than the drawing needs now.`);
    if (lots.length > 1 && (n?.lots ?? true)) says.push(`${name} came from ${lots.length} lots (${lots.join(', ')}). Shade and size can differ: lay some of each side by side, then keep a lot to one wall or ask for boxes of one lot.`);
  }
  return { open, due: orders.flatMap(order => order.lines.flatMap(line => { const missing = line.count - cameOf(line); return missing > 0 ? [{ order, line, missing }] : []; })), says };
}
/** written: nobody has sent it yet. sent: on its way. part: some of it came. came: all of it. */
export const stateOf = (o: SupplyOrder): 'written' | 'sent' | 'part' | 'came' => o.lines.every(l => cameOf(l) >= l.count) ? 'came' : o.lines.some(l => cameOf(l) > 0) ? 'part' : o.sent ? 'sent' : 'written';
export const isLate = (o: SupplyOrder, today: string): boolean => o.need !== null && o.need < today && stateOf(o) !== 'came';

/** Orders of which something has not come, in few words, for the list of all jobs. */
export type Coming = { number: number; to: string; need: string | null; sent: boolean; /** Lines that are not all here. */ lines: number; /** The first of them. */ what: string };
export const comingOf = (job: Job): Coming[] => (job.supply ?? []).flatMap(o => { const left = o.lines.filter(l => cameOf(l) < l.count); return left.length ? [{ number: o.number, to: o.to, need: o.need, sent: o.sent !== null, lines: left.length, what: left[0].name }] : []; });

/** Whom orders went to, each once, however it was typed. */
export const suppliersOf = (jobs: Pick<Job, 'supply'>[]): string[] => once(jobs.flatMap(j => (j.supply ?? []).map(o => o.to)));
export const once = (names: string[]): string[] => names.map(n => n.trim()).filter((n, i, all) => n && all.findIndex(x => x.toLowerCase() === n.toLowerCase()) === i);

/** What of the things a day of the work plan needs is not here, in words; nothing before the first order is written, because then nobody keeps track of it here. `date`: of that day, where it is known. */
export function notHere(job: Job, names: string[], date: string | null, needs: Need[] = job.supply ? needsOf(job) : []): string[] {
  const orders = job.supply ?? []; if (!orders.length) return [];
  return [...new Set(names)].flatMap(name => {
    const lines = orders.flatMap(o => o.lines.filter(l => l.name === name).map(l => ({ o, l }))), due = lines.filter(({ l }) => cameOf(l) < l.count), short = needs.filter(n => n.name === name && !n.loose).reduce((t, n) => t + Math.max(0, n.count - orderedOf(job, n.key)), 0), one = needs.find(n => n.name === name);
    return [...short ? [`${name}: ${short} ${short === 1 ? one!.unit : many(one!.unit)} not ordered yet`] : [], ...due.map(({ o, l }) => `${name}: ${l.count - cameOf(l)} ${l.count - cameOf(l) === 1 ? l.unit : many(l.unit)} still to come from ${o.to}${o.need ? `, asked for by ${o.need}${date && o.need > date ? ', which is after this day' : ''}` : ''}`)];
  });
}

export type SupplyWanted = { to: string; on: string; /** Keys of what goes on it, and how many where it is not all that is missing. */ take: { key: string; count?: number }[]; need?: string | null; ship?: string; note?: string };
/** Writes the next order. Throws, in words for the user, when it cannot be. */
export function writeSupply(job: Job, w: SupplyWanted, needs: Need[] = needsOf(job)): SupplyOrder {
  const all = job.supply ?? [], to = w.to.trim(); if (!to) throw new FormatError('Say who the order goes to.');
  if (!w.take.length) throw new FormatError('Nothing is chosen for this order.');
  const lines = w.take.map(({ key, count }): SupplyLine => {
    const n = needs.find(n => n.key === key); if (!n) throw new FormatError(`There is nothing “${key}” to buy for this job.`);
    const missing = count ?? Math.max(0, n.count - orderedOf(job, key)); if (!missing) throw new FormatError(n.loose ? `${n.name}: ${n.loose}` : `${n.name} is ordered already.`);
    return { key, name: n.name, maker: n.maker, sku: n.sku, count: missing, unit: n.unit, came: [] };
  });
  const number = Math.max(0, ...all.map(o => o.number)) + 1, last = all.at(-1);
  return { id: newId(`order ${number}`, all.map(o => o.id)), number, to, on: w.on, sent: null, need: w.need ?? null, ship: w.ship ?? last?.ship ?? '', note: w.note ?? '', lines };
}
export const withSupply = (job: Job, o: SupplyOrder): Job['supply'] => { const all = job.supply ?? []; return all.some(x => x.id === o.id) ? all.map(x => x.id === o.id ? o : x) : [...all, o]; };
export const withoutSupply = (job: Job, id: string): Job['supply'] => { const rest = (job.supply ?? []).filter(o => o.id !== id); return rest.length ? rest : undefined; };
/** Writes down what came. A lot of tile or grout goes into the site record too, where the closing file finds it. */
export function received(job: Job, id: string, came: { key: string; count: number; lot?: string; note?: string }[], on: string): Pick<Job, 'supply' | 'site'> {
  const o = job.supply?.find(o => o.id === id); if (!o) throw new FormatError('There is no such order.');
  for (const c of came) if (!o.lines.some(l => l.key === c.key)) throw new FormatError(`“${c.key}” is not on order ${o.number}.`);
  const next: SupplyOrder = { ...o, /** What comes was sent for. */ sent: o.sent ?? o.on, lines: o.lines.map(l => { const now = came.filter(c => c.key === l.key && c.count > 0); return now.length ? { ...l, came: [...l.came, ...now.map(c => ({ on, count: c.count, lot: c.lot?.trim() ?? '', note: c.note?.trim() ?? '' }))] } : l; }) }, supply = withSupply(job, next)!;
  let site = job.site;
  for (const c of came) { const m = /^material\/([^/]+)/.exec(c.key)?.[1]; if (m && c.lot?.trim() && job.materials.some(x => x.id === m)) site = withLot(site, m, lotsOf({ ...job, supply }, c.key).join(', '), taken => newId('lot', taken)); }
  return { supply, site };
}
/** The order as plain words, to paste into a mail or a message to the supplier. */
export function supplyText(job: Job, o: SupplyOrder): string {
  const lots = o.lines.some(l => wantsLot(l, job));
  return [`Order ${orderName(job, o)}`, ...o.need ? [`Needed by ${o.need}`] : [], ...o.ship.trim() ? [`Deliver to: ${o.ship.trim()}`] : [], '', ...o.lines.map(l => `${l.count} ${l.count === 1 ? l.unit : many(l.unit)}  ${l.name}${l.maker ? `, ${l.maker}` : ''}${l.sku ? `, item ${l.sku}` : ''}`), ...lots ? ['', LOT_WORDS] : [], ...o.note.trim() ? ['', o.note.trim()] : [], ...job.offer.from.trim() ? ['', job.offer.from.trim()] : []].join('\n');
}
export const LOT_WORDS = 'Please send each tile from one shade and size lot, and say what is not in stock.';
export const wantsLot = (l: SupplyLine, job: Job): boolean => { const m = job.materials.find(m => m.id === /^material\/([^/]+)/.exec(l.key)?.[1]); return !!m && (m.type === 'tile' || m.type === 'stone' || m.type === 'set' || m.type === 'glass'); };
export const orderName = (job: Pick<Job, 'name'>, o: SupplyOrder): string => `${o.number}, ${job.name}`;
