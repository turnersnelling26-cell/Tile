// One tile that changes into another, asked for in plain words (ComposeSecond.tsx): where the line runs, and what the wall has that it could end on. The formula is the one an AI would send to drift_tile.
import type { Drift } from '../core/drift.ts';
import { bounds, type Point } from '../core/geometry.ts';
import type { FieldLayer, Job, Material } from '../core/job.ts';
import { byColor } from '../core/nearColor.ts';
import { asMaterial, calledSize, findProducts, materialType, tileSeries, type Catalog } from '../core/products.ts';
import type { Item, Product } from '../core/catalog.ts';
import { sameFace } from '../core/mix.ts';
import { backOf, onSurface } from '../core/things.ts';
import { toRoom } from '../core/surface.ts';

export const INCH = 25.4;
export type Line = { /** Inches up from the foot of the walls. */ at: number; /** The edge it ends on, by name; null: free on the wall. */ edge: string | null; shape: 'level' | 'slant' | 'curve'; /** -100 to 100: how much, and which way. */ bend: number; /** 0 to 100: how far single tiles stray over the line. */ loose: number; /** The second tile lies above the line, or below it. */ above: boolean };
export type Edge = { name: string; at: number };

/** Level edges on these walls that a change of tile can end on: what stands or hangs there first, then niches and windows. */
export function edgesOf(job: Job, walls: string[]): Edge[] {
  const on = walls.map(id => job.surfaces.find(s => s.id === id)!), foot = Math.min(...on.map(s => toRoom(s, [0, bounds([s.outline]).y0])[2])), tall = Math.max(...on.map(s => { const b = bounds([s.outline]); return b.y1 - b.y0; })), out: Edge[] = [];
  const put = (name: string, mm: number) => { const at = Math.round(mm / INCH * 8) / 8; if (mm > 0.12 * tall && mm < 0.88 * tall && out.length < 4 && !out.some(e => Math.abs(e.at - at) < 1.5 || e.name === name)) out.push({ name, at }); }, low = (n: string) => n.toLowerCase().replace(/,.*$|\s*\d+$/g, '');
  for (const s of on) { const b = bounds([s.outline]), up = toRoom(s, [0, 0])[2] - foot; for (const t of job.things) { const back = backOf(t), [p, q] = [[0, 0], [t.size[0], t.size[2]]].map(c => onSurface(s, toRoom(back, c as Point))), left = Math.min(p[0], q[0]), right = Math.max(p[0], q[0]);
    // What is narrower than 18 in, such as a valve or a lamp, is no edge to end tile on, and what is carried away neither.
    if (/bottle|glass|towel|plant/i.test(t.name) || Math.abs(p[2]) > 300 || Math.abs(q[2]) > 300 || right - left < 18 * INCH || right < b.x0 || left > b.x1) continue; const [y0, y1] = [Math.min(p[1], q[1]) + up, Math.max(p[1], q[1]) + up]; if (y0 < 0.12 * tall) put(`Top of the ${low(t.name)}`, y1); else put(`Under the ${low(t.name)}`, y0); } }
  for (const s of on) { const up = toRoom(s, [0, 0])[2] - foot; for (const o of s.openings) if (o.type === 'niche' || o.type === 'window') { const b = bounds([o.outline]); put(`Top of the ${o.type}`, b.y1 + up); put(`Foot of the ${o.type}`, b.y0 + up); } }
  return out;
}
/** Where the first tile really ends on these walls, inches up; `steps` when its rows are not level, `uneven` when they end higher on one wall than on another. `layers`: as `drift` left them. */
export function endOf(job: Job, layers: Job['layers'], own: FieldLayer, walls: string[], line: Pick<Line, 'at' | 'above'>): number | 'steps' | 'uneven' | null {
  const turn = Math.abs(own.rotationDeg) % 180, type = own.pattern.type; if (!(type === 'grid' && turn % 90 === 0 || type === 'running-bond' && turn === 0)) return 'steps';
  const on = walls.map(id => job.surfaces.find(s => s.id === id)!), foot = Math.min(...on.map(s => toRoom(s, [0, bounds([s.outline]).y0])[2]));
  // A wall that is no higher than the line has no change of tile to speak of.
  const ends = on.flatMap(s => { const l = layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === s.id && !!l.kept); if (!l?.region) return []; const b = bounds([l.region]), up = toRoom(s, [0, 0])[2] - foot, room = l.edgeJoint + 1; if (bounds([s.outline]).y1 + up < (line.at + 1) * INCH) return []; return [(line.above ? b.y1 - room : b.y0 + room) + up]; });
  return !ends.length ? null : Math.max(...ends) - Math.min(...ends) < 6 ? ends[0] / INCH : 'uneven';
}
const n = (v: number) => String(Math.round(v * 1000) / 1000);
/** `h`: height of the walls, inches. */
export function asked(l: Line, surfaces: string[], h: number): Pick<Drift, 'surfaces' | 'where' | 'unit'> {
  const line = l.shape === 'level' || !l.bend ? n(l.at) : l.shape === 'slant' ? `(${n(l.at)} + ${n(h * 0.0045 * l.bend)} * (x / w - 0.5))` : `(${n(l.at)} + ${n(h * 0.0016 * l.bend)} * cos(6.283 * (x / w - 0.25)))`, far = h * 0.0016 * l.loose;
  return { surfaces, unit: INCH, where: far ? `smooth(${l.above ? `${n(far)}, ${n(-far)}` : `${n(-far)}, ${n(far)}`}, y - ${line})` : `y ${l.above ? '<' : '>'} ${line}` };
}

export type Second = { p: Product; i: Item; m: Material; /** Series and size. */ tile: string; name: string };
/** So much (mm, 1/8 in) a setter levels with mortar; tile further apart in thickness is left out. */
const LEVEL = 3.2, MOST = 16;
/** Real tile of another size or shape near a color, that of the same series first; veins beside plain glaze, and another finish, come later. */
export function secondTiles(catalog: Catalog, color: string, own: Material, wet: boolean): Second[] {
  const line = catalog.products.find(p => p.id === own.product), kin = (p: Product) => Number(!!line && p.maker === line.maker && tileSeries(p) === tileSeries(line));
  const all = byColor(findProducts(catalog, { text: '', shelf: 'tile', suits: wet ? ['wet'] : [] }).filter(f => f.product.kind === 'tile'), color, 2).filter((x, i) => x.gap < 20 && i < 60);
  return all.flatMap(x => { const own1 = x.items.map(i => ({ i, m: asMaterial(catalog, x.product, i, 'second') })).filter(({ i, m }) => materialType(x.product, i) && m.shape === 'rectangle' && !m.motif && !sameFace(m, own) && Math.abs(m.thickness - own.thickness) <= LEVEL && Math.min(...m.size) > 1.8 * INCH && Math.min(...m.size) < 8.5 * INCH && Math.max(...m.size) < 17 * INCH);
    // A size that is clearly another one, but no slab: the usual tile to change into is a plain 3 x 6 to 4 x 12.
    const [best] = own1.sort((a, b) => Math.abs(Math.log(a.m.size[0] * a.m.size[1] / 30000)) - Math.abs(Math.log(b.m.size[0] * b.m.size[1] / 30000))); if (!best) return []; const size = calledSize(best.i);
    return [{ p: x.product, ...best, name: best.i.name.split(',')[0], tile: `${x.product.maker} ${tileSeries(x.product)}${size ? `, ${size}` : ''}`, gap: x.gap + (best.m.veins.amount > 0 && !own.veins.amount ? 12 : 0) + (best.m.finish === own.finish ? 0 : 3) }];
  }).sort((a, b) => kin(b.p) - kin(a.p) || a.gap - b.gap).slice(0, MOST);
}
