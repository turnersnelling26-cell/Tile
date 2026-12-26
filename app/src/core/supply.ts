// Orders to suppliers, and what came: which lines of the buying list went to whom, what is still on its way, and whether the boxes are of one shade.
//
// An order says once what it says. What the job needs is counted from the drawing each time, so the two are compared: a drawing that changed after the order shows as too little or too much.
// The app writes the order and nothing more: sending it is up to a person.
import { newId, type Job, type Material, type SupplyOrder, type SupplyReturn } from './job.ts';
import { withLot } from './closing.ts';
import { FormatError } from './schema.ts';
import { haveWord, jobTakeoff, type JobTakeoff } from './takeoff.ts';
import { SQFT_MM2 } from './units.ts';
import { plural } from './words.ts';

export const SHELVES = { tile: 'Tile and stone', setting: 'Setting materials and systems', fixtures: 'Fixtures and glass' } as const;
export type Shelf = keyof typeof SHELVES;
/** Something the job has to buy, in the packs it is sold in. */
export type Need = { /** The same for the same thing whenever it is counted. */ key: string; name: string; maker: string; sku: string; count: number; /** One of them, in a word. */ unit: string; shelf: Shelf; /** Fired or quarried in lots that differ, so it should come from one. */ lots: boolean; /** What has to be settled before it can be ordered. */ loose: string; /** Bought by the box and laid by the piece: pieces to buy, waste included, and how many one box holds. */ pieces?: { need: number; box: number | null } };

/** More than one of them: boxes, tiles or slabs. */
export const many = (unit: string): string => unit === 'tile or slab' ? 'tiles or slabs' : plural(2, unit).slice(2);
const one = (words: string) => words.replace(/s$/, '');
/** What there is to buy, by the piece or pack. What is on hand is taken off already; lines that come out of the bags of another line are left out. */
export function needsOf(job: Job, list: Pick<JobTakeoff, 'items' | 'parts'> = jobTakeoff(job)): Need[] {
  const out = list.items.flatMap((p): Need[] => {
    const m = p.material, tile = m.type === 'tile' || m.type === 'stone' || m.type === 'set' || m.type === 'glass'; if (p.shared || m.clay) return [];
    const byPack = p.packs !== null, whole = p.unit === 'tiles' || p.unit === 'sheets' || p.unit === 'length' || p.unit === 'stone', count = byPack ? p.packs! : whole ? Math.max(0, Math.ceil(p.need - (p.have ?? 0) - 1e-6)) : 0;
    if (!count && (byPack || whole)) return []; // enough is there
    return [{ key: `material/${m.id}${p.unit === 'stone' ? '/stone' : ''}`, name: m.name, maker: m.maker, sku: m.sku ?? '', count, unit: byPack ? m.pack.kind : p.unit === 'stone' ? 'tile or slab' : whole ? one(haveWord(p)) : m.pack.kind, shelf: tile ? 'tile' : 'setting', lots: tile || m.type === 'grout', loose: byPack || whole ? '' : `How many: enter what one ${m.pack.kind} holds under Materials.`, ...m.pack.kind === 'box' && whole ? { pieces: { need: Math.max(0, p.need - (p.have ?? 0)), box: m.pack.pieces } } : {} }];
  });
  for (const { part: p, shared } of list.parts) if (!shared && p.count > 0) out.push({ key: `part/${p.id}`, name: p.name, maker: p.maker, sku: p.sku, count: p.count, unit: p.unit, shelf: p.fixture ? 'fixtures' : 'setting', lots: false, loose: '' });
  return out;
}

export type SupplyLine = SupplyOrder['lines'][number];
export const cameOf = (l: SupplyLine): number => l.came.reduce((n, c) => n + c.count, 0);
/** How many of a line went back, or only those that match. */
export const goneOf = (o: SupplyOrder, key: string, which: (b: SupplyReturn) => boolean = () => true): number => (o.back ?? []).filter(which).reduce((n, b) => n + b.lines.filter(l => l.key === key && l.box === undefined).reduce((n, l) => n + l.count, 0), 0);
/** How many single pieces of a line came broken or wrong, or only those that match. */
export const brokenOf = (o: SupplyOrder, key: string, which: (b: SupplyReturn) => boolean = () => true): number => (o.back ?? []).filter(which).reduce((n, b) => n + b.lines.filter(l => l.key === key && l.box !== undefined).reduce((n, l) => n + l.count, 0), 0);
const awaited = (b: SupplyReturn) => b.swap && !b.here;
/** Pieces the supplier still has to send in place of broken ones. */
export const waitingOf = (o: SupplyOrder, key: string): number => brokenOf(o, key, awaited);
const materialOf = (job: Pick<Job, 'materials'>, key: string): Material | undefined => job.materials.find(m => m.id === /^material\/([^/]+)/.exec(key)?.[1]);
/** One of what is in a box, in a word. */
export const pieceOf = (job: Pick<Job, 'materials'>, key: string): string => { const m = materialOf(job, key); return !m ? 'piece' : m.type === 'set' || m.type === 'tile' && m.sheet ? 'sheet' : m.type === 'tile' || m.type === 'stone' || m.type === 'glass' ? 'tile' : 'piece'; };
/** Whether single pieces can be broken out of what a line is ordered in. */
export const byPiece = (job: Pick<Job, 'materials'>, l: { key: string; unit: string }): boolean => l.unit === 'box' && !!materialOf(job, l.key);
/** A line of a return in words: “2 boxes”, or “3 tiles” of a box. */
export const backWords = (job: Pick<Job, 'materials'>, o: SupplyOrder, x: SupplyReturn['lines'][number]): string => { const unit = o.lines.find(l => l.key === x.key)?.unit ?? 'pack'; return x.box !== undefined ? plural(x.count, pieceOf(job, x.key)) : `${x.count} ${x.count === 1 ? unit : many(unit)}`; };
/** What came, without what the supplier replaces: that is on its way again. */
export const hereOf = (o: SupplyOrder, l: SupplyLine): number => cameOf(l) - goneOf(o, l.key, b => b.swap);
/** Whether the new goods for a return that is replaced are here. */
export const replaced = (o: SupplyOrder, b: SupplyReturn): boolean => b.swap && b.lines.every(x => x.box !== undefined ? !!b.here : o.lines.every(l => l.key !== x.key || hereOf(o, l) >= l.count));
/** Whether all of a line is here, whole. */
export const allHere = (o: SupplyOrder, l: SupplyLine): boolean => hereOf(o, l) >= l.count && !waitingOf(o, l.key);
/** Boxes that were opened at least, by the pieces found broken in them. */
const openedOf = (o: SupplyOrder, key: string): number => { const all = (o.back ?? []).flatMap(b => b.lines.filter(x => x.key === key && x.box !== undefined)); return all.length ? Math.max(1, Math.ceil(all.reduce((n, x) => n + (x.box ? x.count / x.box : 0), 0) - 1e-6)) : 0; };
/** How many of a line can still go back: never more than came, and no box that was opened for a broken piece. */
export const ableBack = (o: SupplyOrder, l: SupplyLine): number => Math.max(0, cameOf(l) - goneOf(o, l.key) - openedOf(o, l.key));
/** How many pieces of a line can be written down as broken: no more than are in the boxes that came. */
export const ableBroken = (o: SupplyOrder, l: SupplyLine, box: number | null): number => { const packs = Math.max(0, cameOf(l) - goneOf(o, l.key)); return !packs ? 0 : box === null ? 1e6 : Math.max(0, Math.floor(packs * box) - brokenOf(o, l.key, b => !b.here)); };
/** Ordered of one thing, over all orders. What went back wrong or broken for a credit has to be ordered again, so it does not count. */
export const orderedOf = (job: Job, key: string): number => (job.supply ?? []).reduce((n, o) => n + o.lines.filter(l => l.key === key).reduce((n, l) => n + Math.min(l.count, Math.max(l.count, cameOf(l)) - goneOf(o, key, b => b.why !== 'over' && !b.swap)), 0), 0);
/** Of that, what went back because it was over. */
const overOf = (job: Job, key: string): number => (job.supply ?? []).reduce((n, o) => n + goneOf(o, key, b => b.why === 'over'), 0);
/** Of what is bought by the box: pieces that came broken and are not made good. `good`: whole ones there are, with the boxes still to come; null when it is not known what a box holds. */
export function goodOf(job: Job, n: Need): { waiting: number; lost: number; good: number | null } {
  const all = job.supply ?? [], sum = (which: (b: SupplyReturn) => boolean) => all.reduce((t, o) => t + brokenOf(o, n.key, which), 0), waiting = sum(awaited), lost = sum(b => !b.swap);
  return { waiting, lost, good: n.pieces?.box ? (orderedOf(job, n.key) - overOf(job, n.key)) * n.pieces.box - waiting - lost : null };
}
/** How much of it has to be ordered still. Broken pieces that are credited can take one box more; replaced ones are on their way. */
export function missingOf(job: Job, n: Need): number {
  const packs = Math.max(0, n.count - orderedOf(job, n.key)), { waiting, lost, good } = goodOf(job, n);
  return lost && good !== null && n.unit === 'box' ? Math.max(packs, Math.ceil((n.pieces!.need - good - waiting) / n.pieces!.box! - 1e-6)) : packs;
}
export const lotsOf = (job: Job, key: string): string[] => [...new Set((job.supply ?? []).flatMap(o => o.lines.filter(l => l.key === key).flatMap(l => l.came.map(c => c.lot.trim()))).filter(Boolean))];

export type SupplyState = {
  /** Needed and on no order yet, or not enough of it. */ open: (Need & { ordered: number; missing: number })[];
  /** On its way. */ due: { order: SupplyOrder; line: SupplyLine; missing: number; /** Single pieces in place of broken ones. */ pieces: number }[];
  /** What a person should know, worst first: too much or too little after a change, two shades of one tile. */ says: string[];
};
export function supplyOf(job: Job, needs: Need[] = needsOf(job)): SupplyState {
  const orders = job.supply ?? [], says: string[] = [], known = new Map(needs.map(n => [n.key, n])), lines = orders.flatMap(o => o.lines);
  const open = needs.map(n => { const ordered = orderedOf(job, n.key); return { ...n, ordered, missing: missingOf(job, n) }; }).filter(n => n.missing > 0 || n.loose && !n.ordered);
  for (const [key, of] of Map.groupBy(lines, l => l.key)) {
    const n = known.get(key), ordered = orderedOf(job, key), over = overOf(job, key), kept = ordered - over, { name, unit } = of[0], lots = lotsOf(job, key), but = over ? `, and ${over} went back` : '';
    if (!n) { if (kept > 0) says.push(`${name}: ${plural(ordered, unit)} ordered${but}, but the job has no need of it now. The drawing changed, or you have it already.`); }
    else if (n.unit !== unit && !n.loose) says.push(`${name}: ordered by the ${unit}, and counted by the ${n.unit} now. Compare them by hand.`);
    else if (ordered < n.count) says.push(`${name}: ${plural(ordered, unit)} ordered, and the drawing needs ${n.count} now.`);
    else if (!n.loose && kept > n.count) says.push(`${name}: ${plural(ordered, unit)} ordered${but}, ${kept - n.count} more than the drawing needs now.`);
    if (n) says.push(...brokenSays(job, n));
    if (lots.length > 1 && (n?.lots ?? true)) says.push(`${name} came from ${lots.length} lots (${lots.join(', ')}). Shade and size can differ: lay some of each side by side, then keep a lot to one wall or ask for boxes of one lot.`);
  }
  return { open, due: orders.flatMap(order => order.lines.flatMap(line => { const missing = Math.max(0, line.count - hereOf(order, line)), pieces = waitingOf(order, line.key); return missing || pieces ? [{ order, line, missing, pieces }] : []; })), says };
}
/** When broken pieces leave less than the job needs, or it cannot be told. */
function brokenSays(job: Job, n: Need): string[] {
  const { waiting, lost, good } = goodOf(job, n), one = pieceOf(job, n.key), of = plural(waiting + lost, one); if (!waiting && !lost) return [];
  if (good === null) return [`${n.name}: ${of} came broken. How many a box holds is not entered under Materials, so the app cannot tell whether the good ones are enough.`];
  const need = Math.ceil(n.pieces!.need - 1e-6); if (good >= need) return [];
  const less = missingOf(job, n); return [`${n.name}: ${of} came broken. That leaves ${good} good ones, and the job needs ${need} with waste. ${less ? `${plural(less, n.unit)} more to order.` : 'The new ones on their way make up for it: do not count on them before they are here.'}`];
}
/** written: nobody has sent it yet. sent: on its way. part: some of it came. came: all of it. */
export const stateOf = (o: SupplyOrder): 'written' | 'sent' | 'part' | 'came' => o.lines.every(l => allHere(o, l)) ? 'came' : o.lines.some(l => cameOf(l) > 0) ? 'part' : o.sent ? 'sent' : 'written';
export const isLate = (o: SupplyOrder, today: string): boolean => o.need !== null && o.need < today && stateOf(o) !== 'came';

/** Orders of which something has not come, in few words, for the list of all jobs. */
export type Coming = { number: number; to: string; need: string | null; sent: boolean; /** Lines that are not all here. */ lines: number; /** The first of them. */ what: string };
export const comingOf = (job: Job): Coming[] => (job.supply ?? []).flatMap(o => { const left = o.lines.filter(l => !allHere(o, l)); return left.length ? [{ number: o.number, to: o.to, need: o.need, sent: o.sent !== null, lines: left.length, what: left[0].name }] : []; });

/** Whom orders went to, each once, however it was typed. */
export const suppliersOf = (jobs: Pick<Job, 'supply'>[]): string[] => once(jobs.flatMap(j => (j.supply ?? []).map(o => o.to)));
export const once = (names: string[]): string[] => names.map(n => n.trim()).filter((n, i, all) => n && all.findIndex(x => x.toLowerCase() === n.toLowerCase()) === i);

/** What of the things a day of the work plan needs is not here, in words; nothing before the first order is written, because then nobody keeps track of it here. `date`: of that day, where it is known. */
export function notHere(job: Job, names: string[], date: string | null, needs: Need[] = job.supply ? needsOf(job) : []): string[] {
  const orders = job.supply ?? []; if (!orders.length) return [];
  return [...new Set(names)].flatMap(name => {
    const lines = orders.flatMap(o => o.lines.filter(l => l.name === name).map(l => ({ o, l }))), due = lines.filter(({ o, l }) => hereOf(o, l) < l.count), pieces = lines.filter(({ o, l }) => waitingOf(o, l.key)), short = needs.filter(n => n.name === name && !n.loose).reduce((t, n) => t + missingOf(job, n), 0), one = needs.find(n => n.name === name);
    return [...short ? [`${name}: ${short} ${short === 1 ? one!.unit : many(one!.unit)} not ordered yet`] : [], ...due.map(({ o, l }) => `${name}: ${l.count - hereOf(o, l)} ${l.count - hereOf(o, l) === 1 ? l.unit : many(l.unit)} still to come from ${o.to}${o.need ? `, asked for by ${o.need}${date && o.need > date ? ', which is after this day' : ''}` : ''}`), ...pieces.map(({ o, l }) => `${name}: ${plural(waitingOf(o, l.key), pieceOf(job, l.key))} still to come from ${o.to} in place of broken ones`)];
  });
}

export type SupplyWanted = { to: string; on: string; /** Keys of what goes on it, and how many where it is not all that is missing. */ take: { key: string; count?: number }[]; need?: string | null; ship?: string; note?: string };
/** Writes the next order. Throws, in words for the user, when it cannot be. */
export function writeSupply(job: Job, w: SupplyWanted, needs: Need[] = needsOf(job)): SupplyOrder {
  const all = job.supply ?? [], to = w.to.trim(); if (!to) throw new FormatError('Say who the order goes to.');
  if (!w.take.length) throw new FormatError('Nothing is chosen for this order.');
  const lines = w.take.map(({ key, count }): SupplyLine => {
    const n = needs.find(n => n.key === key); if (!n) throw new FormatError(`There is nothing “${key}” to buy for this job.`);
    const missing = count ?? missingOf(job, n); if (!missing) throw new FormatError(n.loose ? `${n.name}: ${n.loose}` : `${n.name} is ordered already.`);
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

// ---- What goes back ----
export const WHY_BACK = { over: 'Left over', wrong: 'Wrong goods', broken: 'Broken or faulty' } as const;
export type BackWanted = { on: string; why: SupplyReturn['why']; take: { key: string; count: number; /** Single pieces out of a box, not boxes. */ pieces?: boolean }[]; note?: string; /** They send new ones instead of a credit. */ swap?: boolean; expect?: number | null; credit?: SupplyReturn['credit'] };
const orderOf = (job: Job, id: string): SupplyOrder => { const o = job.supply?.find(o => o.id === id); if (!o) throw new FormatError('There is no such order.'); return o; };
/** Writes down what goes back to the supplier of an order. Throws, in words for the user, when it cannot be. */
export function writeBack(job: Job, id: string, w: BackWanted): { supply: Job['supply']; back: SupplyReturn } {
  const o = orderOf(job, id), all = o.back ?? [], lines = [...Map.groupBy(w.take, t => `${t.pieces ? 1 : 0}${t.key}`).values()].map((t): SupplyReturn['lines'][number] => ({ key: t[0].key, count: t.reduce((n, x) => n + x.count, 0), ...t[0].pieces ? { box: materialOf(job, t[0].key)?.pack.pieces ?? null } : {} })).filter(t => t.count !== 0);
  if (!lines.length) throw new FormatError('Say what goes back, and how many.');
  for (const { key, count, box } of lines) {
    const l = o.lines.find(l => l.key === key); if (!l) throw new FormatError(`“${key}” is not on order ${o.number}. On it are: ${o.lines.map(l => `${l.key} (${l.name})`).join(', ')}.`);
    if (box !== undefined) {
      const one = pieceOf(job, key), most = ableBroken(o, l, box);
      if (w.why === 'over') throw new FormatError(`${l.name}: what is left over goes back by the ${l.unit}. Single ${plural(2, one).slice(2)} are for broken or wrong ones.`);
      if (!byPiece(job, l)) throw new FormatError(`${l.name} is ordered by the ${l.unit}, not by the box, so write down how many ${many(l.unit)} are broken.`);
      if (count < 0 || !Number.isInteger(count)) throw new FormatError(`${l.name}: only whole ${plural(2, one).slice(2)} are counted, so ${count} cannot be. A ${one} in two halves is one.`);
      if (!cameOf(l)) throw new FormatError(`${l.name}: none of it was checked in on order ${o.number}, so none can be broken.`);
      if (count > most) throw new FormatError(`${l.name}: no more than ${plural(most, one)} can be broken: that is what is in the boxes that came, without what is written down already.`);
      continue;
    }
    const came = cameOf(l), can = ableBack(o, l), opened = openedOf(o, key), of = (n: number) => `${n} ${n === 1 ? l.unit : many(l.unit)}`;
    if (count < 0 || !Number.isInteger(count)) throw new FormatError(`${l.name}: only whole ${many(l.unit)} go back, so ${count} cannot be.`);
    if (!came) throw new FormatError(`${l.name}: none of it was checked in on order ${o.number}, so none can go back.`);
    if (count > can) throw new FormatError(`${l.name}: ${of(came)} came on order ${o.number}${can < came - opened ? ` and ${came - can - opened} went back already` : ''}${opened ? ` and ${of(opened)} had broken pieces in ${opened === 1 ? 'it' : 'them'}` : ''}, so ${can ? `no more than ${can} can go back` : 'nothing is left to go back'}.`);
  }
  if (w.swap && w.why === 'over') throw new FormatError('What is left over goes back for a credit. Only wrong or broken goods are replaced.');
  if (w.swap && (w.credit || w.expect != null)) throw new FormatError('Either the supplier sends new ones or gives a credit. Write two returns when it is some of both.');
  const number = Math.max(0, ...all.map(b => b.number)) + 1, back: SupplyReturn = { id: newId(`return ${number}`, all.map(b => b.id)), number, on: w.on, why: w.why, note: w.note?.trim() ?? '', lines, swap: !!w.swap, expect: w.expect ?? null, credit: w.credit ?? null };
  return { supply: withSupply(job, { ...o, back: [...all, back] }), back };
}
/** Writes down that single pieces came broken, as they are found when the delivery is checked in. Goods ordered in anything but boxes are counted in what they are ordered in. */
export const brokenTake = (job: Job, id: string, key: string, count: number): BackWanted['take'][number] => { const l = orderOf(job, id).lines.find(l => l.key === key); return { key, count, ...l && byPiece(job, l) ? { pieces: true } : {} }; };
/** Checks a delivery in, with the pieces found broken in it (“broken” is part of what came). The credit for them is expected at the price of a box, where it is entered. */
export function checkIn(job: Job, id: string, came: (Parameters<typeof received>[2][number] & { broken?: number })[], on: string, swap: boolean): Pick<Job, 'supply' | 'site'> & { why: string } {
  const got = { ...job, ...received(job, id, came.map(({ broken: _, ...c }) => c), on) }, take = came.filter(c => c.broken).map(c => brokenTake(job, id, c.key, c.broken!)); if (!take.length) return { supply: got.supply, site: got.site, why: '' };
  for (const c of came) { const l = orderOf(job, id).lines.find(l => l.key === c.key); if (l && !byPiece(job, l) && (c.broken ?? 0) > c.count) throw new FormatError(`${l.name}: ${c.count} came, so ${c.broken} cannot be broken.`); }
  const worth = swap ? { amount: null, why: '' } : piecesWorth(job, take); return { supply: writeBack(got, id, { on, why: 'broken', take, swap, expect: worth.amount }).supply, site: got.site, why: worth.why };
}
/** What broken pieces are worth: the price of a box by what is in it, as entered under Materials, before tax. Null with the reason when it cannot be told. */
export function piecesWorth(job: Job, take: BackWanted['take']): { amount: number | null; why: string } {
  let sum = 0;
  for (const { key, count, pieces } of take) {
    const m = materialOf(job, key), { price, pack } = m ?? {}; if (!m || !count) continue; if (!price) return { amount: null, why: `No price is entered for ${m.name}, so type the amount.` };
    const box = pack!.pieces, sq = price.per === 'sqft' ? SQFT_MM2 : price.per === 'm2' ? 1e6 : 0, [w, h] = m.size, alone = !box && !pack!.area, words = plural(2, pieceOf(job, key)).slice(2);
    const one = price.per === 'piece' ? price.amount : price.per === 'pack' ? box ? price.amount / box : null : sq ? price.amount / sq * (pack!.area && box ? pack!.area / box : w * h) : null;
    if (!pieces && !alone) { const full = price.per === 'pack' ? price.amount : sq && pack!.area ? price.amount * pack!.area / sq : one !== null && box ? one * box : null; if (full === null) return { amount: null, why: `What a ${pack!.kind} of ${m.name} costs cannot be told from what is entered under Materials, so type the amount.` }; sum += full * count; continue; }
    if (one === null || pieces && !box && price.per !== 'piece') return { amount: null, why: `How many ${words} are in a ${pack!.kind} of ${m.name} is not entered under Materials, so type the amount.` };
    sum += one * count;
  }
  return { amount: Math.round(sum * 100) / 100, why: '' };
}
/** The day the new pieces for broken ones came, or null when they did not after all. Whole boxes are checked in on the order. */
export function withNewPieces(job: Job, id: string, number: number, on: string | null): Job['supply'] {
  const o = orderOf(job, id), b = backOf(o, number); if (!b.swap) throw new FormatError(`Return ${number} of order ${o.number} is for a credit, so no new ones come for it.`);
  if (b.lines.every(x => x.box === undefined)) throw new FormatError(`Return ${number} of order ${o.number} is of whole ${many(o.lines.find(l => l.key === b.lines[0].key)?.unit ?? 'box')}: check the new ones in on the order.`);
  const { here: _, ...plain } = b; return withSupply(job, { ...o, back: o.back!.map(x => x === b ? { ...plain, ...on ? { here: on } : {} } : x) });
}
/** The credit that came for a return, or null when it did not after all. */
export function withCredit(job: Job, id: string, number: number, credit: SupplyReturn['credit']): Job['supply'] {
  const o = orderOf(job, id), b = backOf(o, number); if (b.swap && credit) throw new FormatError(`Return ${number} of order ${o.number} is replaced with new goods, so there is no credit for it.`);
  return withSupply(job, { ...o, back: o.back!.map(x => x === b ? { ...b, credit } : x) });
}
export function withoutBack(job: Job, id: string, number: number): Job['supply'] {
  const o = orderOf(job, id), b = backOf(o, number), rest = o.back!.filter(x => x !== b), { back: _, ...plain } = o; return withSupply(job, rest.length ? { ...plain, back: rest } : plain);
}
const backOf = (o: SupplyOrder, number: number): SupplyReturn => { const b = o.back?.find(b => b.number === number); if (!b) throw new FormatError(`Order ${o.number} has no return ${number}. ${o.back?.length ? `It has: ${o.back.map(b => b.number).join(', ')}.` : 'Nothing of it went back.'}`); return b; };
export type Credits = { /** All credits that came. */ got: number; /** Returns for a credit that has not come. */ awaited: { order: SupplyOrder; back: SupplyReturn }[]; /** What the suppliers said these will be, as far as that is written down. */ expected: number };
export function creditsOf(job: Pick<Job, 'supply'>): Credits {
  const all = (job.supply ?? []).flatMap(order => (order.back ?? []).map(back => ({ order, back }))), awaited = all.filter(({ back: b }) => !b.swap && !b.credit), sum = (n: number[]) => Math.round(n.reduce((a, b) => a + b, 0) * 100) / 100;
  return { got: sum(all.map(x => x.back.credit?.amount ?? 0)), awaited, expected: sum(awaited.map(x => x.back.expect ?? 0)) };
}

/** The order as plain words, to paste into a mail or a message to the supplier. */
export function supplyText(job: Job, o: SupplyOrder): string {
  const lots = o.lines.some(l => wantsLot(l, job));
  return [`Order ${orderName(job, o)}`, ...o.need ? [`Needed by ${o.need}`] : [], ...o.ship.trim() ? [`Deliver to: ${o.ship.trim()}`] : [], '', ...o.lines.map(l => `${l.count} ${l.count === 1 ? l.unit : many(l.unit)}  ${l.name}${l.maker ? `, ${l.maker}` : ''}${l.sku ? `, item ${l.sku}` : ''}`), ...lots ? ['', LOT_WORDS] : [], ...o.note.trim() ? ['', o.note.trim()] : [], ...job.offer.from.trim() ? ['', job.offer.from.trim()] : []].join('\n');
}
export const LOT_WORDS = 'Please send each tile from one shade and size lot, and say what is not in stock.';
export const wantsLot = (l: SupplyLine, job: Job): boolean => { const m = job.materials.find(m => m.id === /^material\/([^/]+)/.exec(l.key)?.[1]); return !!m && (m.type === 'tile' || m.type === 'stone' || m.type === 'set' || m.type === 'glass'); };
export const orderName = (job: Pick<Job, 'name'>, o: SupplyOrder): string => `${o.number}, ${job.name}`;
