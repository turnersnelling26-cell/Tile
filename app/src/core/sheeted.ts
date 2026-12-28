// Mosaic and shaped tile of the catalog that is neither square nor a plain hexagon: which shape and pattern its name stands for, and the second tile that
// comes on the same sheet. Only names that the trade uses in one way are read. A maker's own arrangement ("Petal", "Random Linear") is not guessed:
// it stays a product that is bought and counted, but not drawn.
import { areaMm2, lengthMm, type Item, type Product } from './catalog.ts';
import type { Material } from './job.ts';
import { colorSaid, photographed } from './looks.ts';
import { PLACEHOLDER, freshId, newMaterial } from './starter.ts';
import { formatLength, inches, tidy } from './units.ts';

export type Laying = { shape: Material['shape']; size: [number, number]; point: number; laidAs?: NonNullable<Material['laidAs']>; /** What its page does not say and is taken here, in sentences. */ said: string[] };

const len = (mm: number) => formatLength(mm, 'in');
/** A penny round is named after the coin, which is 3/4 in across. */
const PENNY = inches(3 / 4);
/** River pebbles on mesh: most are 1 to 2 in long. Our own start, to be put right by the sheet in hand. */
const PEBBLE = inches(1.5);
const HALF = Math.SQRT1_2;

/** What a maker says of the joint, which the parts of a sheet are worked out with; 1/8 in where it says nothing. */
const jointOf = (p: Product): number => { const s = p.facts.find(f => /^Joint/.test(f.label))?.value; try { return s ? lengthMm(s) : inches(1 / 8); } catch { return inches(1 / 8); } };
/** The title of the page an item was read on, up to its item number: MSI writes there what its lists leave out ("2" Octagon Greecian White ... with Black 5/8x5/8"). */
const titleOf = (p: Product, i: Item): string => { const s = i.sku && p.proof.find(x => x.says.includes(`ID#: ${i.sku} `) || x.says.endsWith(`ID#: ${i.sku}`))?.says; return s ? s.split('ID#:')[0].trim() : ''; };
/** A size that stands in that title, or in the item number ("-2X6", "-2OCTG"), for an item whose list gives none. */
function sizeInTitle(p: Product, i: Item): { size: [number, number]; said: string[] } | null {
  const title = titleOf(p, i), one = /^([\d.]+)" (?:octagon\b|hexagon\b.*\bhex\b)/i.exec(title)?.[1], two = /\b(\d*\.?\d+)x(\d*\.?\d+)x[\d.]+mm\b/i.exec(title); if (one) return { size: [inches(+one), inches(+one)], said: [] };
  if (two) return { size: [inches(+two[1]), inches(+two[2])], said: [] };
  const oct = /-(\d)OCT[A-Z]?$/.exec(i.sku ?? '')?.[1], code = /-(\d*\.?\d+)X(\d*\.?\d+)[A-Z]*$/.exec(i.sku ?? ''), size: [number, number] | null = oct && /octagon/i.test(title) ? [inches(+oct), inches(+oct)] : code ? [inches(+code[1]), inches(+code[2])] : null;
  return size && { size, said: [`Its size is read from the item number ${i.sku}: compare it with the sheet`] };
}
/** The color named after the slash of "Arctic White/Black", or before the dot in "octagon / black dot". */
const second = (p: Product, i: Item): string | null => { const s = /\/\s*(\w+)\s+dot\b/i.exec(p.name)?.[1] ?? /^[^,]*\/\s*([^,/]+?)(?:\s+dot)?(?:,|$)/i.exec(i.name)?.[1]; return s ? /^black\b/i.test(s) ? '#1f1f20' : colorSaid(s)?.color ?? null : null; };

/** A stone that its maker also sells as a series of its own (“Oyster Bay Marble”): the average color of that. */
const inSeries = (p: Product, name: string): string | null => name && [`${name} marble`, name].map(s => photographed(`${p.maker}/${s}/${name}`.toLowerCase())?.color).find(Boolean) || null;

/** An item named after two colors of its own product, as “Pristine Nook” is beside “Pristine” and “Nook”: the second is that of the dots. */
function twoOfSeries(p: Product, i: Item): { dot: string; names: [string, string] } | null {
  const own = (x: Item) => x.name.split(',')[0].trim(), name = own(i); if (/\//.test(name)) return null;
  const one = p.items.map(own).find(n => name.startsWith(`${n} `) && p.items.some(x => own(x) === name.slice(n.length + 1))), two = one && p.items.find(x => own(x) === name.slice(one.length + 1)); return two && two.color ? { dot: two.color, names: [one, own(two)] } : null;
}

const PAIR = { pattern: 'star-cross' as const, other: null };
/** How the piece is drawn and laid, or null for one whose arrangement is not known. */
export function layingOf(p: Product, i: Item): Laying | null {
  if (p.kind !== 'tile' && p.kind !== 'mosaic' || p.shape !== 'other') return null;
  const words = p.name.split(', ').slice(1).join(', ').toLowerCase() || p.name.toLowerCase(), is = (r: RegExp) => r.test(words), found = i.size ? null : sizeInTitle(p, i), title = found ? titleOf(p, i) : '', size = i.size ? [lengthMm(i.size[0]), lengthMm(i.size[1] ?? i.size[0])] : found?.size, long = size ? Math.max(...size) : 0, short = size ? Math.min(...size) : 0, joint = jointOf(p), sheet = p.kind === 'mosaic';
  const one = (shape: Material['shape'], n: number, ...said: string[]): Laying => ({ shape, size: [n, n], point: 0, said });
  const unlike = is(/\borganic\b/) ? ['Its maker calls it organic: the real pieces are uneven, and are drawn even here'] : [], two = /^[^,]*\//.test(i.name) && !is(/dot|windmill/) ? ['Its name gives two colors but not how they are arranged: all of it is drawn in the first'] : [];
  if (is(/\bpenny\b|\bpennies\b/) || is(/\bcircle\b|\brounds?\b/) && !is(/half round|quarter round/)) return one('round', short || PENNY, ...short ? [] : [`Its page gives no size: ${len(PENNY)} across is assumed, as the name says`], ...unlike, ...two);
  if (is(/\briver pebble\b/) || sheet && is(/\b(?:river|flat) (?:pebble|rock)s?\b|^pebbles?\b|, pebbles? mosaic\b/)) return one('pebble', PEBBLE, `The stones are drawn by a rule of our own, about ${len(PEBBLE)} across, with a gap of ${len(joint)} at the narrowest`);
  if (!size) return null;
  // A star and a cross that are sold apart, as Marazzi does: each lies only with the other (`mateOf`).
  if (!sheet && long === short && is(/\bstar\b/)) return { ...one('star', short, 'Its size is taken as from point to point'), laidAs: PAIR };
  if (!sheet && long === short && is(/\bcross\b/)) { const told = p.facts.find(f => f.label === 'Its star')?.value, star = told ? lengthMm(told) : inches(Math.floor(short / 25.4 * Math.SQRT2 + 1e-6)); return { ...one('cross', star, `Its size of ${len(short)} is taken as measured with its arms on the slant. It is drawn to fill what stars of ${len(star)} leave open, which is ${len(star * HALF)} measured that way`), laidAs: PAIR }; }
  if (sheet && is(/\bstar\b/) && /\band cross\b/i.test(`${p.name}, ${i.name}`)) return { shape: 'star', size: [short, short], point: 0, laidAs: { pattern: 'star-cross', other: { size: short, color: null } }, said: [`Its size is taken as that of the star, from point to point. The cross is drawn to fill what four stars leave open`, 'Its page does not name the color of the cross, which is drawn like the star'] };
  // Straight joints or rows by name: the sheet or its maker's name decides, and nothing is left to choose.
  if (is(/\bstraight joint (?:liner|linear|splatter)\b|\bstraight stack\b|\bstacked\b/) && !is(/random|pebble|oval/)) return { shape: 'rectangle', size: [long, short], point: 0, laidAs: { pattern: 'grid', other: null }, said: [...found?.said ?? [], 'Its name says that all joints are in line'] };
  if (found && /\b(?:brick|subway)\b/i.test(title)) return { shape: 'rectangle', size: [long, short], point: 0, laidAs: { pattern: 'running-bond', other: null }, said: [...found.said, 'Its name says brick or subway: each row is moved by half a piece'] };
  if (found && /^[\d.]+" hexagon\b/i.test(title)) return one('hexagon', short, ...found.said);
  if (is(/\boctagon\b/) && !is(/\belongated\b/) || /^[\d.]+" octagon\b/i.test(title)) {
    const told = /(?:\bwith (\w+) |w\/ )(\d+\/\d+)(?:x\d+\/\d+)?(?: (B)\b)?/i.exec(title); // the dot, where the page does give it
    if (told) { const [a, b] = told[2].split('/').map(Number), color = told[3] ? '#1f1f20' : /^black$/i.test(told[1] ?? '') ? '#1f1f20' : colorSaid(told[1] ?? '')?.color ?? null; return { shape: 'rectangle', size: [short, short], point: 0, laidAs: { pattern: 'octagon-dot', other: { size: tidy(inches(a / b)), color } }, said: told[3] ? ['The “B” after the size of the dot is read as black'] : [] }; }
    const named = twoOfSeries(p, i), color = second(p, i) ?? named?.dot ?? null, dot = 2 * (HALF * (short * (1 - HALF) + joint) - joint); // between octagons with eight equal sides
    return dot < 3 ? null : { shape: 'rectangle', size: [short, short], point: 0, laidAs: { pattern: 'octagon-dot', other: { size: tidy(dot), color } }, said: [...found?.said ?? [], `Its page does not give the size of the dot: ${len(dot)} is worked out for octagons with eight equal sides`, ...named ? [`Its name is two colors of this series, which is read as ${named.names[0]} for the octagons and ${named.names[1]} for the dots: compare it with the sheet`] : color ? [] : ['Nor does it name the color of the dot, which is drawn like the octagons']] };
  }
  if (is(/\bwindmill\b/) && long - short - joint > 3) { const color = second(p, i); return { shape: 'rectangle', size: [long, short], point: 0, laidAs: { pattern: 'windmill', other: { size: tidy(long - short - joint), color } }, said: [`The small square is worked out at ${len(long - short - joint)}, which leaves the same joint all round`, ...color ? [] : ['Its page does not name the color of the small square, which is drawn like the rest']] }; }
  // The marble classic: single pieces woven level and upright, with a small square where four of them meet.
  if (is(/\bbasket ?weave with dots\b/) && long > short) {
    const dot = (long - short) / 2 - joint, name = /^[^,]*\/\s*([^,/]+?)(?: dot)?(?:,|$)/i.exec(i.name)?.[1] ?? '', color = inSeries(p, name) ?? second(p, i); if (dot < 3) return null;
    return { shape: 'rectangle', size: [long, short], point: 0, laidAs: { pattern: 'basketweave-dot', other: { size: tidy(dot), color } }, said: [`Its page does not give the size of the dots: ${len(dot)} is what fits between the long pieces`, ...color ? [] : [name ? `Its dots are of ${name}, whose color the app does not know: they are drawn like the long pieces` : 'Its page does not name the color of the dots, which are drawn like the long pieces'], ...is(/\bdiagonal\b/) ? ['Its name says diagonal: lay it turned by 45°'] : []] };
  }
  if (is(/\bbasket ?weave\b/) && !is(/dot/) && long / short > 1.8) {
    const n = Math.round((long + joint) / (short + joint)), fits = (long + joint) / n - joint;
    return { shape: 'rectangle', size: [long, tidy(fits)], point: 0, laidAs: { pattern: 'basketweave', other: null }, said: Math.abs(fits - short) > 0.3 ? [`${n} pieces side by side are as long as one, so each is drawn ${len(fits)} wide`] : [] };
  }
  if (is(/\bchevron\b/) && long / short > 1.4) return { shape: 'rectangle', size: [long, short], point: 0, laidAs: { pattern: 'chevron', other: null }, said: ['Its page does not give the angle of the ends: 45° is assumed'] };
  if (sheet && is(/\bcube\b/)) return { shape: 'diamond', size: [tidy(long / Math.sqrt(3)), long], point: 0, laidAs: { pattern: 'cubes', other: null }, said: ['It is drawn as three diamonds of 60° to a cube, as long as its page says'] };
  if (is(/\bharlequin\b/)) return { shape: 'diamond', size: [short, long], point: 0, said: [] };
  if (is(/\bargyle\b/) && long > short) return { shape: 'diamond', size: [short, long], point: 0, said: ['Argyle is drawn as plain diamonds from corner to corner of its size. Its page does not say how the colors of the blend are arranged: all of it is drawn in one'] };
  if (is(/\blinear hexagon\b/) && long > 1.2 * short) return { shape: 'picket', size: [short, long], point: tidy(short / 2 / Math.sqrt(3)), said: ['It is drawn as a long hexagon with corners of 120°: its page does not give the angle'] };
  if (is(/\bpicket\b/) && !is(/\bframed\b/) && long > 1.2 * short) return { shape: 'picket', size: [short, long], point: short / 2, said: ['Its page does not give the angle of the points: 90° is assumed'] };
  if (is(/\barabesque\b|\blantern\b/) && !is(/\bintertwin/)) return { shape: 'lantern', size: [short, long], point: 0, said: [] };
  if (is(/^(?:[a-z-]+ )*fan\b/) || is(/\bfan (?:undulated|mosaic)\b/)) return long === short ? one('fish-scale', short) : null;
  if (is(/\b(?:organic|pyramid) hexagon\b/)) return one('hexagon', short, ...unlike);
  return null;
}

/** The product that has to be laid with this one, where a star and its cross are sold apart: the same series and finish, with the other word in its name. */
export function mateOf(all: Product[], p: Product): Product | null {
  if (p.shape !== 'other' || p.kind !== 'tile' || !/\b(?:star|cross)\b/.test(p.name)) return null;
  const name = p.name.replace(/\b(star|cross)\b/, w => w === 'star' ? 'cross' : 'star'); return all.find(x => x.maker === p.maker && x.kind === p.kind && x.shape === p.shape && x.name === name) ?? null;
}

/** What the pattern of an arrangement is called here, where that is another word. */
const LAID_AS: Record<string, string> = { arabesque: 'lantern', scallop: 'fish-scale', cube: 'cubes', octagon: 'octagon-dot', 'basket weave': 'basketweave' };
/** Why a product cannot be drawn, in a sentence for whoever chose it, with what would help. */
export function whyNotLaid(p: Product, i: Item): string {
  const name = p.name.toLowerCase(), has = (r: RegExp) => r.exec(name)?.[0], known = has(/\b(?:herringbone|basket ?weave|chevron|arabesque|lantern|picket|scallop|octagon|cube|hexagon)\b/), unknown = has(/\b(?:elongated (?:octagon|hexagon)|oval|capsule|trapezoid|raindrop|leaf|triangle)\b/);
  if (has(/\binterlocking\b/)) return 'It is made of pieces of several lengths that reach into each other, and its page gives neither their sizes nor their order';
  if (has(/\brandom\b|\bmixed\b|\bblend\b/)) return 'Its pieces are mixed in an order that its page does not give';
  const sizes = /, pattern set, ([\d x,]+)$/.exec(name)?.[1]; if (sizes) return `It comes as a set of ${sizes} in. Enter each as a tile of your own and lay them as four-sizes, in the order its maker shows`;
  if (!i.size && has(/\btravertine\b|\bgauged\b|\bcappucino\b/) && has(/pattern|travertine/)) return 'It comes as a set of several sizes, which its page does not name. With the sizes on the box, enter each as a tile of your own and lay them as four-sizes';
  if (unknown) return `Its page calls it ${unknown}, which leaves its exact outline open`;
  if (has(/\bfish scale\b/) && i.size) return `Its page calls it fish scale and gives one piece as ${i.size.filter(Boolean).join(' x ')}. A scale is drawn here as wide as it is high, and the page does not say what outline a longer one has or how far it shows. Measure one`;
  if (known && (!i.size || lengthMm(i.size[0]) > inches(11))) return `Its page names the arrangement (${known}) but not the size of one piece. Measure one, enter it as a tile of your own in that size, and lay it as ${LAID_AS[known] ?? known}`;
  return 'It comes in its maker’s own arrangement, which the app does not know';
}

/** The area of a sheet (mm²), where its pages give one size for it and its pattern ends in straight lines, so that this is what it covers with its joints. Sheets that
 *  reach into each other cover less than they measure, and are left for a person to fill in. */
export function sheetCover(p: Product, l: Laying): { area: number | null; said: string[] } {
  const all = [...new Set(p.proof.flatMap(x => /Actual Size ([\d.]+) X ([\d.]+)/.exec(x.says)?.slice(1, 3).join(' x ') ?? []))]; const sheet = p.facts.find(f => f.label === 'Sheet')?.value; if (sheet && /^[\d.]+ x [\d.]+ in$/.test(sheet)) all.push(sheet.replace(' in', '')); if (p.kind !== 'mosaic' || all.length !== 1) return { area: null, said: [] };
  const [a, b] = all[0].split(' x ').map(Number); if (a * b < 60) return { area: null, said: [] }; // the size of a piece, not of a sheet
  const words = `${+a.toFixed(2)} x ${+b.toFixed(2)} in`;
  return l.laidAs?.pattern === 'octagon-dot' || l.laidAs?.pattern === 'basketweave' || l.laidAs?.pattern === 'basketweave-dot' ? { area: tidy(areaMm2(`${a * b / 144} sqft`)), said: [`Its page gives the sheet as ${words}, which is taken as what it covers`] } : { area: null, said: [`Its page gives the sheet as ${words}. Sheets of this shape reach into each other, so measure what one covers from edge to edge and enter it`] };
}

const ALONG = 'Comes on the sheets of';
/** The second tile of a sheet, which nobody buys or lays by itself. */
export const comesAlong = (m: Material): boolean => m.source.startsWith(ALONG);
const NAME = { dot: ', small square', cross: ', cross', sheet: ', whole sheet' };
/** What both shapes are bought as together: by the sheet, or loose in one box or bundle. */
const boughtAs = (m: Material): string => m.pack.kind === 'sheet' ? NAME.sheet : m.laidAs?.pattern === 'star-cross' ? ', stars and crosses' : m.laidAs?.pattern === 'octagon-dot' ? ', octagons and dots' : NAME.sheet;
/** The second tile on the sheets of `m`, and the sheet they are bought as: those of the job, or new ones. */
export function sheetParts(have: Material[], m: Material): { other: Material; sheet: Material; added: Material[] } | null {
  const other = m.laidAs?.other; if (!other) return null;
  const cross = m.laidAs!.pattern === 'star-cross', part = cross ? NAME.cross : NAME.dot, is = (x: Material, name: string) => x.name === m.name + name && x.maker === m.maker, oldDot = have.find(x => is(x, part) && x.size[0] === other.size), oldSheet = have.find(x => x.type === 'set' && (is(x, boughtAs(m)) || is(x, NAME.sheet)));
  const { laidAs: _, product: _p, ...rest } = m, { sku: _s, ...plain } = rest;
  const dot: Material = oldDot ?? { ...plain, id: freshId('tile'), name: m.name + part, ...cross ? { shape: 'cross' as const } : {}, size: [other.size, other.size], color: other.color ?? m.color, ...other.color && other.color !== m.color ? { veins: { ...m.veins, amount: 0, clouds: 0 } } : {}, price: null, source: `${ALONG} ${m.name}, with the ${cross ? 'stars' : 'octagons or long pieces'}. ${m.source}`, verified: false };
  const made = newMaterial('set'), sheet: Material = oldSheet ?? { ...made, name: m.name + boughtAs(m), maker: m.maker, ...m.sku ? { sku: m.sku } : {}, color: m.color, thickness: m.thickness, wetAreas: m.wetAreas, floors: m.floors, exterior: m.exterior, pack: m.pack, price: m.price, source: m.source };
  return { other: dot, sheet, added: [...oldDot ? [] : [dot], ...oldSheet ? [] : [sheet]] };
}
/** Made up by the app for want of a real product, to be replaced. */
export const isStandIn = (m: Material): boolean => m.source === PLACEHOLDER;
/** Whether a layer is laid in the pattern its tile is made for. */
