// Whole designs to choose from, for a space that is measured: tile for the walls, the shower floor and the room floor that go together, from real products, each
// laid, set out and grouted. For a contractor who wants something to show before the client has an idea, and as a start for a program that designs.
//
// What goes with what is our own judgment, written down here as schemes: which kind of tile in which size goes where, how it is laid, and how the color of one place
// follows from another. The tile itself is looked for in the catalog, so a new product or a price list of the user takes part by itself. Only tile whose source
// says it suits the place is offered. The same question always gives the same answer; `turn` asks for the next ones.
import type { Item, Product } from './catalog.ts';
import { narrowPieces } from './checks.ts';
import { addChoice, changeChoice } from './choices.ts';
import { isWall } from './courses.ts';
import { tryLayout } from './findings.ts';
import { bounds } from './geometry.ts';
import { groutLineFor, sealantToMatch } from './grouts.ts';
import type { FieldLayer, Job, Material, Surface } from './job.ts';
import { largestCuts } from './largest.ts';
import { cover, type Cover } from './lay.ts';
import { shift, tileLookOf, type TileKind } from './looks.ts';
import { asMaterial, materialType, tileSeries, useProduct, type Catalog } from './products.ts';
import { comesAlong, isStandIn } from './sheeted.ts';
import { inches } from './units.ts';
import { patternWords, plural } from './words.ts';
import { colorGap, familyOf, groutFor, lab, meeting, shortName, type GroutLook } from './wear.ts';

export const PLACES = { wet: 'Shower and tub walls', walls: 'Other walls', pan: 'Shower floor', floor: 'Floor' } as const;
export type Place = keyof typeof PLACES;
export const FEELS = { calm: 'Calm', classic: 'Classic', natural: 'Natural', modern: 'Modern' } as const;
export type Feel = keyof typeof FEELS;
/** Colors to ask for, and where each lies. Our own. */
export const TONES = { white: ['White', '#f2f0eb'], cream: ['Cream and sand', '#dfd0b5'], gray: ['Gray', '#b3b2ae'], dark: ['Dark', '#46474a'], brown: ['Brown', '#8a6a4f'], blue: ['Blue', '#5f86a3'], green: ['Green', '#7f9a80'], clay: ['Clay and rose', '#bd7a5f'] } as const;
export type Tone = keyof typeof TONES;
export type Wish = { tone?: Tone; feel?: Feel; /** Left as they are. */ keep?: Place[]; /** 0 for the first ones, 1 for the next, and so on. */ turn?: number };

type Cand = { p: Product; i: Item; m: Material; kind: TileKind; long: number; wide: number; series: string; /** The name of its color. */ called: string; small: boolean };
const NOT_FIELD = /\b(deco|trim|cove|bullnose|paver|outdoors?|abrasive|dimensional|wall accents?|3d)\b/i;
const known = new WeakMap<Catalog, Cand[]>();
/** Tile that can be laid and whose color its name tells. One with a pattern of its maker's own is left out, because it is not drawn. */
function candidates(c: Catalog): Cand[] {
  const had = known.get(c); if (had) return had;
  const all = c.products.flatMap(p => p.kind !== 'tile' && p.kind !== 'mosaic' || NOT_FIELD.test(p.name) ? [] : p.items.flatMap((i): Cand[] => {
    const look = materialType(p, i) ? tileLookOf(p, i) : null; if (!look || !look.told || look.standIn || /\/|\b(blend|mix|multi)/i.test(i.name.split(',')[0])) return []; // a blend of colors is drawn in one of them
    const m = asMaterial(c, p, i, `${p.id}/${i.sku ?? i.name}`), [a, b] = m.size;
    return [{ p, i, m, kind: look.kind, long: Math.max(a, b) / 25.4, wide: Math.min(a, b) / 25.4, series: `${p.maker}/${tileSeries(p)}`, called: i.name.split(',')[0].replace(/^matte /i, ''), small: p.kind === 'mosaic' }];
  }));
  known.set(c, all); return all;
}

// ---- Sizes, in inches, a little wide because makers measure differently ----
type Fits = (x: Cand) => boolean;
const about = (wide: number, long: number): Fits => x => x.m.shape === 'rectangle' && !x.small && Math.abs(x.wide - wide) < wide * 0.06 + 0.1 && Math.abs(x.long - long) < long * 0.04 + 0.1;
const any = (...of: Fits[]): Fits => x => of.some(f => f(x));
const LARGE = any(about(12, 24), about(24, 48)), WIDE_FLOOR = any(about(12, 24), about(24, 24)), SQUARES = any(about(24, 24), about(12, 12)), CEMENT = about(24, 48);
const BRICK = any(about(3, 6), about(4, 8), about(3, 12), about(4, 12)), SLIM = any(about(2, 8), about(2, 10), about(3, 12), about(4, 12), about(4, 16)), HANDY: Fits = x => x.m.shape === 'rectangle' && !x.small && x.wide > 1.9 && x.wide < 6.2 && x.long < 12.5;
const PLANK: Fits = x => x.m.shape === 'rectangle' && !x.small && x.wide > 5.5 && x.wide < 10 && x.long / x.wide > 3.4;
const CHIPS: Fits = x => x.small && Math.max(x.wide, x.long) < 3.2, SHAPED: Fits = x => CHIPS(x) && (x.m.shape === 'hexagon' || x.m.shape === 'round' || !!x.m.laidAs), PLAIN_CHIPS: Fits = x => CHIPS(x) && !x.m.laidAs && (x.m.shape === 'hexagon' || x.m.shape === 'rectangle' && x.wide > 1.4 && x.long / x.wide < 1.2);
const HEX: Fits = x => !x.small && x.m.shape === 'hexagon' && x.wide > 6;

// ---- Colors that follow from another ----
const strength = (hex: string) => { const [, a, b] = lab(hex); return Math.hypot(a, b); };
/** Degrees between two colors on the color wheel. */
const turnApart = (p: string, q: string) => { const at = (hex: string) => { const [, a, b] = lab(hex); return Math.atan2(b, a) * 180 / Math.PI; }, d = Math.abs(at(p) - at(q)) % 360; return Math.min(d, 360 - d); };
const warm = (hex: string) => lab(hex)[2] > 5;
const under = (of: string) => { const [l] = lab(of); return shift(of, l > 70 ? -14 : l < 40 ? 16 : -8); }, same = (of: string) => of, deep = (of: string) => warm(of) ? '#4f4640' : '#424448', pale = (of: string) => warm(of) ? '#e6dccb' : '#e3e3e0', mid = (of: string) => warm(of) ? '#b9a88f' : '#a3a3a0';
const OAK = ['#b5925f', '#c4a57c', '#8f6c4a'];

type Spec = {
  kinds: TileKind[]; fits: Fits; /** Rather these, when others fit too. */ rather?: Fits; shiny?: boolean;
  /** Its color: some to start from, or one that follows from the tile it goes with. */ aim: string[] | ((of: string) => string);
  /** Rather the same color of the same series. */ same?: boolean; lay?: Pick<Cover, 'pattern' | 'offset' | 'turned'>; grout: GroutLook;
};
const STONES: TileKind[] = ['marble', 'limestone', 'travertine', 'stone'], CALM_STONES: TileKind[] = ['limestone', 'travertine', 'stone', 'concrete'], GLAZES: TileKind[] = ['plain', 'handmade'];
const WHITES = ['#f2f0eb', '#e6e0d3', '#b9c4bd', '#8fa5b0'], THIRD = { pattern: 'running-bond', offset: 1 / 3 } as const, HALF = { pattern: 'running-bond', offset: 0.5 } as const, GRID = { pattern: 'grid' } as const;
const panOf = (aim: Spec['aim'], more: Partial<Spec> = {}): Spec => ({ kinds: [...STONES, 'concrete', 'speckled', 'plain', 'slate'], fits: PLAIN_CHIPS, aim, same: true, lay: GRID /* chips lie as on their sheet */, grout: 'soft', ...more });

type Scheme = {
  id: string; name: string; feels: Feel[]; /** What speaks for it, as one would say it to a client. */ why: string; /** The same where only walls are tiled. */ alone?: [name: string, why: string];
  /** Only where the job has one of these to be tiled. */ needs: 'any wall' | 'floor'; wall?: Spec; pan?: Spec; /** pan: the tile of the shower floor runs on over the room. */ floor?: Spec | 'pan';
  /** The widest wall is another: the same tile in this pattern, or another color of the same series and size. */ main?: { lay: NonNullable<Spec['lay']> } | 'pair'; /** The floor is laid in two colors of one series. */ checker?: boolean;
};
const SCHEMES: Scheme[] = [
  { id: 'one-stone', name: 'One stone throughout', feels: ['calm', 'natural'], why: 'Large tile on the walls and the same look in small pieces under foot, with grout that blends in: the space reads as one and looks larger.', alone: ['Large and quiet', 'Large tile with grout that blends in: few joints, and nothing that competes with counter and cabinets.'], needs: 'any wall',
    wall: { kinds: STONES, fits: LARGE, rather: about(12, 24), aim: ['#efede8', '#e2d7c2', '#c9c6c0', '#d9cbb0'], lay: THIRD, grout: 'blend' }, pan: panOf(same), floor: { kinds: [...STONES, 'concrete'], fits: WIDE_FLOOR, rather: about(24, 24), aim: same, same: true, lay: GRID, grout: 'blend' } },
  { id: 'glazed-brick', name: 'Glazed brick over a patterned floor', feels: ['classic'], why: 'Brick-shaped glazed tile that reflects light, over a small patterned floor: a pair that has been laid for a hundred years.', alone: ['Glazed brick', 'Brick-shaped glazed tile that reflects light. It has been laid for a hundred years.'], needs: 'any wall',
    wall: { kinds: GLAZES, fits: BRICK, rather: about(3, 6), shiny: true, aim: WHITES, lay: HALF, grout: 'soft' }, pan: panOf(['#f0efea', '#a9aaa7', '#3c3d40'], { fits: SHAPED, rather: x => x.wide > 1.4, same: false, kinds: ['plain', 'marble', 'speckled', 'stone'] }), floor: 'pan' },
  { id: 'upright', name: 'Slim tile, set upright', feels: ['modern'], why: 'Narrow tile stacked on end draws the eye up and makes a low room feel taller. The plain floor lets it lead.', alone: ['Slim tile, set upright', 'Narrow tile stacked on end draws the eye up and makes a low wall look taller.'], needs: 'any wall',
    wall: { kinds: GLAZES, fits: SLIM, shiny: true, aim: ['#8fa396', '#f0ede6', '#6f8a99', '#c98f78'], lay: { ...GRID, turned: 90 }, grout: 'blend' }, pan: panOf(mid), floor: { kinds: ['concrete', 'terrazzo', 'stone'], fits: WIDE_FLOOR, rather: about(24, 24), aim: mid, lay: GRID, grout: 'blend' } },
  { id: 'hand-made', name: 'Hand-made glaze and warm stone', feels: ['natural', 'classic'], why: 'Glaze that pools and varies from piece to piece, beside a quiet stone floor. It looks made, not printed.', alone: ['Hand-made glaze', 'Glaze that pools and varies from piece to piece. It looks made, not printed.'], needs: 'any wall',
    wall: { kinds: ['handmade'], fits: HANDY, shiny: true, aim: ['#e9e0cd', '#93a28e', '#c0906f', '#7d97a5'], lay: HALF, grout: 'soft' }, pan: panOf(() => '#cdbd9f'), floor: { kinds: CALM_STONES, fits: WIDE_FLOOR, aim: () => '#d2c3a6', lay: THIRD, grout: 'blend' } },
  { id: 'one-wall', name: 'One wall that stands out', feels: ['modern'], why: 'The widest wall in another color of the same series and size. The rows meet all round, and only one wall asks to be looked at.', needs: 'any wall',
    wall: { kinds: [...STONES, 'concrete', 'cloth'], fits: LARGE, rather: about(12, 24), aim: ['#dedbd4', '#e6dfd0', '#cfcfcb'], lay: THIRD, grout: 'blend' }, main: 'pair', pan: panOf(deep), floor: { kinds: [...STONES, 'concrete'], fits: WIDE_FLOOR, aim: same, same: true, lay: THIRD, grout: 'blend' } },
  { id: 'herringbone', name: 'Herringbone on the main wall', feels: ['classic', 'modern'], why: 'One tile, one price: laid straight on the side walls and in herringbone where the eye goes first.', needs: 'any wall',
    wall: { kinds: GLAZES, fits: any(about(3, 6), about(3, 12), about(4, 12), about(4, 8)), rather: about(3, 12), shiny: true, aim: ['#efece4', '#a7b3a6', '#90a4b1'], lay: HALF, grout: 'soft' }, main: { lay: { pattern: 'herringbone', turned: 45 } }, pan: panOf(under), floor: { kinds: [...STONES, 'concrete'], fits: WIDE_FLOOR, aim: under, lay: THIRD, grout: 'blend' } },
  { id: 'wood-underfoot', name: 'Wood underfoot', feels: ['natural', 'calm'], why: 'Porcelain planks give the warmth of a wood floor and stand up to water. Pale stone on the walls keeps it light.', needs: 'floor',
    wall: { kinds: CALM_STONES, fits: LARGE, rather: about(12, 24), aim: ['#e8e0d1', '#dcdad4', '#d8ccb6'], lay: THIRD, grout: 'blend' }, pan: panOf(under), floor: { kinds: ['wood'], fits: PLANK, aim: OAK, lay: THIRD, grout: 'blend' } },
  { id: 'checkered', name: 'A checkered floor', feels: ['classic'], why: 'Two colors of one series, tile about tile. The floor is the picture, so the walls stay plain.', needs: 'floor',
    wall: { kinds: GLAZES, fits: BRICK, rather: about(3, 6), shiny: true, aim: ['#f3f1ec', '#e9e2d3'], lay: HALF, grout: 'blend' }, pan: panOf(pale), floor: { kinds: STONES, fits: SQUARES, aim: ['#eeece7', '#e4d9c4'], lay: GRID, grout: 'blend' }, checker: true },
  { id: 'terrazzo', name: 'Terrazzo and quiet walls', feels: ['modern'], why: 'Chips of several colors in the floor pick up whatever else is in the room, so everything above it can stay plain.', needs: 'floor',
    wall: { kinds: ['plain', 'concrete', 'cloth'], fits: any(LARGE, SLIM), rather: about(12, 24), aim: ['#ecebe6', '#dcd6ca', '#b7c0b8'], lay: GRID, grout: 'blend' }, pan: panOf(under), floor: { kinds: ['terrazzo'], fits: any(WIDE_FLOOR, CEMENT), rather: about(24, 24), aim: ['#dcd9d2', '#c9c2b6', '#8d8e8d'], lay: GRID, grout: 'blend' } },
  { id: 'cast', name: 'Cast in one', feels: ['modern', 'calm'], why: 'Concrete look in the largest pieces, joint above joint, on walls and floor alike. Nothing asks to be looked at, so the fixtures do.', alone: ['Cast in one', 'Concrete look in the largest pieces, joint above joint. Nothing asks to be looked at, so everything else does.'], needs: 'any wall',
    wall: { kinds: ['concrete'], fits: LARGE, rather: CEMENT, aim: ['#bdbbb5', '#a09f9b', '#d6d2c8'], lay: GRID, grout: 'blend' }, pan: panOf(same), floor: { kinds: ['concrete'], fits: any(WIDE_FLOOR, CEMENT), rather: about(24, 24), aim: same, same: true, lay: GRID, grout: 'blend' } },
  { id: 'hexagon', name: 'Large hexagons', feels: ['modern', 'natural'], why: 'Six-sided tile gives a plain color a pattern of its own and has no rows that could run crooked.', needs: 'floor',
    wall: { kinds: ['plain', 'concrete', 'stone'], fits: any(LARGE, BRICK), rather: LARGE, aim: ['#ebe8e1', '#dcd5c8'], lay: THIRD, grout: 'blend' }, pan: panOf(under), floor: { kinds: ['concrete', 'stone', 'marble', 'plain', 'terrazzo'], fits: HEX, aim: ['#a6a49e', '#cfc6b6', '#5b5d60'], grout: 'soft' } },
  { id: 'parquet', name: 'Planks in herringbone', feels: ['classic', 'natural'], why: 'The parquet of an old house, in porcelain that may get wet.', needs: 'floor',
    wall: { kinds: [...GLAZES, 'limestone'], fits: any(BRICK, LARGE), rather: BRICK, aim: ['#f1eee6', '#e2d9c6'], lay: HALF, grout: 'blend' }, pan: panOf(under), floor: { kinds: ['wood'], fits: PLANK, aim: OAK, lay: { pattern: 'herringbone', turned: 45 }, grout: 'blend' } },
  { id: 'laid-stone', name: 'Stone laid by thirds', feels: ['natural', 'calm'], why: 'Long tile with each row moved by a third, as stone floors are laid. It forgives a room that is not square.', needs: 'floor',
    wall: { kinds: CALM_STONES, fits: LARGE, rather: about(12, 24), aim: ['#e9e4d8', '#dfddd8'], lay: THIRD, grout: 'blend' }, pan: panOf(same), floor: { kinds: [...CALM_STONES, 'slate'], fits: about(12, 24), aim: ['#c9b99a', '#a8a59e', '#77726b'], lay: THIRD, grout: 'soft' } },
];

export type Chosen = { place: Place | 'main'; /** The layer to show it by. */ layer: string; tile: Material; /** The other color of a checkered floor. */ second: Material | null; grout: Material; surfaces: string[] };
export type Idea = { id: string; name: string; why: string; /** The whole job with it laid. */ job: Job; chosen: Chosen[]; /** Narrow cuts that are left in the tile, and in mosaic, where a cut chip at the edge is usual. */ narrow: number; chips: number; /** Real stone and the like: what to know before choosing. */ notes: string[] };

// ---- The places of a job ----
const dry = (s: Surface) => !s.wet;
/** Which surfaces are tiled, by place. Those with an inlay, mosaic or border stay as they are, and so do bare walls of a room whose floor is tiled: they are painted. */
export function placesOf(job: Job): { places: Partial<Record<Place, Surface[]>>; /** Names of surfaces with a drawing of their own. */ drawn: string[] } {
  const laid = new Set(job.layers.map(l => l.surface)), drawn = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id && l.type !== 'field')), rest = job.surfaces.filter(s => s.type !== 'countertop' && !drawn.includes(s)), room = job.surfaces.some(s => s.type === 'floor' && dry(s)) || drawn.length > 0, tiled = rest.some(s => s.type === 'wall' && dry(s) && laid.has(s.id)), places: Partial<Record<Place, Surface[]>> = {};
  for (const s of rest) {
    if (s.type === 'wall' && dry(s) && !laid.has(s.id) && (room || tiled || rest.some(x => x.wet))) continue;
    const at: Place = s.type === 'floor' ? s.wet ? 'pan' : 'floor' : s.type === 'wall' && dry(s) || !rest.some(x => x.wet) ? 'walls' : 'wet';
    (places[at] ??= []).push(s);
  }
  return { places, drawn: drawn.map(s => s.name) };
}

const mix32 = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; return ((Math.imul(h, 2246822519) ^ h >>> 13) >>> 0) / 2 ** 32; };
/** Farther than this (CIE 1976) from the color that was asked for, it is another color. Our own limit. */
const FAR = 24;
/** Tile laid under the feet of someone who is wet has to say so; the least DCOF is the user's own limit. */
function suits(job: Job, on: Surface[], x: Cand): boolean {
  const pan = on.some(s => s.type === 'floor' && s.wet), floor = on.some(s => s.type === 'floor');
  return (!on.some(s => s.wet) || x.m.wetAreas === 'yes') && (!floor || x.m.floors === 'yes' && x.m.finish !== 'gloss' && (!x.m.bumps || x.m.bumps === 'grain')) && (!pan || x.m.showerFloor === 'yes' && (x.m.dcof === null || x.m.dcof >= job.rules.minDcof)) && (!on.some(s => s.outdoors) || x.m.exterior === 'yes') && (floor && on.some(s => s.outdoors) || x.m.surface !== 'grip');
}

/** The designs of this turn, at most `count`. Each is worked out when it is asked for, because laying a whole bathroom takes a moment. */
export function* suggest(job: Job, c: Catalog, wish: Wish = {}, count = 4): Generator<Idea> {
  const turn = wish.turn ?? 0, keep = new Set(wish.keep ?? []), all = placesOf(job).places, on = (p: Place) => keep.has(p) ? [] : all[p] ?? [], wet = on('wet'), walls = on('walls'), pan = on('pan'), floor = on('floor'), upright = [...wet, ...walls], tone = wish.tone && TONES[wish.tone][1];
  if (!upright.length && !pan.length && !floor.length) return;
  const able = SCHEMES.filter(s => s.needs === 'floor' ? floor.length : upright.length || pan.length && !floor.length), tries = able.length * 2;
  // Those that suit the feeling first, then the others; the next turn goes on where this one ended, and round again with other tile.
  const order = [...able.filter(s => wish.feel && s.feels.includes(wish.feel)), ...able.filter(s => !wish.feel || !s.feels.includes(wish.feel))], given = (n: number) => ({ n, series: new Set<string>(), schemes: new Set<string>() });
  const keptColor = (p: Place) => { const s = all[p]?.find(s => job.layers.some(l => l.surface === s.id && l.type === 'field' && !l.region)); const l = s && job.layers.find(l => l.surface === s.id && l.type === 'field'); return keep.has(p) && l && l.type === 'field' ? job.materials.find(m => m.id === l.material)!.color : null; };
  // A scheme for which nothing is found is passed over, so the turns before are gone through again (only choosing, not laying out) to know where this one starts.
  // Counting `count` on for every turn would show a design twice.
  let next = 0;
  for (let round = 0; round <= turn; round++) {
    const now = round === turn, got = given(0), from = next;
    for (let at = from; at < from + tries && got.n < count; at++) {
      const scheme = order[at % order.length], lap = Math.floor(at / order.length);
      if (got.schemes.has(scheme.id)) continue;
      const idea = build(job, c, scheme, { key: `${scheme.id}/${lap}`, round: lap, tone, used: got.series, wet, walls, pan, floor, upright, kept: { wall: keptColor('wet') ?? keptColor('walls'), floor: keptColor('floor') ?? keptColor('pan') } }, !now);
      if (!idea) continue;
      got.schemes.add(scheme.id); got.n++; next = at + 1;
      if (now) yield { ...idea, id: `${scheme.id}-${lap + 1}`, ...((only) => ({ name: only ? only[0] : scheme.name, why: only ? only[1] : scheme.why }))(!pan.length && !floor.length ? scheme.alone : undefined) };
    }
    if (!got.n) return;
  }
}

type Told = { key: string; round: number; tone?: string; used: Set<string>; wet: Surface[]; walls: Surface[]; pan: Surface[]; floor: Surface[]; upright: Surface[]; kept: { wall: string | null; floor: string | null } };
/** `only`: just whether there is one, without the slow look for the best cuts. */
function build(start: Job, c: Catalog, scheme: Scheme, t: Told, only = false): Omit<Idea, 'id' | 'name' | 'why'> | null {
  const all = candidates(c);
  /** The tile of a place. `lead`: the first one chosen, whose color the user asked for; null when nothing near enough is sold for this place. `also`: what else it needs, asked last because it may be slow. */
  const find = (spec: Spec, on: Surface[], of: Cand | null, color: string | null, lead: boolean, far = FAR, also: Fits = () => true): Cand | null => {
    const aim = lead && t.tone ? t.tone : Array.isArray(spec.aim) ? spec.aim[t.round % spec.aim.length] : spec.aim(color ?? '#e6e2d8');
    let best: Cand | null = null, least = Infinity;
    for (const x of all) {
      if (!spec.kinds.includes(x.kind) || !spec.fits(x) || spec.shiny && x.m.finish !== 'gloss' && x.m.finish !== 'satin' || !suits(start, on, x)) continue;
      const twin = !!of && x.series === of.series && x.called === of.called, gap = twin && spec.same ? 0 : colorGap(x.m.color, aim), dull = twin && spec.same ? 0 : Math.max(0, strength(aim) - strength(x.m.color));
      if (gap + dull * 0.8 /* a gray is no answer to blue */ > far || lead && t.tone && strength(aim) > 14 && turnApart(aim, x.m.color) > 45) continue;
      const score = gap + dull * 0.8 + (spec.rather && !spec.rather(x) ? 7 : 0) + (lead && t.used.has(x.series) ? 30 : 0) + (x.p.body === 'stone' ? 4 : 0) + (x.m.bumps && x.m.bumps !== 'grain' ? 6 : 0) + (twin && spec.same ? -12 : 0) + mix32(`${t.key}/${x.m.id}`) * 8;
      if (score < least && also(x)) { least = score; best = x; }
    }
    return best;
  };
  /** Another color of the same tile in the same size, that can be told from it across a room. */
  const pairOf = (x: Cand, on: Surface[]): Cand | null => all.filter(y => y.p === x.p && y !== x && y.long === x.long && y.wide === x.wide && suits(start, on, y) && Math.abs(lab(y.m.color)[0] - lab(x.m.color)[0]) > 20)
    .sort((a, b) => colorGap(b.m.color, x.m.color) - colorGap(a.m.color, x.m.color) + (mix32(`${t.key}/${b.m.id}`) - mix32(`${t.key}/${a.m.id}`)) * 12)[0] ?? null;
  let job = start;
  const chosen: Chosen[] = [], notes = new Set<string>(), laidOn: string[] = [], take = (x: Cand): Material => { const made = useProduct(job, c, x.p, x.i); job = made.job; if (x.p.body === 'stone') notes.add('Real stone: it varies, wants sealing, and its maker has to say yes to a wet place.'); return job.materials.find(m => m.id === made.id)!; };
  const lay = (place: Chosen['place'], spec: Spec, on: Surface[], x: Cand, second: Cand | null = null) => {
    if (!on.length) return;
    const tile = take(x), other = second && take(second), sheet = tile.sheet, joint = sheet ? sheet.joint : inches(1 / 8), line = groutLineFor(job, c, joint, job.materials.find(m => m.type === 'grout' && m.product && job.layers.some(l => l.grout === m.id))?.product);
    // White grout under foot does not stay white.
    const down = on.some(s => s.type === 'floor'), able = line?.items.filter(i => i.color && (!down || lab(i.color)[0] < 80)) ?? [], tint = (i: Item, of: number[]) => { const [, a, b] = lab(i.color!); return Math.hypot(a - of[1], b - of[2]); };
    // As warm or cool as the tile, or else a plain gray: yellow joints make a white tile look dirty.
    const near = able.filter(i => tint(i, lab(tile.color)) < 9), colors = near.length ? near : able.filter(i => tint(i, [0, 0, 0]) < 8), hit = line && groutFor(tile.color, spec.grout, colors.length ? colors : able.length ? able : line.items);
    const grout = hit ? (() => { const made = useProduct(job, c, line, hit); job = made.job; return job.materials.find(m => m.id === made.id)!; })() : job.materials.filter(m => m.type === 'grout').toSorted((a, b) => colorGap(a.color, tile.color) - colorGap(b.color, tile.color))[0];
    if (!grout) throw new Error('This job has no grout, and the catalog none for this joint.');
    const ids: string[] = [], one = (lay: Spec['lay']) => { for (const s of on) { const { job: next, id } = cover({ ...job, layers: job.layers.filter(l => l.surface !== s.id || l.type !== 'field' || !l.region) }, s, tile, { grout: grout.id, joint, ...lay, ...only ? { start: 'corner' as const } : {}, ...other ? { mix: { type: 'alternate', material: other.id } } : {} }); if (job.materials.length !== next.materials.length && next.materials.slice(job.materials.length).some(m => isStandIn(m) && !comesAlong(m))) throw new Error('needs a size nobody sells'); if (next.layers.some(l => l.id === id && l.type === 'field' && l.material !== tile.id)) throw new Error('the pattern is not for this tile'); job = next; ids.push(id); } };
    const was = job;
    try { one(tile.laidAs ? undefined : spec.lay); } catch { job = was; ids.length = 0; one(undefined); } // a size the pattern cannot use lies as it usually does
    laidOn.push(...ids); chosen.push({ place, layer: ids[0], tile, second: other, grout, surfaces: on.map(s => s.id) });
  };
  try {
    const paired = (on: Surface[]): Fits => x => !!pairOf(x, on);
    const niches = t.upright.filter(s => /niche/.test(s.id) && /back/.test(s.id)), wide = (s: Surface) => { const b = bounds([s.outline]); return b.x1 - b.x0; }, whole = t.upright.filter(s => s.type === 'wall' && isWall(s)), main = scheme.main && whole.length > 1 ? whole.toSorted((a, b) => wide(b) - wide(a))[0] : null;
    let loud: Cand | null = null, wall: Cand | null = null, pair: Cand | null = null, floor: Cand | null = null, color = t.kept.wall ?? (t.kept.floor ? pale(t.kept.floor) : null);
    if (t.upright.length) {
      if (!scheme.wall) return null;
      // Beside a floor that stays, the walls take its warmth.
      wall = find(t.kept.floor && !t.tone ? { ...scheme.wall, aim: () => pale(t.kept.floor!) } : scheme.wall, t.upright, null, color, true, FAR, scheme.main === 'pair' && main ? paired([main]) : undefined); if (!wall) return null;
      t.used.add(wall.series); color = wall.m.color;
      // Blue walls do not want a blue floor as well: with a strong color, what is under foot stays quiet.
      if (familyOf(color) === 'color') { loud = wall; color = '#d3d0c8'; }
      if (scheme.main === 'pair') { pair = main ? pairOf(wall, [main]) : null; if (!pair) return null; }
      else if (scheme.main && !main && t.upright.length < 3) lay('main', { ...scheme.wall, lay: scheme.main.lay }, t.upright, wall);
    }
    const lead = !wall && !t.kept.wall, pan = t.pan.length && scheme.pan ? find(t.kept.floor && !Array.isArray(scheme.pan.aim) ? { ...scheme.pan, aim: under } /* beside a floor that stays, no color of its own */ : scheme.pan, t.pan, loud ? null : wall, color, lead && !t.floor.length, wall ? 40 : FAR) : null; if (t.pan.length && !pan) return null;
    let second: Cand | null = null;
    if (t.floor.length) {
      const spec = scheme.floor === 'pan' ? scheme.pan : scheme.floor; if (!spec) return null;
      floor = scheme.floor === 'pan' && pan && suits(start, t.floor, pan) ? pan : find(spec, t.floor, loud ? null : wall, color, lead, 40, scheme.checker ? paired(t.floor) : undefined); if (!floor) return null;
      if (lead) t.used.add(floor.series);
      if (scheme.checker) { second = pairOf(floor, t.floor); if (!second) return null; }
    }
    if (wall && scheme.wall && !chosen.length) {
      const small = pan && niches.length && suits(start, niches, pan) ? niches : [], plain = t.upright.filter(s => !small.includes(s) && s !== main);
      for (const [place, on] of [['wet', plain.filter(s => t.wet.includes(s))], ['walls', plain.filter(s => t.walls.includes(s))]] as const) lay(place, scheme.wall, on, wall);
      if (main && scheme.main) lay('main', scheme.main === 'pair' ? scheme.wall : { ...scheme.wall, lay: scheme.main.lay }, [main], pair ?? wall);
      if (small.length) lay('pan', scheme.pan!, [...t.pan, ...small], pan!); else if (pan) lay('pan', scheme.pan!, t.pan, pan);
    } else if (pan) lay('pan', scheme.pan!, t.pan, pan);
    if (floor) lay('floor', scheme.floor === 'pan' ? scheme.pan! : scheme.floor!, t.floor, floor, second);
  } catch { return null; }
  if (only) return { job, chosen, narrow: 0, chips: 0, notes: [] };
  job = meeting(job, laidOn);
  const count = (j: Job) => start.surfaces.filter(s => chosen.some(x => x.surfaces.includes(s.id))).reduce((n, s) => { const { layout } = tryLayout(j, s); for (const p of layout ? narrowPieces(j, layout) : []) n[Math.min(...p.material.size) > 70 ? 0 : 1]++; return n; }, [0, 0]);
  // Larger cuts at the edges, unless that leaves more narrow ones elsewhere, as round a niche. Chips are cut wherever they end.
  const even = largestCuts(job, laidOn.filter(id => { const l = job.layers.find(l => l.id === id)!; return l.type === 'field' && Math.min(...job.materials.find(m => m.id === l.material)!.size) > 70; }))?.job;
  let [narrow, chips] = count(job); if (even) { const n = count(even); if (n[0] <= narrow) { job = even; [narrow, chips] = n; } }
  for (const x of chosen) job = sealantToMatch(job, c, job.layers.filter(l => x.surfaces.includes(l.surface)).map(l => l.id)).job;
  return { job, chosen, narrow, chips, notes: [...notes] };
}

/** Puts an idea into the job: in place of the design that is open, or beside it as one more to choose from. */
export function takeIdea(job: Job, idea: Pick<Idea, 'name' | 'why' | 'job'>, beside: boolean): Job {
  const laid = { surfaces: idea.job.surfaces, layers: idea.job.layers, materials: idea.job.materials };
  if (!beside) return { ...job, ...laid };
  const next = addChoice(job, idea.name);
  return changeChoice({ ...next, ...laid }, next.openChoice!, { note: idea.why });
}
/** The places as a line each: tile with item number, how it is laid, and grout. */
export const ideaLines = (idea: Pick<Idea, 'job' | 'chosen'>): { place: string; tile: string; how: string; grout: string }[] => idea.chosen.map(x => { const l = idea.job.layers.find(l => l.id === x.layer) as FieldLayer; return {
  place: x.place === 'main' ? 'Main wall' : x.place === 'walls' && !idea.chosen.some(y => y.place === 'wet') ? 'Walls' : PLACES[x.place], tile: [x.tile, x.second].filter(m => m !== null).map(m => `${m.maker} ${shortName(m)}${m.sku ? `, item ${m.sku}` : ''}`).join(' and '), how: `${patternWords(l.pattern)}${Math.abs(l.rotationDeg) === 90 ? ', on end' : ''}`, grout: `${x.grout.maker} ${x.grout.name}` }; });
export const cutWords = (i: Pick<Idea, 'narrow' | 'chips'>): string => `${i.narrow ? `${plural(i.narrow, 'narrow cut')} left to look at in the drawing.` : 'No narrow cuts in the tile.'}${i.chips ? ` ${plural(i.chips, 'chip')} of the mosaic ${i.chips === 1 ? 'is' : 'are'} cut narrow at the edges.` : ''}`;
