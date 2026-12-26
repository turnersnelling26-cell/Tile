// Where flowers, vines, leaves and ground seams of a scrolling vine go (vineArt.ts paints them). Flowers are strewn evenly, vines join them in S curves,
// and whatever is still empty gets a branch that ends in a curl, or a free leaf, whichever fits. Nothing may come nearer to its neighbor than ground stone can be cut.
// Inches, y down, 0, 0 in the middle. Always the same for the same size and number.
import type { P } from './geoArt.ts';
import { hash } from './pictureArtSheet.ts';

export type Style = {
  /** Usual distance between flowers, and their radius from small to large, all in units of the surface. */ apart: number; radius: [number, number];
  /** Width of the vine. */ vine: number; /** Least ground between two things. */ clear: number;
  /** How far a branch turns before it ends (degrees), and how tight its last turn is. */ turns: [number, number]; tight: [number, number];
  /** Ground that is left quiet: no curl starts where the nearest thing is closer than this. A lone leaf still finds room in a little less. */ quiet: number;
  /** Share of the empty places that get a leaf where one fits, its length and how broad it is. */ leaves: number; leaf: [number, number]; broad: number;
  /** How far vines swing out between two flowers (degrees). */ swing: [number, number];
  /** Petals of a flower and how far they lean round (degrees): stems leave between two of them. */ petals: number; lean: number;
};
export type Flower = { x: number; y: number; r: number; turn: number };
export type Vine = { line: P[]; /** Ends in a round bulb. */ bulb: boolean; /** Where it springs from another. */ branch: boolean };
export type Leaf = { from: P; to: P; bend: number };
export type Plan = { flowers: Flower[]; vines: Vine[]; leaves: Leaf[] };

const RAD = Math.PI / 180, far = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Distance to the nearest line drawn so far, on a grid that reaches past the surface. */
class Field {
  readonly d: Float32Array; readonly nx: number; readonly ny: number; readonly W: number; readonly H: number; readonly q: number; readonly most: number;
  constructor(W: number, H: number, q: number, most: number) { this.W = W; this.H = H; this.q = q; this.most = most; this.nx = Math.ceil(2 * W / q); this.ny = Math.ceil(2 * H / q); this.d = new Float32Array(this.nx * this.ny).fill(most); }
  at = (x: number, y: number) => { const i = Math.floor((x + this.W) / this.q), j = Math.floor((y + this.H) / this.q); return i < 0 || j < 0 || i >= this.nx || j >= this.ny ? this.most : this.d[j * this.nx + i]; };
  x = (i: number) => -this.W + (i + 0.5) * this.q;
  y = (j: number) => -this.H + (j + 0.5) * this.q;
  add(line: P[], half: number, reach = this.most): void {
    const { nx, ny, q, d } = this;
    for (const [x, y] of line) {
      const R = reach + half, i0 = Math.max(0, Math.floor((x - R + this.W) / q)), i1 = Math.min(nx - 1, Math.ceil((x + R + this.W) / q)), j0 = Math.max(0, Math.floor((y - R + this.H) / q)), j1 = Math.min(ny - 1, Math.ceil((y + R + this.H) / q));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const v = Math.hypot(this.x(i) - x, this.y(j) - y) - half; if (v < d[j * nx + i]) d[j * nx + i] = v; }
    }
  }
}
/** Points at even steps along a line. */
export function even(line: P[], step: number): P[] {
  const out: P[] = [line[0]]; let left = step;
  for (let i = 1; i < line.length; i++) { let a = line[i - 1]; const b = line[i]; let l = far(a, b); while (l >= left) { const t = left / l; a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; out.push(a); l = far(a, b); left = step; } left -= l; }
  if (far(out.at(-1)!, line.at(-1)!) > step * 0.3) out.push(line.at(-1)!);
  return out;
}
const bezier = (a: P, b: P, c: P, d: P, n: number): P[] => Array.from({ length: n + 1 }, (_, i): P => { const t = i / n, u = 1 - t, f = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]; return [f(0), f(1)]; });
/** A line that starts at a point in a direction and bends by `bend` (per inch) at each part of its length. */
export function grow(from: P, heading: number, long: number, step: number, bend: (t: number) => number): P[];
/** The same, but given up as soon as a point may not be there. */
export function grow(from: P, heading: number, long: number, step: number, bend: (t: number) => number, may: (q: P, i: number) => boolean): P[] | null;
export function grow([x, y]: P, heading: number, long: number, step: number, bend: (t: number) => number, may?: (q: P, i: number) => boolean): P[] | null {
  const n = Math.max(6, Math.round(long / step)), out: P[] = [[x, y]]; let a = heading;
  for (let i = 0; i < n; i++) { const k = bend((i + 0.5) / n) * long / n; a += k / 2; x += Math.cos(a) * long / n; y += Math.sin(a) * long / n; a += k / 2; const q: P = [x, y]; if (may && !may(q, i + 1)) return null; out.push(q); }
  return out;
}
export const leafLine = ({ from: a, to: b, bend }: Leaf, n = 12): P[] => { const m: P = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * bend, (a[1] + b[1]) / 2 + (b[0] - a[0]) * bend]; return Array.from({ length: n + 1 }, (_, i): P => { const t = i / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1]]; }); };
/** Half the width of a leaf along it: almond shaped. */
export const leafWide = (t: number, long: number, broad: number) => long * broad / 2 * Math.sin(Math.PI * t ** 0.86) ** 0.86;

export function plan(w: number, h: number, u: number, s: Style, seed: number): Plan {
  let drawn = 0; const chance = (lo = 0, hi = 1) => lo + (hi - lo) * hash(seed, ++drawn, 77);
  const X = w / 2, Y = h / 2, past = s.apart * 0.62 * u, W = X + past, H = Y + past, wide = s.vine * u, clear = s.clear * u, step = 0.22 * u;
  const field = new Field(W, H, 0.17 * u, 5 * u), flowers: Flower[] = [], vines: Vine[] = [], leaves: Leaf[] = [];
  const inside = (x: number, y: number, by = 0) => Math.abs(x) < X + by && Math.abs(y) < Y + by;

  // Flowers: the best of many places each time, as far from the others as `apart` asks. The first stands off the middle.
  const sizes = [0.95, 0.3, 0.62, 0.1, 0.8, 0.45], sizeOf = (k: number) => (s.radius[0] + (s.radius[1] - s.radius[0]) * sizes[k % sizes.length]) * u;
  /** A flower at the rim is whole, or a good part of one: never a row of petal tips or a strip of ground outside it. */
  const cropped = (x: number, y: number, r: number) => [X - Math.abs(x), Y - Math.abs(y)].every(d => d > r * 1.08 + clear * 1.1 || d < r * 0.46 && d > -r * 0.05 || d < -r * 1.1 - clear);
  for (let k = 0, miss = 0; miss < 260; ) {
    const r = sizeOf(k); let best: P | null = null, least = Infinity;
    for (let c = 0; c < 26; c++) {
      const p: P = flowers.length ? [chance(-W, W), chance(-H, H)] : [X * chance(-0.4, -0.12), Y * chance(-0.45, -0.1)];
      if (!cropped(p[0], p[1], r)) continue;
      const near = Math.min(...flowers.map(f => far(p, [f.x, f.y]) - 0.5 * (r + f.r)), 999), room = (s.apart - s.radius[0] - s.radius[1]) * u + 0.5 * (s.radius[0] + s.radius[1]) * u;
      if (flowers.length && near < room) continue;
      if (near < least) { least = near; best = p; }
    }
    if (!best) { miss += 26; continue; }
    flowers.push({ x: best[0], y: best[1], r, turn: chance(0, 360) }); k++; miss = 0;
  }
  /** Clear of every flower but those named. */
  const heads = new Field(W, H, field.q, field.most); for (const f of flowers) heads.add([[f.x, f.y]], f.r);
  const offFlowers = ([x, y]: P, half: number, not: Flower[] = []) => heads.at(x, y) > half + clear + field.q || flowers.every(f => not.includes(f) || Math.hypot(x - f.x, y - f.y) > f.r * 0.97 + half + clear);
  // Close by from every point of it, further off from every third: there the difference is less than a cell.
  const put = (v: Vine) => { vines.push(v); field.add(v.line, wide / 2, 1.2 * u); field.add(v.line.filter((_, i) => i % 3 === 0 || i === v.line.length - 1), wide / 2); };

  // A stem comes out of a flower between two petals, straight from its middle, so that it grows out of it; and never two of them side by side, or they would run together there.
  const gone = new Map<Flower, number[]>(flowers.map(f => [f, []])), turned = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const gaps = new Map(flowers.map(f => [f, Array.from({ length: s.petals }, (_, k) => (f.turn + (k + 0.5) * 360 / s.petals + s.lean * 0.5 - 2) * RAD)])), free = (f: Flower) => gaps.get(f)!.filter(a => gone.get(f)!.every(b => turned(a, b) > 50 * RAD));
  /** How far a stem is from the nearest seam between two petals (radians) where it comes out: beside a petal it would end in a stump. */
  const stray = (line: P[], f: Flower) => { const q = line.find(q => far(q, [f.x, f.y]) > f.r * 0.9); return q ? Math.min(...gaps.get(f)!.map(a => turned(Math.atan2(q[1] - f.y, q[0] - f.x), a + (s.lean * 0.2 + 2) * RAD))) : 0; };
  // Vines from flower to flower, the nearest first.
  const degree = new Map(flowers.map(f => [f, 0])), group = new Map(flowers.map((f, i) => [f, i]));
  const pairs = flowers.flatMap((a, i) => flowers.slice(i + 1).map(b => ({ a, b, d: Math.hypot(a.x - b.x, a.y - b.y) }))).filter(p => p.d < s.apart * 1.75 * u).sort((p, q) => p.d - q.d);
  for (const { a, b, d } of pairs) {
    if (degree.get(a)! > 2 || degree.get(b)! > 2 || group.get(a) === group.get(b) && chance() < 0.62) continue;
    const dir = Math.atan2(b.y - a.y, b.x - a.x); let best: P[] | null = null, top = -Infinity;
    const fromA = free(a).filter(t => turned(t, dir) < s.swing[1] * RAD), fromB = free(b).filter(t => turned(t, dir + Math.PI) < s.swing[1] * RAD); let out1 = 0, out2 = 0; if (!fromA.length || !fromB.length) continue;
    for (let c = 0; c < 60; c++) {
      const h1 = fromA[Math.floor(chance() * fromA.length)] + chance(-0.1, 0.1), h2 = fromB[Math.floor(chance() * fromB.length)] + chance(-0.1, 0.1), s1 = Math.atan2(Math.sin(h1 - dir), Math.cos(h1 - dir)), s2 = Math.atan2(Math.sin(h2 - dir - Math.PI), Math.cos(h2 - dir - Math.PI)), k1 = chance(0.4, 0.72) * d, k2 = chance(0.4, 0.72) * d;
      const line = even(bezier([a.x, a.y], [a.x + Math.cos(h1) * k1, a.y + Math.sin(h1) * k1], [b.x + Math.cos(h2) * k2, b.y + Math.sin(h2) * k2], [b.x, b.y], 90), step);
      const out = line.filter(p => far(p, [a.x, a.y]) > a.r * 0.8 && far(p, [b.x, b.y]) > b.r * 0.8); let tight = Infinity, room = Infinity;
      for (let i = 4; i + 4 < line.length; i += 2) { const p = line[i - 4], q = line[i], r = line[i + 4], t = Math.abs(Math.atan2((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]), (q[0] - p[0]) * (r[0] - q[0]) + (q[1] - p[1]) * (r[1] - q[1]))); tight = Math.min(tight, 4 * step / (t + 1e-6)); }
      if (tight < 1.9 * u || !out.every(p => { room = Math.min(room, field.at(...p)); return offFlowers(p, wide / 2, [a, b]); }) || room < clear + wide / 2) continue;
      // Along the rim a vine would leave a strip: it crosses the rim or keeps off it.
      const off = Math.max(stray(line, a), stray([...line].reverse(), b)); if (off > 0.2 || skims(out)) continue;
      const score = Math.min(room, 3 * u) / u + Math.min(Math.abs(s1) + Math.abs(s2), 1.9) * 0.9 + Math.min(tight / u, 5) * 0.16 - 9 * Math.max(0, off - 0.08);
      if (score > top) { top = score; best = line; out1 = h1; out2 = h2; }
    }
    if (!best) continue;
    put({ line: best, bulb: false, branch: false }); gone.get(a)!.push(out1); gone.get(b)!.push(out2); degree.set(a, degree.get(a)! + 1); degree.set(b, degree.get(b)! + 1);
    const from = group.get(b)!, to = group.get(a)!; for (const [f, g] of group) if (g === from) group.set(f, to);
  }
  /** Whether a line runs along the rim, so near that ground or vine would be left as a strip there, or only looks in over it. */
  function skims(line: P[]): boolean {
    let run = 0, deep = -1;
    for (const [x, y] of line) {
      const gap = Math.max(Math.abs(x) - X, Math.abs(y) - Y); run = gap > -(wide / 2 + Math.max(0.75, clear)) && gap < wide * 0.6 ? run + 1 : 0; if (run * step > 1.9 * u) return true;
      if (gap < 0) deep = Math.max(deep, -gap); else { if (deep >= 0 && deep < 2.4 * u) return true; deep = -1; }
    }
    return deep >= 0 && deep < 1.6 * u;
  }

  // The emptiest place gets the next curl or leaf, until none fits.
  const blocked = new Uint8Array(field.d.length), roomAt = (x: number, y: number) => Math.min(field.at(x, y), heads.at(x, y));
  const leafLong = () => chance(...s.leaf) * u;
  const tryLeaf = (x: number, y: number): boolean => {
    let best: Leaf | null = null, top = -Infinity;
    for (let c = 0; c < 110; c++) {
      const long = leafLong(), a = chance(0, 2 * Math.PI), cx = x + chance(-1.1, 1.1) * u, cy = y + chance(-1.1, 1.1) * u, dx = Math.cos(a) * long / 2, dy = Math.sin(a) * long / 2, l: Leaf = { from: [cx - dx, cy - dy], to: [cx + dx, cy + dy], bend: chance(-0.16, 0.16) }, mid = leafLine(l);
      if (mid.some((p, i) => !inside(...p, -leafWide(i / (mid.length - 1), long, s.broad) - Math.max(0.85, clear * 1.2)))) continue;
      let room = Infinity; mid.forEach((p, i) => { room = Math.min(room, roomAt(...p) - leafWide(i / (mid.length - 1), long, s.broad)); });
      if (room <= clear * 1.05) continue;
      // Its foot is near a stem and turned to it, so that the short seam between them reads as its stalk; its tip points into the open.
      const foot = roomAt(...l.from), back = roomAt(l.from[0] - Math.cos(a) * 0.5 * u, l.from[1] - Math.sin(a) * 0.5 * u), score = Math.min(room, clear * 1.7) / u - 0.9 * Math.abs(foot / u - 0.95) + 1.5 * Math.min(0.4, (foot - back) / u) + 0.25 * Math.min(2, roomAt(...l.to) / u);
      if (score > top) { top = score; best = l; }
    }
    if (!best) return false;
    const l = best, mid = leafLine(l), long = far(l.from, l.to); leaves.push(l); mid.forEach((p, i) => field.add([p], leafWide(i / (mid.length - 1), long, s.broad))); return true;
  };
  let curls = 0; const sprung: P[] = []; // where branches stand already
  /** Over a leaf: asked where a branch still stands so near its own vine that the field says nothing. */
  const shapes = new Map<Leaf, { long: number; at: { p: P; off: number }[] }>(), shapeOf = (l: Leaf) => { let o = shapes.get(l); if (!o) { const long = far(l.from, l.to); shapes.set(l, o = { long, at: leafLine(l).map((p, i) => ({ p, off: leafWide(i / 12, long, s.broad) + wide / 2 + clear })) }); } return o; };
  const onLeaf = (q: P) => leaves.some(l => { const { long, at } = shapeOf(l); return Math.abs(q[0] - l.from[0]) < long * 1.3 && far(q, l.from) < long * 1.3 && far(q, l.to) < long * 1.3 && at.some(o => far(o.p, q) < o.off); });
  const tryCurl = (x: number, y: number, room: number): boolean => {
    let best: Vine | null = null, top = -Infinity, stem: { a: number; own: Flower[] } | null = null;
    // Places to spring from: along the vines near here, on both sides.
    const roots: { p: P; a: number; k: number; of?: Vine; own: Flower[] }[] = [];
    // Not right where a branch springs itself: two forks in one place are a knot.
    for (const v of vines) for (let i = v.branch ? Math.round(2.4 * u / step) : 5; i < v.line.length - (v.bulb ? Math.round(5.5 * u / step) : 5); i += 3) { const p = v.line[i], d = far(p, [x, y]); if (d > 10 * u || d < 1.2 * u || flowers.some(f => far(p, [f.x, f.y]) < f.r + 1.7 * u) || Math.abs(Math.max(Math.abs(p[0]) - X, Math.abs(p[1]) - Y)) < 1.4 * u || sprung.some(q => far(p, q) < 1.7 * u)) continue; const q = v.line[i + 1], a = Math.atan2(q[1] - p[1], q[0] - p[0]); roots.push({ p, a, k: 0, of: v, own: [] }, { p, a: a + Math.PI, k: 0, of: v, own: [] }); }
    for (const f of flowers) if (far([f.x, f.y], [x, y]) < 9 * u + f.r) for (const a of free(f)) if (turned(a, Math.atan2(y - f.y, x - f.x)) < 1.5) { const o = { p: [f.x + Math.cos(a) * f.r * 0.45, f.y + Math.sin(a) * f.r * 0.45] as P, a, k: 1, own: [f] }; roots.push(o, o, o); }
    if (!roots.length) return false;
    // Three sizes in turn: a wide loop, a small hook and one between. Another size only where the one whose turn it is does not fit well.
    const sizes = [s.tight[1] * 1.6, Math.max(0.8, s.tight[0] * 0.84), (s.tight[0] + s.tight[1]) / 2], turnOf = curls % 3;
    for (let c = 0; c < 420; c++) {
      const root = roots[Math.floor(chance() * roots.length) % roots.length], to = Math.atan2(y - root.p[1], x - root.p[0]), off = Math.atan2(Math.sin(to - root.a), Math.cos(to - root.a));
      if (Math.abs(off) > 2) continue;
      const side = off > 0 ? 1 : -1, size = chance() < 0.6 ? turnOf : Math.floor(chance() * 2.99), end = 1 / (sizes[size] * chance(0.93, 1.07) * u), turn = chance(...s.turns) * RAD, first = 1 / (chance(4.2, 9) * u), p = chance(1.1, 2.6), flip = chance() < 0.5;
      // It leaves along its vine and winds tighter and tighter; or it swings out one way first and curls the other.
      const mean = first + (end - first) / (p + 1), long = turn / mean, out = chance(30, 65) * RAD, k0 = 1 / (chance(2.4, 4) * u), lead = out / k0, all = long + lead;
      const bend = flip ? (t: number) => { const at = t * all; if (at < lead) return side * k0 * Math.min(1, (lead - at) / (0.4 * lead)) * 1.25; const z = (at - lead) / long; return -side * (first + (end - first) * z ** p) * Math.min(1, z / 0.12); } : (t: number) => side * (first + (end - first) * t ** p);
      const { own } = root, soon = (root.k ? 0 : Math.sqrt(2 * (clear + wide) / (flip ? k0 : first)) * 1.12) / step, n = Math.max(6, Math.round((flip ? all : long) / step));
      let room2 = Infinity;
      // First in long steps, which most of them do not outlast.
      if (!grow(root.p, root.a, flip ? all : long, 3 * step, bend, (q, i) => 3 * i <= soon + 3 || field.at(...q) - wide / 2 > clear * 0.6 && heads.at(...q) - wide / 2 > (own.length ? -Infinity : clear * 0.5))) continue;
      // Asked at every step while it grows, because nearly all of those that are tried run into something.
      const line = grow(root.p, root.a, flip ? all : long, step, bend, (q, i) => {
        const bulb = i > n - 2 ? wide * 0.3 : 0; if (own.length && Math.hypot(q[0] - own[0].x, q[1] - own[0].y) < own[0].r * 0.85) return true;
        if (i > soon) { const v = field.at(...q) - wide / 2 - bulb; if (v < clear) return false; room2 = Math.min(room2, v); } else if (onLeaf(q)) return false;
        return offFlowers(q, wide / 2 + bulb, i * step < 3.2 * u ? own : []);
      });
      if (!line) continue; const tip = line.at(-1)!;
      if (skims(line) || root.k && stray(line, own[0]) > 0.17) continue;
      // A fork that the rim cuts through would look like a vine that swells to a wedge there.
      if (root.of) { const fork = line.slice(0, Math.ceil(Math.min(4 * u, soon * step + u) / step)).map(q => inside(...q, wide)); if (fork.some(o => o) && fork.some(o => !o)) continue; }
      // The bulb keeps off its own stem, and is not cut by the rim.
      if (line.some((q, i) => i < line.length - 1.9 * u * 2 / step && far(q, tip) < wide * 1.35 + clear * 0.85) || !inside(...tip, -(wide + Math.max(0.75, clear * 1.1))) && inside(...tip, wide * 1.2)) continue;
      const middle = line.slice(Math.floor(line.length * 0.55)), cx = middle.reduce((n, q) => n + q[0], 0) / middle.length, cy = middle.reduce((n, q) => n + q[1], 0) / middle.length;
      const score = -far([cx, cy], [x, y]) / u + 0.5 * Math.min(room2 / u, 1.6) + 0.12 * Math.min(line.length * step / u, 14) + (size === turnOf ? 0.9 : 0);
      // While it is still beside its own vine, the field cannot tell whether another one is in the way.
      const crowded = () => vines.some(v => v !== root.of && v.line.some((q, i) => i % 2 === 0 && far(q, root.p) < (soon + 6) * step && line.some((o, k) => k <= soon && k % 3 === 0 && far(o, q) < wide + clear)));
      if (score > top && far([cx, cy], [x, y]) < Math.max(room * 1.1, 2 * u) && !crowded()) { top = score; best = { line, bulb: true, branch: true }; stem = root; }
    }
    if (!best) return false; put(best); curls++; for (const f of (stem as unknown as { own: Flower[] }).own) gone.get(f)!.push((stem as unknown as { a: number }).a); sprung.push(best.line[0]); return true;
  };
  const left = Math.max(0, Math.floor((W - X - 0.5 * u) / field.q)), right = field.nx - left;
  for (let k = 0; k < 900; k++) {
    let at = -1, most = Math.min(1.8, s.quiet) * u;
    for (let j = 0; j < field.ny; j++) if (Math.abs(field.y(j)) < Y + 0.5 * u) for (let i = left; i < right; i++) { const k = j * field.nx + i, v = field.d[k]; if (v > most && !blocked[k] && heads.d[k] > most) { most = Math.min(v, heads.d[k]); at = k; } }
    if (at < 0) break;
    const x = field.x(at % field.nx), y = field.y(Math.floor(at / field.nx)), lone = leaves.every(l => far([(l.from[0] + l.to[0]) / 2, (l.from[1] + l.to[1]) / 2], [x, y]) > s.apart * 0.66 * u), leaf = lone && chance() < s.leaves;
    const curl = () => most > s.quiet * u && tryCurl(x, y, most); if (leaf ? tryLeaf(x, y) || curl() : curl() || lone && tryLeaf(x, y)) continue;
    const i0 = at % field.nx, j0 = Math.floor(at / field.nx), r = Math.ceil(0.9 * u / field.q); for (let j = Math.max(0, j0 - r); j <= Math.min(field.ny - 1, j0 + r); j++) for (let i = Math.max(0, i0 - r); i <= Math.min(field.nx - 1, i0 + r); i++) blocked[j * field.nx + i] = 1;
  }
  return { flowers, vines, leaves };
}
