// Tile spacers, leveling clips and wedges, counted from the tiles as they are drawn. How many clips a side takes comes from each maker's own table of
// clips by tile size; where a table is silent, our own starting value is used and said to be ours. The number follows the drawing like all counted parts.
import type { Item, Product } from './catalog.ts';
import { signedArea, type Point, type Ring } from './geometry.ts';
import { GROUPS, newId, type Counts, type FieldLayer, type Job, type Part, type Surface } from './job.ts';
import { contains, layoutSurface, type LayerPieces } from './layout.ts';
import { asPart, listPartPrice, type Catalog } from './products.ts';
import { crossed } from './surface.ts';
import { formatLength, inches } from './units.ts';
import { plural } from './words.ts';

export type Leveler = 'none' | 'lash' | 'rls';
type Rule = { name: string; /** Clips on a side up to this long (mm). */ sides: [number, number][]; /** Joint the clip itself makes, or null when there is a clip for each joint. */ makes: number | null; /** Widest joint (mm). */ widest: number;
  clips: { product: string; /** Tile over this and up to that thick (mm); null when the source gives none. */ thick: [number, number] | null; like?: RegExp }[]; wedges: string; from: string };
export const LEVELERS: Record<Exclude<Leveler, 'none'>, Rule> = {
  lash: { name: 'QEP LASH', sides: [[inches(6), 1], [inches(12), 2], [inches(24), 3]], makes: inches(1 / 16), widest: inches(1 / 4), clips: [{ product: 'qep-lash-clips', thick: null, like: /^Flat/ }], wedges: 'qep-lash-wedges',
    from: 'QEP’s sheet for the flat clips: a bag of 96 does 38.4 sq ft of 12 x 24 in tile or 24 sq ft of 6 x 24 in, which is 1 clip on a 6 in side, 2 on 12 in and 3 on 24 in. The clip makes a 1/16 in joint; up to 1/4 in it is used with spacers. Longer sides get one more for each further 12 in, our starting value.' },
  rls: { name: 'Raimondi R.L.S.', sides: [[inches(6), 1], [inches(24), 2], [inches(36), 3], [inches(48), 4]], makes: null, widest: inches(3 / 16), clips: [{ product: 'raimondi-rls-clips', thick: [0, 13] }, { product: 'raimondi-rls-large-clips', thick: [13, 20] }], wedges: 'raimondi-rls-wedges',
    from: 'Raimondi’s 2026 catalog, page 70: 223 clips for 100 sq ft of 16 x 16 in tile, 98 of 24 x 24, 63 of 36 x 36 and 46 of 48 x 48, which is 2 clips on a side of 16 or 24 in, 3 on 36 in and 4 on 48 in. A side up to 6 in gets 1, and one over 48 in one more for each further 12 in: our starting values.' },
};
/** Crosses first; T spacers for the joints that no cross is made for, such as 3/32 in. */
const SPACERS = ['qep-tile-spacers', 'raimondi-t-spacers'];
export const SPACER_RULE = 'Spacers: one where the corners of tiles meet, away from walls and borders. In the middle of a floor that is one for each tile in straight rows and two in a running bond; a small or cut-up floor takes fewer for each tile. That is our starting value; no maker gives a number. They are not counted as used again.';
export const WEDGE_RULE = 'Wedges are used again: there are enough for the surface with the most clips. More surfaces in one day need more. For a dry floor that takes the crew longer than a day, by the speed in the work plan, there are enough for what is set in one day.';
const SAME = 0.25; // mm: joints closer than this are the same size (1/16 and 3/32 in are 0.8 mm apart)

/** Clips on one side of a tile. Lengths are nominal in the tables, so a side may be a little longer. */
export function clipsOn(length: number, system: Exclude<Leveler, 'none'>): number {
  const { sides } = LEVELERS[system], at = sides.find(([to]) => length <= to + 7), [last, most] = sides.at(-1)!;
  return at ? at[1] : most + Math.ceil((length - last - 7) / inches(12));
}

export type SpacedLayer = { surface: Surface; layer: FieldLayer; /** Longest side and thickness of its tile (mm). */ longest: number; thick: number; joint: number;
  /** Lengths of the sides that have a tile on the other side of the joint (mm); each such joint is in it twice, once for each tile. */ sides: number[]; /** Places where the corners of tiles meet. */ meets: number; /** Why it is not counted, in words. */ not: string | null };

/** The corners of an outline, without points that lie on a straight side. */
const cornersOf = (r: Ring): Ring => r.filter((p, i) => { const a = r.at(i - 1)!, b = r[(i + 1) % r.length], ux = p[0] - a[0], uy = p[1] - a[1], vx = b[0] - p[0], vy = b[1] - p[1]; return Math.abs(ux * vy - uy * vx) > 0.001 * Math.hypot(ux, uy) * Math.hypot(vx, vy); });

function measureLayer(surface: Surface, { layer, pieces, sheets, room }: LayerPieces & { layer: FieldLayer }): SpacedLayer {
  const tiles = pieces.map(p => p.material), joint = layer.joint, sizes = new Set(tiles), longest = Math.max(0, ...[...sizes].flatMap(m => m.size)), thick = Math.max(0, ...[...sizes].map(m => m.thickness));
  const base = { surface, layer, longest, thick, joint, sides: [] as number[], meets: 0 }, rooms = room.map(r => [r.outer, ...r.holes]), inside = (p: Point) => rooms.some(r => contains(r, p));
  if (sheets || pieces.length && tiles.every(m => m.pack.kind === 'sheet')) return { ...base, not: 'it comes on sheets, which hold its joints' };
  if (joint < 0.3) return { ...base, not: 'it has no joint' };
  if (pieces.some(p => cornersOf(p.whole).length > 8)) return { ...base, not: 'its tile is curved, so clips and cross spacers do not fit' };
  const sides: number[] = [], cell = 1.6 * joint, spots = new Map<string, { at: Point; sum: Point; n: number; tiles: Set<string> }[]>(), key = (x: number, y: number) => `${x},${y}`;
  for (const piece of pieces) {
    const { outer } = piece.shape, ring = cornersOf(outer), way = signedArea(outer) < 0 ? -1 : 1;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy); if (long < 2 * joint) return;
      // Outlines run against the clock, so the right-hand side of each edge is outside of the tile.
      const mid: Point = [(a[0] + b[0]) / 2 + way * dy / long * (joint + 1), (a[1] + b[1]) / 2 - way * dx / long * (joint + 1)];
      if (inside(mid)) sides.push(long);
    });
    for (const p of ring) {
      const cx = Math.floor(p[0] / cell), cy = Math.floor(p[1] / cell);
      let had; for (let i = -1; i <= 1 && !had; i++) for (let j = -1; j <= 1 && !had; j++) had = spots.get(key(cx + i, cy + j))?.find(s => Math.hypot(s.at[0] - p[0], s.at[1] - p[1]) < cell);
      if (had) { had.sum[0] += p[0]; had.sum[1] += p[1]; had.n++; had.tiles.add(piece.tile); } else spots.set(key(cx, cy), [...spots.get(key(cx, cy)) ?? [], { at: p, sum: [...p], n: 1, tiles: new Set([piece.tile]) }]);
    }
  }
  let meets = 0;
  for (const s of [...spots.values()].flat()) if (s.tiles.size > 1) { const [x, y] = [s.sum[0] / s.n, s.sum[1] / s.n]; if ([[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([i, j]) => inside([x + i * joint, y + j * joint]))) meets++; }
  return { ...base, sides, meets, not: null };
}

const kept = new WeakMap<Job['layers'], { of: Job; rows: SpacedLayer[] }>();
/** Every layer of tile, with the sides and corners that clips and spacers go to. A surface whose tile cannot be laid is left out; the buying list names it. */
export function spacedLayers(job: Job): SpacedLayer[] {
  const had = kept.get(job.layers); if (had && had.of.surfaces === job.surfaces && had.of.materials === job.materials && had.of.rules === job.rules) return had.rows;
  const rows = job.surfaces.flatMap((s): SpacedLayer[] => {
    if (crossed(job, s) || !job.layers.some(l => l.surface === s.id && l.type === 'field')) return [];
    try { return layoutSurface(job, s.id).layers.flatMap(l => l.layer.type === 'field' && l.pieces.length ? [measureLayer(s, l as LayerPieces & { layer: FieldLayer })] : []); } catch { return []; }
  });
  kept.set(job.layers, { of: job, rows }); return rows;
}

type Tile = NonNullable<Counts['tile']>;
const near = (a: number, b: number) => Math.abs(a - b) < SAME;
/** Tile is leveled from this length on; sizes are nominal, so a little less counts too. */
const leveled = (l: SpacedLayer, t: Pick<Tile, 'system' | 'from'>) => t.system !== 'none' && !l.not && l.longest >= t.from - 10 && l.joint <= LEVELERS[t.system].widest + SAME && l.joint >= (LEVELERS[t.system].makes ?? 0) - SAME;
const clipJoint = (l: SpacedLayer, system: Exclude<Leveler, 'none'>) => LEVELERS[system].makes ?? l.joint;
export const clipsIn = (l: SpacedLayer, system: Leveler): number => system === 'none' ? 0 : Math.ceil(l.sides.reduce((t, x) => t + clipsOn(x, system), 0) / 2);
/** Spacers go where no clip makes the joint. */
const spaced = (l: SpacedLayer, t: Pick<Tile, 'system' | 'from'>) => !l.not && !(leveled(l, t) && t.system !== 'none' && near(clipJoint(l, t.system), l.joint));
const clipFits = (l: SpacedLayer, t: Tile) => t.system !== 'none' && leveled(l, t) && near(clipJoint(l, t.system), t.joint) && l.thick > t.thick[0] && l.thick <= t.thick[1];

/** Clips, wedges or spacers the drawing takes, without waste. */
export function countSpacing(job: Job, by: 'clips' | 'wedges' | 'spacers', t: Tile): number {
  const all = spacedLayers(job);
  if (by === 'spacers') return all.reduce((n, l) => n + (spaced(l, t) && near(l.joint, t.joint) ? l.meets : 0), 0);
  if (by === 'clips') return all.reduce((n, l) => n + (clipFits(l, t) ? clipsIn(l, t.system) : 0), 0);
  const on = [...Map.groupBy(all.filter(l => leveled(l, t)), l => l.surface)].map(([s, own]) => ({ s, clips: own.reduce((n, l) => n + clipsIn(l, t.system), 0), size: Math.abs(signedArea(s.outline)) })), most = Math.max(0, ...on.map(x => x.clips));
  // Wedges come off the next morning, so a day's work is what they are needed for: as many as the closest set floor takes for what the crew sets in a day, and no more than all dry floors take together.
  const speed = job.plan?.times.find(x => x.task === 'floors')?.value, dry = on.filter(x => x.s.type === 'floor' && !x.s.wet), rest = Math.max(0, ...on.filter(x => !dry.includes(x)).map(x => x.clips)); if (!speed || !dry.length) return most;
  return Math.max(rest, Math.min(dry.reduce((n, x) => n + x.clips, 0), Math.ceil(Math.max(...dry.map(x => x.clips / x.size)) * speed)));
}

const jointOf = (i: Item): number | null => { const m = /(?:(\d+) )?(\d+)\/(\d+) in joint/.exec(i.name); return m ? inches(+(m[1] ?? 0) + +m[2] / +m[3]) : null; };
/** The pack to buy: the fewest packs that leave no more than a quarter over, or else the least that does it. */
function packOf(items: Item[], need: number): Item {
  const all = items.filter(i => i.pack.pieces).map(i => { const n = Math.max(1, Math.ceil(need / i.pack.pieces!)); return { i, n, over: n * i.pack.pieces! - need }; }), close = all.filter(x => x.over <= need / 4);
  return (close.length ? close.sort((a, b) => a.n - b.n || a.over - b.over) : all.sort((a, b) => a.over - b.over || a.n - b.n))[0].i;
}

export type SpacingWish = { system: Leveler; /** Level tile whose longest side is at least this (mm). */ from: number };
/** What the job holds now, or null when nothing of it is counted. */
export function spacingOf(job: Job): SpacingWish | null { const t = job.parts.find(p => p.counts?.tile)?.counts!.tile; return t ? { system: t.system, from: t.from } : null; }
export const withoutSpacing = (job: Job): Job => ({ ...job, parts: job.parts.filter(p => !p.counts?.tile) });
export const startSpacing = (job: Job): SpacingWish => spacingOf(job) ?? { system: 'none', from: job.rules.longTile };

/** Puts spacers, clips and wedges on the buying list, in place of those it put there before. Prices of the same items stay. What does not fit is said by `spacingGaps`. */
export function putSpacing(start: Job, c: Catalog, wish: SpacingWish): Job {
  let job = withoutSpacing(start);
  const { system, from } = wish, rule = system === 'none' ? null : LEVELERS[system], all = spacedLayers(job), product = (id: string): Product | undefined => c.products.find(p => p.id === id), waste = 1 + job.rules.wastePercent / 100;
  const add = (p: Product, items: Item[], by: 'clips' | 'wedges' | 'spacers', tile: Tile, note: string) => {
    const n = countSpacing(job, by, tile) * (by === 'wedges' ? 1 : waste); if (!n || !items.some(i => i.pack.pieces)) return;
    const i = packOf(items, n), old = start.parts.find(x => x.product === p.id && x.sku === (i.sku ?? '')), counts: Counts = { by, on: [...GROUPS], per: i.pack.pieces!, step: [0, 0], less: 0, tile };
    const made: Part = { ...asPart(c, p, i, newId(`${p.maker} ${i.sku ?? p.name}`, job.parts.map(x => x.id)), Math.ceil(+(n / i.pack.pieces!).toFixed(6)), note), price: old?.price ?? listPartPrice(c, p, i), verified: old?.verified ?? false, counts };
    job = { ...job, parts: [...job.parts, made] };
  };
  const joints = (rows: SpacedLayer[], of: (l: SpacedLayer) => number) => rows.reduce<number[]>((t, l) => t.some(x => near(x, of(l))) ? t : [...t, of(l)], []).sort((a, b) => a - b);
  if (rule && system !== 'none') {
    const rows = all.filter(l => leveled(l, wish));
    for (const kind of rule.clips) { const p = product(kind.product); if (!p) continue; for (const j of joints(rows.filter(l => !kind.thick || l.thick > kind.thick[0] && l.thick <= kind.thick[1]), l => clipJoint(l, system))) {
      const items = p.items.filter(i => { const own = jointOf(i); return own !== null && near(own, j) && (!kind.like || kind.like.test(i.name)); });
      add(p, items, 'clips', { system, from, joint: jointOf(items[0] ?? { name: '' } as Item) ?? j, thick: kind.thick ?? [0, 1000] }, rows.some(l => l.joint > (kind.thick ? 1000 : j) + SAME) ? 'Leveling clips, broken off after the mortar has set. The clip is thinner than the joint: the spacers on this list make the joint' : 'Leveling clips, broken off after the mortar has set');
    } }
    const w = product(rule.wedges); if (w && job.parts.some(p => p.counts?.by === 'clips' && p.counts.tile)) add(w, w.items, 'wedges', { system, from, joint: 0, thick: [0, 1000] }, 'Used again: enough for the surface with the most clips');
  }
  for (const j of joints(all.filter(l => spaced(l, wish)), l => l.joint)) for (const id of SPACERS) {
    const p = product(id), items = p?.items.filter(i => { const own = jointOf(i); return own !== null && near(own, j) && !/ for .* tile/.test(i.name); }) ?? [];
    if (p && items.length) { add(p, items, 'spacers', { system, from, joint: jointOf(items[0])!, thick: [0, 1000] }, id === SPACERS[0] ? 'One where the corners of tiles meet' : 'One where the corners of tiles meet, on edge where four meet'); break; }
  }
  return job;
}

/** What the counted spacers and clips leave open on the drawing as it is now, such as a joint for which the maker has no clip. Nothing when none are counted. */
export function spacingGaps(job: Job): string[] {
  const now = spacingOf(job); if (!now) return [];
  const parts = job.parts.flatMap(p => p.counts?.tile ? [{ by: p.counts.by, tile: p.counts.tile }] : []), typed = (ids: string[]) => job.parts.some(p => !p.counts && ids.includes(p.product)), len = (n: number) => formatLength(n, job.units), out = new Map<string, string[]>(), say = (t: string, l: SpacedLayer) => out.set(t, [...out.get(t) ?? [], `${l.surface.name}: ${l.layer.name}`]);
  for (const l of spacedLayers(job)) {
    if (l.not) continue;
    const rule = now.system === 'none' ? null : LEVELERS[now.system];
    if (rule && l.longest >= now.from - 10 && !typed(rule.clips.map(x => x.product)) && !parts.some(p => p.by === 'clips' && clipFits(l, p.tile))) say(`No ${rule.name} clip on the list for tile ${len(l.thick)} thick with a joint of ${len(l.joint)}`, l);
    if (spaced(l, now) && !typed(SPACERS) && !parts.some(p => p.by === 'spacers' && near(l.joint, p.tile.joint)) && l.meets) say(`No spacer on the list for a joint of ${len(l.joint)}`, l);
  }
  return [...out].map(([t, on]) => `${t}: ${on.join('; ')}.`);
}

/** Why nothing went on the list though it was asked for: a joint for which the catalog has no spacer, with the widths it has on both sides of it, or tile that takes none. */
export function whyNone(job: Job, c: Catalog, wish: SpacingWish): string[] {
  const len = (n: number) => formatLength(n, job.units), all = spacedLayers(job), open = all.filter(l => spaced(l, wish) && l.meets), sold = [...new Set(c.products.filter(p => SPACERS.includes(p.id)).flatMap(p => p.items).flatMap(i => jointOf(i) ?? []))].sort((a, b) => a - b), by = Map.groupBy(open, l => len(l.joint));
  if (!open.length) return [`No spacer goes to any tile here: ${[...new Set(all.map(l => l.not ?? (l.meets ? 'its clips make the joint' : 'no corners of tiles meet')))].join('; ')}.`];
  return [...by].map(([joint, on]) => { const at = on[0].joint, beside = [sold.findLast(j => j < at - SAME), sold.find(j => j > at + SAME)].filter(j => j !== undefined);
    return `The catalog has no spacer for a joint of ${joint} (${on.map(l => l.surface.name).join(', ')})${beside.length ? `. It has ${beside.map(len).join(' and ')}: with one of these as the “joint” of the layers (edit_job, layers/<id>) the spacers are counted, and the cuts change a little` : ''}. Or keep the joint and add what the setter uses by hand, such as wedges.`; });
}
/** Each layer in words: what goes to it and how many, before waste. */
export function spacingLines(job: Job, wish: SpacingWish = startSpacing(job)): string[] {
  const len = (n: number) => formatLength(n, job.units);
  return spacedLayers(job).map(l => {
    const clips = leveled(l, wish) ? clipsIn(l, wish.system) : 0, crosses = spaced(l, wish) ? l.meets : 0;
    return `${l.surface.name}, ${l.layer.name}: ${l.not ? `nothing, because ${l.not}` : `${[...clips ? [plural(clips, 'clip')] : [], ...crosses ? [plural(crosses, 'spacer')] : []].join(' and ') || 'nothing'}, for tile up to ${len(l.longest)} long with a joint of ${len(l.joint)}`}`;
  });
}
/** Where the numbers come from. */
export const spacingRules = (system: Leveler): string[] => [...system === 'none' ? [] : [LEVELERS[system].from, WEDGE_RULE], SPACER_RULE];
