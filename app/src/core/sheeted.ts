// Mosaic and shaped tile of the catalog that is neither square nor a plain hexagon: which shape and pattern its name stands for, and the second tile that
// comes on the same sheet. Only names that the trade uses in one way are read. A maker's own arrangement ("Petal", "Random Linear") is not guessed:
// it stays a product that is bought and counted, but not drawn.
import { areaMm2, lengthMm, type Item, type Product } from './catalog.ts';
import type { Material } from './job.ts';
import { colorSaid } from './looks.ts';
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
/** The color named after the slash of "Arctic White/Black", or before the dot in "octagon / black dot". */
const second = (p: Product, i: Item): string | null => { const s = /\/\s*(\w+)\s+dot\b/i.exec(p.name)?.[1] ?? /^[^,]*\/\s*([^,/]+?)(?:\s+dot)?(?:,|$)/i.exec(i.name)?.[1]; return s ? /^black\b/i.test(s) ? '#1f1f20' : colorSaid(s)?.color ?? null : null; };

/** How the piece is drawn and laid, or null for one whose arrangement is not known. */
export function layingOf(p: Product, i: Item): Laying | null {
  if (p.kind !== 'tile' && p.kind !== 'mosaic' || p.shape !== 'other') return null;
  const words = p.name.split(', ').slice(1).join(', ').toLowerCase() || p.name.toLowerCase(), is = (r: RegExp) => r.test(words), size = i.size && [lengthMm(i.size[0]), lengthMm(i.size[1] ?? i.size[0])], long = size ? Math.max(...size) : 0, short = size ? Math.min(...size) : 0, joint = jointOf(p), sheet = p.kind === 'mosaic';
  const one = (shape: Material['shape'], n: number, ...said: string[]): Laying => ({ shape, size: [n, n], point: 0, said });
  const unlike = is(/\borganic\b/) ? ['Its maker calls it organic: the real pieces are uneven, and are drawn even here'] : [], two = /^[^,]*\//.test(i.name) && !is(/dot|windmill/) ? ['Its name gives two colors but not how they are arranged: all of it is drawn in the first'] : [];
  if (is(/\bpenny\b|\bpennies\b/) || is(/\bcircle\b|\brounds?\b/) && !is(/half round|quarter round/)) return one('round', short || PENNY, ...short ? [] : [`Its page gives no size: ${len(PENNY)} across is assumed, as the name says`], ...unlike, ...two);
  if (sheet && is(/\b(?:river|flat) (?:pebble|rock)s?\b|^pebbles?\b/)) return one('pebble', PEBBLE, `The stones are drawn by a rule of our own, about ${len(PEBBLE)} across, with a gap of ${len(joint)} at the narrowest`);
  if (!size) return null;
  if (is(/\boctagon\b/)) {
    const color = second(p, i), dot = 2 * (HALF * (short * (1 - HALF) + joint) - joint); // between octagons with eight equal sides
    return dot < 3 ? null : { shape: 'rectangle', size: [short, short], point: 0, laidAs: { pattern: 'octagon-dot', other: { size: tidy(dot), color } }, said: [`Its page does not give the size of the dot: ${len(dot)} is worked out for octagons with eight equal sides`, ...color ? [] : ['Nor does it name the color of the dot, which is drawn like the octagons']] };
  }
  if (is(/\bwindmill\b/) && long - short - joint > 3) { const color = second(p, i); return { shape: 'rectangle', size: [long, short], point: 0, laidAs: { pattern: 'windmill', other: { size: tidy(long - short - joint), color } }, said: [`The small square is worked out at ${len(long - short - joint)}, which leaves the same joint all round`, ...color ? [] : ['Its page does not name the color of the small square, which is drawn like the rest']] }; }
  if (is(/\bbasket ?weave\b/) && !is(/dot/) && long / short > 1.8) {
    const n = Math.round((long + joint) / (short + joint)), fits = (long + joint) / n - joint;
    return { shape: 'rectangle', size: [long, tidy(fits)], point: 0, laidAs: { pattern: 'basketweave', other: null }, said: Math.abs(fits - short) > 0.3 ? [`${n} pieces side by side are as long as one, so each is drawn ${len(fits)} wide`] : [] };
  }
  if (is(/\bchevron\b/) && long / short > 1.4) return { shape: 'rectangle', size: [long, short], point: 0, laidAs: { pattern: 'chevron', other: null }, said: ['Its page does not give the angle of the ends: 45° is assumed'] };
  if (sheet && is(/\bcube\b/)) return { shape: 'diamond', size: [tidy(long / Math.sqrt(3)), long], point: 0, laidAs: { pattern: 'cubes', other: null }, said: ['It is drawn as three diamonds of 60° to a cube, as long as its page says'] };
  if (is(/\bharlequin\b/)) return { shape: 'diamond', size: [short, long], point: 0, said: [] };
  if (is(/\bpicket\b/) && !is(/\bframed\b/) && long > 1.2 * short) return { shape: 'picket', size: [short, long], point: short / 2, said: ['Its page does not give the angle of the points: 90° is assumed'] };
  if (is(/\barabesque\b|\blantern\b/) && !is(/\bintertwin/)) return { shape: 'lantern', size: [short, long], point: 0, said: [] };
  if (is(/^(?:[a-z-]+ )*fan\b/) || is(/\bfan (?:undulated|mosaic)\b/)) return long === short ? one('fish-scale', short) : null;
  if (is(/\b(?:organic|pyramid) hexagon\b/)) return one('hexagon', short, ...unlike);
  return null;
}

/** The area of a sheet (mm²), where its pages give one size for it and its pattern ends in straight lines, so that this is what it covers with its joints. Sheets that
 *  reach into each other cover less than they measure, and are left for a person to fill in. */
export function sheetCover(p: Product, l: Laying): { area: number | null; said: string[] } {
  const all = [...new Set(p.proof.flatMap(x => /Actual Size ([\d.]+) X ([\d.]+)/.exec(x.says)?.slice(1, 3).join(' x ') ?? []))]; if (p.kind !== 'mosaic' || all.length !== 1) return { area: null, said: [] };
  const [a, b] = all[0].split(' x ').map(Number); if (a * b < 60) return { area: null, said: [] }; // the size of a piece, not of a sheet
  const words = `${+a.toFixed(2)} x ${+b.toFixed(2)} in`;
  return l.laidAs?.pattern === 'octagon-dot' || l.laidAs?.pattern === 'basketweave' ? { area: tidy(areaMm2(`${a * b / 144} sqft`)), said: [`Its page gives the sheet as ${words}, which is taken as what it covers`] } : { area: null, said: [`Its page gives the sheet as ${words}. Sheets of this shape reach into each other, so measure what one covers from edge to edge and enter it`] };
}

const ALONG = 'Comes on the sheets of';
/** The second tile of a sheet, which nobody buys or lays by itself. */
export const comesAlong = (m: Material): boolean => m.source.startsWith(ALONG);
const NAME = { dot: ', small square', sheet: ', whole sheet' };
/** The second tile on the sheets of `m`, and the sheet they are bought as: those of the job, or new ones. */
export function sheetParts(have: Material[], m: Material): { other: Material; sheet: Material; added: Material[] } | null {
  const other = m.laidAs?.other; if (!other) return null;
  const is = (x: Material, name: string) => x.name === m.name + name && x.maker === m.maker, oldDot = have.find(x => is(x, NAME.dot) && x.size[0] === other.size), oldSheet = have.find(x => x.type === 'set' && is(x, NAME.sheet));
  const { laidAs: _, product: _p, ...rest } = m, { sku: _s, ...plain } = rest;
  const dot: Material = oldDot ?? { ...plain, id: freshId('tile'), name: m.name + NAME.dot, size: [other.size, other.size], color: other.color ?? m.color, ...other.color && other.color !== m.color ? { veins: { ...m.veins, amount: 0, clouds: 0 } } : {}, price: null, source: `${ALONG} ${m.name}, with the octagons or long pieces. ${m.source}`, verified: false };
  const made = newMaterial('set'), sheet: Material = oldSheet ?? { ...made, name: m.name + NAME.sheet, maker: m.maker, ...m.sku ? { sku: m.sku } : {}, color: m.color, thickness: m.thickness, wetAreas: m.wetAreas, floors: m.floors, exterior: m.exterior, pack: m.pack, price: m.price, source: m.source };
  return { other: dot, sheet, added: [...oldDot ? [] : [dot], ...oldSheet ? [] : [sheet]] };
}
/** Made up by the app for want of a real product, to be replaced. */
export const isStandIn = (m: Material): boolean => m.source === PLACEHOLDER;
/** Whether a layer is laid in the pattern its tile is made for. */
