// Change orders: what became different after the client agreed, what that costs, and what has been agreed in all.
//
// The latest approval by the client that has a price in it is the agreement. A change order is compared with it, or with the last change order that was agreed
// since. One is open at a time: a second one would rest on a change that may still be refused. What an order says is written down once and kept.
import { liveParts } from './amounts.ts';
import { designOnly } from './changes.ts';
import { planDays, tasksOf } from './days.ts';
import { area, bounds } from './geometry.ts';
import { checkJob, cutFrom, newId, readJob, settingOf, type Approval, type Job, type Layer, type Material, type Order, type Surface } from './job.ts';
import { jobMarks } from './marks.ts';
import { PER_WORDS, priceOf } from './price.ts';
import { FormatError } from './schema.ts';
import { tileable } from './surface.ts';
import { jobTakeoff } from './takeoff.ts';
import { faceWords } from './tileShape.ts';
import { areaWords, formatLength } from './units.ts';
import { money, patternWords, plural, SYSTEM_NAMES } from './words.ts';

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null), cents = (n: number) => Math.round(n * 100) / 100;

/** What the client agreed to first: their latest approval with a price, or, when none has one, their latest. */
export function contractOf(job: Job): Approval | null {
  const all = job.approvals.filter(a => a.role === 'client'), priced = all.filter(a => a.total !== null);
  return (priced.length ? priced : all).reduce<Approval | null>((best, a) => !best || a.on >= best.on ? a : best, null);
}
export type Agreed = { contract: Approval; /** Change orders on it, by number. */ orders: Order[]; waiting: Order | null; /** What the next one is compared with. */ last: { id: string; job: string; surfaces: Approval['surfaces'] }; /** With all that was agreed since; null when the approval has no price. */ total: number | null; /** What the agreed orders come to. */ added: number };
/** Where the job stands with the client; null before there is an approval of theirs. */
export function agreedOf(job: Job): Agreed | null {
  const contract = contractOf(job); if (!contract) return null;
  const orders = (job.orders ?? []).filter(o => o.contract === contract.id).toSorted((a, b) => a.number - b.number), yes = orders.filter(o => o.state === 'agreed'), added = cents(yes.reduce((n, o) => n + o.amount, 0)), last = yes.at(-1) ?? contract;
  return { contract, orders, waiting: orders.find(o => o.state === 'waiting') ?? null, last: { id: last.id, job: last.job, surfaces: last.surfaces }, total: contract.total === null ? null : cents(contract.total + added), added };
}
/** What was agreed before this order, for its paper: the sum on the approval and the orders agreed before it. */
export function before(job: Job, o: Order): { contract: Approval; earlier: Order[]; total: number | null } {
  const contract = job.approvals.find(a => a.id === o.contract)!, earlier = (job.orders ?? []).filter(x => x.contract === o.contract && x.state === 'agreed' && x.number < o.number).toSorted((a, b) => a.number - b.number);
  return { contract, earlier, total: contract.total === null ? null : cents(contract.total + earlier.reduce((n, x) => n + x.amount, 0)) };
}

/** The same thing by the same item number, or by name where there is none: a material can become another product under its old id. */
const product = (x: { name: string; maker: string; sku?: string }) => x.sku ? `${x.maker}/${x.sku}` : `${x.name}/${x.maker}`;
/** The job as it is now at the prices and rates that were agreed, and which ones that changes. What is on hand counts as it did then: tile that was bought for the job
 *  meanwhile must not look like money back. */
export function atAgreedPrices(was: Job, now: Job): { job: Job; held: string[] } {
  const held: string[] = [], cash = (n: number) => money(n, now.currency), keep = <T extends { id: string; name: string; maker: string; sku?: string }>(x: T, all: T[], price: (x: T) => unknown, put: (x: T, from: T) => T, words: (x: T) => string): T => {
    const old = all.find(y => y.id === x.id && product(y) === product(x)); if (!old || price(old) === null || same(price(old), price(x))) return x;
    held.push(`${x.name}: ${words(old)}, now ${words(x)}`); return put(x, old);
  };
  const materials = now.materials.map(m => keep<Material>(m, was.materials, x => x.price, (x, o) => ({ ...x, price: o.price }), x => x.price ? cash(x.price.amount) : 'not entered'));
  const parts = now.parts.map(p => keep(p, was.parts, x => x.price, (x, o) => ({ ...x, price: o.price }), x => x.price === null ? 'not entered' : cash(x.price)));
  const labor = now.offer.labor.map(l => { const old = was.offer.labor.find(x => x.id === l.id && x.of === l.of && x.per === l.per); if (!old || old.rate === null || old.rate === l.rate) return l; held.push(`${l.text}: ${cash(old.rate)}, now ${l.rate === null ? 'not entered' : cash(l.rate)}`); return { ...l, rate: old.rate }; });
  const { markupPercent, taxPercent, taxOn, materials: counted } = was.offer;
  if (markupPercent !== now.offer.markupPercent) held.push(`Added to materials: ${markupPercent}%, now ${now.offer.markupPercent}%`);
  if (taxPercent !== now.offer.taxPercent || taxOn !== now.offer.taxOn) held.push('The tax');
  return { job: { ...now, materials, parts, onHand: was.onHand.filter(x => materials.some(m => m.id === x.material)), offer: { ...now.offer, labor, markupPercent, taxPercent, taxOn, materials: counted } }, held };
}

export type Cost = Pick<Order, 'lines' | 'tax' | 'amount'> & { /** What the change needs and has no price yet. */ missing: string[] };
/** The difference in price between two designs, line by line, with what the user adds to it. Both are priced here and now, so that only the change makes a difference. */
export function costOf(was: Job, now: Job, extras: Order['extras']): Cost {
  const [a, b] = [was, now].map(j => priceOf(j)), sum = (p: typeof a) => { const all = new Map<string, { amount: number; detail: string }>(); for (const l of p.lines) { const old = all.get(l.text); all.set(l.text, old ? { amount: old.amount + l.amount, detail: '' } : { amount: l.amount, detail: l.detail ?? '' }); } return all; };
  const [x, y] = [sum(a), sum(b)], lines = [...new Set([...x.keys(), ...y.keys()])].flatMap(text => {
    const [p, q] = [x.get(text), y.get(text)], amount = cents((q?.amount ?? 0) - (p?.amount ?? 0)); if (!amount) return [];
    return [{ text, detail: !p ? q!.detail : !q ? `${p.detail ? `${p.detail}, ` : ''}no longer needed` : p.detail !== q.detail ? `${p.detail || 'none'} → ${q.detail || 'none'}` : '', amount }];
  });
  // What had no price before either, and is needed in another amount now, is a difference that nobody has counted.
  const count = b.missing.length ? [was, now].map(j => { const t = jobTakeoff(j); return new Map([...t.items.map(i => [i.material.name, i.packs ?? i.need] as const), ...t.parts.map(p => [p.part.name, p.part.count] as const)]); }) : [new Map(), new Map()];
  const more = extras.reduce((n, e) => n + e.amount, 0), { taxPercent, taxOn } = now.offer, tax = cents(b.tax - a.tax + (taxOn === 'everything' ? more * taxPercent / 100 : 0));
  return { lines, tax, amount: cents(lines.reduce((n, l) => n + l.amount, 0) + more + tax), missing: b.missing.filter(m => !a.missing.includes(m) || count[0].get(m) !== count[1].get(m)) };
}

const few = (names: string[], most = 5) => names.length > most ? `${names.slice(0, most - 1).join(', ')} and ${names.length - most + 1} more` : names.join(', ');
/** What differs between two designs, in words for the client: what goes in and out, and for each change the places it is in. Prices, sources and settings of the app are not part of it. */
export const scopeChanges = (was: Job, now: Job): string[] => compare(was, now).changes;
/** The same, with the surfaces that a client would see a difference on. Where only cuts move a little, as at a corner beside thicker tile, there is none to show. */
export function compare(was: Job, now: Job): { changes: string[]; seen: Set<string> } {
  const out: string[] = [], told = new Set<string>(), facets = new Map<string, string[]>(), len = (n: number) => formatLength(n, now.units).replace('≈ ', ''), size = (r: Surface['outline']) => { const b = bounds([r]); return `${len(b.x1 - b.x0)} × ${len(b.y1 - b.y0)}`; }, big = (s: Surface) => { try { return `, ${areaWords(area(tileable(s)), now.units)}`; } catch { return ''; } };
  const facet = (s: Surface, text: string) => { told.add(s.id); const list = facets.get(text) ?? facets.set(text, []).get(text)!; if (!list.includes(s.name)) list.push(s.name); };
  /** Names of materials in one of the jobs; where a name stayed and the product did not, what tells them apart. */
  const names = (job: Job, other: Job, ids: (string | null)[]) => [...new Set(ids.filter(id => id !== null).map(id => { const m = job.materials.find(x => x.id === id)!, o = other.materials.find(x => x.id === id), alike = o && o.name === m.name; return alike && !same(o.size, m.size) ? `${m.name}, ${faceWords(m, len)}` : alike && (o.sku !== m.sku || o.color !== m.color) ? `${m.name}${m.sku ? `, item ${m.sku}` : `, color ${m.color}`}` : m.name; }))].join(' and ') || 'none';
  const turn = (s: Surface, what: string, ids: (l: Job) => (string | null)[]) => { const [a, b] = [names(was, now, ids(was)), names(now, was, ids(now))]; if (a !== b) facet(s, `${what}: ${a} → ${b}`); };
  for (const s of was.surfaces) if (!now.surfaces.some(x => x.id === s.id)) { told.add(s.id); out.push(`Left out: ${s.name}`); }
  for (const s of now.surfaces) if (!was.surfaces.some(x => x.id === s.id)) { told.add(s.id); out.push(`New: ${s.name}, ${size(s.outline)}${big(s)}`); }
  for (const s of now.surfaces) {
    const old = was.surfaces.find(x => x.id === s.id); if (!old) continue;
    if (!same(old.outline, s.outline)) { told.add(s.id); out.push(size(old.outline) === size(s.outline) ? `${s.name}: its outline is different` : `${s.name}: ${size(old.outline)} → ${size(s.outline)}`); }
    for (const o of old.openings) if (!s.openings.some(x => x.id === o.id)) { told.add(s.id); out.push(`${s.name}: ${o.name} left out`); }
    for (const o of s.openings) { const p = old.openings.find(x => x.id === o.id); if (!p) { told.add(s.id); out.push(`${s.name}: new ${o.type === 'obstacle' ? 'opening' : o.type}, ${o.name}, ${size(o.outline)}`); } else if (!same(p.outline, o.outline)) { told.add(s.id); out.push(`${s.name}: ${o.name} ${size(p.outline) === size(o.outline) ? 'moved' : `${size(p.outline)} → ${size(o.outline)}`}`); } }
    const [x, y] = [was, now].map(j => j.layers.filter(l => l.surface === s.id)), kind = (l: Layer) => l.type === 'field' ? 'tile' : l.type;
    for (const l of x) if (!y.some(m => m.id === l.id)) facet(s, `left out: ${kind(l)} of ${names(was, now, cutFrom(l))}`);
    for (const l of y) if (!x.some(m => m.id === l.id)) facet(s, `new: ${kind(l)} of ${names(now, was, cutFrom(l))}`);
    for (const l of y) {
      const p = x.find(m => m.id === l.id); if (!p || same(p, l) && same(cutFrom(p).map(id => was.materials.find(m => m.id === id)), cutFrom(l).map(id => now.materials.find(m => m.id === id))) && same(was.materials.find(m => m.id === p.grout), now.materials.find(m => m.id === l.grout))) continue;
      turn(s, l.type === 'field' ? 'tile' : `material of the ${kind(l)}`, j => cutFrom(j === was ? p : l)); turn(s, 'grout', j => [(j === was ? p : l).grout]);
      if (p.joint !== l.joint) facet(s, `joints: ${len(p.joint)} → ${len(l.joint)}`);
      if (p.type === 'field' && l.type === 'field') {
        const how = (f: typeof l) => `${patternWords(f.pattern)}${f.rotationDeg ? `, turned ${+f.rotationDeg.toFixed(1)}°` : ''}`; if (how(p) !== how(l)) facet(s, `pattern: ${how(p)} → ${how(l)}`); else if (!same(p.pattern, l.pattern)) facet(s, 'details of the pattern changed');
        if (!same([p.mix, p.swaps], [l.mix, l.swaps])) facet(s, 'the tile mixed in changed'); if (!same(p.turns ?? [], l.turns ?? [])) facet(s, 'tiles are turned another way'); if (!same(p.kept?.omit ?? [], l.kept?.omit ?? [])) facet(s, 'other tiles are left out along its edge'); if (!same(p.origin, l.origin) && how(p) === how(l) && p.material === l.material) facet(s, 'the tile starts in another place'); if (!same(p.region, l.region)) facet(s, 'the tile covers another area');
      } else if (l.type === 'border' && p.type === 'border' && p.width !== l.width) facet(s, `border: ${len(p.width)} → ${len(l.width)} wide`);
    }
    turn(s, 'waterproofing', j => [j.surfaces.find(x => x.id === s.id)!.waterproofing]);
    turn(s, 'trim', j => [...j.surfaces.find(x => x.id === s.id)!.edges.flatMap(e => [...e.strips, ...(e.doors ?? []).flatMap(d => d.profile ?? [])]), ...j.layers.flatMap(l => l.surface === s.id && l.type === 'field' && l.trim ? [l.trim.strip] : [])].filter(id => !/band/i.test(j.materials.find(m => m.id === id)!.name)).sort());
  }
  const marks = [was, now].map(j => jobMarks(j)), quiet = now.surfaces.filter(s => !told.has(s.id) && marks[0].has(s.id) && marks[0].get(s.id) !== marks[1].get(s.id));
  out.push(...[...facets].map(([text, on]) => `${on.length === marks[1].size && on.length > 2 ? 'Everywhere' : few(on)}${text.includes(': ') ? ', ' : ': '}${text}`));
  if (quiet.length) out.push(`Small changes in cuts and edges: ${few(quiet.map(s => s.name))}`);
  if (!same(was.build?.system, now.build?.system)) out.push(`Behind the tile: ${was.build ? `${SYSTEM_NAMES[was.build.system]} system` : 'as chosen before'} → ${now.build ? `${SYSTEM_NAMES[now.build.system]} system` : 'chosen piece by piece'}`);
  // Fixtures, glass and what was added by hand. What the build-up counts follows from the drawing.
  const [p, q] = [was, now].map(j => liveParts(j).filter(x => x.count > 0 && (x.fixture || !x.role && !x.counts && !x.heat)));
  for (const x of p) if (!q.some(y => y.id === x.id)) out.push(`Left out: ${x.name}`);
  for (const y of q) { const x = p.find(x => x.id === y.id); if (!x) out.push(`New: ${y.name}${y.count > 1 ? `, ${plural(y.count, y.unit)}` : ''}`); else if (product(x) !== product(y)) out.push(`${x.name} → ${y.name}`); else if (x.count !== y.count) out.push(`${y.name}: ${plural(x.count, x.unit)} → ${plural(y.count, y.unit)}`); }
  for (const id of new Set([...was.heat ?? [], ...now.heat ?? []].map(h => h.surface))) { const [x, y] = [was, now].map(j => j.heat?.find(h => h.surface === id)); if (!same(x, y)) out.push(`Floor warming, ${(now.surfaces.find(s => s.id === id) ?? was.surfaces.find(s => s.id === id))?.name ?? id}: ${!x ? 'new' : !y ? 'left out' : 'changed'}`); }
  if (!same((was.prep ?? []).map(p => p.pour), (now.prep ?? []).map(p => p.pour))) out.push(`Self-leveler: ${!was.prep?.some(p => p.pour) ? 'new' : !now.prep?.some(p => p.pour) ? 'left out' : 'changed'}`);
  if (!same(was.tearout, now.tearout)) out.push(`Taking out the old: ${!was.tearout ? 'new' : !now.tearout ? 'left out' : 'changed'}`);
  // Work and amounts typed into the price. What is counted in the drawing was told by the drawing.
  const work = (j: Job) => [...j.offer.labor.filter(l => !l.optional).map(l => ({ id: l.id, text: l.text, much: l.of === 'typed' && !(l.per === 'job' && l.count === 1) ? `${l.count} ${PER_WORDS[l.per]}${l.count === 1 || l.per === 'sqft' || l.per === 'ft' || l.per === 'm' || l.per === 'm2' ? '' : 's'}` : '' })), ...j.offer.lines.filter(l => !l.optional).map(l => ({ id: `line/${l.id}`, text: l.text, much: money(l.amount, j.currency) }))], [w, v] = [work(was), work(now)];
  for (const x of w) if (!v.some(y => y.id === x.id)) out.push(`Work left out: ${x.text}`);
  for (const y of v) { const x = w.find(x => x.id === y.id); if (!x) out.push(`Added work: ${y.text}${y.much && !y.id.startsWith('line/') ? `, ${y.much}` : ''}`); else if (x.much !== y.much && y.id.startsWith('line/')) out.push(`${y.text}: another amount`); else if (x.much !== y.much) out.push(`${y.text}: ${x.much || 'once'} → ${y.much || 'once'}`); }
  return { changes: out, seen: told };
}

/** How many days later the work is done, by the work plan at the speeds entered in it. Null where there is no plan, or where the change is in work without a time. */
export function daysOf(was: Job, now: Job): { days: number | null; why: string } {
  if (!now.plan) return { days: null, why: 'There is no work plan yet.' };
  const { plan } = now, [a, b] = [was, now].map(j => planDays(j, plan)), [x, y] = [was, now].map(tasksOf);
  const open = [...new Set([...a.missing, ...b.missing])].filter(t => x.has(t) !== y.has(t) || x.get(t) !== y.get(t));
  if (open.length) return { days: null, why: 'The change is in work that has no time in the work plan.' };
  if (!a.days.length || !b.days.length) return { days: null, why: 'The work plan has no days.' };
  return { days: b.days.at(-1)!.at - a.days.at(-1)!.at, why: '' };
}

/** What the contractor should think of before the price goes out: work that is already done where something changes, and goods that are not needed any more. */
export function hints(job: Job, was: Job, from: Agreed['last']): string[] {
  const marks = jobMarks(job), changed = new Set(from.surfaces.filter(s => marks.get(s.surface) !== s.mark).map(s => s.surface)), done = job.site.work.filter(w => w.surface && changed.has(w.surface)), out: string[] = [];
  if (done.length) out.push(`Work is recorded as done where something changes: ${few([...new Set(done.map(w => `${job.surfaces.find(s => s.id === w.surface)?.name ?? w.surface} (${w.what}, ${w.on})`))])}. Taking it out and doing it again is not in this price: add it below.`);
  const uses = (j: Job) => new Map(j.surfaces.flatMap(s => [...j.layers.filter(l => l.surface === s.id).flatMap(l => [...cutFrom(l), l.grout]), ...settingOf(j, s)]).map(id => { const m = j.materials.find(m => m.id === id)!; return [product(m), m] as const; }));
  const now = uses(job), gone = [...uses(was)].filter(([k]) => !now.has(k)).map(([, m]) => m), here = gone.filter(m => job.site.lots.some(l => l.material === m.id) || job.onHand.some(x => x.material === m.id && x.count > 0));
  if (gone.length) out.push(`Not needed any more: ${few(gone.map(m => m.name))}. ${here.length ? `${few(here.map(m => m.name))} ${here.length === 1 ? 'is' : 'are'} here already, and the price gives the money back: add what sending back costs.` : 'The price gives the money back. If it is ordered already, add what sending back costs.'}`);
  return out;
}

export type Asked = { title?: string; reason?: string; note?: string; on: string; hold?: boolean; extras?: Order['extras']; changes?: string[]; days?: number | null };
export type Draft = { agreed: Agreed; was: Job; now: Job; /** Prices that were held. */ held: string[]; changes: string[]; cost: Cost; days: ReturnType<typeof daysOf>; hints: string[]; /** Nothing differs, neither in the work nor in the price. */ nothing: boolean };
/** What a change order written now would say; null before the client has agreed to anything. */
export function draft(job: Job, hold = true, extras: Order['extras'] = []): Draft | null {
  const agreed = agreedOf(job); if (!agreed) return null;
  const was = readJob(agreed.last.job), bare = designOnly(job), { job: now, held } = hold ? atAgreedPrices(was, bare) : { job: bare, held: [] };
  const changes = scopeChanges(was, now), cost = costOf(was, now, extras);
  return { agreed, was, now, held, changes, cost, days: daysOf(was, now), hints: hints(job, was, agreed.last), nothing: !changes.length && !cost.lines.length && !cost.tax };
}

/** Writes the next change order, or writes the open one again from the drawing as it is now, under its own number. */
export function writeOrder(job: Job, asked: Asked): Order {
  const old = agreedOf(job)?.waiting ?? null, hold = asked.hold ?? old?.hold ?? true, extras = asked.extras ?? old?.extras ?? [], d = draft(job, hold, extras);
  if (!d) throw new FormatError('The client has not agreed to anything yet. Record their approval first: a change order changes what was approved.');
  if (d.nothing && !extras.length) throw new FormatError('Nothing is different from what the client agreed to.');
  const marks = jobMarks(job), broken = job.surfaces.filter(s => marks.has(s.id) && !marks.get(s.id));
  if (broken.length) throw new FormatError(`${broken[0].name} cannot be laid out as it is, so its change cannot be written down yet.`);
  const all = job.orders ?? [], number = old?.number ?? Math.max(0, ...all.map(o => o.number)) + 1, taken = [...job.approvals, ...all.filter(o => o !== old)].map(x => x.id), { lines, tax, amount } = d.cost;
  return { id: old?.id ?? newId(`change ${number}`, taken), number, title: asked.title ?? old?.title ?? '', reason: asked.reason ?? old?.reason ?? '', note: asked.note ?? old?.note ?? '', on: asked.on, contract: d.agreed.contract.id, base: d.agreed.last.id, state: 'waiting', settled: null, hold,
    changes: asked.changes ?? d.changes, lines, extras, tax, amount, days: asked.days !== undefined ? asked.days : d.days.days ?? old?.days ?? null, surfaces: [...marks].map(([surface, mark]) => ({ surface, name: job.surfaces.find(s => s.id === surface)!.name, mark: mark! })), job: JSON.stringify(checkJob(d.now)) };
}
/** The job with this order in the place of the one with its id, or added. */
export const withOrder = (job: Job, o: Order): Job['orders'] => { const all = job.orders ?? []; return all.some(x => x.id === o.id) ? all.map(x => x.id === o.id ? o : x) : [...all, o]; };
export const withoutOrder = (job: Job, id: string): Job['orders'] => { const rest = (job.orders ?? []).filter(o => o.id !== id); return rest.length ? rest : undefined; };
/** The design an order was compared with. */
export const baseOf = (job: Job, o: Order): Job => readJob([...job.approvals, ...job.orders ?? []].find(x => x.id === o.base)!.job);
/** Other amounts of the user's own in an open order. Its design and the rest of what it says stay. */
export function withExtras(job: Job, o: Order, extras: Order['extras']): Order { const { lines, tax, amount } = costOf(baseOf(job, o), readJob(o.job), extras); return { ...o, extras, lines, tax, amount }; }
/** Whether the drawing or its price went on after the open order was written. The draft has to be made with the same `hold` and extras. */
export const isBehind = (o: Order, d: Draft): boolean => { return scopeChanges(readJob(o.job), d.now).length > 0 || Math.abs(d.cost.amount - o.amount) >= 0.005; };

export const signed = (n: number, currency: string): string => `${n < 0 ? '−' : '+'}${money(Math.abs(n), currency)}`;
/** "December 24, 2026", for paper. */
export const dateWords = (day: string): string => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
export const dayWordsOf = (days: number | null): string => days === null ? '' : days === 0 ? 'The work is done on the same day as before.' : `The work is done ${plural(Math.abs(days), 'day')} ${days > 0 ? 'later' : 'sooner'}.`;
