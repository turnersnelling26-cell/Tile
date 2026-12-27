// Choosing a pattern in the app: finds the other tiles it needs among the job's materials, or makes copies of the main tile in the right sizes for
// the user to replace with real products.
import { isTile, newPack, type FieldLayer, type Job, type Material, type Pattern } from './job.ts';
import { evenly, idealSizes, misfit, onlyFitting, sameFace } from './mix.ts';
import { sheetParts } from './sheeted.ts';
import { likeSheet } from './sheets.ts';
import { freshId, PLACEHOLDER } from './starter.ts';
import { makesCube, oneSize, SHAPE_WORDS, shapeFor, type Shape } from './tileShape.ts';
import { formatLength, inches, type Units } from './units.ts';

/** Nothing of the real product is known for a copy: not its price, its boxes or whether anyone checked it. */
const copy = ({ laidAs: _, ...m }: Material, patch: Partial<Material>): Material => ({ ...m, id: freshId('tile'), verified: false, source: PLACEHOLDER, price: null, pack: newPack(), sheet: null, ...patch });
/** The same tile in another size. */
export function inSize(m: Material, size: [number, number], units: Units): Material {
  const step = units === 'in' ? inches(1 / 64) : 0.1, [w, h] = size.map(n => Math.max(step, +(Math.floor(n / step + 0.01) * step).toFixed(6))); // never larger, or it would not fit
  const name = m.name.replace(/(\s+[≈\d][≈\d\s/.-]*([x×]\s*[≈\d][≈\d\s/.-]*)?(in|mm)?)?\s+(hexagon|picket|diamond|fish scale|lantern|triangle|star|cross|round|pebble)$|\s+[≈\d][≈\d\s/.-]*[x×]\s*[≈\d][≈\d\s/.-]*(in|mm)?$/, '') || m.name;
  return copy(m, { size: [w, h], name: `${name} ${formatLength(w, units).replace(/ (in|mm)$/, '')} × ${formatLength(h, units)}` });
}
/** The same tile in a color that can be told from it, to set to the real one. */
export function inColor(m: Material, have: Material[]): Material {
  const rgb = [1, 3, 5].map(i => parseInt(m.color.slice(i, i + 2), 16)), light = (rgb[0] * 3 + rgb[1] * 6 + rgb[2]) / 10 > 110;
  let n = 2;
  while (have.some(x => x.name === `${m.name}, color ${n}`)) n++;
  // Darker or lighter by turns of a step, away from what the tile is.
  const by = [0.45, 0.7, 0.25, 0.85][(n - 2) % 4], color = '#' + rgb.map(v => Math.round(light ? v * by : 255 - (255 - v) * by).toString(16).padStart(2, '0')).join('');
  return copy(m, { name: `${m.name}, color ${n}`, color });
}

/** The same stone, lighter or darker than those it has already: every second one the other way. For a mosaic, where a little is enough. */
export function inShade(m: Material, have: Material[]): Material {
  let n = 1;
  while (have.some(x => x.name === `${m.name}, shade ${n}`)) n++;
  const rgb = [1, 3, 5].map(i => parseInt(m.color.slice(i, i + 2), 16)), bright = (rgb[0] * 3 + rgb[1] * 6 + rgb[2]) / 10 > 128, by = 0.16 * Math.ceil(n / 2), darker = (n % 2 === 1) === bright;
  const shift = (hex: string) => '#' + [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).map(v => Math.round(Math.max(0, darker ? v * (1 - by) : 255 - (255 - v) * (1 - by))).toString(16).padStart(2, '0')).join('');
  return copy(m, { name: `${m.name}, shade ${n}`, color: shift(m.color), veins: { ...m.veins, color: shift(m.veins.color) } });
}

/** A tile of another shape, about as wide as this one's short side: a picket three times as long with points of 90 degrees, a diamond of 60, a triangle with
 *  equal sides, or a lantern a fifth taller than it is wide. */
function inShape(m: Material, shape: Shape, units: Units): Material {
  const w = Math.min(...m.size), size: [number, number] = oneSize(shape) ? [w, w] : shape === 'picket' ? [w, Math.max(...m.size, 3 * w)] : shape === 'lantern' ? [w, w * 1.2] : shape === 'triangle' ? [w, w * Math.sqrt(3) / 2] : [w, w * Math.sqrt(3)], made = inSize({ ...m, shape, point: 0 }, size, units);
  return { ...made, point: shape === 'picket' ? made.size[0] / 2 : 0, name: `${oneSize(shape) ? made.name.replace(/ × .*$/, units === 'in' ? ' in' : ' mm') : made.name} ${SHAPE_WORDS[shape]}` };
}

/** mm: an existing tile this close to the size a pattern asks for is taken for it. */
const CLOSE = 1.5;
/** A layer in another pattern, with the tiles that needs. Null when the job has no tile to start from. */
export function withPattern(job: Job, l: FieldLayer, type: Pattern['type']): { layer: FieldLayer; added: Material[] } | null {
  const added: Material[] = [], shape = shapeFor(type), right = (m?: Material) => m !== undefined && isTile(m) && m.shape === shape && (!m.laidAs || m.laidAs.pattern === type) && (type !== 'cubes' || makesCube(m.size));
  // Plain tile that comes in level rows on its sheet can be taken off it and laid another way; nobody who names it wants other tile. Nothing else is taken off a sheet unasked.
  const loose = (m?: Material) => !!m?.laidAs && (m.laidAs.pattern === 'grid' || m.laidAs.pattern === 'running-bond') && !m.laidAs.other && right({ ...m, laidAs: undefined });
  const had = job.materials.find(m => m.id === l.material), from = had && isTile(had) ? had : job.materials.find(isTile);
  if (!from) return null;
  // A star or a cross somebody chose keeps its place, and the other one is found for it: real, of the same series, in another color, the last that came into the job first.
  const crossed = type === 'star-cross', series = (m: Material) => m.name.split(', ')[0], mates = (of: Material, shape: Shape) => job.materials.filter(m => isTile(m) && !m.laidAs?.other && m.shape === shape && Math.abs(m.size[0] - of.size[0]) <= CLOSE).toReversed().toSorted((a, b) => rank(b, of) - rank(a, of));
  // Of the real ones of its own series the last wins, whatever its color: a star brings one cross along by itself and only where there is none, so any later one was chosen (Callisto beside Callisto).
  const rank = (m: Material, of: Material) => m.product && of.product && m.maker === of.maker && series(m) === series(of) ? 8 : (m.color !== of.color ? 4 : 0) + (m.product ? 2 : 0) + (m.maker === of.maker && series(m) === series(of) ? 1 : 0), cross = crossed && had?.shape === 'cross' ? had : undefined;
  let start = right(had) || loose(had) ? had! : cross ? mates(cross, 'star')[0] : job.materials.find(right);
  if (!start) { start = inShape(from, shape, job.units); added.push(start); }
  // A sheet that holds both tiles of its pattern brings the second one along, and is bought as a sheet.
  const parts = start.laidAs?.pattern === type ? sheetParts(job.materials, start) : null;
  if (parts) {
    added.push(...parts.added);
    const find = (id: string) => [...job.materials, ...added].find(m => m.id === id)!, layer = onlyFitting({ ...evenly(l), material: start.id, pattern: { type, others: [parts.other.id] } as Pattern, soldAs: parts.sheet.id }, find);
    return misfit(layer, find) ? null : { layer, added };
  }
  const { main, others } = idealSizes(type, start.size, l.joint), off = (m: Material, size: [number, number]) => Math.max(...m.size.map((n, i) => Math.abs(n - size[i])));
  const get = (size: [number, number], from: Material, color = from.color, role = 0): Material => {
    if (crossed && role) {
      const now = l.pattern.type === 'star-cross' ? job.materials.find(m => m.id === (l.pattern as { others: string[] }).others[0]) : undefined, all = mates(from, 'cross'), own = cross ?? (now && all.includes(now) && now.color !== from.color ? now : all[0]); if (own) return own;
    }
    // Of those that would do, one that looks like the main tile.
    const near = job.materials.filter(m => !m.laidAs && (role ? isTile(m) && m.shape === shapeFor(type, role) : right(m)) && off(m, size) <= CLOSE).sort((a, b) => Number(b.color === from.color) - Number(a.color === from.color))[0];
    if (near) return near;
    const kind = shapeFor(type, role), made = { ...kind === from.shape ? inSize(from, size, job.units) : inShape(from, kind, job.units), color };
    added.push(made);
    return made;
  };
  const one = off(start, main) < 0.01 ? start : get(main, start), small = type === 'four-sizes' || type === 'courses' ? one.color : inColor(one, []).color; // a small square between large tiles shows best in another color
  /** The three sides of a cube are the same tile in three colors. */
  const shades = (n: number): string[] => {
    const found: Material[] = [];
    while (found.length < n) {
      const have = [...job.materials, ...added], next = have.find(m => isTile(m) && sameFace(m, one) && ![one, ...found].some(x => x.color === m.color));
      if (next) found.push(next); else { const made = inColor(one, have); added.push(made); found.push(made); }
    }
    return found.map(m => m.id);
  };
  const rest = type === 'cubes' ? one.laidAs?.pattern === 'cubes' ? [one.id, one.id] /* sold in one color: a second one is mixed in by hand */ : shades(2) : others.map((size, i) => get(size, one, small, i + 1).id);
  const pattern = ((): Pattern => {
    if (type === 'running-bond') return { type, offset: 0.5 };
    if (type === 'random-bond') return { type, least: 0.15, most: 0.33, seed: 1 }; // our own start, within the usual limit for long tile (`longOffset`)
    if (type === 'chevron') return { type, angleDeg: 45 };
    if (type === 'courses') return { type, others: rest, offset: 0.5 };
    if (type === 'cubes') return { type, others: rest };
    if (type === 'octagon-dot' || type === 'pinwheel' || type === 'windmill' || type === 'star-cross' || type === 'basketweave-dot' || type === 'four-sizes') return { type, others: rest };
    return { type };
  })();
  const find = (id: string) => [...job.materials, ...added].find(m => m.id === id)!;
  const layer = onlyFitting({ ...evenly(l), material: one.id, pattern, soldAs: type === l.pattern.type ? l.soldAs : null, ...one.sheet && one !== had ? likeSheet(one) : {} }, find);
  return misfit(layer, find) ? null : { layer, added };
}
