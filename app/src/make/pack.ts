// Fits flat shapes together on sheets by their real outlines.
//
// Each sheet is a grid of small cells. A shape takes every cell it touches, and the shape grown by the gap blocks every cell that
// touches. No piece lies on a blocked cell, so none is closer than the gap (to 0.02 mm); at worst they are a cell or two further apart.
import { bounds, halo, ringArea, type Point, type Ring } from '../core/geometry.ts';

export type Size = [number, number];
/** Where a shape goes: turned by the angle whose cosine and sine are `cos` and `sin`, then moved. In mm from the lower left corner of the sheet. */
export type Spot = { sheet: number; cos: number; sin: number; dx: number; dy: number };
export type Packed = { /** The size of each sheet, and its place in `have`; null for a new one. */ sheets: { size: Size; have: number | null }[]; /** In the order of the shapes; null when it fits on no sheet. */ spots: (Spot | null)[] };

/** The cells from `from` up to `to` in one row. */
type Run = [from: number, to: number];
type Stamp = { cos: number; sin: number; /** Its lower left corner once turned. */ x: number; y: number; width: number; height: number;
  /** The cells it takes, by row from its bottom. */ rows: Run[][]; /** The cells it blocks, starting `reach` cells further left and down. */ blocks: Run[][] };
type Sheet = { size: Size; have: number | null; cell: number; /** Blocked cells by row. */ rows: Run[][]; /** Usable area that is left (mm²). */ free: number;
  /** Where the search for each stamp stopped. What is on a sheet stays, so a shape that comes back never has to look lower. */ from: Map<Stamp, Point | null> };

const EPS = 1e-6;
/** Less of a cell than this is not taken: rounding in the outlines, a few thousandths of a millimetre. */
const HAIR = 0.002;
/** About this many cells over the short side of a sheet. More packs a little closer and takes longer. */
const CELLS = 480;

/** Every cell a shape touches, by row. The shape has its corner at 0, 0. */
function cellsOf(r: Ring, cell: number): Run[][] {
  const height = Math.max(1, Math.ceil(Math.max(...r.map(p => p[1])) / cell - HAIR)), rows: Run[][] = Array.from({ length: height }, () => []), middle: number[][] = Array.from({ length: height }, () => []);
  r.forEach((p, i) => {
    const q = r[(i + 1) % r.length], [a, b] = p[1] <= q[1] ? [p, q] : [q, p], x = (y: number) => b[1] - a[1] < 1e-12 ? a[0] : a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]);
    const flat = b[1] - a[1] < 1e-9, first = Math.max(0, Math.min(height - 1, Math.floor(a[1] / cell + HAIR))), last = Math.max(first, Math.min(height - 1, Math.ceil(b[1] / cell - HAIR) - 1));
    for (let k = first; k <= last; k++) {
      const u = flat ? a[0] : x(Math.max(a[1], k * cell)), v = flat ? b[0] : x(Math.min(b[1], (k + 1) * cell)), from = Math.max(0, Math.floor(Math.min(u, v) / cell + HAIR)), to = Math.ceil(Math.max(u, v) / cell - HAIR);
      if (to > from) rows[k].push([from, to]);
      const m = (k + 0.5) * cell;
      if (a[1] <= m && b[1] > m) middle[k].push(x(m));
    }
  });
  // Between its sides, a row is inside the shape wherever its middle line is.
  middle.forEach((xs, k) => { xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) { const from = Math.max(0, Math.floor(xs[i] / cell + HAIR)), to = Math.ceil(xs[i + 1] / cell - HAIR); if (to > from) rows[k].push([from, to]); } });
  return rows.map(joined);
}
/** Runs in order, with those that touch made one. */
function joined(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const [a, b] of runs.sort((p, q) => p[0] - q[0])) { const last = out[out.length - 1]; if (last && a <= last[1]) last[1] = Math.max(last[1], b); else out.push([a, b]); }
  return out;
}

function stampOf(r: Ring, cos: number, sin: number, cell: number, gap: number): Stamp {
  const turned = (ring: Ring) => ring.map(([x, y]): Point => [x * cos - y * sin, x * sin + y * cos]), own = turned(r), b = bounds([own]);
  const reach = Math.ceil((gap + 0.1) / cell) * cell, move = (ring: Ring, d: number) => ring.map(([x, y]): Point => [x - b.x0 + d, y - b.y0 + d]);
  return { cos, sin, x: b.x0, y: b.y0, width: b.x1 - b.x0, height: b.y1 - b.y0, rows: cellsOf(move(own, 0), cell), blocks: cellsOf(gap ? move(turned(halo(r, gap)), reach) : move(own, 0), cell) };
}

/** The lowest free place for a stamp, and there the one furthest left. Looks no higher than `below`. */
function find(s: Sheet, stamp: Stamp, below: number): Point | null {
  const { rows } = stamp, right = Math.floor((s.size[0] - stamp.width) / s.cell + EPS), top = Math.min(below, Math.floor((s.size[1] - stamp.height) / s.cell + EPS));
  const before = s.from.get(stamp);
  if (right < 0 || top < 0 || before === null) return null;
  let [x, y] = before ?? [0, 0];
  const y0 = y;
  for (; y <= top; y++, x = 0) {
    // Moves right past whatever is in the way, until a whole round of rows has nothing in the way.
    for (let clear = 0, k = 0; clear < rows.length; clear++, k = k + 1 === rows.length ? 0 : k + 1) {
      const taken = s.rows[y + k];
      if (!taken?.length) continue;
      const from = x;
      for (const [a, b] of rows[k]) {
        let low = 0, high = taken.length; // the first run that ends after this part starts
        while (low < high) { const mid = low + high >> 1; if (taken[mid][1] > a + x) high = mid; else low = mid + 1; }
        for (; low < taken.length && taken[low][0] < b + x; low++) x = taken[low][1] - a;
      }
      if (x > right) break;
      if (x !== from) clear = -1;
    }
    if (x <= right) { s.from.set(stamp, [x, y]); return [x, y]; }
  }
  if (y0 > top) return null;
  if (top < below) s.from.set(stamp, null); else s.from.set(stamp, [0, top + 1]);
  return null;
}

/** Rough cells for a large slab, fine ones for a small tile. The gap is a whole number of them where that works out. */
function cellFor([w, h]: Size, gap: number): number {
  const about = Math.max(1, Math.min(w, h) / CELLS), even = gap / Math.ceil(gap / about - EPS);
  return even >= about * 0.6 ? even : about;
}

/** What is to be packed. `along` is a direction in it that is laid along the sheet, or, unless `half` is set, at any multiple of 45 degrees to it.
 *  With `half`, a shape is only turned right round. */
export type Loose = { ring: Ring; along: Point; half?: boolean };
/** `ring` is measured from its first point, `at`, so equal shapes share their stamps wherever they lie. */
type Shape = { ring: Ring; at: Point; area: number; along: Point; half: boolean; /** The same outline has the same key. */ key: string };
const ANGLES = [0, 90, 180, 270, 45, 135, 225, 315], HALF = [0, 180];

function arrange(shapes: Shape[], order: number[], have: Size[], fresh: Size, gap: number, stamps: Map<string, Stamp[]>): Packed {
  const sheets: Sheet[] = [], spots: (Spot | null)[] = shapes.map(() => null);
  const open = (size: Size, from: number | null): Sheet => { const cell = cellFor(size, gap); return { size, have: from, cell, rows: Array.from({ length: Math.ceil(size[1] / cell - EPS) }, () => []), free: size[0] * size[1], from: new Map() }; };
  const stampsOf = (p: Shape, cell: number): Stamp[] => {
    const key = `${cell} ${p.key}`, known = stamps.get(key);
    if (known) return known;
    const made = (p.half ? HALF : ANGLES).map(a => { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180), [u, v] = p.along; return stampOf(p.ring, c * u + s * v, s * u - c * v, cell, gap); });
    stamps.set(key, made);
    return made;
  };
  /** The place where the top of the shape ends up lowest. */
  const put = (s: Sheet, i: number): boolean => {
    if (shapes[i].area > s.free) return false;
    let best: { stamp: Stamp; at: Point; top: number } | null = null;
    for (const stamp of stampsOf(shapes[i], s.cell)) {
      const at = find(s, stamp, best ? Math.floor(best.top - stamp.height / s.cell + EPS) : Infinity);
      if (!at) continue;
      const top = at[1] + stamp.height / s.cell;
      if (!best || top < best.top - EPS || (top < best.top + EPS && at[0] + stamp.width / s.cell < best.at[0] + best.stamp.width / s.cell - EPS)) best = { stamp, at, top };
    }
    if (!best) return false;
    const { stamp, at: [x, y] } = best, reach = Math.ceil((gap + 0.1) / s.cell);
    stamp.blocks.forEach((runs, k) => { const row = y + k - (gap ? reach : 0); if (s.rows[row]) s.rows[row] = joined([...s.rows[row], ...runs.map(([a, b]): Run => [a + x - (gap ? reach : 0), b + x - (gap ? reach : 0)])]); });
    s.free -= shapes[i].area;
    spots[i] = { sheet: sheets.indexOf(s), cos: stamp.cos, sin: stamp.sin, dx: x * s.cell - stamp.x, dy: y * s.cell - stamp.y };
    return true;
  };
  have.forEach((size, i) => sheets.push(open(size, i)));
  for (const i of order) {
    if (sheets.some(s => put(s, i))) continue;
    const s = open(fresh, null);
    sheets.push(s);
    if (!put(s, i)) sheets.pop();
  }
  // Sheets with nothing on them are left out.
  const used = sheets.map((_, n) => n).filter(n => spots.some(p => p?.sheet === n));
  return { sheets: used.map(n => ({ size: sheets[n].size, have: sheets[n].have })), spots: spots.map(p => p && { ...p, sheet: used.indexOf(p.sheet) }) };
}

/** Arranges shapes on the sheets that are there already, in that order, and then on as many new ones as it takes. Tries the largest first
 *  and the widest first, and keeps what takes the least new material. The same input always gives the same result. */
export function pack(rings: Loose[], have: Size[], fresh: Size, gap: number): Packed {
  const shapes = rings.map(({ ring: r, along, half = false }): Shape => {
    const at = r[0], ring = r.map(([x, y]): Point => [x - at[0], y - at[1]]);
    return { ring, at, along, half, area: ringArea(ring), key: (half ? 'half ' : '') + [...ring, along].map(([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`).join(' ') };
  });
  const wide = shapes.map(s => { const x = s.ring.map(p => p[1] * s.along[0] - p[0] * s.along[1]); return Math.max(...x) - Math.min(...x); }), stamps = new Map<string, Stamp[]>();
  let best: Packed = { sheets: [], spots: [] }, least = Infinity;
  for (const by of [shapes.map(s => s.area), wide]) {
    const plan = arrange(shapes, shapes.map((_, i) => i).sort((a, b) => by[b] - by[a] || a - b), have, fresh, gap, stamps), cost = need(plan, shapes);
    if (cost < least - EPS) { best = plan; least = cost; }
  }
  // From where each shape really lies.
  return { sheets: best.sheets, spots: best.spots.map((p, i) => { const [x, y] = shapes[i].at; return p && { ...p, dx: p.dx - x * p.cos + y * p.sin, dy: p.dy - x * p.sin - y * p.cos }; }) };
}
/** New sheets, the last one only up to the top of what is on it. */
function need({ sheets, spots }: Packed, shapes: Shape[]): number {
  const fresh = sheets.filter(s => s.have === null).length;
  if (!fresh) return 0;
  const top = Math.max(...spots.map((p, i) => p?.sheet === sheets.length - 1 ? p.dy + Math.max(...shapes[i].ring.map(([x, y]) => x * p.sin + y * p.cos)) : 0));
  return fresh - 1 + top / sheets[sheets.length - 1].size[1];
}
