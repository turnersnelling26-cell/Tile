// "My usual": how a contractor builds, kept once under a name and put into any job. A way holds choices, never amounts: which system, boards, trowels, grout line, trim,
// spacers and waste. What depends on the drawing (sizes, colors, how many) is chosen again for each job, so a way learned from a white shower also does for a dark floor.
import { TRIM_OVER, TRIM_UNDER } from './trimFits.ts';
import { workGroups } from './amounts.ts';
import { assemble, BASE_WORDS, BOARDS, FLOOR_WORDS, groutOf, NOTCH_WORDS, PAN_WORDS, startBuild, type Plan } from './assembly.ts';
import { lengthMm, type Item } from './catalog.ts';
import { cutFrom, NOTCHES, SYSTEMS, newId, type Build, type Edge, type Job, type Material } from './job.ts';
import { startOffer, type Usual } from './price.ts';
import { itemName, useProduct, type Catalog } from './products.ts';
import { FormatError, list, nullable, num, obj, oneOf, pair, str, triple, type Infer } from './schema.ts';
import { decideCorners, edgeAt, freeEnds, sidesOf, withEdge, type Side } from './sides.ts';
import { LEVELERS, putSpacing, spacingOf } from './spacing.ts';
import { formatLength } from './units.ts';
import { SYSTEM_NAMES } from './words.ts';

/** Kinds of work a way can be for, by what a job mostly is. */
export const WAY_KINDS = { wet: 'Showers and tubs', floors: 'Floors', walls: 'Backsplashes and dry walls', outdoors: 'Outdoors' } as const;
export type WayKind = keyof typeof WAY_KINDS;
/** What of a way can be put into a job, one by one. */
export const WAY_PARTS = { build: 'System, boards, mortar and grout', trim: 'Trim', spacing: 'Spacers and clips', waste: 'Waste and narrowest cut', rates: 'Rates and conditions' } as const;
export type WayPart = keyof typeof WAY_PARTS;
export const ALL_PARTS = Object.keys(WAY_PARTS) as WayPart[];

const base = oneOf('studs', 'drywall', 'cement-board', 'concrete');
const way = obj({
  id: str(/^[a-z0-9][a-z0-9-]{0,63}$/), name: str(/\S/), note: str(),
  /** Offered by itself for these; none: for everything. */ for: list(oneOf('wet', 'floors', 'walls', 'outdoors')),
  build: nullable(obj({ system: oneOf(...SYSTEMS), walls: base, dryWalls: base, floor: oneOf('wood', 'concrete'), pan: oneOf('tray', 'mortar'), studs: num(100, 1500),
    /** Product of the grout line, in whatever color goes with the job; null: the job keeps the grout it has. */ grout: nullable(str()),
    /** Products in place of those the app would take. */ picks: list(obj({ role: str(), product: str(), item: str() })), skip: list(str()) },
    { wallBoard: str(), floorBoard: str(), trowels: triple(oneOf(...NOTCHES)) })),
  /** A profile and its finish; the height follows the tile. */ trim: nullable(obj({ product: str(), finish: str() })),
  spacing: nullable(obj({ system: oneOf('none', 'lash', 'rls'), from: num(0, 1e5) })),
  /** Extra tile in percent, and the narrowest cut (mm). */ waste: nullable(pair(num(0, 1000))),
});
export type Way = Infer<typeof way>;
const file = obj({ kind: oneOf('tile-ways'), ways: list(way) });
export function readWays(text: string): Way[] {
  let d: unknown;
  try { d = JSON.parse(text); } catch { throw new FormatError('Your usual ways cannot be read: this is not valid JSON.'); }
  const { ways } = file(d, '');
  if (new Set(ways.map(w => w.id)).size < ways.length) throw new FormatError('Your usual ways cannot be read: two have the same id.');
  return ways;
}
export const writeWays = (ways: Way[]): string => JSON.stringify({ kind: 'tile-ways', ways }, null, 2) + '\n';

/** What a job mostly is. */
export function kindOf(job: Job): WayKind | null {
  const g = workGroups(job).groups, has = (k: Parameters<typeof g.get>[0]) => !!g.get(k)?.length;
  return has('pan') || has('wet-walls') ? 'wet' : has('floors') ? 'floors' : has('dry-walls') ? 'walls' : has('outdoors') ? 'outdoors' : null;
}
/** The way to offer for a job: the first that is meant for its kind of work, or else the first that is for everything. */
export function wayFor(job: Job, ways: Way[]): Way | null {
  const kind = kindOf(job);
  return kind && (ways.find(w => w.for.includes(kind)) ?? ways.find(w => !w.for.length)) || null;
}

/** Colors and sizes are chosen for each job, so these swaps are not learned. */
const ONE_JOB = /^(grout|sealant)/;
const finishOf = (i: Item) => i.name.split(', ')[0];
/** The profile that most edges of the job have. */
function trimIn(job: Job, c: Catalog): Way['trim'] {
  const ids = [...job.surfaces.flatMap(s => s.edges.filter(e => e.free || typeof e.laps === 'number').flatMap(e => e.strips)), ...job.layers.flatMap(l => l.type === 'field' && l.trim ? [l.trim.strip] : [])], count = new Map<string, number>();
  for (const id of ids) count.set(id, (count.get(id) ?? 0) + 1);
  for (const [id] of [...count].sort((a, b) => b[1] - a[1])) {
    const m = job.materials.find(x => x.id === id), p = m?.product ? c.products.find(x => x.id === m.product) : undefined, i = p?.kind === 'edge-profile' ? p.items.find(x => (x.sku ?? '') === (m!.sku ?? '') && itemName(p, x) === m!.name) : undefined;
    if (p && i) return { product: p.id, finish: finishOf(i) };
  }
  return null;
}
/** Everything about how this job is built that would hold for the next one too. */
export function learnWay(job: Job, c: Catalog, as: Pick<Way, 'id' | 'name' | 'note' | 'for'>): Way {
  const b = job.build, used = job.materials.find(m => m.id === job.layers.find(l => job.materials.some(m => m.id === l.grout && m.product))?.grout), line = !b ? null : c.products.some(p => p.id === used?.product) ? used!.product! : groutOf(b);
  return { ...as, build: b ? { system: b.system, walls: b.walls, dryWalls: b.dryWalls, floor: b.floor, pan: b.pan, studs: b.studs, grout: line, picks: b.picks.filter(p => !ONE_JOB.test(p.role)), skip: [...b.skip], ...b.wallBoard ? { wallBoard: b.wallBoard } : {}, ...b.floorBoard ? { floorBoard: b.floorBoard } : {}, ...b.trowels ? { trowels: b.trowels } : {} } : null,
    trim: trimIn(job, c), spacing: spacingOf(job), waste: [job.rules.wastePercent, job.rules.minPiece] };
}

const low = (t: string) => t[0].toLowerCase() + t.slice(1);
/** A way in words, one line for each part that it says something about. Without the catalog, products go by their ids. */
export function wayLines(w: Way, c: Catalog | null, units: Job['units']): { part: WayPart; name: string; text: string }[] {
  const called = (id: string) => c?.products.find(p => p.id === id)?.name ?? id, b = w.build, out: { part: WayPart; name: string; text: string }[] = [], add = (part: WayPart, name: string, text: string) => out.push({ part, name, text });
  if (b) {
    add('build', 'System', SYSTEM_NAMES[b.system]);
    const boards = [b.wallBoard && `${BOARDS[b.wallBoard]?.[0] ?? called(b.wallBoard)} on walls`, b.floorBoard && `${BOARDS[b.floorBoard]?.[0] ?? called(b.floorBoard)} on wood floors`].filter(Boolean);
    if (boards.length) add('build', 'Board', boards.join(', '));
    add('build', 'Shower floor', PAN_WORDS[b.pan]);
    add('build', 'Grout', b.grout ? `${called(b.grout)}, in the nearest color` : 'As chosen in the job');
    if (b.trowels) add('build', 'Trowels', [...new Set(b.trowels)].length === 1 ? NOTCH_WORDS[b.trowels[0]] : `${NOTCH_WORDS[b.trowels[0]]} to 8 in tile, ${NOTCH_WORDS[b.trowels[1]]} to 15 in, ${NOTCH_WORDS[b.trowels[2]]} above`);
    if (b.picks.length) add('build', 'Own products', [...new Set(b.picks.map(p => called(p.product)))].join(', '));
    if (b.skip.length) add('build', 'Left out', b.skip.map(r => r.replaceAll('-', ' ')).join(', '));
    add('build', 'Usually found', `${low(BASE_WORDS[b.walls])} in showers, ${low(BASE_WORDS[b.dryWalls])} elsewhere, ${low(FLOOR_WORDS[b.floor])} under floors`);
  }
  if (w.trim) add('trim', 'Trim', `${called(w.trim.product)}${called(w.trim.product).includes(w.trim.finish) ? '' : `, ${w.trim.finish.toLowerCase()}`}, in the height of the tile`);
  if (w.spacing) add('spacing', 'Spacers', w.spacing.system === 'none' ? 'Spacers, no clips' : `Spacers, and ${LEVELERS[w.spacing.system].name} clips for tile from ${formatLength(w.spacing.from, units)}`);
  if (w.waste) add('waste', 'Waste', `${w.waste[0]}%, and cuts under ${formatLength(w.waste[1], units)} are flagged`);
  return out;
}

/** These come in sizes that have to fit, so one that does not come in the right size is not forced into the job. */
const SIZED = /^(tray|bed|curb|drain|grate|body|frame)|-(seals|corners)$/;
/** For each swap of a way what fits this job: the same item where it fits, else the same product in the size and color that does. */
function fitPicks(first: Plan, wanted: Build['picks'], c: Catalog): { picks: Build['picks']; missed: string[] } {
  const picks: Build['picks'] = [], missed: string[] = [];
  for (const line of first.lines) {
    const mortar = /^tile-mortar-\d/.exec(line.role)?.[0], want = wanted.find(w => w.role === line.role) ?? (mortar ? wanted.find(w => w.role.startsWith(mortar)) ?? wanted.find(w => w.role.startsWith('tile-mortar') && !w.role.includes('glass')) : undefined);
    if (!want) continue;
    const key = (i: Item) => i.sku ?? i.name, offers = [...line.product && line.item ? [{ product: line.product.id, item: key(line.item) }] : [], ...line.others.map(o => ({ product: o.product, item: o.item }))], p = c.products.find(x => x.id === want.product), own = p?.items.find(i => key(i) === want.item);
    const at = offers.find(o => o.product === want.product && o.item === want.item) ?? offers.find(o => o.product === want.product) ?? (own && !SIZED.test(line.role) ? { product: want.product, item: want.item } : null);
    if (at) picks.push({ role: line.role, ...at }); else missed.push(p ? `${p.name} does not come in a size that fits here, so the app chose for: ${line.does.toLowerCase()}.` : `${want.product} is not in the catalog any more, so the app chose for: ${line.does.toLowerCase()}.`);
  }
  return { picks, missed };
}

/** What shows of a profile beside the tile (mm). Its list gives a width; for some none, and then 1/8 in is a start. */
const shows = (i: Item): number => { const w = i.size?.[1] ? lengthMm(i.size[1]) : 0; return w > 0 && w <= 12.7 ? w : 3.175; };
/** Puts the usual trim on outside corners where tile laps over and where tile stops part way up a wall, in the height that goes with the tile there. Edges that have a trim keep it. */
function putTrim(start: Job, c: Catalog, trim: NonNullable<Way['trim']>): { job: Job; said: string[]; open: string[] } {
  const p = c.products.find(x => x.id === trim.product); if (!p) return { job: start, said: [], open: [`Trim: ${trim.product} is not in the catalog any more.`] };
  let job: Job = { ...start, surfaces: decideCorners(start) };
  const len = (n: number) => formatLength(n, job.units), open = new Set<string>(), used = new Map<string, number>(), tile = (id: string) => job.materials.find(m => m.id === id);
  /** The lowest height that is not under the tile. */
  const fit = (tiles: Material[]): { id: string; wide: number } | null => {
    const thick = Math.max(0, ...tiles.map(t => t.thickness)); if (!thick) return null;
    const i = p.items.filter(x => finishOf(x) === trim.finish && x.thickness && lengthMm(x.thickness) >= thick - TRIM_UNDER && lengthMm(x.thickness) <= thick + TRIM_OVER).sort((a, b) => lengthMm(a.thickness!) - lengthMm(b.thickness!) || Number(/ length$/.test(a.name)) - Number(/ length$/.test(b.name)))[0]; // the usual length before special ones
    if (!i) { open.add(`Trim: ${p.name}, ${trim.finish.toLowerCase()}, has no height for tile ${len(thick)} thick.`); return null; }
    const put = useProduct(job, c, p, i); job = put.job; used.set(itemName(p, i), (used.get(itemName(p, i)) ?? 0) + 1);
    return { id: put.id, wide: shows(i) };
  };
  const isTrim = (id: string) => { const m = tile(id); return !m?.product || c.products.find(x => x.id === m.product)?.kind !== 'band'; };
  for (const s of start.surfaces) {
    const tiles = [...new Set(job.layers.filter(l => l.surface === s.id && l.type === 'field').flatMap(cutFrom))].flatMap(id => tile(id) ?? []), ends = (x: Side) => typeof edgeAt(x).laps === 'number' && !edgeAt(x).strips.some(isTrim), now = job.surfaces.find(x => x.id === s.id)!;
    for (const side of sidesOf(now).filter(ends)) {
      const at = fit(tiles); if (!at) break;
      job = { ...job, surfaces: job.surfaces.map(x => { if (x.id !== s.id) return x; const here = { ...side, surface: x }, patch: Partial<Edge> = { strips: [...edgeAt(here).strips, at.id], laps: at.wide }; return { ...x, edges: withEdge(here, patch) }; }) };
    }
  }
  for (const l of start.layers) if (l.type === 'field' && !l.trim && freeEnds(start, l).length) { const at = fit(cutFrom(l).flatMap(id => tile(id) ?? [])); if (at) job = { ...job, layers: job.layers.map(x => x.id === l.id && x.type === 'field' ? { ...x, trim: { strip: at.id, shows: at.wide } } : x) }; }
  return { job, said: used.size ? [`Trim: ${[...used].map(([n, k]) => `${n} on ${k} ${k === 1 ? 'edge' : 'edges'}`).join('; ')}.`] : [], open: [...open] };
}

export type Applied = { job: Job; /** What was put in. */ said: string[]; /** What a person has to look at. */ open: string[]; plan: Plan | null };
/** Puts a way into a job. What is known about this job's walls and floor stays when its build-up was chosen before; otherwise what the contractor usually finds is taken, and said. */
export function applyWay(start: Job, c: Catalog, w: Way, parts: readonly WayPart[] = ALL_PARTS, rates: Usual | null = null): Applied {
  let job = start, plan: Plan | null = null;
  const said: string[] = [], open: string[] = [], does = (p: WayPart) => parts.includes(p);
  if (does('waste') && w.waste) { job = { ...job, rules: { ...job.rules, wastePercent: w.waste[0], minPiece: w.waste[1] } }; said.push(`Waste ${w.waste[0]}%, narrowest cut ${formatLength(w.waste[1], job.units)}.`); }
  if (does('trim') && w.trim) { const t = putTrim(job, c, w.trim); job = t.job; said.push(...t.said); open.push(...t.open); }
  if (does('build') && w.build) {
    const { grout, picks, skip, wallBoard, floorBoard, trowels, ...rest } = w.build, had = job.build, { walls, dryWalls, floor, studs } = had ?? rest, line = grout && c.products.some(p => p.id === grout) ? grout : null;
    const build: Build = { ...rest, walls, dryWalls, floor, studs, grout: line ? 'keep' : had?.grout ?? startBuild(job).grout, picks: [], skip: [...skip], ...line ? { groutLine: line } : {}, ...wallBoard ? { wallBoard } : {}, ...floorBoard ? { floorBoard } : {}, ...trowels ? { trowels } : {}, ...had?.boards ? { boards: had.boards } : {}, ...had?.membrane ? { membrane: had.membrane } : {} };
    const first = assemble(job, c, build);
    if (!first.groups.length) open.push('Nothing is laid yet, so there is nothing to build up. Lay the tile, then use this again.');
    else {
      const fit = picks.length ? fitPicks(first, picks, c) : { picks: [], missed: [] };
      plan = fit.picks.length ? assemble(job, c, { ...build, picks: fit.picks }) : first; job = plan.job;
      said.push(`${SYSTEM_NAMES[build.system]}: ${plan.lines.filter(l => l.product && !l.skipped).length} products put in, with amounts from the drawing.`);
      open.push(...fit.missed, ...grout && !line ? [`Grout: ${grout} is not in the catalog any more, so the app kept to its own choice.`] : []);
      if (!had) { const g = first.groups, found = [g.some(x => /wet|niches|seats|curb/.test(x)) && `${low(BASE_WORDS[walls])} behind wet walls`, g.includes('dry-walls') && `${low(BASE_WORDS[dryWalls])} behind dry walls`, (g.includes('pan') || g.includes('floors')) && `${low(FLOOR_WORDS[floor])} under the floor`].filter(Boolean); if (found.length) open.push(`Taken as usual, so check on site: ${found.join(', ')}.`); }
      open.push(...plan.warnings, ...plan.lines.filter(l => !l.product && !l.skipped).map(l => `Not in the catalog yet: ${l.does.toLowerCase()}.`));
    }
  }
  if (does('spacing') && w.spacing) { const before = job.parts.length, next = putSpacing(job, c, w.spacing); if (next.parts.length !== before || spacingOf(next)) said.push('Spacers and clips counted from the tiles.'); job = next; }
  if (does('rates') && rates) { job = { ...job, offer: startOffer(job, rates) }; said.push(job.offer.labor.some(l => l.rate !== null) ? 'Your rates and conditions are in the estimate.' : 'The estimate has its lines; no rates are kept yet.'); }
  return { job, said, open, plan };
}

/** Keeps a way: in the place of the one with the same id or name, or as a new one at the end. */
export function keepWay(ways: Way[], w: Way): Way[] {
  const same = ways.find(x => x.id === w.id) ?? ways.find(x => x.name.trim().toLowerCase() === w.name.trim().toLowerCase());
  return same ? ways.map(x => x === same ? { ...w, id: same.id } : x) : [...ways, { ...w, id: newId(w.name, ways.map(x => x.id)) }];
}
