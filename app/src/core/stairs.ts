// Steps that are tiled: what the tile does to the height of each step, the nosing at the front of the treads, and tile that starts whole there.
// A flight is found in the drawing: risers and treads that meet edge to edge, however they came into the job.
import type { Item, Product } from './catalog.ts';
import { cutFrom, type Edge, type FieldLayer, type Job, type Material, type Surface } from './job.ts';
import { layerAreas } from './layout.ts';
import { lengthMm } from './catalog.ts';
import { cutAt, repeatOf, roomBox, type Repeat } from './place.ts';
import { itemName, useProduct, type Catalog } from './products.ts';
import { decideCorners, edgeAt, LEFT_OVER, meetings, metBy, outsides, sameSide, setLap, sidesOf, standOff, withEdge, type Meeting, type Side } from './sides.ts';
import { toRoom, type Vec3 } from './surface.ts';
import { formatLength, inches, tidy } from './units.ts';

/** Read on 2026-12-25 on up.codes, the International Building Code 2021, sections 1011.5.2 with its exception 3, and 1011.5.4. */
export const STAIR_LIMITS = {
  home: { name: 'One home', most: inches(7.75), least: 0, tread: inches(10), from: 'IBC 2021, 1011.5.2, exception 3' },
  public: { name: 'Open to the public', most: inches(7), least: inches(4), tread: inches(11), from: 'IBC 2021, 1011.5.2' },
} as const;
export type StairUse = keyof typeof STAIR_LIMITS;
/** mm: how much the tallest and the lowest rise of a flight may differ, and its treads (IBC 2021, 1011.5.4). */
export const STAIR_SPREAD = inches(3 / 8);
export const STAIR_SOURCE = 'Limits: International Building Code 2021, sections 1011.5.2 and 1011.5.4, read on up.codes on 2026-12-25. Homes often come under another code (IRC), which was not read. The local building department decides, also about handrails, landings and how far a nosing stands out.';
/** What a person says about the stairs. `foot` and `top`: how much higher the floor there becomes or stands (mm); `under`: a mat or board under the tile of the treads. */
export type Stairs = NonNullable<Job['stairs']>;
export const startStairs = (job: Job): Stairs => job.stairs ?? { use: 'home', foot: 0, top: 0, under: 0 };

const upright = (s: Surface) => Math.abs(s.place.tiltDeg - 90) < 5, facesUp = (s: Surface) => Math.abs(s.place.tiltDeg) < 12;
type Step = { riser: Surface; /** Its upper edge. */ head: Side; /** Null where the last step ends at a floor that is not in the job. */ tread: { surface: Surface; front: Side } | null };
export type Flight = { steps: Step[]; /** The floor of the job it stands on, if any. */ foot: Side | null };

/** The flights of the job, each from the lowest step up. One step by itself counts outdoors only: indoors it may as well be a raised hearth. */
export function flightsOf(job: Job, all = meetings(job)): Flight[] {
  const ends = (s: Surface) => { const up = sidesOf(s).filter(x => !x.opening).map(x => ({ x, z: (toRoom(s, x.a)[2] + toRoom(s, x.b)[2]) / 2 })).sort((a, b) => a.z - b.z); return { low: up[0].x, high: up.at(-1)!.x }; };
  const met = (x: Side, corner: Meeting['corner']) => metBy(x, all).filter(m => m.corner === corner && m.length > 0.8 * x.length);
  const steps = new Map<string, Step>(), below = new Map<string, string>(), floors = new Map<string, Side>();
  for (const riser of job.surfaces) {
    if (riser.type !== 'other' || !upright(riser) || riser.openings.length || riser.outline.length !== 4) continue;
    const { low, high } = ends(riser), front = met(high, 'outside').find(m => m.other.surface.type === 'floor' && facesUp(m.other.surface))?.other, back = met(low, 'inside').find(m => m.other.surface.type === 'floor' && facesUp(m.other.surface))?.other;
    if (riser.wet && !riser.outdoors || !front && !back) continue;
    const onto = front ?? (riser.outdoors ? besideFall(job, high) : undefined);
    steps.set(riser.id, { riser, head: high, tread: onto ? { surface: onto.surface, front: onto } : null });
    if (back) floors.set(riser.id, back);
  }
  for (const s of steps.values()) for (const [id, floor] of floors) if (s.tread?.surface === floor.surface) below.set(id, s.riser.id);
  const next = new Map([...below].map(([up, low]) => [low, up]));
  return [...steps.keys()].filter(id => !below.has(id)).map(id => {
    const list: Step[] = [], seen = new Set<string>();
    for (let at: string | undefined = id; at && !seen.has(at); at = next.get(at)) { seen.add(at); list.push(steps.get(at)!); }
    return { steps: list, foot: floors.get(id) ?? null };
  }).filter(f => f.steps.length > 1 || f.steps[0].riser.outdoors && f.steps[0].tread);
}

/** Whether the last step ends at a floor of its own, such as a patio, and not at a landing as wide as the steps. */
export const endsAtFloor = (f: Flight): Surface | null => { const s = f.steps.at(-1)!; return s.tread && s.tread.front.length > s.head.length + 600 ? s.tread.surface : null; };

/** The side of a patio that falls along the top of the last riser, so that the two do not touch all the way: a job has steps at the side of a patio as often as at its front. */
function besideFall(job: Job, head: Side): Side | undefined {
  const [a, b] = [toRoom(head.surface, head.a), toRoom(head.surface, head.b)], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  return job.surfaces.filter(s => s.type === 'floor' && s.outdoors && facesUp(s) && s.place.tiltDeg !== 0).flatMap(s => sidesOf(s)).find(x => {
    if (x.opening) return false;
    const ends = [toRoom(x.surface, x.a), toRoom(x.surface, x.b)], t = ends.map(p => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]), off = ends.map(p => Math.abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0])); if (Math.max(...off) > 5 || Math.min(...t) > 0.1 * long || Math.max(...t) < 0.9 * long) return false;
    const z = (d: number) => ends[0][2] + (ends[1][2] - ends[0][2]) * (d - t[0]) / (t[1] - t[0]); return Math.abs(z(long / 2) - (a[2] + b[2]) / 2) < 5;
  });
}
/** How much higher the floor on top lies at one end of the last step than at the other (mm). */
export function fallAcross({ steps }: Flight): number {
  const { head, tread } = steps.at(-1)!; if (!tread) return 0;
  const [a, b] = [toRoom(tread.surface, tread.front.a), toRoom(tread.surface, tread.front.b)]; return Math.abs(a[2] - b[2]) * Math.min(1, head.length / tread.front.length);
}

export type Rises = { /** Each rise once the tile is on, from the lowest up (mm), and before it. */ now: number[]; bare: number[]; /** From nosing to nosing (mm), one less than there are steps. */ treads: number[]; spread: number; tall: number; short: number };
const middle = (x: Side): Vec3 => { const a = toRoom(x.surface, x.a), b = toRoom(x.surface, x.b); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; };
const lowEdge = (s: Surface) => Math.min(...s.outline.map(p => toRoom(s, p)[2]));
/** What the tile makes of the heights. The first and the last step change by its whole thickness, the ones between by the difference from tread to tread. */
export function risesOf(job: Job, f: Flight, say = startStairs(job)): Rises {
  const added = (x: Side, under: number) => { const t = standOff(job, x); return t === null ? 0 : t + under; };
  const bare = [f.foot ? middle(f.foot)[2] : lowEdge(f.steps[0].riser)], done = [bare[0] + (f.foot ? added(f.foot, 0) : 0) + say.foot];
  for (const s of f.steps) { const z = /* where the steps are, also at a wider floor */ middle(s.head)[2]; bare.push(z); done.push(z + (s.tread ? added(s.tread.front, say.under) : say.top)); }
  const steps = (v: number[]) => v.slice(1).map((z, i) => z - v[i]), now = steps(done), treads = f.steps.slice(1).map((s, i) => {
    const r = f.steps[i].riser, out = toRoom(r, r.outline[0], 1), at = toRoom(r, r.outline[0]), a = middle(f.steps[i].head), b = middle(s.head);
    return Math.abs([0, 1, 2].reduce((n, k) => n + (b[k] - a[k]) * (out[k] - at[k]), 0));
  });
  const tall = Math.max(...now), short = Math.min(...now);
  return { now, bare: steps(bare), treads, spread: tall - short, tall, short };
}

const at = (list: number[], v: number) => list.flatMap((x, i) => Math.abs(x - v) < 0.05 ? [i + 1] : []);
/** What is wrong with the heights, in words. Empty while nothing is laid. */
export function flightProblems(job: Job, f: Flight, say = startStairs(job)): string[] {
  if (!f.steps.some(s => s.tread && standOff(job, s.tread.front) !== null)) return [];
  const r = risesOf(job, f, say), len = (n: number) => formatLength(n, job.units), rule = STAIR_LIMITS[say.use], out: string[] = [], which = (v: number) => { const n = at(r.now, v); return n.length > 2 ? `steps ${n[0]} to ${n.at(-1)}`.replace(/^steps (\d+) to (\d+)$/, (all, a, b) => b - a + 1 === n.length ? all : `${n.length} steps`) : n.length > 1 ? `steps ${n.join(' and ')}` : `step ${n[0]}`; };
  if (r.spread > STAIR_SPREAD + 0.05) out.push(`With the tile on, the steps are not even: ${len(r.tall)} at ${which(r.tall)}, ${len(r.short)} at ${which(r.short)}. They may differ by ${len(STAIR_SPREAD)} in one flight.`);
  const across = fallAcross(f); if (across > STAIR_SPREAD + 0.05) out.push(`The last step is ${len(r.now.at(-1)! - across / 2)} high at one end and ${len(r.now.at(-1)! + across / 2)} at the other, because ${f.steps.at(-1)!.tread!.surface.name} falls along it. Put the steps at the low side, or have a level strip cast there.`);
  if (r.tall > rule.most + 0.05) out.push(`A step rises ${len(r.tall)} with the tile on, at ${which(r.tall)}. The most is ${len(rule.most)}.`);
  if (rule.least && r.short < rule.least - 0.05) out.push(`A step rises only ${len(r.short)} with the tile on, at ${which(r.short)}. The least is ${len(rule.least)}.`);
  if (r.treads.length && Math.min(...r.treads) < rule.tread - 0.05) out.push(`A tread is ${len(Math.min(...r.treads))} deep from nosing to nosing. The least is ${len(rule.tread)}.`);
  if (r.treads.length && Math.max(...r.treads) - Math.min(...r.treads) > STAIR_SPREAD + 0.05) out.push(`The treads differ by ${len(Math.max(...r.treads) - Math.min(...r.treads))} in depth. They may differ by ${len(STAIR_SPREAD)} in one flight.`);
  return out;
}
/** What brings an uneven first or last step back, when that is all that is wrong. Empty otherwise. */
export function evenOut(job: Job, f: Flight, say = startStairs(job)): string[] {
  const r = risesOf(job, f, say), len = (n: number) => formatLength(n, job.units), inner = r.now.slice(1, f.steps.at(-1)!.tread ? undefined : -1);
  if (r.spread <= STAIR_SPREAD + 0.05 || !inner.length || Math.max(...inner) - Math.min(...inner) > STAIR_SPREAD) return [];
  const mid = (Math.max(...inner) + Math.min(...inner)) / 2, first = r.now[0] - mid, last = r.now.at(-1)! - mid, out: string[] = [];
  if (Math.abs(first) > STAIR_SPREAD / 2) out.push(first > 0 ? `Raise the floor at the foot by ${len(first)}, for example with the same tile and mortar in front of the steps, or take the first tread down that much before tiling.` : `The first step is ${len(-first)} lower than the others: build its tread up by that much before tiling.`);
  if (!f.steps.at(-1)!.tread && Math.abs(last) > STAIR_SPREAD / 2) out.push(last < 0 ? `The last step to the floor on top is ${len(-last)} lower than the others: that floor has to come up by as much, or every tread down.` : `The last step to the floor on top is ${len(last)} higher than the others: build the treads up, each by its share.`);
  return out;
}
/** For the list of what is wrong on a surface: said once, at the first riser. */
export const stairProblems = (job: Job, s: Surface, all?: Meeting[]): string[] => s.type !== 'other' || !upright(s) || s.wet && !s.outdoors || s.outline.length !== 4 ? [] : flightsOf(job, all).filter(f => f.steps[0].riser.id === s.id).flatMap(f => flightProblems(job, f));

// ---- The nosing ----
/** How much of a nosing lies on the tread, in place of tile. Its list gives that width for these; the square and round ones for the front of the riser show an edge only, by our own starting value. */
const ON_TOP = /^schluter-trep-(e|g|se|s|b|fl-stainless|fl-anodized)$/, FACE = /^schluter-(schiene-step-(stainless|anodized)|rondec-step)$/, EDGE = 3.175;
/** Nosings that are set with the tile. Those glued on afterwards are for old stairs. */
export const nosings = (c: Catalog): Product[] => c.products.filter(p => p.kind === 'stair-profile' && (ON_TOP.test(p.id) || FACE.test(p.id)));
export const showsOnTop = (p: Product, i: Item): number => ON_TOP.test(p.id) && i.size?.[1] ? lengthMm(i.size[1]) : p.id === 'schluter-rondec-step' && i.thickness ? lengthMm(i.thickness) : EDGE;
/** How far its face hangs down over the riser; 0 for none. */
export const faceOf = (p: Product, i: Item): number => FACE.test(p.id) && i.size?.[1] ? lengthMm(i.size[1]) : 0;
const finish = (i: Item) => i.name.split(', ')[0], usual = (i: Item) => [/satin anodized|stainless steel 304|black|gr[ae]y/i.test(i.name) ? 0 : 1, / length$|curve|radius/i.test(i.name) ? 1 : 0];
/** The items of a nosing whose height goes with this tile, the usual finish first. */
export function fitting(p: Product, thick: number): Item[] {
  const list = p.items.filter(i => i.thickness && lengthMm(i.thickness) >= thick - 0.3 && lengthMm(i.thickness) <= thick + 3.2), low = new Map<string, number>();
  for (const i of list) low.set(finish(i), Math.min(low.get(finish(i)) ?? Infinity, lengthMm(i.thickness!)));
  return list.filter(i => lengthMm(i.thickness!) === low.get(finish(i))).sort((a, b) => usual(a)[1] - usual(b)[1] || usual(a)[0] - usual(b)[0]);
}
export const finishesOf = (p: Product, thick: number): string[] => [...new Set(fitting(p, thick).map(finish))];
/** Ours to start with: one its maker lists for outside and heavy traffic outdoors, and a plain one for house stairs. */
export const usualNosing = (f: Flight): string => f.steps[0].riser.outdoors ? 'schluter-trep-e' : 'schluter-schiene-step-anodized';

/** Whether a strip of the job is one of these nosings. */
export const isNosing = (m: Material): boolean => !!m.product && (ON_TOP.test(m.product) || FACE.test(m.product));
/** Where steps come up to the side of a wider floor, a nosing goes only as far as the steps do: from where to where along that side (mm). A side that the steps take up all along is not in the list. */
export function nosedPart(flights: Flight[], side: Side): [number, number][] | null {
  const runs: [number, number][] = [];
  for (const { riser, head, tread } of flights.flatMap(f => f.steps)) {
    if (!tread || !sameSide(tread.front, side)) continue;
    const a = toRoom(side.surface, side.a), b = toRoom(side.surface, side.b), at = [head.a, head.b].map(p => { const q = toRoom(riser, p); return [0, 1, 2].reduce((n, k) => n + (q[k] - a[k]) * (b[k] - a[k]), 0) / side.length; });
    runs.push([Math.max(0, Math.min(...at)), Math.min(side.length, Math.max(...at))]);
  }
  return runs.length && runs.reduce((n, [x, y]) => n + y - x, 0) < side.length - LEFT_OVER ? runs : null;
}

const nosed = (f: Flight) => f.steps.flatMap(s => s.tread ? [s.tread] : []);
const onEdge = (job: Job, c: Catalog, x: Side) => edgeAt(x).strips.flatMap(id => { const m = job.materials.find(y => y.id === id), p = m?.product ? c.products.find(y => y.id === m.product) : undefined; return p?.kind === 'stair-profile' ? [{ id, m: m!, p }] : []; });
/** The nosing on the treads now: the one most of them have, and how many have none. */
export function nosingOf(job: Job, c: Catalog, flights = flightsOf(job)): { product: Product; item: Item | null; missing: number } | null {
  const all = flights.flatMap(nosed), has = all.flatMap(t => onEdge(job, c, t.front).slice(0, 1)); if (!has.length) return null;
  const { p, m } = has[0]; return { product: p, item: p.items.find(i => (i.sku ?? '') === (m.sku ?? '') && itemName(p, i) === m.name) ?? null, missing: all.length - has.length };
}
const thickest = (job: Job, s: Surface): number => Math.max(0, ...job.layers.filter(l => l.surface === s.id && l.type === 'field').flatMap(cutFrom).map(id => job.materials.find(m => m.id === id)!.thickness));
/** The thickest tile on the treads, which decides the height of the nosing. */
export const treadTile = (job: Job, flights = flightsOf(job)): number => Math.max(0, ...flights.flatMap(nosed).map(t => thickest(job, t.surface)));

export type Dressed = { job: Job; said: string[]; open: string[] };
/** Puts a nosing on the front of every tiled tread, in the height of the tile there, with the riser tile ending behind it. Another nosing there goes. */
export function putNosing(start: Job, c: Catalog, wish: { product?: string; /** Its finish or color, in words. */ finish?: string } = {}): Dressed {
  const said: string[] = [], open: string[] = [], len = (n: number) => formatLength(n, start.units), first = flightsOf(start);
  if (!first.some(f => nosed(f).some(t => thickest(start, t.surface)))) return { job: start, said, open: ['Lay the tile on the treads first: its thickness decides the height of the nosing.'] };
  let job: Job = { ...start, surfaces: decideCorners(start) };
  const put = new Map<string, { n: number; item: Item; product: Product; tile: number }>();
  for (const [k] of first.entries()) for (let i = 0; i < nosed(first[k]).length; i++) {
    const f = flightsOf(job)[k], t = nosed(f)[i], thick = thickest(job, t.surface), p = nosings(c).find(x => x.id === (wish.product ?? usualNosing(f)));
    if (!p) return { job: start, said, open: [`There is no stair nosing “${wish.product ?? usualNosing(f)}” to set with the tile. There is: ${nosings(c).map(x => x.id).join(', ')}.`] };
    if (!thick) { open.push(`${t.surface.name}: no tile yet, so no nosing.`); continue; }
    const words = (wish.finish ?? '').toLowerCase().split(/[\s,]+/).filter(Boolean), item = fitting(p, thick).find(x => words.every(w => x.name.toLowerCase().includes(w)));
    if (!item) return { job: start, said, open: [`${p.name} has no height${wish.finish ? ` in “${wish.finish}”` : ''} for tile ${len(thick)} thick.${finishesOf(p, thick).length ? ` It has: ${finishesOf(p, thick).join('; ')}.` : ' Choose another nosing.'}`] };
    const used = useProduct(job, c, p, item); job = used.job;
    const side = () => { const s = job.surfaces.find(x => x.id === t.surface.id)!; return sidesOf(s).find(x => !x.opening && x.side === t.front.side)!; }, gone = onEdge(job, c, side()).map(x => x.id);
    if (outsides(job).some(o => sameSide(o.one, side()))) job = { ...job, surfaces: setLap(job, side(), 'over', tidy(showsOnTop(p, item))) };
    const here = side(), patch: Partial<Edge> = { strips: [...edgeAt(here).strips.filter(id => !gone.includes(id)), used.id] };
    if (!outsides(job).some(o => sameSide(o.one, here))) patch.free = true; // bare riser: the profile ends the tile
    job = { ...job, surfaces: job.surfaces.map(s => s === here.surface ? { ...s, edges: withEdge(here, patch) } : s) };
    const name = itemName(p, item), had = put.get(name); put.set(name, { n: (had?.n ?? 0) + 1, item, product: p, tile: thick });
  }
  // A nosing that nothing uses any more leaves the job with the change.
  const used = new Set(job.surfaces.flatMap(s => s.edges.flatMap(e => e.strips)).concat(job.layers.flatMap(l => l.type === 'field' && l.trim ? [l.trim.strip] : [])));
  job = { ...job, materials: job.materials.filter(m => used.has(m.id) || !m.product || !nosings(c).some(p => p.id === m.product)) };
  for (const [name, { n, item, product, tile }] of put) {
    said.push(`${name}${item.sku ? `, item ${item.sku}` : ''}, on ${n === 1 ? 'one tread' : `${n} treads`}: ${len(lengthMm(item.thickness!))} high for tile ${len(tile)} thick. ${len(showsOnTop(product, item))} of it shows on the tread${ON_TOP.test(product.id) ? '' : ', our own starting value'}.`);
    if (faceOf(product, item)) open.push(`The face of the nosing hangs ${len(faceOf(product, item))} down in front of the riser. The riser tile is drawn up to the tread: hold a piece of the profile against it before cutting the risers.`);
    for (const f of product.facts) if (/^(limit|pool chemicals)/i.test(f.label)) open.push(`${product.name}: ${f.label.toLowerCase() === 'limit' ? f.value : `where ${f.label.toLowerCase()} get to it, its ${f.value}`}.`);
    if (product.goesWith.some(g => /end caps/i.test(g.what))) open.push('Open ends of the nosing take end caps, left and right. They are not counted: look for them in the catalog (schluter-trep-end-caps).');
  }
  return { job, said, open: [...new Set(open)] };
}

/** Starts the tile of every tread whole at the nosing and that of the risers whole under it, so that cuts lie at the back and at the foot; joints run on from step to step where the same tile lies. */
export function wholeAtNosing(job: Job, flights = flightsOf(job)): Dressed {
  const said: string[] = [], open: string[] = [], moved = new Map<string, FieldLayer>();
  for (const f of flights) {
    const faces = f.steps.flatMap(s => [...s.tread ? [{ s: s.tread.surface, edge: s.tread.front }] : [], { s: s.riser, edge: s.head }]).flatMap(({ s, edge }) => {
      const l = job.layers.find((x): x is FieldLayer => x.surface === s.id && x.type === 'field' && !x.region), r = l && repeatOf(job, l), b = l && roomBox(layerAreas(job, s.id).get(l)?.room ?? []);
      if (!l || s === endsAtFloor(f) && Math.abs(edge.inward[1]) < 0.99) return []; // steps at the side of a patio: its rows are set out for the patio
      if (!r || !b || !r.even[0] || !r.even[1] || Math.abs(edge.inward[1]) < 0.99) { open.push(`${s.name}: this pattern has no whole tile to put at the nosing, so it stays where it is.`); return []; }
      return [{ s, l, r, b, low: edge.inward[1] > 0 }];
    });
    if (!faces.length) continue;
    // Side to side: a tile or a joint in the middle, whichever leaves the wider cuts on the first tread; the rest follow it.
    const lead = faces[0], mid = (lead.b.x0 + lead.b.x1) / 2, starts = [mid - lead.r.tile[0] / 2, mid + (lead.r.step[0] - lead.r.tile[0]) / 2], cut = (x: number) => Math.min(...(['left', 'right'] as const).map(e => cutAt({ ...lead.r, low: [x, lead.r.low[1]] }, lead.b, e)));
    const x0 = cut(starts[1]) >= cut(starts[0]) - 0.01 ? starts[1] : starts[0], along = (s: Surface): Vec3 => { const o = toRoom(s, [0, 0]), p = toRoom(s, [1, 0]); return [p[0] - o[0], p[1] - o[1], p[2] - o[2]]; }, way = along(lead.s), dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const to = (l: FieldLayer, r: Repeat, low: [number, number]): FieldLayer => ({ ...l, origin: [tidy(l.origin[0] + low[0] - r.low[0]), tidy(l.origin[1] + low[1] - r.low[1])] });
    for (const { s, l, r, b, low } of faces) {
      const same = dot(along(s), way) > 0.999 && Math.abs(r.tile[0] - lead.r.tile[0]) < 0.05 && Math.abs(r.step[0] - lead.r.step[0]) < 0.05, o = toRoom(s, [0, 0]), q = toRoom(lead.s, [0, 0]), shift = dot([q[0] - o[0], q[1] - o[1], q[2] - o[2]], way);
      const own = (b.x0 + b.x1 - r.tile[0]) / 2;
      moved.set(l.id, to(l, r, [same ? x0 + shift : own, low ? b.y0 : b.y1 - r.tile[1]]));
    }
  }
  const layers = job.layers.map(l => moved.get(l.id) ?? l);
  if (moved.size) said.push('Tile starts whole at the front of each tread and at the top of each riser; cuts lie at the back and at the foot. Joints of the same tile run on from step to step.');
  return { job: moved.size ? { ...job, layers } : job, said, open: [...new Set(open)] };
}

/** One line for a flight: how many steps, and their heights with the tile on. */
export function flightLine(job: Job, f: Flight, say = startStairs(job)): string {
  const r = risesOf(job, f, say), len = (n: number) => formatLength(n, job.units), n = f.steps.length;
  return `${n === 1 ? 'One step' : `${n} steps`}, ${r.spread < 0.4 ? `each ${len(r.tall)} high` : `${len(r.short)} to ${len(r.tall)} high`} with the tile on${r.treads.length ? `, treads ${len(Math.min(...r.treads))} deep from nosing to nosing` : ''}`;
}
