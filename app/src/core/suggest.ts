// Whole designs to choose from, for a space that is measured: tile for the walls, the shower floor and the room floor that go together, for a patio, for the risers and
// treads of steps, or for the face and hearth of a fireplace, from real products, each laid, set out and grouted. For a contractor who wants something to show before the client has an idea, and as a start for a program that designs.
//
// What goes with what is our own judgment, written down here as schemes: which kind of tile in which size goes where, how it is laid, and how the color of one place
// follows from another. The tile itself is looked for in the catalog, so a new product or a price list of the user takes part by itself. Only tile whose source
// says it suits the place is offered. The same question always gives the same answer; `turn` asks for the next ones.
import type { Item, Product } from './catalog.ts';
import { narrowPieces } from './checks.ts';
import { addChoice, changeChoice } from './choices.ts';
import { isWall } from './courses.ts';
import { tryLayout } from './findings.ts';
import { area, bounds, signedArea } from './geometry.ts';
import { groutLineFor, sealantToMatch } from './grouts.ts';
import { newId, type FieldLayer, type Job, type Material, type Surface } from './job.ts';
import { largestCuts } from './largest.ts';
import { cover, type Cover } from './lay.ts';
import { shift, tileLookOf, type TileKind } from './looks.ts';
import { itemKey, pickedItems } from './picks.ts';
import { asMaterial, materialType, tileSeries, useProduct, type Catalog } from './products.ts';
import { comesAlong, isStandIn } from './sheeted.ts';
import { endsAtFloor, flightsOf, wholeAtNosing } from './stairs.ts';
import { tileable, toRoom } from './surface.ts';
import { jobTakeoff } from './takeoff.ts';
import { newBorder } from './starter.ts';
import { inches } from './units.ts';
import { patternWords, plural } from './words.ts';
import { colorGap, familyOf, groutFor, lab, meeting, shortName, type GroutLook } from './wear.ts';

export const PLACES = { wet: 'Shower and tub walls', walls: 'Other walls', pan: 'Shower floor', floor: 'Floor', riser: 'Risers', tread: 'Treads', face: 'Fireplace face', hearth: 'Hearth' } as const;
export type Place = keyof typeof PLACES;
export const FEELS = { calm: 'Calm', classic: 'Classic', natural: 'Natural', modern: 'Modern' } as const;
export type Feel = keyof typeof FEELS;
/** Colors to ask for, and where each lies. Our own. */
export const TONES = { white: ['White', '#f2f0eb'], cream: ['Cream and sand', '#dfd0b5'], gray: ['Gray', '#b3b2ae'], dark: ['Dark', '#46474a'], brown: ['Brown', '#8a6a4f'], blue: ['Blue', '#5f86a3'], green: ['Green', '#7f9a80'], clay: ['Clay and rose', '#bd7a5f'] } as const;
export type Tone = keyof typeof TONES;
/** What a place in a picture the client likes seems to be made of. The app cannot see that; the person or the program that looks at it says so. */
export const MADE_OF = { marble: ['Marble', ['marble']], stone: ['Stone', ['limestone', 'travertine', 'stone', 'slate']], concrete: ['Concrete', ['concrete']], wood: ['Wood', ['wood']], glaze: ['Glazed', ['plain', 'handmade']], terrazzo: ['Terrazzo', ['terrazzo', 'speckled']] } as const satisfies Record<string, readonly [string, readonly TileKind[]]>;
export type MadeOf = keyof typeof MADE_OF;
/** Colors taken from a picture: for what stands upright, for the shower floor, and for the other floors, treads or hearth. */
export type Like = Partial<Record<'wall' | 'pan' | 'floor', { color: string; made?: MadeOf }>>;
export type Wish = { tone?: Tone; /** Goes before `tone`. */ like?: Like; feel?: Feel; /** Left as they are. */ keep?: Place[]; /** 0 for the first ones, 1 for the next, and so on. */ turn?: number; /** Only a floor is to be tiled: also the small old patterns, which would be too much under tiled walls. */ floorOnly?: boolean; /** For the first round of a customer (otherRound.ts). */ first?: First };
/** What the first round asks for beside a color: more ways of laying, among them the old patterns; `second` goes beside the color that leads, in a checkered floor, a cross or a border; `down` is for treads; `border` puts one round every floor; `without`: designs, by their id, that are there already. */
export type First = { second?: string; down?: string; border?: boolean; /** Only cool grays and blues, beside white: a gray that leans to yellow looks dirty beside a gray-blue. */ cool?: boolean; without?: Iterable<string>; /** Whether a color may lead, and tile (its `pick`) that leads elsewhere already: asked before anything is laid, because laying takes long. */ leads?: (hex: string) => boolean; taken?: ReadonlySet<string> };

export type Cand = { p: Product; i: Item; m: Material; kind: TileKind; long: number; wide: number; series: string; /** The name of its color. */ called: string; small: boolean; /** Made for outdoors, so offered only there. */ out: boolean };
const NOT_FIELD = /\b(deco|trim|cove|bullnose|dimensional|wall accents?|3d)\b/i, FOR_OUT = /\b(paver|outdoors?|abrasive)\b/i;
/** mm: porcelain this thick that may be used outdoors is a paver (2 cm), which the makers sell to be laid loose or on gravel too. Indoors it only makes the floor high. */
const PAVER = 19;
const known = new WeakMap<Catalog, Cand[]>();
/** Tile that can be laid and whose color its name tells. One with a pattern of its maker's own is left out, because it is not drawn. */
export function candidates(c: Catalog): Cand[] {
  const had = known.get(c); if (had) return had;
  const all = c.products.flatMap(p => p.kind !== 'tile' && p.kind !== 'mosaic' || NOT_FIELD.test(p.name) ? [] : p.items.flatMap((i): Cand[] => {
    const look = materialType(p, i) ? tileLookOf(p, i) : null; if (!look || !look.told || look.standIn || /\/|\b(blend|mix|multi)/i.test(i.name.split(',')[0])) return []; // a blend of colors is drawn in one of them
    const m = asMaterial(c, p, i, `${p.id}/${i.sku ?? i.name}`), [a, b] = m.size;
    return [{ p, i, m, kind: look.kind, long: Math.max(a, b) / 25.4, wide: Math.min(a, b) / 25.4, series: `${p.maker}/${tileSeries(p)}`, called: i.name.split(',')[0].replace(/^matte /i, ''), small: p.kind === 'mosaic', out: FOR_OUT.test(p.name) || m.thickness >= PAVER && m.exterior === 'yes' }];
  }));
  known.set(c, all); return all;
}

// ---- Sizes, in inches, a little wide because makers measure differently ----
type Fits = (x: Cand) => boolean;
const about = (wide: number, long: number): Fits => x => x.m.shape === 'rectangle' && !x.small && Math.abs(x.wide - wide) < wide * 0.06 + 0.1 && Math.abs(x.long - long) < long * 0.04 + 0.1;
const any = (...of: Fits[]): Fits => x => of.some(f => f(x));
export const WIDE_FLOOR = any(about(12, 24), about(24, 24));
const LARGE = any(about(12, 24), about(24, 48)), SQUARES = any(about(24, 24), about(12, 12)), CEMENT = about(24, 48);
const BRICK = any(about(3, 6), about(4, 8), about(3, 12), about(4, 12)), SLIM = any(about(2, 8), about(2, 10), about(3, 12), about(4, 12), about(4, 16)), HANDY: Fits = x => x.m.shape === 'rectangle' && !x.small && x.wide > 1.9 && x.wide < 6.2 && x.long < 12.5;
const PLANK: Fits = x => x.m.shape === 'rectangle' && !x.small && x.wide > 5.5 && x.wide < 10 && x.long / x.wide > 3.4;
export const CHIPS: Fits = x => x.small && Math.max(x.wide, x.long) < 3.2, SHAPED: Fits = x => CHIPS(x) && (x.m.shape === 'hexagon' || x.m.shape === 'round' || !!x.m.laidAs), PLAIN_CHIPS: Fits = x => CHIPS(x) && !x.m.laidAs && (x.m.shape === 'hexagon' || x.m.shape === 'rectangle' && x.wide > 1.4 && x.long / x.wide < 1.2);
const PAVING = any(about(24, 24), about(24, 48), about(12, 24), about(18, 18), about(15, 30)), DECK = any(PLANK, about(16, 48)), STEP = any(about(12, 24), about(24, 24)), OLD_BRICK = any(about(2, 10), about(2, 18), about(5, 10), about(2.25, 8), about(4, 8));
const RIBBED: Fits = x => x.m.shape === 'rectangle' && !x.small && (x.m.bumps === 'flutes' || x.m.bumps === 'waves') && x.long > 8;
const HEX: Fits = x => !x.small && x.m.shape === 'hexagon' && x.wide > 6;

// ---- Colors that follow from another ----
const strength = (hex: string) => { const [, a, b] = lab(hex); return Math.hypot(a, b); };
/** Degrees between two colors on the color wheel. */
const turnApart = (p: string, q: string) => { const at = (hex: string) => { const [, a, b] = lab(hex); return Math.atan2(b, a) * 180 / Math.PI; }, d = Math.abs(at(p) - at(q)) % 360; return Math.min(d, 360 - d); };
const warm = (hex: string) => lab(hex)[2] > 5;
const under = (of: string) => { const [l] = lab(of); return shift(of, l > 70 ? -14 : l < 40 ? 16 : -8); }, same = (of: string) => of, deep = (of: string) => warm(of) ? '#4f4640' : '#424448', pale = (of: string) => warm(of) ? '#e6dccb' : '#e3e3e0', mid = (of: string) => warm(of) ? '#b9a88f' : '#a3a3a0';
const OAK = ['#b5925f', '#c4a57c', '#8f6c4a'];

type Spec = {
  kinds: TileKind[]; /** Where the words of the design say porcelain, it has to be. */ porcelain?: boolean; fits: Fits; /** Rather these, when others fit too. */ rather?: Fits; shiny?: boolean;
  /** Its color: some to start from, or one that follows from the tile it goes with. */ aim: string[] | ((of: string) => string);
  /** Rather the same color of the same series; `must`: nothing else will do. */ same?: boolean | 'must'; lay?: Pick<Cover, 'pattern' | 'offset' | 'turned'>; grout: GroutLook;
};
const STONES: TileKind[] = ['marble', 'limestone', 'travertine', 'stone'], CALM_STONES: TileKind[] = ['limestone', 'travertine', 'stone', 'concrete'], GLAZES: TileKind[] = ['plain', 'handmade'];
const WHITES = ['#f2f0eb', '#e6e0d3', '#b9c4bd', '#8fa5b0'], THIRD = { pattern: 'running-bond', offset: 1 / 3 } as const, HALF = { pattern: 'running-bond', offset: 0.5 } as const, GRID = { pattern: 'grid' } as const;
const panOf = (aim: Spec['aim'], more: Partial<Spec> = {}): Spec => ({ kinds: [...STONES, 'concrete', 'speckled', 'plain', 'slate'], fits: PLAIN_CHIPS, aim, same: true, lay: GRID /* chips lie as on their sheet */, grout: 'soft', ...more });

type Scheme = {
  id: string; name: string; feels: Feel[]; /** What speaks for it, as one would say it to a client. */ why: string; /** The same where only walls are tiled. */ alone?: [name: string, why: string]; /** The same where a picture asks for another color under foot than on the walls. */ apart?: [name: string, why: string];
  /** What it is for; a room or shower when left out. */ on?: Setting; /** Its words name the color of the tile that leads, so another color that is asked for has to be near that one too. */ named?: true; /** The same, for a color from a picture only. */ pale?: true; /** Only for a floor up to this (mm²). */ most?: number; /** Only where `floorOnly` is asked for. */ floorAlone?: true; /** Only in a first round. */ first?: true; /** A star that lies with a cross of its series in the second color. */ mate?: true; /** Flowers of the second color in small hexagons. */ flowers?: true; /** A border of the second color round the floor, also unasked. */ frame?: true;
  /** Only where the job has one of these to be tiled. */ needs: 'any wall' | 'floor' | 'both'; wall?: Spec; pan?: Spec; /** pan: the tile of the shower floor runs on over the room. */ floor?: Spec | 'pan';
  /** The widest wall is another: the same tile in this pattern, or another color of the same series and size; `turns`: every second riser in the other color. */ main?: { lay: NonNullable<Spec['lay']> } | 'pair' | 'turns'; /** The floor is laid in two colors of one series. */ checker?: boolean;
};
const STAR: Fits = x => x.m.shape === 'star' && !x.m.laidAs?.other, THIN_BRICK = any(about(2, 8), about(2, 9), about(2, 10), about(4, 8)), SMALL_SQUARE = any(about(8, 8), about(6, 6), about(4, 4)), OCTAGON: Fits = x => x.small && x.m.laidAs?.pattern === 'octagon-dot' && x.wide < 2.6 && !!x.m.laidAs.other?.color && Math.abs(lab(x.m.laidAs.other.color)[0] - lab(x.m.color)[0]) > 30 /* a dot one can see */;
const HEARTH: Spec = { kinds: ['slate', 'concrete'], fits: any(about(24, 24), about(12, 24), about(12, 12)), rather: about(24, 24), aim: () => '#45474a', lay: GRID, grout: 'blend' }, WOVEN = { pattern: 'herringbone', turned: 45 } as const;
const glazed = (fits: Fits, lay: Spec['lay'], more: Partial<Spec> = {}): Spec => ({ kinds: GLAZES, fits, shiny: true, aim: ['#3f5f50', '#34566a', '#efe9dc'], lay, grout: 'blend', ...more });
const SCHEMES: Scheme[] = [
  // ---- For a first round: patterns that people know, each with a tile that is really made for it ----
  { first: true, floorAlone: true, id: 'star', mate: true, name: 'Star and cross', feels: ['classic', 'natural', 'modern', 'calm'], why: 'Eight-pointed stars with crosses of a second color between them, the way floors have been laid from Seville to Fez for centuries.', needs: 'floor',
    floor: { kinds: GLAZES, fits: STAR, aim: ['#a5755e', '#f1f1e8', '#4c5150'], grout: 'soft' } },
  { first: true, floorAlone: true, id: 'flowers', flowers: true, name: 'Hexagons with a flower', feels: ['classic'], why: 'Small matte hexagons with flowers of a second color at even steps, as they lie in halls and bathrooms that are a hundred years old.', needs: 'floor', most: 1.4e7,
    floor: { kinds: ['plain', 'marble'], fits: x => CHIPS(x) && x.m.shape === 'hexagon' && x.wide < 2.3 && x.m.finish !== 'gloss', rather: x => x.wide > 1.4, aim: ['#eeede8'], lay: GRID, grout: 'soft' } },
  { first: true, floorAlone: true, id: 'octagon', name: 'Octagon and dot', feels: ['classic'], why: 'White octagons with a small dot where four of them meet: quiet from afar, crisp from near, and never out of date.', needs: 'floor', most: 1.4e7,
    floor: { kinds: ['plain', 'marble'], fits: OCTAGON, aim: ['#f2f2f3', '#eae6dd'], grout: 'soft' } },
  { first: true, floorAlone: true, id: 'small-checks', name: 'Small checks, on the diagonal', feels: ['classic', 'natural', 'modern'], why: 'Two colors of one series in small squares, turned to stand on their points. The scale suits a small room.', needs: 'floor', checker: true,
    floor: { kinds: ['plain', 'concrete', 'handmade', 'marble', 'limestone', 'terrazzo'], fits: any(SMALL_SQUARE, about(12, 12)), rather: SMALL_SQUARE, aim: ['#ae6844', '#eeece7', '#788b92'], lay: { ...GRID, turned: 45 }, grout: 'soft' } },
  { first: true, floorAlone: true, id: 'thin-brick', name: 'Slim brick in herringbone', feels: ['classic', 'natural', 'modern'], why: 'Slim tile woven into a zigzag. One color, and the light still finds a pattern in it from every side.', needs: 'floor',
    floor: { kinds: ['plain', 'handmade', 'concrete', 'limestone', 'marble'], fits: THIN_BRICK, rather: any(about(2, 8), about(2, 9)), aim: ['#b48669', '#cfc6b6', '#6c8b82'], lay: WOVEN, grout: 'soft' } },
  { first: true, floorAlone: true, id: 'basket', name: 'Brick in a basket weave', feels: ['classic', 'natural'], why: 'Pairs of brick, turned by a quarter from one to the next. Courtyards and halls have worn this pattern for generations.', needs: 'floor',
    floor: { kinds: ['plain', 'handmade', 'concrete', 'limestone', 'marble', 'slate'], fits: about(4, 8), aim: ['#b5653f', '#3b302e'], lay: { pattern: 'basketweave' }, grout: 'soft' } },
  { first: true, floorAlone: true, id: 'framed-squares', frame: true, name: 'Squares in a frame', feels: ['classic', 'natural', 'calm'], why: 'Small squares turned to stand on their points, with a border along the edge that gathers the room like a rug.', needs: 'floor',
    floor: { kinds: ['plain', 'handmade', 'concrete', 'marble', 'limestone'], fits: SMALL_SQUARE, aim: ['#b5653f', '#cfc6b6', '#6c8b82'], lay: { ...GRID, turned: 45 }, grout: 'soft' } },
  { first: true, on: 'patio', id: 'patio-frame', frame: true, name: 'A terrace with a border', feels: ['classic', 'calm', 'natural', 'modern'], why: 'Quiet paving with a border of another tone all round, so the terrace has an edge of its own instead of just ending at the lawn.', needs: 'floor',
    floor: { kinds: [...CALM_STONES, 'plain'], fits: any(about(24, 24), about(12, 24)), rather: about(24, 24), aim: ['#dbccb7', '#cdcac3'], lay: GRID, grout: 'soft' } },
  { first: true, on: 'steps', id: 'steps-woven', name: 'Herringbone on the risers', feels: ['classic', 'modern', 'natural'], why: 'Slim tile woven into a zigzag on every riser, seen from the street, and a plain tread where the foot goes.', needs: 'both',
    wall: { kinds: ['plain', 'handmade', 'concrete', 'limestone', 'marble'], fits: any(about(2, 8), about(2, 9), about(2, 6)), aim: ['#65849d', '#6c8b82', '#b48669'], lay: WOVEN, grout: 'soft' }, floor: { kinds: [...CALM_STONES, 'plain'], fits: STEP, rather: about(12, 24), aim: () => '#c4c0b8', lay: GRID, grout: 'blend' } },
  { first: true, on: 'steps', id: 'steps-squares', name: 'Small squares on the risers', feels: ['classic', 'natural', 'calm'], why: 'Four-inch squares, two rows to a riser, as on the stairs of old seaside houses. The tread stays plain.', needs: 'both',
    wall: { kinds: ['plain', 'handmade', 'concrete', 'limestone', 'marble'], fits: about(4, 4), aim: ['#467094', '#5f7f63', '#e8ad87'], lay: GRID, grout: 'soft' }, floor: { kinds: [...CALM_STONES, 'plain'], fits: STEP, rather: about(12, 24), aim: () => '#c4c0b8', lay: GRID, grout: 'blend' } },
  { first: true, on: 'fire', id: 'fire-squares', name: 'Squares of glaze', feels: ['classic', 'natural'], why: 'Four-inch squares, joint above joint. The glaze does the work, and the small scale suits an old mantel.', needs: 'any wall', wall: glazed(any(about(4, 4), about(4.3, 4.3)), GRID), floor: HEARTH },
  { first: true, on: 'fire', id: 'fire-woven', name: 'Herringbone round the fire', feels: ['classic', 'modern'], why: 'Slim glazed tile woven round the opening. The zigzag catches the light of the flames at every turn.', needs: 'any wall', wall: glazed(any(about(2, 6), about(2, 8), about(2.5, 10), about(2.3, 9.5), about(3, 6)), WOVEN, { rather: any(about(2, 8), about(2, 6)) }), floor: HEARTH },
  { first: true, on: 'fire', id: 'fire-scales', name: 'Fish scale', feels: ['natural', 'classic', 'modern'], why: 'Scales that lap like roof tile. Curves soften the hard square of the opening.', needs: 'any wall', wall: glazed(x => x.m.shape === 'fish-scale' && x.wide < 5.5, undefined), floor: HEARTH },
  { first: true, on: 'fire', id: 'fire-pickets', name: 'Pickets, set upright', feels: ['modern', 'classic'], why: 'Long tile with pointed ends that lock into one another: a wall of glaze without one straight line across it.', needs: 'any wall', wall: glazed(x => x.m.shape === 'picket' && x.wide > 1.8 && x.wide < 3.3, undefined), floor: HEARTH },
  { first: true, on: 'fire', id: 'fire-hexagons', name: 'Hexagons of glaze', feels: ['modern', 'natural'], why: 'Six-sided glazed tile, a size a hand can cover. Each piece takes the firelight a little differently.', needs: 'any wall', wall: glazed(x => x.m.shape === 'hexagon' && x.wide > 2.6 && x.wide < 6.3, undefined), floor: HEARTH },
  { first: true, on: 'fire', id: 'fire-courses', name: 'Slim brick, row upon row', feels: ['classic', 'calm', 'natural'], why: 'Slim glazed brick in level rows, each moved by half. It makes the fireplace look wider and lower, and settles it into the room.', needs: 'any wall', wall: glazed(any(about(2, 8), about(2.5, 10), about(2.3, 9.5), about(3, 12), about(2, 10)), HALF), floor: HEARTH },
  { id: 'one-stone', name: 'One stone throughout', feels: ['calm', 'natural'], why: 'Large tile on the walls and the same look in small pieces under foot, with grout that blends in: the space reads as one and looks larger.', apart: ['Large stone over another', 'Large tile on the walls with grout that blends in, and another color under foot, so the room stands on something.'], alone: ['Large and quiet', 'Large tile with grout that blends in: few joints, and nothing that competes with counter and cabinets.'], needs: 'any wall',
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
  { id: 'wood-underfoot', pale: true, name: 'Wood underfoot', feels: ['natural', 'calm'], why: 'Porcelain planks give the warmth of a wood floor and stand up to water. Pale stone on the walls keeps it light.', needs: 'floor',
    wall: { kinds: CALM_STONES, fits: LARGE, rather: about(12, 24), aim: ['#e8e0d1', '#dcdad4', '#d8ccb6'], lay: THIRD, grout: 'blend' }, pan: panOf(under), floor: { kinds: ['wood'], fits: PLANK, aim: OAK, lay: THIRD, grout: 'blend' } },
  { id: 'checkered', name: 'A checkered floor', feels: ['classic'], why: 'Two colors of one series, tile about tile. The floor is the picture, so the walls stay plain.', needs: 'floor',
    wall: { kinds: GLAZES, fits: BRICK, rather: about(3, 6), shiny: true, aim: ['#f3f1ec', '#e9e2d3'], lay: HALF, grout: 'blend' }, pan: panOf(pale), floor: { kinds: STONES, fits: SQUARES, aim: ['#eeece7', '#e4d9c4'], lay: GRID, grout: 'blend' }, checker: true },
  { id: 'terrazzo', name: 'Terrazzo and quiet walls', feels: ['modern'], why: 'Chips of several colors in the floor pick up whatever else is in the room, so everything above it can stay plain.', needs: 'floor',
    wall: { kinds: ['plain', 'concrete', 'cloth'], fits: any(LARGE, SLIM), rather: about(12, 24), aim: ['#ecebe6', '#dcd6ca', '#b7c0b8'], lay: GRID, grout: 'blend' }, pan: panOf(under), floor: { kinds: ['terrazzo'], fits: any(WIDE_FLOOR, CEMENT), rather: about(24, 24), aim: ['#dcd9d2', '#c9c2b6', '#8d8e8d'], lay: GRID, grout: 'blend' } },
  { id: 'cast', name: 'Cast in one', feels: ['modern', 'calm'], why: 'Concrete look in the largest pieces, joint above joint, on walls and floor alike. Nothing asks to be looked at, so the fixtures do.', apart: ['Cast in two colors', 'Concrete look in the largest pieces, joint above joint, with another color under foot. Nothing asks to be looked at, so the fixtures do.'], alone: ['Cast in one', 'Concrete look in the largest pieces, joint above joint. Nothing asks to be looked at, so everything else does.'], needs: 'any wall',
    wall: { kinds: ['concrete'], fits: LARGE, rather: CEMENT, aim: ['#bdbbb5', '#a09f9b', '#d6d2c8'], lay: GRID, grout: 'blend' }, pan: panOf(same), floor: { kinds: ['concrete'], fits: any(WIDE_FLOOR, CEMENT), rather: about(24, 24), aim: same, same: true, lay: GRID, grout: 'blend' } },
  { id: 'hexagon', name: 'Large hexagons', feels: ['modern', 'natural'], why: 'Six-sided tile gives a plain color a pattern of its own and has no rows that could run crooked.', needs: 'floor',
    wall: { kinds: ['plain', 'concrete', 'stone'], fits: any(LARGE, BRICK), rather: LARGE, aim: ['#ebe8e1', '#dcd5c8'], lay: THIRD, grout: 'blend' }, pan: panOf(under), floor: { kinds: ['concrete', 'stone', 'marble', 'plain', 'terrazzo'], fits: HEX, aim: ['#a6a49e', '#cfc6b6', '#5b5d60'], grout: 'soft' } },
  { id: 'parquet', name: 'Planks in herringbone', feels: ['classic', 'natural'], why: 'The parquet of an old house, in porcelain that may get wet.', needs: 'floor',
    wall: { kinds: [...GLAZES, 'limestone'], fits: any(BRICK, LARGE), rather: BRICK, aim: ['#f1eee6', '#e2d9c6'], lay: HALF, grout: 'blend' }, pan: panOf(under), floor: { kinds: ['wood'], fits: PLANK, aim: OAK, lay: { pattern: 'herringbone', turned: 45 }, grout: 'blend' } },
  { id: 'laid-stone', name: 'Stone laid by thirds', feels: ['natural', 'calm'], why: 'Long tile with each row moved by a third, as stone floors are laid. It forgives a room that is not square.', needs: 'floor',
    wall: { kinds: CALM_STONES, fits: LARGE, rather: about(12, 24), aim: ['#e9e4d8', '#dfddd8'], lay: THIRD, grout: 'blend' }, pan: panOf(same), floor: { kinds: [...CALM_STONES, 'slate'], fits: about(12, 24), aim: ['#c9b99a', '#a8a59e', '#77726b'], lay: THIRD, grout: 'soft' } },

  // ---- A floor by itself, indoors ----
  { floorAlone: true, id: 'old-hexagons', name: 'Small hexagons, as in old houses', feels: ['classic', 'calm'], why: 'Small matte hexagons have lain in entries and bathrooms for a century. The grout draws a fine net, and the many joints give the foot a hold.', needs: 'floor', most: 1.4e7,
    floor: { kinds: ['plain', 'speckled', 'marble'], fits: x => CHIPS(x) && x.m.shape === 'hexagon' && x.m.finish !== 'gloss', rather: x => x.wide < 2.3, aim: ['#eeede8', '#3c3d40', '#a9aaa7'], lay: GRID, grout: 'soft' } },
  { floorAlone: true, id: 'checks-turned', name: 'Checkered, on the diagonal', feels: ['classic', 'modern'], why: 'Two colors of one series, turned to stand on their points: the hall of an old house. It makes a narrow room look wider.', needs: 'floor',
    floor: { kinds: [...STONES, 'concrete'], fits: SQUARES, rather: about(12, 12), aim: ['#eeece7', '#e4d9c4'], lay: { ...GRID, turned: 45 }, grout: 'blend' }, checker: true },

  // ---- Out of doors: only floors ----
  { on: 'patio', id: 'patio-pale', named: true, name: 'Pale paving', feels: ['calm', 'modern'], why: 'Large pale tile, joint over joint. It stays cooler under bare feet than a dark floor and carries the lines of the house out into the garden.', needs: 'floor',
    floor: { kinds: [...STONES, 'concrete'], fits: PAVING, rather: any(about(24, 24), about(24, 48)), aim: ['#ddd2bd', '#eeece6', '#cdcac3'], lay: GRID, grout: 'soft' } },
  { on: 'patio', id: 'patio-clay', named: true, name: 'Terracotta in the sun', feels: ['natural', 'classic'], why: 'The color of fired clay, warm in any light and beautiful beside green. As porcelain it needs none of the sealing that clay does.', needs: 'floor',
    floor: { porcelain: true, kinds: ['concrete', 'plain', 'stone'], fits: PAVING, rather: any(about(24, 24), about(12, 24)), aim: ['#b06f4f', '#b5714f'], lay: HALF, grout: 'soft' } },
  { on: 'patio', id: 'patio-deck', name: 'A deck that does not rot', feels: ['natural', 'calm'], why: 'Planks with the look of wood, laid by thirds: the warmth of a deck without the yearly oiling.', needs: 'floor',
    floor: { porcelain: true, kinds: ['wood'], fits: DECK, aim: ['#a88560', '#8c7a66', '#c4a57c'], lay: THIRD, grout: 'soft' } },
  { on: 'patio', id: 'patio-checks', name: 'Checkered, on the diagonal', feels: ['classic'], why: 'Light and dark tile of one series, turned to stand on its points, as on the terrace of an old house. The floor is the picture.', needs: 'floor',
    floor: { kinds: [...STONES, 'concrete', 'slate'], fits: any(about(24, 24), about(18, 18), about(12, 12)), aim: ['#e6dcc8', '#e6e4df'], lay: { ...GRID, turned: 45 }, grout: 'blend' }, checker: true },
  { on: 'patio', id: 'patio-slate', named: true, name: 'Blue-gray slate look', feels: ['natural'], why: 'The gray-blue of quarried paving, with each row moved by a third. It hides leaves and dust between two sweepings.', needs: 'floor',
    floor: { kinds: ['slate', 'stone'], fits: PAVING, aim: ['#66727b', '#7b7f80'], lay: THIRD, grout: 'soft' } },
  { on: 'patio', id: 'patio-thirds', name: 'Large tile by thirds', feels: ['calm', 'modern'], why: 'Large tile with each row moved by a third: few joints to sweep, and rows that forgive a house that is not square.', needs: 'floor',
    floor: { kinds: [...STONES, 'concrete', 'plain'], fits: any(about(12, 24), about(24, 48), about(15, 30)), rather: about(24, 48), aim: ['#b3a48c', '#a3a3a0'], lay: THIRD, grout: 'soft' } },
  { on: 'patio', id: 'patio-herringbone', name: 'Herringbone paving', feels: ['classic', 'modern'], why: 'Long tile woven into a zigzag: a plain stone color with movement in it, and joints that never line up into one long crack.', needs: 'floor',
    floor: { kinds: [...STONES, 'concrete'], fits: about(12, 24), aim: ['#a8a59e', '#c9b99a'], lay: { pattern: 'herringbone', turned: 45 }, grout: 'soft' } },
  { on: 'patio', id: 'patio-porch', name: 'An old porch floor', feels: ['classic'], why: 'Small unglazed hexagons, as front porches have had for a century. The many joints give the foot something to hold.', needs: 'floor', most: 9e6,
    floor: { kinds: ['plain', 'speckled'], fits: SHAPED, rather: x => x.m.shape === 'hexagon' && x.wide > 1.4, aim: ['#eeede8', '#3c3d40', '#a9aaa7'], lay: GRID, grout: 'soft' } },
  { on: 'patio', id: 'patio-dark', named: true, name: 'Dark and clean', feels: ['modern'], why: 'One dark plane that lets planting and furniture glow in front of it. In full sun a dark floor gets hot, so think of bare feet.', needs: 'floor',
    floor: { kinds: ['concrete', 'slate', 'stone'], fits: PAVING, rather: any(about(24, 24), about(24, 48)), aim: ['#4b4c4e', '#5c5650'], lay: GRID, grout: 'soft' } },
  { on: 'patio', id: 'patio-diagonal', named: true, name: 'Warm stone on the diagonal', feels: ['classic', 'natural'], why: 'Sand-colored stone turned to stand on its points. The slant makes a narrow patio look wider and hides that the house is not square to the garden.', needs: 'floor',
    floor: { kinds: CALM_STONES, fits: any(about(24, 24), about(18, 18), about(12, 12)), aim: ['#c4ab84', '#c3b8a5'], lay: { ...GRID, turned: 45 }, grout: 'soft' } },

  // ---- Steps: the treads are walked on, so they stay plain, and the risers are what one sees from below ----
  { on: 'steps', id: 'steps-dark', named: true, name: 'Dark treads, pale risers', feels: ['modern', 'classic'], why: 'Every step draws its own line, so the edge is easy to see, also at dusk.', needs: 'both',
    wall: { kinds: [...STONES, 'concrete', 'plain'], fits: about(12, 24), aim: ['#ebe8e1', '#ddd6c8'], lay: GRID, grout: 'blend' }, floor: { kinds: [...STONES, 'concrete', 'slate', 'plain'], fits: STEP, rather: about(12, 24), aim: () => '#4c4d4f', lay: GRID, grout: 'blend' } },
  { on: 'steps', id: 'steps-mosaic', name: 'A small pattern on every riser', feels: ['classic'], why: 'Mosaic where the eye meets it on the way up, and a quiet tread where the foot goes.', needs: 'any wall',
    wall: { kinds: ['plain', 'speckled', 'marble', 'concrete'], fits: SHAPED, rather: x => x.wide > 1.4 && x.wide < 2.3, aim: ['#3d6480', '#4c7460', '#3c3d40'], lay: GRID, grout: 'strong' }, floor: { kinds: [...STONES, 'concrete'], fits: STEP, rather: about(12, 24), aim: () => '#d6cdbc', lay: GRID, grout: 'blend' } },
  { on: 'steps', id: 'steps-wood', named: true, name: 'Wood treads, white risers', feels: ['natural', 'classic'], why: 'The staircase everyone knows, in porcelain that wants no varnish. White between the steps keeps it light.', needs: 'both',
    wall: { kinds: ['plain', 'marble', 'stone'], fits: any(BRICK, about(6, 6), LARGE), rather: BRICK, aim: ['#f2f0eb', '#ebe5d8'], lay: HALF, grout: 'blend' }, floor: { porcelain: true, kinds: ['wood'], fits: DECK, aim: () => '#a98562', lay: HALF, grout: 'blend' } },
  { on: 'steps', id: 'steps-one', name: 'One stone, top and front', feels: ['calm', 'modern'], why: 'The same tile on treads and risers, with joints that run on from step to step: the flight looks cut from one block.', needs: 'both',
    wall: { kinds: [...STONES, 'concrete'], fits: about(12, 24), aim: ['#c9bda6', '#b7b7b2', '#d8d3c8'], lay: GRID, grout: 'blend' }, floor: { kinds: [...STONES, 'concrete'], fits: about(12, 24), aim: same, same: 'must', lay: GRID, grout: 'blend' } },
  { on: 'steps', id: 'steps-glaze', name: 'Colored glaze on the risers', feels: ['natural', 'classic'], why: 'A deep glaze between plain treads. No foot wears it, and from below the whole flight shows its color.', needs: 'any wall',
    wall: { kinds: GLAZES, fits: HANDY, shiny: true, aim: ['#4f7d8c', '#6b8468', '#b0673f'], lay: GRID, grout: 'soft' }, floor: { kinds: CALM_STONES, fits: STEP, rather: about(12, 24), aim: () => '#cbbda3', lay: GRID, grout: 'blend' } },
  { on: 'steps', id: 'steps-clay', named: true, name: 'Terracotta treads', feels: ['natural', 'classic'], why: 'Clay color under foot and a light tile between, the way steps are tiled round the Mediterranean.', needs: 'both',
    wall: { kinds: GLAZES, fits: any(HANDY, about(6, 6)), aim: ['#ece4d2', '#7fa0b0'], lay: GRID, grout: 'soft' }, floor: { kinds: ['concrete', 'plain', 'stone'], fits: STEP, aim: () => '#b06f4f', lay: GRID, grout: 'soft' } },
  { on: 'steps', id: 'steps-turns', name: 'Two colors, step about', feels: ['modern'], why: 'Two colors of one series take turns on the risers and give the flight a beat.', needs: 'any wall', main: 'turns',
    wall: { kinds: ['plain', 'concrete', 'handmade', 'speckled'], fits: any(HANDY, about(6, 6), about(12, 24)), rather: HANDY, aim: ['#8fa9b3', '#c9b79c', '#93a28e'], lay: GRID, grout: 'blend' }, floor: { kinds: [...STONES, 'concrete'], fits: STEP, rather: about(12, 24), aim: () => '#c4c0b8', lay: GRID, grout: 'blend' } },
  { on: 'steps', id: 'steps-upright', name: 'Slim tile on end', feels: ['modern'], why: 'Narrow tile stands upright on each riser, one beside the other. The steps look taller and lighter than they are.', needs: 'any wall',
    wall: { kinds: ['plain', 'concrete', 'cloth', 'handmade'], fits: any(about(2, 8), about(2, 9), about(2, 10), about(2, 6)), aim: ['#b06f4f', '#5a5b5c', '#c7b497'], lay: { ...GRID, turned: 90 }, grout: 'soft' }, floor: { kinds: [...STONES, 'concrete'], fits: STEP, rather: about(12, 24), aim: mid, lay: GRID, grout: 'blend' } },

  // ---- A fireplace: a small surface that a whole room looks at, over a hearth that takes ash and logs ----
  { on: 'fire', id: 'fire-slab', name: 'Veined stone, large and still', feels: ['calm', 'classic'], why: 'Large veined tile with hardly a joint, on the face and on the hearth. The fire is the only thing that moves.', alone: ['Veined stone, large and still', 'Large veined tile with hardly a joint. The fire is the only thing that moves.'], needs: 'any wall',
    wall: { kinds: ['marble'], fits: LARGE, rather: about(24, 48), aim: ['#efeeea', '#e7dfd0'], lay: GRID, grout: 'blend' }, floor: { kinds: ['marble'], fits: any(WIDE_FLOOR, CEMENT), aim: same, same: 'must', lay: GRID, grout: 'blend' } },
  { on: 'fire', id: 'fire-glaze', named: true, name: 'Deep hand-made glaze', feels: ['natural', 'classic'], why: 'Dark glaze that pools and shimmers when the fire is lit, over a plain dark hearth that forgives ash.', alone: ['Deep hand-made glaze', 'Dark glaze that pools and shimmers when the fire is lit.'], needs: 'any wall',
    wall: { kinds: ['handmade'], fits: HANDY, shiny: true, aim: ['#3f5f50', '#34566a', '#a3583a'], lay: { ...GRID, turned: 90 }, grout: 'blend' }, floor: { kinds: ['slate', 'concrete', 'stone'], fits: any(WIDE_FLOOR, about(12, 12)), aim: () => '#4a4b4c', lay: GRID, grout: 'blend' } },
  { on: 'fire', id: 'fire-brick', name: 'Old brick, without the mess', feels: ['classic', 'natural'], why: 'The look of a brick chimney in thin porcelain, laid as a mason would. The hearth of dark stone sets it off.', alone: ['Old brick, without the mess', 'The look of a brick chimney in thin porcelain, laid as a mason would.'], needs: 'any wall',
    wall: { porcelain: true, kinds: ['brick'], fits: OLD_BRICK, rather: about(2, 10), aim: ['#9a5742', '#e6e0d4', '#5a5450'], lay: HALF, grout: 'strong' }, floor: { kinds: ['slate', 'stone', 'concrete'], fits: any(WIDE_FLOOR, about(12, 12)), aim: () => '#55575a', lay: GRID, grout: 'blend' } },
  { on: 'fire', id: 'fire-ribs', named: true, name: 'Ribs that catch the light', feels: ['modern'], why: 'Ribbed tile throws small shadows that move with the flames. One pale color, so the relief is all there is to see.', needs: 'any wall',
    wall: { kinds: [...STONES, 'plain', 'concrete'], fits: RIBBED, aim: ['#e3dbca', '#d9d7d0', '#cfc6b6'], lay: { ...GRID, turned: 90 }, grout: 'blend' }, floor: { kinds: [...STONES, 'concrete'], fits: any(WIDE_FLOOR, CEMENT), aim: same, same: true, lay: GRID, grout: 'blend' } },
  { on: 'fire', id: 'fire-herringbone', named: true, name: 'White herringbone, dark hearth', feels: ['classic', 'modern'], why: 'Glazed brick woven round the opening, as in old city houses, on a hearth that is dark on purpose: soot falls there.', alone: ['White herringbone', 'Glazed brick woven round the opening, as in old city houses.'], needs: 'any wall',
    wall: { kinds: GLAZES, fits: any(about(3, 6), about(2, 8), about(3, 12), about(4, 12)), rather: about(3, 12), shiny: true, aim: ['#f0ede6', '#e6dccb'], lay: { pattern: 'herringbone', turned: 45 }, grout: 'soft' }, floor: { kinds: ['marble', 'slate', 'stone', 'concrete'], fits: any(WIDE_FLOOR, about(12, 12)), aim: () => '#3f4144', lay: GRID, grout: 'blend' } },
  { on: 'fire', id: 'fire-dark', named: true, name: 'Dark, so the fire glows', feels: ['modern', 'calm'], why: 'Dark tile from hearth to top. The opening melts into it by day, and at night only the flames are left.', alone: ['Dark, so the fire glows', 'Dark tile all over. The opening melts into it by day, and at night only the flames are left.'], needs: 'any wall',
    wall: { kinds: ['marble', 'slate', 'stone', 'concrete'], fits: LARGE, rather: about(24, 48), aim: ['#3a3b3e', '#4b4744'], lay: GRID, grout: 'blend' }, floor: { kinds: ['marble', 'slate', 'stone', 'concrete'], fits: any(WIDE_FLOOR, CEMENT), aim: same, same: 'must', lay: GRID, grout: 'blend' } },
  { on: 'fire', id: 'fire-clay', named: true, name: 'Clay and sand', feels: ['natural', 'modern'], why: 'Slim tile in a warm clay color, stacked on end, on a hearth the color of sand: warm also when no fire is lit.', alone: ['Slim tile in clay', 'Slim tile in a warm clay color, stacked on end: warm also when no fire is lit.'], needs: 'any wall',
    wall: { kinds: [...GLAZES, 'concrete'], fits: any(SLIM, about(2, 9)), aim: ['#b8734f', '#c59a7c'], lay: { ...GRID, turned: 90 }, grout: 'blend' }, floor: { kinds: [...CALM_STONES], fits: any(WIDE_FLOOR), aim: () => '#cdbd9f', lay: GRID, grout: 'blend' } },
  { on: 'fire', id: 'fire-cast', name: 'Cast in one', feels: ['modern', 'calm'], why: 'Concrete look in the largest pieces on face and hearth: a plain block, warm from within.', alone: ['Cast in one', 'Concrete look in the largest pieces: a plain block, warm from within.'], needs: 'any wall',
    wall: { kinds: ['concrete'], fits: LARGE, rather: CEMENT, aim: ['#b4b1aa', '#cfc8ba'], lay: GRID, grout: 'blend' }, floor: { kinds: ['concrete'], fits: any(WIDE_FLOOR, CEMENT), aim: same, same: 'must', lay: GRID, grout: 'blend' } },
];

/** `pick`: which tile of the catalog, for `nearTo` and `withTile`. */
export type Chosen = { place: Place | 'main'; pick: string; secondPick: string | null; /** The layer to show it by. */ layer: string; tile: Material; /** The other color of a checkered floor. */ second: Material | null; grout: Material; surfaces: string[] };
export type Idea = { id: string; name: string; why: string; /** The whole job with it laid. */ job: Job; chosen: Chosen[]; /** Narrow cuts that are left in the tile, and in mosaic, where a cut chip at the edge is usual. */ narrow: number; chips: number; /** Real stone and the like: what to know before choosing. */ notes: string[]; /** Its colors come from a picture. */ like?: Like };
/** What kind of work it is, which decides what is suggested. */
export type Setting = 'room' | 'patio' | 'steps' | 'fire';

// ---- The places of a job ----
const dry = (s: Surface) => !s.wet, facesUp = (s: Surface) => Math.abs(s.place.tiltDeg) < 12, FIREBOX = /\bfire ?box\b/i, OF_FIRE = /\b(hearth|fire ?box|fire ?place|chimney)\b/i;
/** A wall drawn no higher than this (mm) is a wainscot or a backsplash: nobody draws one that only gets paint. */
const PART_WAY = 1600, partWay = (s: Surface) => { const b = bounds([s.outline]); return b.y1 - b.y0 <= PART_WAY; };
/** Which surfaces are tiled, by place. Those with an inlay, mosaic or border stay as they are, and so do bare walls of a room whose floor is tiled: they are painted. */
export function placesOf(job: Job): { places: Partial<Record<Place, Surface[]>>; setting: Setting; /** Names of surfaces with a drawing of their own. */ drawn: string[] } {
  const laid = new Set(job.layers.map(l => l.surface)), drawn = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id && l.type !== 'field')), rest = job.surfaces.filter(s => s.type !== 'countertop' && !drawn.includes(s) && area(tileable(s)) > 1 /* not the drain */), room = job.surfaces.some(s => s.type === 'floor' && dry(s)) || drawn.length > 0, tiled = rest.some(s => s.type === 'wall' && dry(s) && laid.has(s.id)), places: Partial<Record<Place, Surface[]>> = {};
  const put = (at: Place, s: Surface) => { (places[at] ??= []).push(s); }, done = (setting: Setting) => ({ places, setting, drawn: drawn.map(s => s.name) });
  // Steps, alone or with the patio they lead to. A flight inside a room that is tiled as well goes with that room.
  const flights = rest.some(s => s.type === 'other' && dry(s)) ? flightsOf(job) : [], treads = new Set(flights.flatMap(f => f.steps.flatMap(s => s.tread && s.tread.surface !== endsAtFloor(f) ? [s.tread.surface.id] : []))), yard = (s: Surface) => s.type === 'floor' && dry(s) && s.outdoors, /* the cap of a low wall on a patio: tiled like the treads, or like the patio */ cap = (s: Surface) => s.type === 'other' && dry(s) && s.outdoors && facesUp(s);
  if (flights.length && rest.every(s => dry(s) && (s.type === 'other' && !facesUp(s) || treads.has(s.id) || yard(s) || cap(s)))) { for (const s of rest) put(s.type === 'other' && !cap(s) ? 'riser' : treads.has(s.id) || cap(s) ? 'tread' : 'floor', s); return done('steps'); }
  const front = rest.find(s => s.openings.some(o => FIREBOX.test(o.name))), own = front?.name.replace(/[\s,]*(front|face)$/i, '') ?? '';
  if (front && rest.every(s => dry(s) && (own !== front.name && own !== '' && s.name.startsWith(own) || s === front || OF_FIRE.test(s.name)))) { for (const s of rest) put(s.type === 'floor' || /\bhearth\b/i.test(s.name) ? 'hearth' : 'face', s); return done('fire'); }
  if (rest.some(yard) && rest.every(s => yard(s) || cap(s))) { places.floor = rest; return done('patio'); }
  for (const s of rest) {
    if (s.type === 'wall' && dry(s) && !laid.has(s.id) && !partWay(s) && (room || tiled || rest.some(x => x.wet))) continue;
    put(s.type === 'floor' ? s.wet ? 'pan' : 'floor' : s.type === 'wall' && dry(s) || !rest.some(x => x.wet) ? 'walls' : 'wet', s);
  }
  return done('room');
}
/** Why there are fewer designs than were asked for, in words. */
export const fewWords = (setting: Setting, n: number, count = 4): string => n >= count ? '' : `${n ? `Only ${plural(n, 'design')} here` : 'No design here'}: ${setting === 'patio' || setting === 'steps' ? 'for outdoor floors and treads the app offers only tile whose maker allows it outdoors, and which is textured or has a wet slip number (DCOF) that meets your limit' : 'the catalog has no other tile near these colors that its maker allows for these places'}. Another color or feeling may bring more.`;

const mix32 = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; return ((Math.imul(h, 2246822519) ^ h >>> 13) >>> 0) / 2 ** 32; };
/** Farther than this (CIE 1976) from the color that was asked for, it is another color. Our own limit. */
export const FAR = 24;
const facts = new WeakMap<Surface[], { wet: boolean; pan: boolean; floor: boolean; out: boolean; fire: boolean }>();
/** What speaks against a tile in a place, in words, or null. Tile laid under the feet of someone who is wet has to say so; the least DCOF is the user's own limit. */
function against(job: Job, on: Surface[], x: Cand): string | null {
  const least = job.rules.minDcof, { wet, pan, floor, out, fire } = facts.get(on) ?? (f => { facts.set(on, f); return f; })({ wet: on.some(s => s.wet), pan: on.some(s => s.type === 'floor' && s.wet), floor: on.some(s => s.type === 'floor' || facesUp(s) && OF_FIRE.test(s.name)), out: on.some(s => s.outdoors), fire: on.some(s => OF_FIRE.test(s.name) || s.openings.some(o => FIREBOX.test(o.name))) });
  if (wet && x.m.wetAreas !== 'yes') return 'its source does not say it suits wet areas';
  if (out && x.m.exterior !== 'yes') return 'its source does not say it may be used outdoors';
  if (!(floor && out) && (x.m.surface === 'grip' || x.out)) return 'it is made for floors outdoors';
  if (!floor) return fire && x.p.body === 'glass' ? 'glass and a fire do not go together' : null;
  if (x.m.floors !== 'yes') return 'its source does not say it suits floors';
  if (x.m.finish === 'gloss') return 'it is glossy, and slippery under foot';
  if (x.m.bumps && x.m.bumps !== 'grain' && x.m.bumps !== 'weave') return 'its relief is not for a floor';
  if (x.m.bumps === 'weave' && !out) return 'its relief is not for a floor';
  if (pan && x.m.showerFloor !== 'yes') return 'its source does not say it suits shower floors';
  if ((pan || out) && x.m.dcof !== null && x.m.dcof < least) return `its wet slip resistance (DCOF ${x.m.dcof}) is under your limit of ${least}`;
  if (out && x.m.dcof === null && x.m.surface !== 'structured' && x.m.surface !== 'grip') return 'it is smooth and has no wet slip number (DCOF), which rain asks for';
  return null;
}
/** For whoever asks where a tile may go: what speaks against it there, or null. */
export const speaksAgainst = against;
export const suits = (job: Job, on: Surface[], x: Cand): boolean => against(job, on, x) === null;

/** Upright places first, then those that are walked on. */
const UPRIGHT: Place[] = ['wet', 'walls', 'riser', 'face'], DOWN: Place[] = ['floor', 'tread', 'hearth'];
type Parts = [Place, Surface[]][];

/** The designs of this turn, at most `count`. Each is worked out when it is asked for, because laying a whole bathroom takes a moment. */
export function* suggest(job: Job, c: Catalog, wish: Wish = {}, count = 4): Generator<Idea> {
  const turn = wish.turn ?? 0, like = wish.like && Object.keys(wish.like).length ? wish.like : undefined, keep = new Set(wish.keep ?? []), { places: all, setting } = placesOf(job), on = (p: Place) => keep.has(p) ? [] : all[p] ?? [], of = (list: Place[]): Parts => list.map((p): [Place, Surface[]] => [p, on(p)]), faces = of(UPRIGHT), downs = of(DOWN), pan = on('pan'), some = (p: Parts) => p.some(([, s]) => s.length), upright = some(faces), floor = some(downs), tone = like ? undefined : wish.tone && TONES[wish.tone][1];
  if (!upright && !pan.length && !floor) return;
  // What the customer picked comes first, each color once; the other designs then go their own way with tile like it.
  const mine = pickedItems(job), chosenBy = mine.size ? candidates(c).filter(x => mine.has(itemKey(x.p, x.i))) : [], had = new Set<string>(), upTo = faces.flatMap(([, s]) => s), under = downs.flatMap(([, s]) => s);
  const takes = (spec: Spec | null | undefined, s: Scheme, surfaces: Surface[]) => !!spec && surfaces.length > 0 && chosenBy.some(x => spec.kinds.includes(x.kind) && spec.fits(x) && keepsWord(s, spec, x) && suits(job, surfaces, x)), forPick = (s: Scheme) => takes(s.wall, s, upTo) || takes(s.pan, s, pan) || takes(s.floor === 'pan' ? s.pan : s.floor, s, under);
  const without = new Set(wish.first?.without ?? []), able = SCHEMES.filter(s => (s.on ?? 'room') === setting && (!s.floorAlone || wish.floorOnly) && (!s.first || !!wish.first) && !without.has(s.id) && (s.needs === 'both' ? upright && floor : s.needs === 'floor' ? floor : upright || pan.length && !floor)), tries = able.length * (like ? 3 : 2);
  if (!able.length) return;
  // Those that suit the feeling first, then the others; the next turn goes on where this one ended, and round again with other tile.
  const felt = [...able.filter(s => wish.feel && s.feels.includes(wish.feel)), ...able.filter(s => !wish.feel || !s.feels.includes(wish.feel))], order = chosenBy.length ? [...felt.filter(forPick), ...felt.filter(s => !forPick(s))] : felt, given = (n: number) => ({ n, series: new Set<string>(), schemes: new Set<string>() });
  const keptColor = (p: Place) => { const s = all[p]?.find(s => job.layers.some(l => l.surface === s.id && l.type === 'field' && !l.region)); const l = s && job.layers.find(l => l.surface === s.id && l.type === 'field'); return keep.has(p) && l && l.type === 'field' ? job.materials.find(m => m.id === l.material)!.color : null; };
  // A scheme for which nothing is found is passed over, so the turns before are gone through again (only choosing, not laying out) to know where this one starts.
  // Counting `count` on for every turn would show a design twice.
  let next = 0;
  const shown = new Set<string>();
  for (let round = 0; round <= turn; round++) {
    const now = round === turn, got = given(0), from = next;
    for (let at = from; at < from + tries && got.n < count; at++) {
      const scheme = order[at % order.length], lap = Math.floor(at / order.length);
      // With a picture few designs may do, so one may come again with other tile.
      if (got.schemes.has(scheme.id) && !(like && at >= from + order.length)) continue;
      const idea = build(job, c, scheme, { key: `${scheme.id}/${lap}`, round: lap, tone, like, first: wish.first, used: got.series, mine, had, setting, faces, pan, downs, kept: { wall: UPRIGHT.map(keptColor).find(c => c) ?? null, floor: [...DOWN, 'pan' as const].map(keptColor).find(c => c) ?? null } }, !now);
      const same = idea && `${scheme.id} ${idea.chosen.map(x => `${x.pick} ${x.secondPick}`).join()}`; if (!idea || shown.has(same!)) continue; // the only tile there is for it
      shown.add(same!); for (const x of chosenBy) if (idea.chosen.some(y => y.pick === x.m.id)) had.add(colorOf(x));
      got.schemes.add(scheme.id); got.n++; next = at + 1;
      if (now) yield { ...idea, ...like ? { like } : {}, id: `${scheme.id}-${lap + 1}`, ...((only) => ({ name: only ? only[0] : scheme.name, why: only ? only[1] : scheme.why }))(!pan.length && !floor ? scheme.alone : like && idea.chosen.some(x => (x.place === 'pan' || DOWN.includes(x.place as Place)) && colorGap(x.tile.color, idea.chosen[0].tile.color) > 18) ? scheme.apart : undefined) };
    }
    if (!got.n) return;
  }
}

/** One color of one series, in whatever size. */
const colorOf = (x: Cand) => `${x.series}/${x.called}`;
/** A design whose name or words promise a color keeps it, whoever picked the tile. */
const keepsWord = (scheme: Scheme, spec: Spec, x: Cand): boolean => !scheme.named || !Array.isArray(spec.aim) || spec.aim.some(a => colorGap(a, x.m.color) < 15);
type Told = { key: string; /** Items the customer picked, and the colors of them that a design has already. */ mine?: Set<string>; had?: Set<string>; round: number; /** Asked for by a first round. */ first?: First; tone?: string; like?: Like; used: Set<string>; setting: Setting; faces: Parts; pan: Surface[]; downs: Parts; /** Tile that is settled, for a design that is changed. */ set?: { wall?: Cand; pair?: Cand; pan?: Cand; floor?: Cand; second?: Cand }; kept: { wall: string | null; floor: string | null } };
/** `only`: just whether there is one, without the slow look for the best cuts. */
function build(start: Job, c: Catalog, scheme: Scheme, t: Told, only = false): Omit<Idea, 'id' | 'name' | 'why'> | null {
  const all = candidates(c), set = t.set ?? {}, upright = t.faces.flatMap(([, s]) => s), floors = t.downs.flatMap(([, s]) => s), risers = t.faces.find(([p]) => p === 'riser')![1];
  if (scheme.most && floors.reduce((n, s) => n + Math.abs(signedArea(s.outline)), 0) > scheme.most) return null;
  /** The tile of a place. `lead`: the first one chosen, whose color the user asked for; null when nothing near enough is sold for this place. `also`: what else it needs, asked last because it may be slow. */
  // Outdoors a nosing with a grip lies on the front of the tread, and the tile starts behind it.
  const deep = (on: Surface[]) => t.setting === 'steps' ? on.filter(s => s.outline.length === 4).map(s => { const b = bounds([s.outline]); return b.y1 - b.y0 - (s.type === 'floor' && s.outdoors ? inches(1.2) : 0); }) : [], tall = deep(risers), wideTreads = deep(t.downs.find(([p]) => p === 'tread')![1]);
  /** Rows of this height leave a strip at the foot of a riser or the back of a tread that nobody wants to cut. */
  const sliver = (spec: Spec, x: Cand) => !x.small && (spec === scheme.wall ? tall : spec === scheme.floor ? wideTreads : []).some(h => { const row = (spec.lay && 'turned' in spec.lay ? x.long : x.wide) * 25.4, rest = h % (row + inches(1 / 8)); return h > row && rest > 6 && rest < Math.min(80, row * 0.45); });
  const find = (spec: Spec, on: Surface[], of: Cand | null, color: string | null, lead: boolean, far = FAR, also: Fits = () => true, role: keyof Like = spec === scheme.wall ? 'wall' : spec === scheme.floor ? 'floor' : 'pan'): Cand | null => {
    const want = t.like?.[role], asked = !!want || lead && !!t.tone, made: readonly TileKind[] | null = want?.made ? MADE_OF[want.made][1] : null; if (want) far = FAR;
    const down = role === 'floor' && !lead && !!spec.aim && !scheme.named && spec.same !== 'must' && t.first?.down;
    const aim = want ? want.color : down ? down : lead && t.tone ? t.tone : Array.isArray(spec.aim) ? spec.aim[t.round % spec.aim.length] : spec.aim(color ?? '#e6e2d8');
    /** Colors the words of the scheme promise here. A dark tread is written as a function that gives one color whatever it is asked. */
    const promised = !asked || !scheme.named && !(want && scheme.pale) ? null : Array.isArray(spec.aim) ? spec.aim : want && spec.aim('#ffffff') === spec.aim('#000000') ? [spec.aim('#ffffff')] : null;
    let best: Cand | null = null, least = Infinity;
    const room = t.first && t.setting === 'room' && role === 'floor' ? Math.min(...on.map(s => { const b = bounds([s.outline]); return Math.min(b.x1 - b.x0, b.y1 - b.y0); })) / 25.4 : Infinity;
    for (const x of all) {
      if (t.first && /\b(?:black and white|white and black|white black)\b/i.test(x.called)) continue; // two colors on one sheet, drawn in one
      if (lead && t.first && (t.first.taken?.has(x.m.id) || t.first.leads?.(x.m.color) === false)) continue;
      if (t.first?.cool && lab(x.m.color)[2] > 1.5 && lab(x.m.color)[0] < 90) continue;
      if (t.first?.second && spec.fits === OCTAGON && colorGap(x.m.laidAs!.other!.color!, t.first.second) > 24) continue;
      if (scheme.checker && x.wide > room / 4.9) continue; // fewer than five across are no checkered floor
      if (!spec.kinds.includes(x.kind) || made && !made.includes(x.kind) || spec.porcelain && x.p.body !== 'porcelain' || !spec.fits(x) || spec.shiny && x.m.finish !== 'gloss' && x.m.finish !== 'satin' || !suits(start, on, x) || t.setting === 'steps' && (x.m.thickness ?? 0) > 14 /* a paver is too thick for the profiles at the edge of a step */) continue;
      if (promised && !promised.some(a => colorGap(a, x.m.color) < 15)) continue;
      if (asked && t.setting !== 'room' && strength(aim) > 14 && strength(x.m.color) < strength(aim) * 0.4) continue; // plain gray
      if (lead && t.setting !== 'room' && t.used.has(x.m.id)) continue; // on so few surfaces, one tile twice is one design twice
      const twin = !!of && x.series === of.series && x.called === of.called; if (spec.same === 'must' && of && !twin) continue;
      const follows = twin && spec.same && !want, gap = follows ? 0 : colorGap(x.m.color, aim), dull = follows ? 0 : Math.max(0, strength(aim) - strength(x.m.color));
      const own = !!t.mine?.size && t.mine.has(itemKey(x.p, x.i)) && !t.had?.has(colorOf(x)) && !(of && twin), first = own && !asked && keepsWord(scheme, spec, x);
      if (!first && gap + dull * 0.8 /* a gray is no answer to blue */ > far || asked && strength(aim) > 14 && turnApart(aim, x.m.color) > 45) continue;
      const score = gap + dull * 0.8 + (spec.rather && !spec.rather(x) ? 7 : 0) + (lead && t.used.has(x.series) ? 30 : 0) + (x.p.body === 'stone' ? 4 : 0) + (x.wide > room / 4 ? 10 : 0) /* a small room wants small tile */ + (t.first && x.kind === 'stone' ? scheme.checker ? 2 : 6 : 0) + (t.first && t.setting === 'fire' && role === 'wall' && x.kind === 'plain' ? 4 : 0) + (x.m.bumps && x.m.bumps !== 'grain' && spec.fits !== RIBBED ? 6 : 0) + (twin && spec.same ? want ? -3 : -12 : 0) + (t.setting === 'steps' && sliver(spec, x) ? 14 : 0) + mix32(`${t.key}/${x.m.id}`) * (want ? 3 : 8) - (first ? 200 : own ? 12 : 0);
      if (score < least && also(x)) { least = score; best = x; }
    }
    return best;
  };
  /** Another color of the same tile in the same size, that can be told from it across a room. */
  const pairOf = (x: Cand, on: Surface[]): Cand | null => t.first?.second ? (scheme.flowers ? all.filter(y => y.series === x.series && y.m.shape === x.m.shape && y.small === x.small && Math.abs(y.wide - x.wide) < 0.02 && y.m.thickness === x.m.thickness && suits(start, on, y) && Math.abs(lab(y.m.color)[0] - lab(x.m.color)[0]) > 14) : pairs(start, all, x, on)).filter(y => colorGap(y.m.color, t.first!.second!) < 24).sort((a, b) => colorGap(a.m.color, t.first!.second!) - colorGap(b.m.color, t.first!.second!))[0] ?? null : pairs(start, all, x, on)
    .sort((a, b) => colorGap(b.m.color, x.m.color) - colorGap(a.m.color, x.m.color) + (mix32(`${t.key}/${b.m.id}`) - mix32(`${t.key}/${a.m.id}`)) * 12)[0] ?? null;
  /** The cross for a star: of its own series, in the second color. */
  const mateIn = (x: Cand): Cand | undefined => all.filter(y => y.series === x.series && y.m.shape === 'cross' && y.called !== x.called && suits(start, floors, y) && Math.abs(lab(y.m.color)[0] - lab(x.m.color)[0]) > 12 && (!t.first?.second || colorGap(y.m.color, t.first.second) < 34)).toSorted((a, b) => t.first?.second ? colorGap(a.m.color, t.first.second) - colorGap(b.m.color, t.first.second) : colorGap(b.m.color, x.m.color) - colorGap(a.m.color, x.m.color))[0];
  let job = start;
  const chosen: Chosen[] = [], notes = new Set<string>(), laidOn: string[] = [], take = (x: Cand): Material => { const made = useProduct(job, c, x.p, x.i); job = made.job; if (x.p.body === 'stone') notes.add('Real stone: it varies, wants sealing, and its maker has to say yes to a wet place.'); return job.materials.find(m => m.id === made.id)!; };
  const lay = (place: Chosen['place'], spec: Spec, on: Surface[], x: Cand, second: Cand | null = null) => {
    if (!on.length) return;
    if (on.some(s => s.type === 'floor' && s.outdoors)) for (const y of second ? [x, second] : [x]) if (y.m.dcof === null) notes.add(`The catalog has no wet slip number (DCOF) for ${shortName(y.m).split(',')[0]}: it is textured and its maker allows it outdoors, but ask for the number before you order.`);
    const tile = take(x), other = second && take(second), sheet = tile.sheet, said = /(\d+)\/(\d+) in joint/.exec(x.p.name), least = said ? Number(said[1]) / Number(said[2]) : 0, joint = sheet ? sheet.joint : inches(Math.max(least /* what its maker asks for */, t.setting === 'patio' ? 3 / 16 /* our own, a little wider in the weather */ : 1 / 8)), line = groutLineFor(job, c, joint, job.materials.find(m => m.type === 'grout' && m.product && job.layers.some(l => l.grout === m.id))?.product);
    // White grout under foot does not stay white.
    const down = on.some(s => s.type === 'floor'), able = line?.items.filter(i => i.color && (!down || lab(i.color)[0] < 80)) ?? [], tint = (i: Item, of: number[]) => { const [, a, b] = lab(i.color!); return Math.hypot(a - of[1], b - of[2]); };
    // As warm or cool as the tile, or else a plain gray: yellow joints make a white tile look dirty.
    const near = able.filter(i => tint(i, lab(tile.color)) < 9), ground = lab(tile.color), glow = Math.atan2(ground[2], ground[1]) * 180 / Math.PI, /* fired clay and honey want a joint of sand that one can see; gray looks cold in them */ earth = t.first && strength(tile.color) > 14 && glow > 15 && glow < 90 ? able.filter(i => lab(i.color!)[2] > 7 && lab(i.color!)[1] > -1 && (spec.grout === 'blend' || lab(i.color!)[0] > ground[0] + 10)) : [], /* beside green and blue a joint that leans to pink looks dirty */ clean = t.first && strength(tile.color) > 5 && !earth.length && ground[2] < 22 && ground[1] < 1 ? able.filter(i => lab(i.color!)[1] < 2.3 && Math.abs(lab(i.color!)[2]) < 6) : [], colors = earth.length ? earth : clean.length ? clean : near.length ? near : able.filter(i => tint(i, [0, 0, 0]) < 8), hit = line && groutFor(tile.color, t.first && (spec.grout === 'strong' || spec.shiny && ground[0] > 80 /* a pattern in white is only seen by its joints */) ? 'soft' : spec.grout, colors.length ? colors : able.length ? able : line.items);
    const grout = hit ? (() => { const made = useProduct(job, c, line, hit); job = made.job; return job.materials.find(m => m.id === made.id)!; })() : job.materials.filter(m => m.type === 'grout').toSorted((a, b) => colorGap(a.color, tile.color) - colorGap(b.color, tile.color))[0];
    if (!grout) throw new Error('This job has no grout, and the catalog none for this joint.');
    const ids: string[] = [], one = (lay: Spec['lay']) => { for (const s of on) { const { job: next, id } = cover({ ...job, layers: job.layers.filter(l => l.surface !== s.id || l.type !== 'field' || !l.region) }, s, tile, { grout: grout.id, joint, ...lay, ...only || t.setting === 'steps' && s.outline.length === 4 && place !== 'floor' /* the nosing decides */ ? { start: 'corner' as const } : {}, ...other ? { mix: scheme.flowers ? { type: 'flowers' as const, material: other.id, middle: null, apart: 5 } : { type: 'alternate' as const, material: other.id } } : {} }); if (job.materials.length !== next.materials.length && next.materials.slice(job.materials.length).some(m => isStandIn(m) && !comesAlong(m))) throw new Error('needs a size nobody sells'); if (next.layers.some(l => l.id === id && l.type === 'field' && l.material !== tile.id)) throw new Error('the pattern is not for this tile'); job = next; ids.push(id); } };
    const was = job;
    try { one(tile.laidAs ? undefined : spec.lay); } catch { job = was; ids.length = 0; one(undefined); } // a size the pattern cannot use lies as it usually does
    laidOn.push(...ids); chosen.push({ place, pick: x.m.id, secondPick: second?.m.id ?? null, layer: ids[0], tile, second: other, grout, surfaces: on.map(s => s.id) });
  };
  /** A border round the floor in the second color. Along the wall where the tile lies on the slant or has a pattern of two colors, and else a little way in, with the floor going on outside it. */
  const bandFor = (field: Cand, other: Cand | null): Cand | undefined => {
    const out = t.setting === 'patio', l0 = lab(field.m.color)[0], aim = t.first?.second && !out ? t.first.second : l0 > 55 ? shift(field.m.color, -30) : '#e9e0cf', tone = other && Math.abs(lab(other.m.color)[0] - l0) > 20 ? other.m.color : aim, off = (x: Cand) => colorGap(x.m.color, tone) + (x.series === field.series ? -4 : x.p.maker === field.p.maker ? -2 : 0) + Math.abs(x.m.thickness - field.m.thickness) + (x.kind === field.kind ? -3 : 0) + (!out && x.long / x.wide < 1.5 ? 3 : 0) + mix32(`${t.key}/band/${x.m.id}`);
    const warmth = lab(tone)[2], cold = (x: Cand) => Math.max(0, warmth - lab(x.m.color)[2]); // a border of a sand-colored floor stays warm
    return all.filter(x => x.m.shape === 'rectangle' && !x.m.laidAs && x.kind !== 'wood' && (x.series === field.series || x.kind !== 'terrazzo' && x.kind !== 'speckled') && (!x.m.bumps || x.m.bumps === 'grain') && (out ? about(12, 24)(x) || about(6, 24)(x) : x.wide > 1.7 && x.wide < 4.4 && x.long < 12.6) && Math.abs(lab(x.m.color)[0] - l0) > 14 && Math.abs(x.m.thickness - field.m.thickness) < 3.3 && colorGap(x.m.color, tone) < 26 && suits(start, floors, x)).toSorted((a, b) => off(a) + cold(a) - off(b) - cold(b))[0];
  };
  const frame = (field: Cand, other: Cand | null): boolean => {
    const band = bandFor(field, other); if (!band) return false;
    const tile = take(band), rows = band.wide < 2.3 && field.wide > 2.3 || scheme.flowers && band.wide < 2.3 ? 2 : 1;
    for (const s of floors) {
      const b = bounds([s.outline]), w = Math.min(...tile.size), l = job.layers.find((l): l is FieldLayer => l.surface === s.id && l.type === 'field'); if (!l || Math.min(b.x1 - b.x0, b.y1 - b.y0) < w * 8) continue;
      const made = newBorder(newId(`${s.name.slice(0, 40)} border`, job.layers.map(x => x.id)), 'Border', s.id, tile, job.materials, l.grout).layer, edge = l.rotationDeg !== 0 || !!l.mix || !!scheme.mate /* a pattern is not cut in two by a line */;
      job = { ...job, layers: [...job.layers, { ...made, width: w * rows + l.joint * (rows - 1), joint: l.joint, inset: edge ? 0 : inches(field.wide < 3 ? 4 : 6) }] };
    }
    notes.add(`Border round the floor: ${tile.maker} ${shortName(tile)}${tile.sku ? `, item ${tile.sku}` : ''}.`); return true;
  };
  try {
    const paired = (on: Surface[]): Fits => x => !!pairOf(x, on);
    const niches = upright.filter(s => /niche/.test(s.id) && /back/.test(s.id)), wide = (s: Surface) => { const b = bounds([s.outline]); return b.x1 - b.x0; }, whole = upright.filter(s => s.type === 'wall' && isWall(s)), low = (s: Surface) => Math.min(...s.outline.map(p => toRoom(s, p)[2]));
    const main = scheme.main === 'turns' ? risers.filter(s => s.outline.length === 4).toSorted((a, b) => low(a) - low(b)).filter((_, i) => i % 2) : scheme.main && whole.length > 1 ? whole.toSorted((a, b) => wide(b) - wide(a)).slice(0, 1) : [], two = scheme.main === 'pair' || scheme.main === 'turns';
    let loud: Cand | null = null, wall: Cand | null = null, pair: Cand | null = null, floor: Cand | null = null, color = t.kept.wall ?? (t.kept.floor ? pale(t.kept.floor) : null);
    if (upright.length) {
      if (!scheme.wall) return null;
      // Beside a floor that stays, the walls take its warmth.
      wall = set.wall ?? find(t.kept.floor && !t.tone && !t.like?.wall ? { ...scheme.wall, aim: () => pale(t.kept.floor!) } : scheme.wall, upright, null, color, true, FAR, two && main.length ? paired(main) : typeof scheme.floor === 'object' && scheme.floor.same === 'must' && floors.length ? x => all.some(y => y.series === x.series && y.called === x.called && (scheme.floor as Spec).fits(y) && suits(start, floors, y)) : undefined, 'wall'); if (!wall) return null;
      t.used.add(wall.series).add(wall.m.id); color = wall.m.color;
      // Blue walls do not want a blue floor as well: with a strong color, what is under foot stays quiet.
      if (familyOf(color) === 'color') { loud = wall; color = '#d3d0c8'; }
      if (two) { pair = main.length ? set.pair ?? pairOf(wall, main) : null; if (!pair) return null; }
      else if (typeof scheme.main === 'object' && !main.length && upright.length < 3) lay('main', { ...scheme.wall, lay: scheme.main.lay }, upright, wall);
    }
    const lead = !wall && !t.kept.wall, pan = t.pan.length && scheme.pan ? set.pan ?? find(t.kept.floor && !Array.isArray(scheme.pan.aim) ? { ...scheme.pan, aim: under } /* beside a floor that stays, no color of its own */ : scheme.pan, t.pan, loud ? null : wall, color, lead && !floors.length, wall ? 40 : FAR, undefined, scheme.floor === 'pan' && floors.length && !t.like?.pan ? 'floor' : 'pan') : null; if (t.pan.length && !pan) return null;
    let second: Cand | null = null;
    if (floors.length) {
      const spec = scheme.floor === 'pan' ? scheme.pan : scheme.floor; if (!spec) return null;
      floor = set.floor ?? (scheme.floor === 'pan' && pan && suits(start, floors, pan) && !(t.like?.pan && t.like.floor) ? pan : find(spec, floors, loud ? null : wall, color, lead, t.setting === 'room' ? 40 : 30, scheme.checker || scheme.flowers ? paired(floors) : scheme.mate ? x => !!mateIn(x) : scheme.frame ? x => !!bandFor(x, null) : undefined, 'floor')); if (!floor) return null;
      if (lead) t.used.add(floor.series).add(floor.m.id);
      if (scheme.checker || scheme.flowers) { second = set.second ?? pairOf(floor, floors); if (!second) return null; }
    }
    if (wall && scheme.wall && !chosen.length) {
      const small = pan && niches.length && suits(start, niches, pan) ? niches : [], plain = (s: Surface) => !small.includes(s) && !main.includes(s);
      for (const [place, on] of t.faces) lay(place, scheme.wall, on.filter(plain), wall);
      if (main.length && scheme.main) lay('main', typeof scheme.main === 'object' ? { ...scheme.wall, lay: scheme.main.lay } : scheme.wall, main, pair ?? wall);
      if (small.length) lay('pan', scheme.pan!, [...t.pan, ...small], pan!); else if (pan) lay('pan', scheme.pan!, t.pan, pan);
    } else if (pan) lay('pan', scheme.pan!, t.pan, pan);
    if (scheme.flowers) notes.add('The two colors come on sheets of their own: ask the maker for sheets with the flower made up, or the setter changes chips by hand.');
    if (floor && scheme.mate) take(mateIn(floor)!);
    if (floor) for (const [place, on] of t.downs) lay(place, scheme.floor === 'pan' ? scheme.pan! : scheme.floor!, on, floor, second);
    if (floor && (scheme.frame || t.first?.border) && (t.setting === 'room' || t.setting === 'patio')) { const framed = frame(floor, second); if (!framed && scheme.frame) return null; }
  } catch { return null; }
  if (only) return { job, chosen, narrow: 0, chips: 0, notes: [] };
  job = meeting(job, laidOn);
  const count = (j: Job) => start.surfaces.filter(s => chosen.some(x => x.surfaces.includes(s.id))).reduce((n, s) => { const { layout } = tryLayout(j, s); for (const p of layout ? narrowPieces(j, layout) : []) n[Math.min(...p.material.size) > 70 ? 0 : 1]++; return n; }, [0, 0]);
  if (t.setting === 'fire') notes.add('The app does not check heat. Ask the makers of the firebox, the tile and the mortar how close to the opening tile may go.');
  if (t.setting === 'steps') job = wholeAtNosing(job).job;
  // Larger cuts at the edges, unless that leaves more narrow ones elsewhere, as round a niche. Chips are cut wherever they end.
  let [narrow, chips] = count(job);
  const even = t.setting === 'steps' && !narrow ? undefined : largestCuts(job, laidOn.filter(id => { const l = job.layers.find(l => l.id === id)!; return l.type === 'field' && !(t.setting === 'steps' && floors.some(s => s.id === l.surface)) /* whole at the nosing */ && Math.min(...job.materials.find(m => m.id === l.material)!.size) > 70; }))?.job;
  if (even) { const n = count(even); if (t.setting === 'steps' ? n[0] < narrow : n[0] <= narrow) { job = even; [narrow, chips] = n; } }
  for (const x of chosen) job = sealantToMatch(job, c, job.layers.filter(l => x.surfaces.includes(l.surface)).map(l => l.id)).job;
  return { job, chosen, narrow, chips, notes: [...notes] };
}

// ---- One tile of a design changed ----
/** Another color of the same tile in the same size, that can be told from it across a room. */
const pairs = (job: Job, all: Cand[], x: Cand, on: Surface[]): Cand[] => all.filter(y => y.p === x.p && y !== x && y.long === x.long && y.wide === x.wide && suits(job, on, y) && Math.abs(lab(y.m.color)[0] - lab(x.m.color)[0]) > 20);
/** The part of the design a place belongs to: walls share one tile, and so do the floors. */
type Role = 'wall' | 'pair' | 'pan' | 'floor';
function rolesOf(job: Job, c: Catalog, idea: Pick<Idea, 'id' | 'chosen'>) {
  const all = candidates(c), scheme = SCHEMES.find(s => idea.id.startsWith(`${s.id}-`) && /^\d+$/.test(idea.id.slice(s.id.length + 1)))!, cand = (pick: string | null) => all.find(x => x.m.id === pick), two = scheme.main === 'pair' || scheme.main === 'turns';
  const role = (p: Chosen['place']): Role => p === 'pan' ? 'pan' : DOWN.includes(p as Place) ? 'floor' : p === 'main' && two ? 'pair' : 'wall', on = (r: Role) => idea.chosen.filter(x => role(x.place) === r).flatMap(x => x.surfaces.map(id => job.surfaces.find(s => s.id === id)!)), now = (r: Role) => cand(idea.chosen.find(x => role(x.place) === r)?.pick ?? null);
  return { all, scheme, cand, two, role, on, now, spec: (r: Role) => r === 'pan' || r === 'floor' && scheme.floor === 'pan' ? scheme.pan! : r === 'floor' ? scheme.floor as Spec : scheme.wall! };
}
export type Near = { pick: string; tile: Material; why: 'Another color' | 'Near in color' | 'Another size' };
/** A few tiles that could take the place of one in a design: other colors and sizes of its series, and others near it in color. All suit the place as the first one does. */
export function nearTo(job: Job, c: Catalog, idea: Pick<Idea, 'id' | 'chosen'>, at: number, most = 8): Near[] {
  const { all, scheme, role, on, now, spec, two } = rolesOf(job, c, idea), r = role(idea.chosen[at].place), x = now(r)!, where = on(r), s = spec(r);
  if (r === 'pair') return pairs(job, all, now('wall')!, where).filter(y => y !== x).toSorted((a, b) => colorGap(a.m.color, x.m.color) - colorGap(b.m.color, x.m.color)).slice(0, most).map(y => ({ pick: y.m.id, tile: y.m, why: 'Another color' }));
  const able = all.filter(y => y !== x && y.m.id !== x.m.id && s.kinds.includes(y.kind) && (!s.porcelain || y.p.body === 'porcelain') && s.fits(y) && (!s.shiny || y.m.finish === 'gloss' || y.m.finish === 'satin') && (idea.id.startsWith('steps') ? (y.m.thickness ?? 0) <= 14 : true) && suits(job, where, y) && (r === 'wall' && two ? pairs(job, all, y, on('pair')).length : r === 'floor' && scheme.checker ? pairs(job, all, y, where).length : true));
  const gap = (y: Cand) => colorGap(y.m.color, x.m.color), like = (y: Cand) => Math.abs(y.long - x.long) < 1 && Math.abs(y.wide - x.wide) < 1, once = (key: (y: Cand) => string) => { const had = new Set<string>(); return (y: Cand) => !had.has(key(y)) && !!had.add(key(y)); }, near = able.toSorted((a, b) => gap(a) - gap(b));
  const colors = near.filter(y => y.series === x.series && y.called !== x.called && like(y)).filter(once(y => y.called)).slice(0, 3), sizes = near.filter(y => y.series === x.series && y.called === x.called && !like(y)).filter(once(y => `${y.long}`)).slice(0, 1), others = near.filter(y => y.series !== x.series && gap(y) < 22).toSorted((a, b) => gap(a) + (like(a) ? 0 : 6) - gap(b) - (like(b) ? 0 : 6)).filter(once(y => y.series));
  const left = most - colors.length - sizes.length;
  return [...others.slice(0, left).map(y => [y, 'Near in color'] as const), ...colors.map(y => [y, 'Another color'] as const), ...sizes.map(y => [y, 'Another size'] as const)].map(([y, why]) => ({ pick: y.m.id, tile: y.m, why }));
}
/** The same design with another tile in one place, laid and set out anew; the other places keep theirs. `want` is a pick or an item number. Throws, in words, when that tile cannot go there. */
export function withTile(job: Job, c: Catalog, idea: Idea, at: number, want: string): Idea {
  const { all, scheme, cand, role, on, now, two } = rolesOf(job, c, idea), r = role(idea.chosen[at].place), where = on(r), tight = (s: string) => s.toLowerCase().replace(/\s+/g, ''), hits = all.filter(y => y.m.id === want), found = hits.length ? hits : all.filter(y => y.i.sku && tight(y.i.sku) === tight(want)), x = found[0];
  const place = (idea.chosen[at].place === 'main' ? 'main wall' : PLACES[idea.chosen[at].place as Place]).toLowerCase();
  if (!x) throw new Error(c.products.some(p => p.items.some(i => i.sku && tight(i.sku) === tight(want))) ? `“${want}” is in the catalog, but the app cannot draw its color or pattern from what its source says, so it is not offered in a design. Take the design, then lay it with lay_tile.` : `The catalog has no tile with item number “${want}”.`);
  const no = against(job, where, x); if (no) throw new Error(`${x.m.name} is not for this place (${place}): ${no}.`);
  if (r === 'pair' && !pairs(job, all, now('wall')!, where).includes(x)) throw new Error(`${x.m.name} does not pair with ${now('wall')!.m.name}: that takes another color of the same tile in the same size, clearly lighter or darker.`);
  if ((r === 'wall' && two && !pairs(job, all, x, on('pair')).length) || r === 'floor' && scheme.checker && !pairs(job, all, x, where).length) throw new Error(`${x.m.name} has no second color to pair with, and this design needs two.`);
  const set: NonNullable<Told['set']> = { wall: now('wall'), pan: now('pan'), floor: now('floor'), pair: now('pair'), second: cand(idea.chosen.find(y => role(y.place) === 'floor')?.secondPick ?? null), [r]: x };
  if (r === 'wall') delete set.pair; if (r === 'floor') delete set.second;
  const { places, setting } = placesOf(job), done = new Set(idea.chosen.flatMap(y => y.surfaces)), of = (list: Place[]): Parts => list.map((p): [Place, Surface[]] => [p, (places[p] ?? []).filter(s => done.has(s.id))]);
  const lap = Number(idea.id.slice(scheme.id.length + 1)) - 1, made = build(job, c, scheme, { key: `${scheme.id}/${lap}`, round: lap, used: new Set(), setting, faces: of(UPRIGHT), pan: of(['pan'])[0][1], downs: of(DOWN), set, kept: { wall: null, floor: null } });
  if (!made) throw new Error(`${x.m.name} cannot be laid in the pattern of this design.`);
  // What was said of the first tile may not hold for another one.
  return { ...made, ...idea.like ? { like: idea.like } : {}, id: idea.id, name: idea.name, why: `Changed by you: ${shortName(x.m)} for the ${place}.` };
}
/** How near the tile of a design comes to the color of the picture it was chosen by, in words; null where the picture says nothing about that place. The steps (CIE 1976) are our own. */
export function nearPicture(like: Like | undefined, x: Pick<Chosen, 'place' | 'tile'>, idea: Pick<Idea, 'chosen'>): { color: string; words: string } | null {
  if (!like || x.place === 'main' && idea.chosen.some(y => y.place !== 'main' && !DOWN.includes(y.place as Place) && y.place !== 'pan' && y.tile.id !== x.tile.id)) return null; // the wall in another color is meant to differ
  const want = like[x.place === 'pan' ? 'pan' : DOWN.includes(x.place as Place) ? 'floor' : 'wall']; if (!want) return null;
  const gap = colorGap(want.color, x.tile.color), [l] = lab(want.color), [m] = lab(x.tile.color);
  return { color: want.color, words: gap < 7 ? 'Close to your picture' : `${gap < 14 ? 'Near your picture' : 'As near as this design gets'}${Math.abs(m - l) > 4 ? `, ${m > l ? 'lighter' : 'darker'}` : ''}` };
}
/** What the tile of a design costs with waste, in whole boxes where they are known; null where nothing has a price. `without`: tile that has none. */
export function tileCost(idea: Pick<Idea, 'job' | 'chosen'>): { amount: number | null; without: string[] } {
  const tiles = idea.chosen.flatMap(x => x.second ? [x.tile, x.second] : [x.tile]).filter((m, i, all) => all.findIndex(y => y.id === m.id) === i);
  if (!tiles.some(m => m.price)) return { amount: null, without: tiles.map(shortName) };
  const items = jobTakeoff(idea.job).items.filter(p => (p.unit === 'tiles' || p.unit === 'sheets') && tiles.some(m => m.id === p.material.id)), known = items.filter(p => p.cost !== null);
  return { amount: known.length ? known.reduce((n, p) => n + p.cost!, 0) : null, without: tiles.filter(m => !known.some(p => p.material.id === m.id)).map(shortName) };
}

/** Puts an idea into the job: in place of the design that is open, or beside it as one more to choose from. */
export function takeIdea(job: Job, idea: Pick<Idea, 'name' | 'why' | 'job' | 'like'>, beside: boolean): Job {
  const laid = { surfaces: idea.job.surfaces, layers: idea.job.layers, materials: idea.job.materials };
  if (!beside) return { ...job, ...laid };
  const next = addChoice(job, idea.name);
  return changeChoice({ ...next, ...laid }, next.openChoice!, { note: idea.like ? `${idea.why} Its colors follow a picture you liked.` : idea.why });
}
/** The places as a line each: tile with item number, how it is laid, and grout. */
export const ideaLines = (idea: Pick<Idea, 'job' | 'chosen'>): { place: string; tile: string; how: string; grout: string }[] => idea.chosen.map(x => { const l = idea.job.layers.find(l => l.id === x.layer) as FieldLayer; return {
  place: x.place === 'main' ? idea.chosen.some(y => y.place === 'riser') ? 'Every second riser' : 'Main wall' : x.place === 'walls' && !idea.chosen.some(y => y.place === 'wet') ? 'Walls' : PLACES[x.place], tile: [x.tile, x.second].filter(m => m !== null).map(m => `${m.maker} ${shortName(m)}${m.sku ? `, item ${m.sku}` : ''}`).join(' and '), how: `${patternWords(l.pattern)}${Math.abs(l.rotationDeg) === 90 && x.tile.size[0] !== x.tile.size[1] ? ', on end' : l.rotationDeg === 45 && l.pattern.type === 'grid' ? ', on the diagonal' : ''}`, grout: `${x.grout.maker} ${x.grout.name}` }; });
export const cutWords = (i: Pick<Idea, 'narrow' | 'chips'>): string => `${i.narrow ? `${plural(i.narrow, 'narrow cut')} left to look at in the drawing.` : 'No narrow cuts in the tile.'}${i.chips ? ` ${plural(i.chips, 'small piece')} ${i.chips === 1 ? 'is' : 'are'} cut narrow at the edges.` : ''}`;
