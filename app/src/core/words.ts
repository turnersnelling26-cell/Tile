// Small pieces of wording that both the screens and the printed sheets use.
import type { Build, FieldLayer, Material, Pattern } from './job.ts';

export const plural = (n: number, one: string, many = one === 'box' ? 'boxes' : one + 's') => `${n} ${n === 1 ? one : many}`;
export const money = (n: number, currency: string) => `${currency}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
/** What a price is for. */
export const perWords = (m: Material, per = m.price?.per): string => ({ piece: m.sheet ? 'sheet' : 'piece', pack: m.pack.kind, sqft: 'sq ft', m2: 'm²', ft: 'ft', m: 'm' })[per ?? 'pack'];
/** Maker and item number, as they are said when ordering. */
export const madeBy = (m: { maker: string; sku?: string }): string => [m.maker, m.sku ? `item ${m.sku}` : ''].filter(Boolean).join(', ');
/** What each kind of material is called. */
export const KIND_WORDS: Record<Material['type'], string> = { tile: 'Tile', stone: 'Stone', glass: 'Glass', set: 'Tile set or sheet', grout: 'Grout', mortar: 'Mortar', sealant: 'Sealant', waterproofing: 'Waterproofing', strip: 'Trim or band' };

/** The makers whose systems the build-up behind the tile can use. */
export const SYSTEM_NAMES: Record<Build['system'], string> = { schluter: 'Schluter', laticrete: 'LATICRETE', custom: 'Custom Building Products', mapei: 'MAPEI' };

const PATTERNS: Record<string, string> = { grid: 'straight joints', 'random-bond': 'uneven rows', 'fish-scale': 'fish scales', 'star-cross': 'star and cross', 'octagon-dot': 'octagon and dot', round: 'penny rounds', pebble: 'pebbles', 'four-sizes': 'four sizes', courses: 'rows of different tile' };
/** How tile is laid, as it is told to a client. */
export const patternWords = (p: Pattern): string => {
  if (p.type !== 'running-bond') return PATTERNS[p.type] ?? p.type.replaceAll('-', ' ');
  const n = Math.round(p.offset * 100);
  if (!(n % 100)) return PATTERNS.grid;
  return `rows offset ${n === 50 ? 'by half' : n === 33 || n === 67 ? 'by a third' : n === 25 || n === 75 ? 'by a quarter' : `${n}%`}`;
};

/** The same for tile that lies on a surface: long tile set on end has columns and no rows. */
export const laidWords = (l: FieldLayer, tile?: Material): string => {
  const said = patternWords(l.pattern), turn = ((l.rotationDeg % 180) + 180) % 180, long = tile?.shape === 'rectangle' && Math.max(...tile.size) > Math.min(...tile.size) * 1.05;
  if (!tile || !long || l.pattern.type !== 'grid' && l.pattern.type !== 'running-bond') return said;
  const [w, h] = tile.size, end = Math.abs(turn - 90) < 1 ? w > h : (turn < 1 || turn > 179) && h > w; if (!end) return said;
  // Rows of tile that is taller than wide are still rows; turned by a quarter, its rows stand up and are columns.
  return l.pattern.type === 'running-bond' && l.pattern.offset % 1 ? turn < 1 || turn > 179 ? `set upright, ${said}` : `set upright, ${said.replace(/^rows/, 'columns')}` : 'set upright, straight joints';
};

/** Sorts names that follow each other and start with the same words into groups of at least three, as a long list of surfaces is easier to read:
 *  "Shower floor", "Shower back wall", "Shower niche, sill" become Shower: floor, back wall, niche, sill. `title` is empty for a name on its own. */
export function grouped<T extends { name: string }>(items: T[]): { title: string; items: { item: T; short: string }[] }[] {
  // “Bath 1” and “Bath 2” are two rooms, not parts of a bath.
  const words = (x: T) => x.name.split(' '), first = (x: T) => { const [a, b = ''] = words(x), n = b.replace(/,$/, ''); return /^\d+$/.test(n) ? `${a} ${n}` : a; }, out: { title: string; items: { item: T; short: string }[] }[] = [];
  for (let i = 0; i < items.length;) {
    let n = i + 1;
    while (n < items.length && first(items[n]) === first(items[i])) n++;
    const run = items.slice(i, n);
    i = n;
    if (run.length < 3) { out.push(...run.map(item => ({ title: '', items: [{ item, short: item.name }] }))); continue; }
    let same = 0;
    while (run.every(x => words(x).length > same && words(x)[same].replace(/,$/, '') === words(run[0])[same].replace(/,$/, ''))) same++;
    const rest = (x: T) => { const w = words(x).slice(same).join(' '); return w ? w[0].toUpperCase() + w.slice(1) : x.name; };
    out.push({ title: words(run[0]).slice(0, same).join(' ').replace(/,$/, ''), items: run.map(item => ({ item, short: rest(item) })) });
  }
  return out;
}

/** Where the weights of old walls and new floors are from. Here, because the files that use it need each other. */
export const WEIGHT_SOURCE = 'Boise Cascade Technical Note GE-1, Weights of Building Materials (2020), which takes most of them from ASCE 7-16, Table C3.1-1a';
