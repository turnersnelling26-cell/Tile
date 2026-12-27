// The whole room as one idea: from the wall that speaks (a composed one, or any that is laid) to everything round it. Which color the picture has where it meets the floor, which is its
// middle and which its lightest decides what lies under foot, what the niche, curb and other walls wear, the grout, and which metal goes with it. Three ways, each for the whole room,
// because one place chosen by itself is how rooms fall apart. Only tile the source allows in the place, in its color as read from its maker (tileColors.ts). The rules are our own judgment.
import { FAR as COLOR_FAR, CHIPS, PLAIN_CHIPS, WIDE_FLOOR, candidates, placesOf, suits, type Cand } from './suggest.ts';
import { tileSeries, useProduct, type Catalog } from './products.ts';
import { groutLineFor, sealantToMatch } from './grouts.ts';
import { driftedFrom, middle, recipeFor, recompose, covers } from './compose.ts';
import type { Family } from './fixtures.ts';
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
  const bare = surfaces.filter(id => !plainField(job, on(id).id)); if (bare.length) throw new CarryError(`No field tile is laid on ${bare.join(', ')}.`);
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

/** Which metal goes with these colors. Our own judgment: warm metal beside deep or green and blue tile, cool beside pale and gray, black where the wall is black and white. */
export function metalFor(lead: Lead): { family: Family; why: string } {
  // The strongest color that covers a good part of the wall decides, not the gray that all of them make together.
  const color = lead.tones.filter(t => t.share > 0.15).flatMap(t => colorsOf(t.material)).sort((a, b) => chroma(b) - chroma(a))[0] ?? lead.mean, [l, a, b] = lab(color), dark = lead.tones.some(t => lab(t.material.color)[0] < 30 && t.share > 0.08);
  if (chroma(color) < 9) return dark ? lab(lead.mean)[0] < 45 ? { family: 'brass', why: 'the one warm thing beside dark tile without a color' } : { family: 'black', why: 'it picks up the dark tone of the wall' } : { family: 'nickel', why: 'soft and gray beside pale tile without a color' };
  if (b > 0 && a > -4) return l < 55 ? { family: 'bronze', why: 'dark and warm like the tile' } : { family: 'black', why: 'a thin dark line beside warm, light tile' };
  return l < 62 ? { family: 'brass', why: 'warm against deep green or blue' } : { family: 'nickel', why: 'cool and soft beside a pale, cool wall' };
}

export type Place = 'pan' | 'floor' | 'small' | 'walls';
export type Carried = { way: Carry; job: Job; places: { place: Exclude<Place, 'small'> | 'niche' | 'curb'; surfaces: string[]; /** Null: the tile of the wall itself runs on. */ tile: Material | null; grout: Material | null; /** How far the color is from the one looked for (CIE 1976). */ off: number; pick: string | null }[]; notes: string[] };
const CALM: TileKind[] = ['concrete', 'limestone', 'stone', 'plain', 'slate', 'travertine', 'marble', 'speckled'], VEINED: TileKind[] = ['marble', 'travertine'], MATTE = (x: Cand) => x.m.finish !== 'gloss';

/** The color looked for under foot in the shower, and on the floor outside it. */
function aims(way: Carry, lead: Lead): { pan: string; floor: string } {
  const pale = colorsOf(lead.tones.filter(t => t.share > 0.06).at(-1)!.material).sort((a, b) => lab(b)[0] - lab(a)[0])[0];
  return way === 'deep' ? { pan: lead.foot, floor: toned(lead.foot, 0.25, 38, 58) } : way === 'calm' ? { pan: toned(lead.mean, 0.4, 58, 70, 7), floor: toned(lead.mean, 0.25, 62, 72, 5) } : { pan: toned(pale, 0.8, 80, 90, 7), floor: toned(pale, 0.6, 76, 86, 6) };
}

/** Lays the rest of the room to go with the wall. The wall itself stays as it is, and so does whatever has an inlay, mosaic or border. */
export function carry(start: Job, c: Catalog, way: Carry, lead: Lead = leadOf(start), leave: Place[] = []): Carried {
  const { places } = placesOf(start), mine = new Set(lead.surfaces), rest = (list?: Surface[]) => (list ?? []).filter(s => !mine.has(s.id)), base = plainField(start, lead.surfaces[0])!, tile = start.materials.find(m => m.id === base.material)!, aim = aims(way, lead), all = candidates(c), notes: string[] = [], out: Carried['places'] = [];
  // A wall that was laid anew since it was composed is taken as it lies: its old picture must not come back over it.
  const picture = !!recipeFor(start, lead.surfaces) && !driftedFrom(start)?.surfaces.some(id => mine.has(id));
  const leadKind = all.find(x => x.p.id === tile.product)?.kind ?? 'plain';
  const upright = [...rest(places.wet), ...rest(places.walls)], small = upright.filter(s => SMALL.test(s.id)), walls = upright.filter(s => !SMALL.test(s.id));
  let job = start; const laid: string[] = [];
  const grouted = (m: Material, joint: number): string => {
    const line = groutLineFor(job, c, joint, start.materials.find(g => g.id === base.grout)?.product ?? undefined), able = line?.items.filter(i => i.color && lab(i.color)[0] < 80) ?? [], [, a, b] = lab(m.color), tint = (i: { color: string | null }) => { const [, p, q] = lab(i.color!); return Math.hypot(a - p, b - q); };
    // As warm or cool as the tile first, then as light: a joint of another tint looks pink or dirty beside it.
    const near = able.filter(i => tint(i) < Math.max(6, Math.min(...able.map(tint)) + 2)), hit = line && near.length ? groutFor(m.color, 'blend', near) : null;
    if (!hit) return base.grout; const made = useProduct(job, c, line!, hit); job = made.job; return made.id;
  };
  const look = (on: Surface[], want: string, fits: (x: Cand) => boolean, floor: boolean): { x: Cand; off: number } | null => {
    let best: { x: Cand; off: number } | null = null, least = Infinity; const strong = chroma(want);
    for (const x of all) {
      if (!CALM.includes(x.kind) || !fits(x) || !MATTE(x) || !suits(start, on, x)) continue;
      const off = colorGap(want, x.m.color), spread = photographed(colorKey(x.p, x.i))?.spread ?? 0;
      // Restless tile competes with the wall, and a hue the wall does not have shows at once.
      const [, a, b] = lab(want), [, p, q] = lab(x.m.color),
        rest = Math.max(0, spread - 6) * 0.5 + (strong < 12 && chroma(x.m.color) > 18 ? 20 : 0) + (x.kind === 'plain' ? floor ? 2 : 0 : x.kind === 'concrete' ? 0 : 5) + (x.m.dcof === null ? 4 : 0) /* a number one can show beats none */ + (VEINED.includes(x.kind) && !VEINED.includes(leadKind) ? 9 : 0),
        // Where the floor takes the color of a strongly colored wall, the color comes before all that.
        score = off + 0.8 * Math.hypot(a - p, b - q) + (strong > 12 ? 0.8 * Math.max(0, strong - chroma(x.m.color)) /* gray is no answer to teal */ : 0) + rest * (strong > 12 ? 0.35 : 1) - (floor ? 0 : x.m.shape === tile.shape && tile.shape !== 'rectangle' ? 7 : x.m.shape === 'hexagon' || x.m.shape === 'round' ? 5 : 0) /* bricks over small squares look like nobody chose the floor */;
      if (score < least) { least = score; best = { x, off }; }
    }
    return best;
  };
  const lay = (place: 'pan' | 'floor', on: Surface[], want: string, fits: (x: Cand) => boolean) => {
    if (!on.length || leave.includes(place)) return;
    const found = look(on, want, fits, place === 'floor') ; if (!found) { notes.push(`Nothing in the catalog may lie on ${on.map(s => s.name).join(', ')}, so it stays as it is.`); return; }
    if (found.off > COLOR_FAR) notes.push(`The nearest tile that may lie on ${on.map(s => s.name).join(', ')} is still far from the color looked for.`);
    const made = useProduct(job, c, found.x.p, found.x.i); job = made.job; const m = job.materials.find(m => m.id === made.id)!, joint = m.sheet?.joint ?? inches(1 / 8), grout = grouted(m, joint);
    for (const s of on) { const r = cover(job, s, m, { grout, joint }); job = r.job; laid.push(r.id); }
    out.push({ place, surfaces: on.map(s => s.id), tile: m, grout: job.materials.find(g => g.id === grout)!, off: found.off, pick: found.x.m.id });
  };
  /** The tile of the wall, laid as on the wall. On a strip no wider than a brick is long (curb, sides of a niche) bricks lie in one row, as setters do it: offset or in herringbone they would be scraps. */
  const own = (on: Surface[], m: Material) => {
    const strip = (s: Surface) => { const b = bounds([s.outline]), w = b.x1 - b.x0, h = b.y1 - b.y0; return { narrow: Math.min(w, h), up: h < w }; }, long = Math.max(...m.size), short = Math.min(...m.size), single = (s: Surface) => m.shape === 'rectangle' && long > short * 1.2 && !m.sheet && !/niche-back/.test(s.id) && strip(s).narrow < long;
    // Faces of one curb lie alike: across all of them as soon as one is wider than the brick, or it would need a sliver beside it.
    const across = on.some(s => single(s) && strip(s).narrow > short + 1);
    for (const s of on) {
      const upright = strip(s).up === across, r = cover(job, s, m, { grout: base.grout, joint: base.joint, ...single(s) ? { pattern: 'grid' as const, turned: (m.size[0] > m.size[1]) === upright ? 90 : 0 } : { turned: base.rotationDeg, pattern: base.pattern.type, ...'offset' in base.pattern ? { offset: base.pattern.offset } : {} } });
      job = r.job; laid.push(r.id);
    }
  };
  // What is set into the wall belongs to it: the picture runs on over it. What stands at its foot is its last row, in one color: a stray tile there looks like a mistake.
  // A niche that is in somebody's composition already was thought about: it stays, also where the wall was moved a little since.
  const drawn = (start.composed ?? []).flatMap(covers), set = small.filter(s => /niche|shelf/i.test(s.id)), inWall = set.filter(s => !drawn.includes(s.id) || !plainField(start, s.id)), atFoot = small.filter(s => !set.includes(s)), told = lead.tones.length > 1;
  if (!leave.includes('small')) {
    if (inWall.length) { own(inWall, tile); out.push({ place: 'niche', surfaces: inWall.map(s => s.id), tile: told && picture ? null : tile, grout: null, off: 0, pick: null }); }
    // Tile that its maker keeps off floors does not go on a curb one steps on: there the shower floor runs up over it (below).
    if (atFoot.length && lead.footTile.floors !== 'no') { own(atFoot, lead.footTile); out.push({ place: 'curb', surfaces: atFoot.map(s => s.id), tile: lead.footTile, grout: null, off: 0, pick: null }); }
  }
  if (walls.length && !leave.includes('walls')) {
    // The other walls step back: one plain tone, light, of the same tile.
    const quiet = lead.tones.filter(t => t.share > 0.06 && t.material.size.every((n, i) => Math.abs(n - tile.size[i]) < 1) && t.material.shape === tile.shape).at(-1)?.material ?? tile;
    // Beside patterned tile stands the plain one of its series and size, in the paler of its colors, where the maker has it.
    const from = c.products.find(p => p.id === quiet.product), pale = colorsOf(quiet).sort((a, b) => lab(b)[0] - lab(a)[0])[0], plain = hasFace(quiet) && from ? all.filter(x => x.series === `${from.maker}/${tileSeries(from)}` && !hasFace(x.m) && sameFace(x.m, quiet) && suits(start, walls, x)).sort((a, b) => colorGap(a.m.color, pale) - colorGap(b.m.color, pale))[0] : undefined;
    const m = plain ? (() => { const made = useProduct(job, c, plain.p, plain.i); job = made.job; return job.materials.find(m => m.id === made.id)!; })() : quiet;
    own(walls, m); out.push({ place: 'walls', surfaces: walls.map(s => s.id), tile: m, grout: null, off: 0, pick: null });
  }
  lay('pan', rest(places.pan), aim.pan, x => CHIPS(x) && (PLAIN_CHIPS(x) || x.m.shape === 'round')); lay('floor', rest([...places.floor ?? [], ...places.hearth ?? []]), aim.floor, WIDE_FLOOR);
  if (atFoot.length && lead.footTile.floors === 'no' && !leave.includes('small')) {
    const under = (places.pan ?? []).map(s => plainField(job, s.id)).find(l => !!l), m = under && job.materials.find(m => m.id === under.material);
    if (!under || !m || m.floors === 'no') notes.push(`${lead.footTile.name} is for walls only, so ${atFoot.map(s => s.name).join(', ')} stays as it is until the shower floor has tile.`);
    else { for (const s of atFoot) { const r = cover(job, s, m, { grout: under.grout, joint: under.joint }); job = r.job; laid.push(r.id); } out.push({ place: 'curb', surfaces: atFoot.map(s => s.id), tile: m, grout: null, off: 0, pick: null }); notes.push(`${lead.footTile.name} is for walls only, so the tile of the shower floor goes over the curb.`); }
  }
  if (laid.length) { const keep = laid.filter(id => job.layers.some(l => l.id === id)); job = joining(job, keep); }
  const had = picture ? recipeFor(job, lead.surfaces) : null;
  if (had && inWall.length && !leave.includes('small')) job = recompose(job, { surfaces: had.surfaces, along: [...new Set([...(had.along ?? []).filter(id => !atFoot.some(s => s.id === id)), ...inWall.map(s => s.id)])] }).job;
  job = sealantToMatch(job, c, laid).job;
  if (!out.length) notes.push('Nothing else in this job is to be tiled: walls count once tile is laid on them, or add them with add_space.');
  return { way, job, places: out, notes };
}

export const PLACE_WORDS: Record<Carried['places'][number]['place'], string> = { pan: 'Shower floor', floor: 'Floor', niche: 'Niche', curb: 'Curb and bench', walls: 'Other walls' };
export const carriedWords = (x: Carried): string[] => [`${CARRIES[x.way][0]} (${x.way}). ${CARRIES[x.way][1]}`, ...x.places.map(p => `  ${PLACE_WORDS[p.place]} (${p.surfaces.join(', ')}): ${p.tile ? `${p.tile.maker ? `${p.tile.maker} ` : ''}${shortName(p.tile)}${p.tile.sku ? `, item ${p.tile.sku}` : ''}, ${p.tile.color}` : 'the tile of the wall, and its picture, run on'}${p.grout ? `; grout ${shortName(p.grout)}` : ''}`), ...x.notes.map(n => `  ${n}`)];
