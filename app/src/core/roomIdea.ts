// The whole room as one idea: from the wall that speaks (a composed one, or any that is laid) to everything round it. Which color the picture has where it meets the floor, which is its
// middle and which its lightest decides what lies under foot, what the niche, curb and other walls wear, the grout, and which metal goes with it. Three ways, each for the whole room,
// because one place chosen by itself is how rooms fall apart. Only tile the source allows in the place, in its color as read from its maker (tileColors.ts). The rules are our own judgment.
import { FAR as COLOR_FAR, CHIPS, PLAIN_CHIPS, WIDE_FLOOR, candidates, placesOf, suits, type Cand } from './suggest.ts';
import type { Item, Product } from './catalog.ts';
import { itemName, listPartPrice, tileSeries, useProduct, type Catalog } from './products.ts';
import { groutLineFor, sealantToMatch } from './grouts.ts';
import { makersJoint, MAT_LEAST } from './checks.ts';
import { driftedFrom, middle, recipeFor, recompose, covers } from './compose.ts';
import { FAMILIES, familyOf, withHandles, type Family } from './fixtures.ts';
import { bounds } from './geometry.ts';
import type { FieldLayer, Job, Material, Surface } from './job.ts';
import { cover } from './lay.ts';
import { sameFace } from './mix.ts';
import { hasFace } from './motifs.ts';
import { layoutSurface } from './layout.ts';
import { colorKey, hexOf, photographed, type TileKind } from './looks.ts';
import { toRoom } from './surface.ts';
import { inches } from './units.ts';
import { colorGap, groutFor, joining, lab, shortName } from './wear.ts';

export const CARRIES = {
  deep: ['One depth', 'The floor takes the color the wall has at its foot, so the two run into each other and the edge between them disappears.'],
  calm: ['Quiet ground', 'A soft neutral with a breath of the wall in it lies under foot, so the wall alone speaks.'],
  light: ['Light ground', 'A floor as pale as the lightest tone of the wall, or paler, keeps a small room open and lets the wall stand out.'],
} as const;
export type Carry = keyof typeof CARRIES;

/** What a wall that speaks says, in colors. */
export type Lead = { surfaces: string[]; /** Dark to light, with the share of the wall each covers. */ tones: { material: Material; share: number }[]; /** The color where the wall meets the floor. */ foot: string; /** The tile that covers most of that. */ footTile: Material; mean: string };
type Lab = [number, number, number];
const mean = (of: { color: string; n: number }[]): string => { const all = of.reduce((n, x) => n + x.n, 0), sum: Lab = [0, 0, 0]; for (const x of of) lab(x.color).forEach((v, i) => { sum[i] += v * x.n / all; }); return hexOf(sum); };
/** A color with this much of its strength, but no more than `most`, and as light as asked. */
const toned = (hex: string, strong: number, low: number, high: number, most = Infinity): string => { const [l, a, b] = lab(hex), by = Math.min(strong, most / Math.max(1, Math.hypot(a, b))); return hexOf([Math.min(high, Math.max(low, l)), a * by, b * by]); };
/** The colors one sees on a tile: those of its pattern, where it has one, and not their average, which is nowhere on it. */
const colorsOf = (m: Material): string[] => hasFace(m) && m.motif ? [...m.motif.colors] : [m.color];
const chroma = (hex: string) => { const [, a, b] = lab(hex); return Math.hypot(a, b); };

export class CarryError extends Error {}
const SMALL = /niche|curb|bench|seat|sill|jamb|shelf|step/i, plainField = (job: Job, id: string) => job.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === id && !l.region);
const large = (s: Surface) => { const b = bounds([s.outline]); return (b.x1 - b.x0) * (b.y1 - b.y0); };

/** The walls that speak: those named, else the last composition that lies on walls, else the largest laid wall and those laid with the same tile. */
export function leadOf(job: Job, named?: string[]): Lead {
  const on = (id: string) => { const s = job.surfaces.find(s => s.id === id); if (!s) throw new CarryError(`There is no surface “${id}”. There is: ${job.surfaces.map(s => s.id).join(', ')}.`); return s; };
  const upright = (ids: string[]) => ids.some(id => job.surfaces.some(s => s.id === id && s.type !== 'floor')), laid = job.surfaces.filter(s => s.type === 'wall' && !SMALL.test(s.id) && plainField(job, s.id)).sort((a, b) => large(b) - large(a));
  const kept = (job.composed ?? []).findLast(r => upright(r.surfaces)) ?? job.composed?.at(-1), surfaces = named ?? kept?.surfaces ?? (laid.length ? laid.filter(s => plainField(job, s.id)!.material === plainField(job, laid[0].id)!.material) : job.surfaces.filter(s => s.type === 'floor' && !s.wet && plainField(job, s.id)).sort((a, b) => large(b) - large(a)).slice(0, 1)).map(s => s.id);
  if (!surfaces.length) throw new CarryError('Nothing is tiled yet that the rest could follow. Lay the wall or floor that speaks first, with lay_tile and compose, then carry it through the room.');
  const bare = surfaces.filter(id => !plainField(job, on(id).id)); if (bare.length) throw new CarryError(`No tile is laid on ${bare.join(', ')}.`);
  const seen = surfaces.flatMap(id => { const s = on(id); return layoutSurface(job, id).layers.filter(x => x.layer.type === 'field').flatMap(x => x.pieces.map(p => ({ m: p.material, n: p.area, up: toRoom(s, middle(p.whole))[2] }))); });
  const low = Math.min(...seen.map(x => x.up)), high = Math.max(...seen.map(x => x.up)), all = seen.reduce((n, x) => n + x.n, 0), share = new Map<Material, number>(); for (const x of seen) share.set(x.m, (share.get(x.m) ?? 0) + x.n / all);
  const tones = [...share].map(([material, share]) => ({ material, share })).sort((a, b) => lab(a.material.color)[0] - lab(b.material.color)[0]), of = (list: typeof seen) => mean(list.map(x => ({ color: x.m.color, n: x.n })));
  const foot = seen.filter(x => x.up <= low + (high - low) * 0.15), most = (m: Material) => foot.reduce((n, x) => n + (x.m === m ? x.n : 0), 0);
  return { surfaces, tones, foot: of(foot), footTile: tones.map(t => t.material).sort((a, b) => most(b) - most(a))[0], mean: of(seen) };
}

/** What a picture on these walls leaves to be laid: floors, and the niche, curb and bench that are in nobody's composition. Other walls are not in it: whoever composed by hand chose which walls belong to the picture. */
export function restOf(job: Job, lead: string[]): Surface[] {
  const { places } = placesOf(job), drawn = (job.composed ?? []).flatMap(covers), small = [...places.wet ?? [], ...places.walls ?? []].filter(s => SMALL.test(s.id) && !(drawn.includes(s.id) && plainField(job, s.id)));
  return [...places.pan ?? [], ...places.floor ?? [], ...places.hearth ?? [], ...small].filter(s => !lead.includes(s.id));
}

/** Which metal goes with these colors. Our own judgment: warm metal beside deep, warm or green and blue tile, cool beside pale and gray, black where the wall is black and white. */
export function metalFor(lead: Lead): { family: Family; why: string } {
  // The strongest color that covers a good part of the wall decides, not the gray that all of them make together.
  const color = lead.tones.filter(t => t.share > 0.15).flatMap(t => colorsOf(t.material)).sort((a, b) => chroma(b) - chroma(a))[0] ?? lead.mean, [l, a, b] = lab(color), dark = lead.tones.some(t => lab(t.material.color)[0] < 30 && t.share > 0.08);
  if (chroma(color) < 9) return dark ? lab(lead.mean)[0] < 45 ? { family: 'brass', why: 'the one warm thing beside dark tile without a color' } : lab(lead.mean)[2] > 4.5 ? { family: 'bronze', why: 'it picks up the dark tone of the wall and is as warm' } : { family: 'black', why: 'it picks up the dark tone of the wall' } : { family: 'nickel', why: 'soft and gray beside pale tile without a color' };
  if (b > 0 && a > -4) return l < 55 ? { family: 'bronze', why: 'dark and warm like the tile' } : { family: 'brass', why: 'warm like the tile' };
  return l < 62 ? { family: 'brass', why: 'warm against deep green or blue' } : { family: 'nickel', why: 'cool and soft beside a pale, cool wall' };
}

/** The one metal the customer asked for; null when none was named, or more than one. “Gold”, “black” and “silver” can be said of tile too and count only beside a fitting. */
export function askedMetal(job: Pick<Job, 'wishes'>): Family | null {
  const all = [job.wishes?.words ?? '', ...job.wishes?.likes ?? []].join('. ').toLowerCase().replace(/\b(?:no|not|without|never|hates?|avoid|instead of|don['’]t (?:like|want))\s+[^.,;!]*/g, ' ');
  const said = [...all.matchAll(/\b(brass|bronze|nickel|chrome)\b|\b(gold(?:en)?|black|silver|copper)\s+(?:fixtures?|fittings?|faucets?|taps?|hardware|metals?|trim|handles?)\b/g)].flatMap(m => familyOf(m[0]) ?? []), one = [...new Set(said)];
  return one.length === 1 ? one[0] : null;
}
/** The metal of this room: that of the fittings already chosen for it, the one the customer asked for, or the one that goes with the wall. */
export function metalOf(job: Job, lead: Lead): { family: Family; why: string } {
  const asked = askedMetal(job);
  const chosen = [...new Set(job.parts.flatMap(p => p.fixture ? familyOf(p.fixture.finish) ?? [] : []))].filter(f => f !== 'white');
  return chosen.length === 1 ? { family: chosen[0], why: 'as the fittings already chosen for this job' } : asked ? { family: asked, why: 'as the customer asked' } : metalFor(lead);
}
/** Which metal a finish looks like. Plated brass looks like chrome; `plain` is bare aluminum, and null is a color or no metal at all. */
const metalLook = (finish: string): Family | 'plain' | null => { const f = /chrome/i.test(finish) ? 'chrome' : familyOf(finish); return f === 'white' ? null : f ?? (/alumin/i.test(finish) ? 'plain' : null); };
const OWN_WORD: Record<Family, RegExp> = { chrome: /chrome/i, nickel: /nickel|stainless/i, brass: /brass|(?<!rose )gold/i, bronze: /bronze/i, black: /black/i, white: /white/i }, SURFACE = /brushed|satin|polished|matte|bright/i;
/** The same thing in another metal, as its maker sells it: same product and same size. Null where it is not sold so. */
function inFinish(p: Product, now: Item, family: Family): Item | null {
  const parts = (i: Item) => i.name.split(', '), rest = (i: Item) => { const all = parts(i), at = all.findIndex(x => metalLook(x) !== null); return [...all.filter((_, k) => k !== at), i.size, i.thickness].join('|').toLowerCase(); };
  const finish = (i: Item) => parts(i).find(x => metalLook(x) !== null) ?? '', like = SURFACE.exec(finish(now))?.[0].toLowerCase(), good = (i: Item) => (OWN_WORD[family].test(finish(i)) ? 2 : 0) + (like && finish(i).toLowerCase().includes(like) ? 1 : 0);
  return p.items.filter(i => metalLook(finish(i)) === family && rest(i) === rest(now)).sort((a, b) => good(b) - good(a))[0] ?? null;
}
const METAL_KINDS: Product['kind'][] = ['edge-profile', 'transition-profile', 'cove-profile', 'stair-profile'];
/** Gives the metal trim and the drain grate that are in the job this finish, where their maker sells the very same thing in it. Nothing is added, and trim in a color stays. */
export function inMetal(start: Job, c: Catalog, family: Family): { job: Job; said: string[] } {
  let job = start; const said = new Map<string, string>(), used = new Set(start.surfaces.flatMap(s => s.edges.flatMap(e => e.strips)).concat(start.layers.flatMap(l => l.type === 'field' && l.trim ? [l.trim.strip] : []))), metal = FAMILIES[family].toLowerCase();
  const of = (x: { product?: string; sku?: string; name: string }) => { const p = c.products.find(p => p.id === x.product), i = p?.items.find(i => (i.sku ?? '') === (x.sku ?? '') && itemName(p, i) === x.name), look = i ? metalLook(i.name.split(', ').find(n => metalLook(n) !== null) ?? '') : null; return p && i && look && look !== family ? { p, i, short: `${p.maker} ${p.name.split(',')[0]}`, finish: i.name.split(', ').find(n => metalLook(n) !== null)!, next: inFinish(p, i, family) } : null; };
  const now = (what: string, x: NonNullable<ReturnType<typeof of>>, next: Item) => said.set(what, `${x.short}: ${next.name.split(', ').find(n => metalLook(n) !== null)!.toLowerCase()}${next.sku ? `, item ${next.sku}` : ''}.`), stays = (what: string, x: NonNullable<ReturnType<typeof of>>) => said.set(what, `${x.short} is not sold in ${metal} in this size, so it stays in ${x.finish.toLowerCase()}.`);
  for (const m of start.materials) if (m.type === 'strip' && used.has(m.id)) {
    const x = of(m); if (!x || !METAL_KINDS.includes(x.p.kind)) continue; if (!x.next) { stays(m.id, x); continue; }
    try { job = useProduct(job, c, x.p, x.next, { replace: m.id }).job; now(m.id, x, x.next); } catch { stays(m.id, x); }
  }
  for (const part of start.parts) if (part.count > 0 && !part.fixture) {
    const x = of(part); if (!x || x.p.kind !== 'grate' && x.p.kind !== 'profile-part') continue; const next = x.next; if (!next) { stays(part.id, x); continue; }
    job = { ...job, parts: job.parts.map(y => y.id === part.id ? { ...y, name: itemName(x.p, next), sku: next.sku ?? '', price: listPartPrice(c, x.p, next), verified: false } : y) }; now(part.id, x, next);
    // Worked out again, the build-up keeps it.
    if (part.role && job.build) job = { ...job, build: { ...job.build, picks: [...job.build.picks.filter(k => k.role !== part.role), { role: part.role, product: x.p.id, item: next.sku ?? next.name }] } };
  }
  return { job: withHandles(job, family), said: [...new Set(said.values())] };
}

export type Place = 'pan' | 'floor' | 'small' | 'walls';
export type Carried = { way: Carry; job: Job; places: { place: Exclude<Place, 'small'> | 'niche' | 'curb'; surfaces: string[]; /** Null: the tile of the wall itself runs on. */ tile: Material | null; grout: Material | null; /** How far the color is from the one looked for (CIE 1976). */ off: number; pick: string | null }[]; /** The metal that goes with it, and what became of the trim and grate in the job. */ metal: { family: Family; why: string; said: string[] }; notes: string[] };
const CALM: TileKind[] = ['concrete', 'limestone', 'stone', 'plain', 'slate', 'travertine', 'marble', 'speckled'], VEINED: TileKind[] = ['marble', 'travertine'], MATTE = (x: Cand) => x.m.finish !== 'gloss';

/** mm²: up to here a dry floor may be small tile on sheets (60 sq ft). On a larger one that is many days on the knees, so its pieces are hexagons and squares of 6 to 12 in. Our own judgment. */
const SMALL_ROOM = 5.6e6;
const FINE = (x: Cand) => (PLAIN_CHIPS(x) || CHIPS(x) && x.m.shape === 'round') && !/\bpattern\b/i.test(x.i.name) /* several colors on one sheet */, MIDDLING = (x: Cand) => !x.small && (x.m.shape === 'hexagon' || x.m.shape === 'rectangle' && x.long / x.wide < 1.2) && x.wide > 5.5 && x.long < 12.6;

/** The color looked for under foot in the shower, and on the floor outside it. */
function aims(way: Carry, lead: Lead): { pan: string; floor: string } {
  const pale = colorsOf(lead.tones.filter(t => t.share > 0.06).at(-1)!.material).sort((a, b) => lab(b)[0] - lab(a)[0])[0];
  return way === 'deep' ? { pan: lead.foot, floor: toned(lead.foot, 0.25, 38, 58) } : way === 'calm' ? { pan: toned(lead.mean, 0.4, 58, 70, 7), floor: toned(lead.mean, 0.25, 62, 72, 5) } : { pan: toned(pale, 0.8, 80, 90, 7), floor: toned(pale, 0.6, 76, 86, 6) };
}

/** Lays the rest of the room to go with the wall. The wall itself stays as it is, and so does whatever has an inlay, mosaic or border. */
export function carry(start: Job, c: Catalog, way: Carry, lead: Lead = leadOf(start), leave: Place[] = [], /** Shapes that are not wanted, whatever goes with the wall. */ without: Material['shape'][] = []): Carried {
  const { places } = placesOf(start), mine = new Set(lead.surfaces), rest = (list?: Surface[]) => (list ?? []).filter(s => !mine.has(s.id)), base = plainField(start, lead.surfaces[0])!, tile = start.materials.find(m => m.id === base.material)!, aim = aims(way, lead), all = candidates(c), notes: string[] = [], out: Carried['places'] = [];
  // A wall that was laid anew since it was composed is taken as it lies: its old picture must not come back over it.
  const picture = !!recipeFor(start, lead.surfaces) && !driftedFrom(start)?.surfaces.some(id => mine.has(id));
  const leadKind = all.find(x => x.p.id === tile.product)?.kind ?? 'plain', leadFrom = c.products.find(p => p.id === tile.product), leadSeries = leadFrom ? `${leadFrom.maker}/${tileSeries(leadFrom)}` : '';
  const upright = [...rest(places.wet), ...rest(places.walls)], small = upright.filter(s => SMALL.test(s.id)), walls = upright.filter(s => !SMALL.test(s.id));
  let job = start; const laid: string[] = [];
  const grouted = (m: Material, joint: number): string => {
    const line = groutLineFor(job, c, joint, start.materials.find(g => g.id === base.grout)?.product ?? undefined), able = line?.items.filter(i => i.color && lab(i.color)[0] < 80) ?? [], [, a, b] = lab(m.color), tint = (i: { color: string | null }) => { const [, p, q] = lab(i.color!); return Math.hypot(a - p, b - q); };
    // As warm or cool as the tile first, then as light: a joint of another tint looks pink or dirty beside it.
    const near = able.filter(i => tint(i) < Math.max(6, Math.min(...able.map(tint)) + 2)), hit = line && near.length ? groutFor(m.color, 'blend', near) : null;
    if (!hit) return base.grout; const made = useProduct(job, c, line!, hit); job = made.job; return made.id;
  };
  const look = (on: Surface[], want: string, fits: (x: Cand) => boolean, floor: boolean, /** Its shape should be seen: tile of the series of the wall and hexagons before squares. */ shaped = false): { x: Cand; off: number } | null => {
    const mats = on.flatMap(s => s.waterproofing).flatMap(id => MAT_LEAST[start.materials.find(m => m.id === id)?.product ?? ''] ?? []), least = Math.max(0, ...mats) - 3 /* sold by its nominal size, as in checks.ts */; let best: { x: Cand; off: number } | null = null, lowest = Infinity; const strong = chroma(want);
    for (const x of all) {
      if (without.includes(x.m.shape)) continue; const kin = shaped && x.series === leadSeries; if (Math.min(...x.m.size) < least || !CALM.includes(x.kind) && !kin || !fits(x) || !MATTE(x) || !suits(start, on, x)) continue;
      const off = colorGap(want, x.m.color), spread = photographed(colorKey(x.p, x.i))?.spread ?? 0;
      // Restless tile competes with the wall, and a hue the wall does not have shows at once.
      const [, a, b] = lab(want), [, p, q] = lab(x.m.color),
        rest = Math.max(0, spread - 6) * 0.5 + (strong < 12 && chroma(x.m.color) > 18 ? 20 : 0) + (x.kind === 'plain' ? floor ? 2 : 0 : x.kind === 'concrete' ? 0 : 5) + (x.m.dcof === null ? 4 : 0) /* a number one can show beats none */ + (VEINED.includes(x.kind) && !VEINED.includes(leadKind) ? 9 : 0),
        // Where the floor takes the color of a strongly colored wall, the color comes before all that.
        score = off + 0.8 * Math.hypot(a - p, b - q) + (strong > 12 ? 0.8 * Math.max(0, strong - chroma(x.m.color)) /* gray is no answer to teal */ : 0) + rest * (strong > 12 ? 0.35 : 1) - (floor ? 0 : x.m.shape === tile.shape && tile.shape !== 'rectangle' ? 7 : x.m.shape === 'hexagon' || x.m.shape === 'round' ? 5 : 0) /* bricks over small squares look like nobody chose the floor */ - (kin ? 12 : 0) + (shaped && Math.min(...x.m.size) < 45 ? 8 : 0) /* seen from the door, smaller pieces are one gray cloth, and mats under a floor ask for 2 in */;
      if (score < lowest) { lowest = score; best = { x, off }; }
    }
    return best;
  };
  const lay = (place: 'pan' | 'floor', on: Surface[], want: string, fits: (x: Cand) => boolean, shaped = false) => {
    if (!on.length || leave.includes(place)) return;
    const found = look(on, want, fits, place === 'floor' && !shaped, shaped) ?? (shaped ? look(on, aim.floor, WIDE_FLOOR, true) : null); if (!found) { notes.push(`Nothing in the catalog may lie on ${on.map(s => s.name).join(', ')}, so it stays as it is.`); return; }
    if (found.off > COLOR_FAR) notes.push(`The nearest tile that may lie on ${on.map(s => s.name).join(', ')} is still far from the color looked for.`);
    const made = useProduct(job, c, found.x.p, found.x.i); job = made.job; const m = job.materials.find(m => m.id === made.id)!, joint = m.sheet?.joint ?? inches(1 / 8), grout = grouted(m, joint);
    for (const s of on) { const r = cover(job, s, m, { grout, joint }); job = r.job; laid.push(r.id); }
    out.push({ place, surfaces: on.map(s => s.id), tile: m, grout: job.materials.find(g => g.id === grout)!, off: found.off, pick: found.x.m.id });
  };
  /** The tile of the wall, laid as on the wall. On a strip no wider than a brick is long (curb, sides of a niche) bricks lie in one row, as setters do it: offset or in herringbone they would be scraps. */
  const own = (on: Surface[], m: Material, set?: { grout: string; joint: number }) => {
    const strip = (s: Surface) => { const b = bounds([s.outline]), w = b.x1 - b.x0, h = b.y1 - b.y0; return { narrow: Math.min(w, h), up: h < w }; }, long = Math.max(...m.size), short = Math.min(...m.size), single = (s: Surface) => m.shape === 'rectangle' && long > short * 1.2 && !m.sheet && !/niche-back/.test(s.id) && strip(s).narrow < long;
    // Faces of one curb lie alike: across all of them as soon as one is wider than the brick, or it would need a sliver beside it.
    const across = on.some(s => single(s) && strip(s).narrow > short + 1);
    for (const s of on) {
      const upright = strip(s).up === across, r = cover(job, s, m, { grout: base.grout, joint: base.joint, ...set, ...single(s) ? { pattern: 'grid' as const, turned: (m.size[0] > m.size[1]) === upright ? 90 : 0 } : { turned: base.rotationDeg, pattern: base.pattern.type, ...'offset' in base.pattern ? { offset: base.pattern.offset } : {} } });
      job = r.job; laid.push(r.id);
    }
  };
  // What is set into the wall belongs to it: the picture runs on over it. What stands at its foot is its last row, in one color: a stray tile there looks like a mistake.
  // A niche that is in somebody's composition already was thought about: it stays, also where the wall was moved a little since.
  const drawn = (start.composed ?? []).flatMap(covers), set = small.filter(s => /niche|shelf/i.test(s.id)), inWall = set.filter(s => !drawn.includes(s.id) || !plainField(start, s.id)), atFoot = small.filter(s => !set.includes(s)), told = lead.tones.length > 1;
  /** A curb as smooth as one stone: strips as wide as its widest face, sawn from large floor tile in the color at the foot of the wall. Rounds and hexagons are scraps on its edges. */
  const curb = atFoot.filter(s => /curb/i.test(s.id)), chips = (m: Material) => m.shape === 'hexagon' || m.shape === 'round', across = Math.max(0, ...curb.map(s => { const b = bounds([s.outline]); return Math.min(b.x1 - b.x0, b.y1 - b.y0); })), slab = () => curb.length ? look(curb, lead.foot, x => x.m.shape === 'rectangle' && x.m.floors === 'yes' && !x.small && x.wide * 25.4 >= across - 3 && x.long > 23, true) : null;
  const laySlab = (x: Cand, off: number) => { const made = useProduct(job, c, x.p, x.i); job = made.job; const m = job.materials.find(m => m.id === made.id)!, joint = Math.max(inches(1 / 8), makersJoint(x.p, false) ?? 0), grout = grouted(m, joint); own(curb, m, { grout, joint }); out.push({ place: 'curb', surfaces: curb.map(s => s.id), tile: m, grout: job.materials.find(g => g.id === grout)!, off, pick: x.m.id }); notes.push(`The curb is one strip wide, sawn from this tile. In one piece without joints it is a slab from a stone shop: ask for its price.`); };
  /** What stands at the foot in this tile, the curb apart where the tile is not for it. */
  const foot = (m: Material): Surface[] => { const x = chips(m) ? slab() : null; if (!x) return atFoot; laySlab(x.x, x.off); return atFoot.filter(s => !curb.includes(s)); };
  if (!leave.includes('small')) {
    if (inWall.length) { own(inWall, tile); out.push({ place: 'niche', surfaces: inWall.map(s => s.id), tile: told && picture ? null : tile, grout: null, off: 0, pick: null }); }
    // Tile that its maker keeps off floors does not go on a curb one steps on: there the shower floor runs up over it (below).
    if (atFoot.length && lead.footTile.floors !== 'no') { const on = foot(lead.footTile); if (on.length) { own(on, lead.footTile); out.push({ place: 'curb', surfaces: on.map(s => s.id), tile: lead.footTile, grout: null, off: 0, pick: null }); } }
  }
  if (walls.length && !leave.includes('walls')) {
    // The other walls step back: one plain tone, light, of the same tile.
    const quiet = lead.tones.filter(t => t.share > 0.06 && t.material.size.every((n, i) => Math.abs(n - tile.size[i]) < 1) && t.material.shape === tile.shape).at(-1)?.material ?? tile;
    // Beside patterned tile stands the plain one of its series and size, in the paler of its colors, where the maker has it.
    const from = c.products.find(p => p.id === quiet.product), pale = colorsOf(quiet).sort((a, b) => lab(b)[0] - lab(a)[0])[0], plain = hasFace(quiet) && from ? all.filter(x => x.series === `${from.maker}/${tileSeries(from)}` && !hasFace(x.m) && sameFace(x.m, quiet) && suits(start, walls, x)).sort((a, b) => colorGap(a.m.color, pale) - colorGap(b.m.color, pale))[0] : undefined;
    const m = plain ? (() => { const made = useProduct(job, c, plain.p, plain.i); job = made.job; return job.materials.find(m => m.id === made.id)!; })() : quiet;
    own(walls, m); out.push({ place: 'walls', surfaces: walls.map(s => s.id), tile: m, grout: null, off: 0, pick: null });
  }
  lay('pan', rest(places.pan), aim.pan, x => CHIPS(x) && (PLAIN_CHIPS(x) || x.m.shape === 'round')); 
  // Without a shower floor there would be nothing small in the room: then two of the three ways get a floor whose shape is seen, in the color of the foot of the wall or pale. The quiet one stays plain and wide.
  const under = rest([...places.floor ?? [], ...places.hearth ?? []]), little = under.reduce((n, s) => n + large(s), 0) <= SMALL_ROOM, seen = !places.pan?.length && !places.hearth?.length && under.length > 0 && !under.some(s => s.outdoors) && (way === 'deep' || way === 'light' && little);
  lay('floor', under, seen ? aim.pan : aim.floor, !seen ? WIDE_FLOOR : little ? x => FINE(x) || x.series === leadSeries && x.long < 12.6 && x.wide > 0.9 : MIDDLING, seen);
  if (atFoot.length && lead.footTile.floors === 'no' && !leave.includes('small')) {
    const pan = (places.pan ?? []).map(s => plainField(job, s.id)).find(l => !!l), m = pan && job.materials.find(m => m.id === pan.material);
    if (!pan || !m || m.floors === 'no') notes.push(`${tileWords(lead.footTile)} is for walls only, so ${atFoot.map(s => s.name).join(', ')} stays as it is until the shower floor has tile.`);
    else { const on = foot(m); for (const s of on) { const r = cover(job, s, m, { grout: pan.grout, joint: pan.joint }); job = r.job; laid.push(r.id); } if (on.length) { out.push({ place: 'curb', surfaces: on.map(s => s.id), tile: m, grout: null, off: 0, pick: null }); notes.push(`${tileWords(lead.footTile)} is for walls only, so the tile of the shower floor goes over ${on.length < atFoot.length ? on.map(s => s.name).join(', ') : 'the curb'}.`); } }
  }
  if (laid.length) { const keep = laid.filter(id => job.layers.some(l => l.id === id)); job = joining(job, keep); }
  const had = picture ? recipeFor(job, lead.surfaces) : null;
  if (had && inWall.length && !leave.includes('small')) job = recompose(job, { surfaces: had.surfaces, along: [...new Set([...(had.along ?? []).filter(id => !atFoot.some(s => s.id === id)), ...inWall.map(s => s.id)])] }).job;
  job = sealantToMatch(job, c, laid).job;
  if (!out.length) notes.push('Nothing else in this job is to be tiled: walls count once tile is laid on them, or add them with add_space.');
  const metal = metalOf(start, lead), dressed = out.length ? inMetal(job, c, metal.family) : { job, said: [] };
  return { way, job: dressed.job, places: out, metal: { ...metal, said: dressed.said }, notes };
}

export const PLACE_WORDS: Record<Carried['places'][number]['place'], string> = { pan: 'Shower floor', floor: 'Floor', niche: 'Niche', curb: 'Curb and bench', walls: 'Other walls' };
const SHAPES: Partial<Record<Material['shape'], string>> = { hexagon: 'hexagons', round: 'rounds' };
/** Maker, series and color, with shape and size where the name does not say them. */
export const tileWords = (m: Material): string => { const name = shortName(m), round = m.shape === 'round' && m.size[0] < 24, size = [...new Set(m.size.map(n => +(n / 25.4).toFixed(n < 100 ? 2 : 1)))].join(' x '); return `${m.maker ? `${m.maker} ` : ''}${name}${/\d|mosaic|hexagon|round/i.test(name) ? '' : `, ${round ? 'penny rounds' : `${size} in${SHAPES[m.shape] ? ` ${SHAPES[m.shape]}` : ''}`}`}`; };
export const carriedWords = (x: Carried): string[] => [`${CARRIES[x.way][0]} (${x.way}). ${CARRIES[x.way][1]}`, ...x.places.map(p => `  ${PLACE_WORDS[p.place]} (${p.surfaces.join(', ')}): ${p.tile ? `${tileWords(p.tile)}${p.tile.sku ? `, item ${p.tile.sku}` : ''}, ${p.tile.color}` : 'the tile of the wall, and its picture, run on'}${p.grout ? `; grout ${shortName(p.grout)}` : ''}`), ...x.metal.said.map(n => `  ${n}`), ...x.notes.map(n => `  ${n}`)];
