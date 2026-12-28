// More than one tile in a layer of field tile: the other sizes a pattern is made of, colors mixed in by a rule, and single tiles changed by hand.
import type { FieldLayer, Material, Pattern } from './job.ts';
import { turnsOf } from './motifs.ts';
import { chance, chevronOf, type Tile } from './patterns.ts';
import { cubeSide, laid, makesCube, shapeFor } from './tileShape.ts';

/** The other tiles a pattern is made of, in the order it names them. */
export const othersOf = (p: Pattern): string[] => 'others' in p ? p.others : [];
/** What to call each of them. */
export const roleWords = (p: Pattern): string[] => p.type === 'octagon-dot' || p.type === 'pinwheel' || p.type === 'basketweave-dot' ? ['Small square'] : p.type === 'windmill' ? ['Middle square'] : p.type === 'star-cross' ? ['Cross'] : p.type === 'cubes' ? ['Left side of the cube', 'Right side of the cube'] : p.type === 'four-sizes' ? ['Square', 'Half of the square', 'Small square']
  : othersOf(p).map((_, i) => `Row ${i + 2}`);
/** How many other tiles a pattern needs; rows can have from 1 to 6. */
export const OTHERS: Partial<Record<Pattern['type'], [number, number]>> = { 'octagon-dot': [1, 1], pinwheel: [1, 1], 'basketweave-dot': [1, 1], windmill: [1, 1], 'star-cross': [1, 1], cubes: [2, 2], 'four-sizes': [3, 3], courses: [1, 6] };
const mixed = (l: FieldLayer): string[] => !l.mix ? [] : l.mix.type === 'scatter' ? l.mix.shares.map(s => s.material) : l.mix.type === 'flowers' && l.mix.middle ? [l.mix.material, l.mix.middle] : [l.mix.material];
/** Every tile a layer is made of, the main one first. */
export const tilesOf = (l: FieldLayer): string[] => [...new Set([l.material, ...othersOf(l.pattern), ...mixed(l), ...l.swaps.map(s => s.material)])];
/** Laid tile by tile, because its tiles are not all the same. */
export const isMixed = (l: FieldLayer): boolean => tilesOf(l).length > 1;

/** mm: tiles this close in size can take each other's place. They are drawn at the size of the one they replace. Our own choice. */
const ALIKE = 1;
export const sameFace = (a: Material, b: Material): boolean => a.shape === b.shape && Math.abs(a.point - b.point) <= ALIKE && a.size.every((n, i) => Math.abs(n - b.size[i]) <= ALIKE);
const square = (m: Material) => Math.abs(m.size[0] - m.size[1]) <= ALIKE;

/** Why the tiles of a layer cannot make its pattern, in words for the user; null when they can. Whether the sizes leave room for one another also
 *  depends on the joint, so that is told by the layout. */
export function misfit(l: FieldLayer, find: (id: string) => Material): string | null {
  const main = find(l.material), others = othersOf(l.pattern).map(find), name = l.pattern.type.replace('-', ' ');
  for (const [role, m] of [main, ...others].entries()) if (m.shape !== shapeFor(l.pattern.type, role)) return `"${m.name}" does not fit the ${name} pattern`;
  const even = l.pattern.type === 'octagon-dot' || l.pattern.type === 'pinwheel' ? [main, ...others] : l.pattern.type === 'windmill' || l.pattern.type === 'basketweave-dot' ? others : l.pattern.type === 'four-sizes' ? [others[0], others[2]] : [];
  for (const m of even) if (!square(m)) return `"${m.name}" is not square, which the ${name} pattern asks for`;
  if (l.pattern.type === 'cubes') for (const m of [main, ...others]) {
    if (!makesCube(m.size)) return `"${m.name}" does not make a cube: a diamond of 60 and 120 degrees is needed, 1.73 times as long as it is wide`;
    if (!sameFace(m, main)) return `"${m.name}" is not the size of "${main.name}", and the three sides of a cube are alike`;
  }
  if (l.pattern.type === 'star-cross' && Math.abs(others[0].size[0] - main.size[0]) > ALIKE) return `"${others[0].name}" and "${main.name}" are not the same size from point to point, so they leave no even joint`;
  if (l.mix?.type === 'flowers' && l.pattern.type !== 'hexagon') return 'Flowers can only be made of hexagons';
  for (const id of mixed(l)) if (!sameFace(find(id), main)) return `"${find(id).name}" is not the size of "${main.name}", so it cannot take its place`;
  for (const s of l.swaps) if (![main, ...others].some(m => sameFace(find(s.material), m))) return `"${find(s.material).name}" is not the size of any tile of the pattern`;
  return null;
}
/** A layer without the mixed-in tiles, the changes by hand and the turns that no longer fit it. */
export function onlyFitting(l: FieldLayer, find: (id: string) => Material): FieldLayer {
  const main = find(l.material), roles = [main, ...othersOf(l.pattern).map(find)], fits = (id: string) => sameFace(find(id), main);
  const mix = !l.mix || (l.mix.type === 'flowers' && l.pattern.type !== 'hexagon') ? null : mixed(l).every(fits) ? l.mix : l.mix.type === 'scatter' && l.mix.shares.some(s => fits(s.material)) ? { ...l.mix, shares: l.mix.shares.filter(s => fits(s.material)) } : null;
  const { turns, ...rest } = l, kept = turns?.filter(t => roles.some(m => turnsOf(m).includes(t.turn)));
  return { ...rest, mix, swaps: l.swaps.filter(s => roles.some(m => sameFace(find(s.material), m))), ...kept?.length ? { turns: kept } : {} };
}

const every = (n: number, step: number, first: number) => (((n - first) % step) + step) % step === 0;

/** Says which material each tile of a layer is. */
export function chooser(l: FieldLayer, find: (id: string) => Material): (t: Tile) => Material {
  const roles = [l.material, ...othersOf(l.pattern)].map(find), swaps = new Map(l.swaps.map(s => [s.tile, find(s.material)])), { mix } = l, other = mixed(l).map(find);
  return t => {
    const own = roles[t.role], swap = swaps.get(t.key);
    if (swap && sameFace(swap, own)) return swap;
    if (!mix || t.role) return own;
    if (mix.type === 'alternate') return t.alt ? other[0] : own;
    if (mix.type === 'spaced') return every(t.row, mix.up, mix.first[1]) && every(t.col, mix.across, mix.first[0]) ? other[0] : own;
    if (mix.type === 'flowers') {
      // Hexagons counted along their row and along the rows that climb to the right: neighbors differ by 1 in one, or by 1 and -1.
      const turn = (n: number) => { const k = ((n % mix.apart) + mix.apart) % mix.apart; return k > mix.apart / 2 ? k - mix.apart : k; }, a = turn(t.col - Math.floor(t.row / 2)), b = turn(t.row);
      const away = Math.max(Math.abs(a), Math.abs(b), Math.abs(a + b));
      return away === 1 ? other[0] : away === 0 && mix.middle ? other[1] : own;
    }
    let left = chance(t.key, mix.seed) * 100;
    const i = mix.shares.findIndex(s => (left -= s.percent) < 0);
    return i < 0 ? own : other[i];
  };
}

/** The sizes that go with a main tile in a pattern, for a start. The main one may have to change too: four sizes need one of 3 by 2. */
export function idealSizes(type: Pattern['type'], [w, h]: [number, number], joint: number): { main: [number, number]; others: [number, number][] } {
  const long = Math.max(w, h), short = Math.min(w, h), box = (n: number): [number, number] => [n, n], none = { main: [w, h] as [number, number], others: [] };
  if (type === 'star-cross') return { main: [w, h], others: [[w, h]] };
  if (type === 'octagon-dot') return { main: box(short), others: [box(short / 4)] };
  if (type === 'pinwheel') return { main: box(short), others: [box((short - joint) / 2)] };
  if (type === 'windmill') return long - short - joint < short / 4 ? { main: [2 * short + joint, short], others: [box(short)] } : { main: [long, short], others: [box(long - short - joint)] };
  if (type === 'basketweave-dot') { const pair = (long - 2 * short - 3 * joint) / 2, dot = pair < short / 4 ? (long - short) / 2 - joint /* woven one by one */ : pair; return dot < short / 4 || dot > short ? { main: [3 * (short + joint), short], others: [box(short / 2)] } : { main: [long, short], others: [box(dot)] }; }
  if (type === 'four-sizes') { const m = (short + joint) / 2; return { main: [3 * m - joint, 2 * m - joint], others: [box(2 * m - joint), [2 * m - joint, m - joint], box(m - joint)] }; }
  if (type === 'courses') return { main: [w, h], others: [[w, (h - joint) / 2]] };
  return none;
}
/** How far the tiles of a pattern are apart across and up, less the joint: what centering goes by. */
export const stepSize = (p: Pattern, m: Pick<Material, 'size' | 'point'>, joint: number): [number, number] => {
  if (p.type === 'chevron') { const c = chevronOf(m.size, p.angleDeg, joint); return [c.wide, c.pitch - joint]; }
  if (p.type === 'cubes') { const s = cubeSide(m.size) + 2 * joint / Math.sqrt(3); return [s * Math.sqrt(3) - joint, 1.5 * s - joint]; }
  const shape = shapeFor(p.type);
  return shape === 'rectangle' || shape === 'hexagon' ? m.size : laid(shape, m.size, m.point, joint).step.map(n => n - joint) as [number, number];
};

/** A layer without single tiles that were changed or turned, for when it is laid another way. */
export function evenly<T extends FieldLayer>(l: T): T { const { turns: _, ...rest } = l; return { ...rest, swaps: [] } as unknown as T; }
