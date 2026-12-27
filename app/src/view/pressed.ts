// Patterns that are pressed into tile and not printed on it: the areas of a motif, or rounds, that stand out of the face with sloping sides, so that light and shadow draw them. The motif is
// that of the flat drawing (core/motifs.ts), so both show the same tile turned and cut the same way. For 3D and pictures only: cuts, thickness and lists take the face as flat. No browser.
import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2 } from 'three';
import { surfaceOf } from '../core/finishes.ts';
import { intersect, offset, signedArea, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { isShaped, type Material } from '../core/job.ts';
import { bearsMotif, colorAt, motifOn } from '../core/motifs.ts';
import { STARTS, type Solid } from './solid.ts';

/** How far a pressed pattern stands out where nobody measured it, and rounds (mm); never more than this share of the tile. Makers' pages do not say it: our own, by eye. */
const STANDS = 2.2, ROUNDS = 2, MOST = 0.3, /** `USUAL_RELIEF.dots` in core/looks.ts: a start for a shaded face, too low to be seen in true depth. */ SHADED = 0.4;
/** Smaller tile than this (mm, its short side) keeps a plain face: its pattern would be finer than a pixel. The sides of a pattern slope by this much for each mm of height, and its third color stands this much lower. */
const LEAST = 40, SLOPES = 1.25, LOWER = 0.65;
/** Even light, as in a white shower, draws no relief at all on a matte face, where the eye still finds it by the shade at its foot. So the foot takes this share of the light away, and the pattern keeps this much of the tone it has in the flat drawing. By eye. */
const SHADE = 0.34, TONE = 0.6;
/** mm. */
const APART = 0.12;
/** How wide a round is as a share of its place; its corners, fewer where a wall has more than `MANY` rounds; and the shade at its foot, less than that of a pattern because its glaze and its curve show it already. */
const FILLS = 0.78, CORNERS = 26, FEWER = 14, MANY = 2500, FOOT = 0.16;

/** `motif`: the tile is of one color and its pattern is in the surface, as `ownMotif` in core/looks.ts takes it by the same words. `dots`: raised rounds. */
const kindOf = (m: Material): 'motif' | 'dots' | null => isShaped(m) || surfaceOf(m) === 'glass' || Math.min(...m.size) < LEAST ? null : m.motif ? bearsMotif(m) && (m.finish === 'textured' || /\bripple\b/i.test(m.name)) ? 'motif' : null : m.bumps === 'dots' && m.shape === 'rectangle' && m.relief.height > 0 ? 'dots' : null;
/** How far the pattern of a tile stands out of its face (mm), 0 for tile that is flat or printed. Its highest points are the thickness of the tile. */
export function pressedBy(m: Material): number {
  const kind = kindOf(m); if (!kind) return 0;
  return Math.min(kind === 'motif' ? m.relief.height || STANDS : m.relief.height === SHADED ? ROUNDS : m.relief.height, m.thickness * MOST);
}
/** The tile without what is built, for the body under it. */
export const groundOf = (m: Material): Material => kindOf(m) === 'dots' ? { ...m, bumps: undefined, relief: { ...m.relief, height: 0 } } : m;

type Item = Pick<Solid, 'color' | 'slab'> & { whole: Ring; shape: Poly; turn?: number };
/** What stands out of one tile, from the first corner of the tile (mm): spots with their height over the face, the way they look, how light they are for red, green and blue, and the corners of the triangles. */
type Stamp = { at: number[]; normal: number[]; tone: number[]; index: number[] };
const unit = (x: number, y: number, z: number): [number, number, number] => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };

/** One area with sloping sides. Where it is narrow the sides are steeper, and into a point it runs out flat. At the rim of the piece, `edge`, it is cut off straight, so that it runs on over the joint. */
function embossed(s: Stamp, shape: Poly, high: number, first: Point, tone: number[], edge: Poly, steep = 1): void {
  const { outer, holes } = shape, [ox, oy] = first, begun = [s.at.length, s.index.length];
  const rings = [outer, ...holes].map((r, k) => { const own = r.filter((p, i) => { const q = r[(i + r.length - 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02; }); return signedArea(own) > 0 === !k ? own : own.toReversed(); }).filter(r => r.length > 2); if (!rings.length || signedArea(rings[0]) < 1) return;
  const wide = high * SLOPES * steep, sides = rings.flatMap(r => r.map((p, i) => [p, r[(i + 1) % r.length]] as const));
  const rim = [edge.outer, ...edge.holes].flatMap(r => r.map((p, i) => [p, r[(i + 1) % r.length]] as const)), near = ([x, y]: Point, [a, b]: readonly [Point, Point]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.abs((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) / l < 0.03; };
  // How far it is across, from a corner straight in.
  const across = ([x, y]: Point, u: number, v: number): number => { let t = Infinity; for (const [a, b] of sides) { const dx = b[0] - a[0], dy = b[1] - a[1], d = u * dy - v * dx; if (Math.abs(d) < 1e-9) continue; const far = ((a[0] - x) * dy - (a[1] - y) * dx) / d, on = ((a[0] - x) * v - (a[1] - y) * u) / d; if (far > 0.01 && far < t && on >= 0 && on <= 1) t = far; } return t; };
  const tops: Point[][] = [], top: number[][] = [];
  for (const r of rings) {
    const out = r.map((p, i) => { const q = r[(i + 1) % r.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l] as Point; }), cut = r.map((p, i) => rim.some(e => near(p, e) && near(r[(i + 1) % r.length], e)));
    const ways = r.map((p, i): [number, number, number] => {
      const k = (i + r.length - 1) % r.length, a = out[k], b = out[i]; if (cut[i] && cut[k]) return [0, 0, 0];
      if (cut[i] !== cut[k]) { const [from, by] = cut[i] ? [a, b] : [b, a], c = from[0] * by[0] + from[1] * by[1], sin = Math.sqrt(Math.max(0.01, 1 - c * c)), [u, v] = [-(from[0] - c * by[0]) / sin, -(from[1] - c * by[1]) / sin], d = Math.min(wide * Math.min(1.6, 1 / sin), across(p, u, v) * 0.4); return [u, v, d]; }
      const l = Math.hypot(a[0] + b[0], a[1] + b[1]), [u, v] = l < 1e-6 ? [-b[0], -b[1]] : [-(a[0] + b[0]) / l, -(a[1] + b[1]) / l], room = across(p, u, v), d = Math.min(wide * Math.min(1.6, 2 / Math.max(l, 0.1)), room * 0.4);
      return [u, v, d];
    });
    // From corner to corner the slope gets no wider than the way between them, or its side would fold over itself.
    const n = r.length, hold = (i: number, j: number, side: number) => { if (!cut[side]) ways[i][2] = Math.min(ways[i][2], ways[j][2] + 0.7 * Math.hypot(r[i][0] - r[j][0], r[i][1] - r[j][1])); };
    for (let k = 0; k < 2 * n; k++) hold((k + 1) % n, k % n, k % n); for (let k = 2 * n; k > 0; k--) hold((k - 1) % n, k % n, (k - 1) % n);
    const ring = r.map(([x, y], i): Point => [x + ways[i][0] * ways[i][2], y + ways[i][1] * ways[i][2]]), own = r.map((_, i) => cut[i] && cut[(i + n - 1) % n] ? -1 : wide ? high * Math.min(1, ways[i][2] / wide / 0.5) : high), z = own.map((v, i) => { const beside = Math.max(own[(i + 1) % n], own[(i + n - 1) % n]); return v >= 0 ? v : beside < 0 ? high : beside; });
    tops.push(ring); top.push(z);
    r.forEach((p, i) => {
      const j = (i + 1) % r.length, [nx, ny] = out[i], n = cut[i] ? [nx, ny, 0] : unit(nx, ny, SLOPES), soft = cut[i] ? n : unit(nx * 0.45, ny * 0.45, SLOPES), foot = cut[i] ? 1 : 1 - SHADE, at = s.at.length / 3;
      s.at.push(p[0] - ox, p[1] - oy, 0, r[j][0] - ox, r[j][1] - oy, 0, ring[j][0] - ox, ring[j][1] - oy, z[j], ring[i][0] - ox, ring[i][1] - oy, z[i]); s.normal.push(...n, ...n, ...soft, ...soft); for (const k of [foot, foot, 1, 1]) s.tone.push(...tone.map(v => v * k)); s.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
    });
  }
  const flat = tops.map(r => r.map(p => new Vector2(...p))), at = s.at.length / 3, z = top.flat(); tops.flat().forEach(([x, y], i) => { s.at.push(x - ox, y - oy, z[i]); s.normal.push(0, 0, 1); s.tone.push(...tone); });
  const spots = tops.flat(), size = (r: Ring) => Math.abs(signedArea(r)); let covers = 0;
  for (const [a, b, c] of ShapeUtils.triangulateShape(flat[0], flat.slice(1))) { s.index.push(at + a, at + b, at + c); covers += size([spots[a], spots[b], spots[c]]); }
  // Where a hole comes to the outline in a point, the two slopes can cross, and the top would close over the hole: drawn once more with steeper sides, at last with upright ones and a hair inside, where hole and outline are apart.
  if (steep && Math.abs(covers - tops.slice(1).reduce((t, r) => t - size(r), size(tops[0]))) > 0.01 * covers + 0.5) { s.at.length = s.normal.length = s.tone.length = begun[0]; s.index.length = begun[1]; if (steep > 0.3) embossed(s, shape, high, first, tone, edge, steep * 0.4); else for (const p of offset([shape], -APART)) embossed(s, p, high, first, tone, edge, 0); }
}

/** Rounds in even rows over the whole tile, each a flat dome. A cut goes through them. */
function rounds(s: Stamp, whole: Ring, shape: Poly, spacing: number, high: number, corners: number): void {
  const o = whole[0], [e, f] = [whole[1], whole[3]].map(p => [p[0] - o[0], p[1] - o[1]] as Point), [w, h] = [e, f].map(p => Math.hypot(...p)), n = Math.max(1, Math.round(w / spacing)), m = Math.max(1, Math.round(h / spacing)), r = Math.min(w / n, h / m) / 2 * FILLS;
  const base = Array.from({ length: corners }, (_, i): Point => [Math.cos(2 * Math.PI * i / corners), Math.sin(2 * Math.PI * i / corners)]), sides = [shape.outer, ...shape.holes].flatMap(q => q.map((p, i) => [p, q[(i + 1) % q.length]] as const));
  const clear = ([x, y]: Point) => sides.every(([a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y) > r; });
  const inside = ([x, y]: Point) => sides.reduce((yes, [a, b]) => (a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] ? !yes : yes, false);
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
    const u = (i + 0.5) / n, v = (k + 0.5) / m, mid: Point = [o[0] + e[0] * u + f[0] * v, o[1] + e[1] * u + f[1] * v];
    const spot = ([x, y]: Point) => { const [dx, dy] = [(x - mid[0]) / r, (y - mid[1]) / r], t = Math.min(1, dx * dx + dy * dy), k = 2 * high / r; s.at.push(x - o[0], y - o[1], high * (1 - t)); s.normal.push(...unit(dx * k, dy * k, 1)); for (let i = 0; i < 3; i++) s.tone.push(1 - FOOT * t * t); return s.at.length / 3 - 1; };
    const ring = (by: number) => base.map(([x, y]): Point => [mid[0] + x * r * by, mid[1] + y * r * by]);
    if (clear(mid)) {
      if (!inside(mid)) continue;
      const c = spot(mid), a = ring(0.55).map(spot), b = ring(1).map(spot);
      base.forEach((_, q) => { const j = (q + 1) % corners; s.index.push(c, a[q], a[j], a[q], b[q], b[j], a[q], b[j], a[j]); });
    } else for (const [near, far] of [[0, 0.55], [0.55, 1]] as const) base.forEach((_, q) => {
      const j = (q + 1) % corners, [a, b] = [ring(near), ring(far)], part: Ring = near ? [a[q], b[q], b[j], a[j]] : [mid, b[q], b[j]];
      for (const p of intersect([{ outer: part, holes: [] }], [shape])) { const own = signedArea(p.outer) > 0 ? p.outer : p.outer.toReversed(), at = own.map(spot); for (const [x, y, z] of ShapeUtils.triangulateShape(own.map(p => new Vector2(...p)), [])) s.index.push(at[x], at[y], at[z]); }
    });
  }
}

/** All that stands out of these pieces, in one mesh from the face at `face` (mm off the wall) up. `ease`: how far the edge of a tile is rounded, which stays free. Tiles that lie and are cut alike are worked out once. */
export function pressedSolids(m: Material, items: Item[], face: number, ease: number, lean?: (p: Point, z: number) => Point): BufferGeometry {
  const kind = kindOf(m), high = pressedBy(m), made = new Map<string, Stamp>(), ground = m.motif && new Color(m.motif.colors[0]).toArray();
  const corners = kind === 'dots' && items.length * Math.max(1, Math.round(m.size[0] / m.relief.spacing)) * Math.max(1, Math.round(m.size[1] / m.relief.spacing)) < MANY ? CORNERS : FEWER;
  const stamps = items.map(({ whole, shape, turn }) => {
    const [ox, oy] = whole[0], key = [whole, shape.outer, ...shape.holes].map(r => r.map(([x, y]) => `${Math.round((x - ox) * 20)},${Math.round((y - oy) * 20)}`).join(' ')).join('|') + `|${turn ?? 0}`, had = made.get(key); if (had) return had;
    const s: Stamp = { at: [], normal: [], tone: [], index: [] }; made.set(key, s);
    for (const inner of offset([shape], -Math.max(0.05, ease))) if (kind === 'dots') rounds(s, whole, inner, m.relief.spacing, high, corners);
      else for (const { color, shape } of motifOn(m, { whole, shape: inner, cut: true, turn }) ?? []) embossed(s, shape, high * (m.motif!.colors.length > 2 && color === colorAt(m.motif!.colors, 2) ? LOWER : 1), whole[0], new Color(color).toArray().map((v, i) => 1 + (v / Math.max(ground![i], 0.002) - 1) * TONE), inner);
    return s;
  });
  // Counted first: a wall of small tile has hundreds of thousands of numbers, which would take long to add one by one.
  const count = stamps.reduce((t, s) => t + s.at.length / 3, 0), index = new Uint32Array(stamps.reduce((t, s) => t + s.index.length, 0)), full = (n: number, wanted: unknown) => wanted ? new Float32Array(count * n) : null, starts: number[] = [];
  const position = full(3, true)!, normal = full(3, true)!, colors = full(3, items[0]?.color), uv = full(2, items[0]?.slab), tangent = full(4, items[0]?.slab); let v = 0, k = 0;
  items.forEach(({ whole, color, slab }, q) => {
    const { at, normal: n, tone, index: own } = stamps[q], [ox, oy] = whole[0], from = v; starts.push(from);
    for (let i = 0; i < at.length; i += 3, v++) {
      const x = at[i] + ox, y = at[i + 1] + oy, z = face + at[i + 2], j = 3 * v; if (lean) { const p = lean([x, y], z); position[j] = p[0] / 1000; position[j + 1] = p[1] / 1000; } else { position[j] = x / 1000; position[j + 1] = y / 1000; }
      position[j + 2] = z / 1000; for (let c = 0; c < 3; c++) { normal[j + c] = n[i + c]; if (colors) colors[j + c] = Math.min(1, color![c] * tone[i + c]); }
      if (uv) { const p = slab!.at([x, y]); uv[2 * v] = p[0]; uv[2 * v + 1] = p[1]; tangent![4 * v] = slab!.along[0]; tangent![4 * v + 1] = slab!.along[1]; tangent![4 * v + 3] = 1; }
    }
    for (const i of own) index[k++] = from + i;
  });
  const g = new BufferGeometry(), put = (name: string, all: Float32Array | null, n: number) => { if (all) g.setAttribute(name, new BufferAttribute(all, n)); }; STARTS.set(g, starts);
  put('position', position, 3); put('normal', normal, 3); put('color', colors, 3); put('uv', uv, 2); put('tangent', tangent, 4); g.setIndex(new BufferAttribute(index, 1));
  return g;
}
