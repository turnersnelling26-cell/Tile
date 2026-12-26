// Blooms from edge to edge: big flowers that overlap, run into each other and are cut off by the edges, with no ground at all. They are drawn as lines are:
// petal over petal from the back to the front, and every region between two lines is one piece. The stone carries the picture, so all of a design is one quiet
// family of marbles and neighbors differ only a little. The flowers are ours, put together by rule; another `way` is another garden of the same flower.
//
// A flower is drawn upright in its own measure: its foot at 0, 0, y up, about 1 from the foot to its top.
import type { P, Piece } from './geoArt.ts';
import { art, type PictureArt } from './pictureArt.ts';
import { clamp, hash, lerp, Sheet, smooth } from './pictureArtSheet.ts';

const RAD = Math.PI / 180;
/** What a petal is in the flower. It says which stones suit it. */
type Role = 'front' | 'inner' | 'back' | 'skirt' | 'bud' | 'deep' | 'leaf';
type Petal = { r: Role; p: P[] };
/** Chance that stays the same for one flower: `rnd(3)` is its third number, 0 to 1, and `off(3, 5)` a number from -5 to 5. */
type Luck = { rnd: (n: number) => number; off: (n: number, most: number) => number };
type Flower = (l: Luck) => Petal[];

// ---------------------------------------------------------------- petals
/** Gives an outline soft uneven lobes, `deep` high and about `long` apart, where `much` lets it: petals are smooth at their foot and ruffled at their rim. */
function ruffle(ring: P[], deep: number, long: number, seed: number, much: (x: number, y: number) => number): P[] {
  const n = ring.length, at = [0]; for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; at.push(at[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const turns = Math.max(3, Math.round(at[n] / long)), sign = Math.sign(ring.reduce((s, [x, y], i) => { const [a, b] = ring[(i + 1) % n]; return s + x * b - a * y; }, 0)) || 1;
  return ring.map(([x, y], i): P => {
    const a = ring[(i + n - 2) % n], b = ring[(i + 2) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = at[i] / at[n] * turns, k = Math.floor(t);
    // Lobes of their own height and place: broad and round outward, short and tight inward.
    const u = t - k + 0.22 * Math.sin(2 * Math.PI * t / turns * 3 + seed), lobe = Math.abs(Math.sin(Math.PI * u)) ** 0.75, high = lerp(0.45, 1.25, lerp(hash(seed, k % turns), hash(seed, (k + 1) % turns), t - k)), d = deep * high * (1.7 * lobe - 1) * much(x, y) * sign;
    return [x + (b[1] - a[1]) / l * d, y - (b[0] - a[0]) / l * d];
  });
}
type Form = { /** Broadest here, 0 at the foot and 1 at the tip. */ belly?: number; /** How round the tip is: 1 pointed, 0.4 broad. */ tip?: number; /** Bends to its left by this share of its length. */ bend?: number; ruffled?: number; every?: number; /** A little tip that turns over, to one side. */ hook?: number; seed?: number };
/** A petal that grows from a point, towards `deg` (90 is up). */
function petal([fx, fy]: P, deg: number, long: number, wide: number, { belly = 0.6, tip = 0.6, bend = 0, ruffled = 0, every = 0.13, hook = 0, seed = 1 }: Form = {}): P[] {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD), p = Math.log(0.5) / Math.log(belly), N = 34, left: P[] = [], right: P[] = [];
  for (let i = 0; i <= N; i++) {
    const t = (1 - Math.cos(Math.PI * i / N)) / 2, half = wide / 2 * Math.sin(Math.PI * t ** p) ** lerp(0.95, tip, smooth(0.35, 0.85, t)), mid = bend * long * 4 * t * (1 - t) + hook * long * smooth(0.6, 1, t) ** 2;
    const put = (o: number): P => { const u = t * long, v = mid + o; return [fx + u * c - v * s, fy + u * s + v * c]; };
    left.push(put(half)); if (i && i < N) right.push(put(-half));
  }
  const ring = [...left, ...right.reverse()];
  return ruffled ? ruffle(ring, ruffled, every, seed, (x, y) => smooth(0.3, 0.62, ((x - fx) * c + (y - fy) * s) / long)) : ring;
}
/** One of the petals that stand round the heart of a flower: from its middle out to `r`, between two angles, flattened as a round is seen from the side. */
function cup([x, y]: P, r: number, from: number, to: number, { ruffled = 0, every = 0.12, seed = 1, flat = 1, round = 0.35 }: { ruffled?: number; every?: number; seed?: number; flat?: number; /** How much it bulges in its middle. */ round?: number } = {}): P[] {
  const N = 40, rim = Array.from({ length: N + 1 }, (_, i): P => { const t = i / N, a = lerp(from, to, t) * RAD, d = r * (1 - round + round * Math.sin(Math.PI * t) ** 0.55); return [x + d * Math.cos(a), y + d * flat * Math.sin(a)]; });
  const ring: P[] = [...rim, [x, y]];
  return ruffled ? ruffle(ring, ruffled, every, seed, (a, b) => smooth(0.5, 0.75, Math.hypot(a - x, (b - y) / flat) / r)) : ring;
}
/** A broad petal from the middle of an open flower: one side long and curved, its outer rim round with a few waves. */
function broad([x, y]: P, r: number, mid: number, span: number, ruffled: number, seed: number): P[] {
  const at = (d: number, a: number): P => { const turned = (mid + a + 26 * Math.sin(Math.PI * d / r)) * RAD; return [x + d * Math.cos(turned), y + d * Math.sin(turned)]; }, side = [0.12, 0.24, 0.36, 0.48, 0.58, 0.67].map(u => u * r), N = 40;
  const rim = Array.from({ length: N + 1 }, (_, i): P => { const t = i / N; return at(r * (0.74 + 0.26 * Math.sin(Math.PI * t) ** 0.6), span * (t - 0.5)); });
  return ruffle([[x, y], ...side.map(d => at(d, -span / 2)), ...rim, ...side.reverse().map(d => at(d, span / 2))], ruffled, 0.2, seed, (a, b) => smooth(0.66, 0.86, Math.hypot(a - x, b - y) / r));
}
const oval = ([x, y]: P, a: number, b: number, deg = 0): P[] => Array.from({ length: 36 }, (_, i): P => { const t = i / 36 * 2 * Math.PI, u = a * Math.cos(t), v = b * Math.sin(t), c = Math.cos(deg * RAD), s = Math.sin(deg * RAD); return [x + u * c - v * s, y + u * s + v * c]; });
/** A leaf in two halves, with its rib as the joint between them. */
function leaf(foot: P, deg: number, long: number, wide: number, bend: number): Petal[] {
  const ring = petal(foot, deg, long, wide, { belly: 0.45, tip: 1, bend }), half = 34;
  const rib = Array.from({ length: half + 1 }, (_, i): P => { const t = (1 - Math.cos(Math.PI * i / half)) / 2, u = t * long, v = bend * long * 4 * t * (1 - t); return [foot[0] + u * Math.cos(deg * RAD) - v * Math.sin(deg * RAD), foot[1] + u * Math.sin(deg * RAD) + v * Math.cos(deg * RAD)]; });
  return [{ r: 'leaf', p: ring }, { r: 'leaf', p: [...ring.slice(0, half + 1), ...rib.slice(1, -1).reverse()] }];
}
const O: P = [0, 0];

// ---------------------------------------------------------------- flowers, from the back to the front
/** Ruffled petals stand in rows about a small heart high in the flower; long smooth ones rise before them, and all of it gathers at one foot. */
const peony: Flower = ({ rnd, off }) => {
  const C: P = [off(1, 0.05), 0.65 + off(2, 0.03)], s = Math.floor(rnd(0) * 1e6), f = 0.026, big = off(20, 0.04), tipped = off(7, 24);
  const rim = (r: Role, far: number, from: number, to: number, k: number, every = 0.17): Petal => ({ r, p: cup([C[0], C[1] - 0.04], far, from + off(k, 6), to + off(k + 1, 6), { ruffled: f, every, seed: s + k, flat: 0.92, round: 0.3 }) });
  return [
    { r: 'back', p: petal(O, 150 + off(3, 5), 0.92, 0.5, { belly: 0.66, tip: 0.5, bend: -0.12, ruffled: f, every: 0.2, seed: s }) },
    { r: 'back', p: petal(O, 30 + off(4, 5), 0.9, 0.5, { belly: 0.66, tip: 0.5, bend: 0.12, ruffled: f, every: 0.2, seed: s + 1 }) },
    rim('back', 0.47, 92, 172, 30), rim('back', 0.45, 0, 100, 32),
    rim('inner', 0.34, 128, 226, 34, 0.14), rim('inner', 0.33, -40, 58, 36, 0.14), rim('front', 0.32, 46, 138, 38, 0.14),
    rim('deep', 0.225, 78, 212, 5, 0.12), rim('inner', 0.225, -34, 96, 9, 0.12),
    { r: 'front', p: petal(O, 47 + off(8, 4), 0.8 + big, 0.38, { belly: 0.62, tip: 0.55, bend: 0.14, ruffled: 0.016, every: 0.24, seed: s + 7 }) },
    { r: 'front', p: petal(O, 126 + off(17, 4), 0.78 - big, 0.4, { belly: 0.6, tip: 0.8, bend: -0.14, hook: -0.02 }) },
    { r: 'inner', p: oval([C[0], C[1] - 0.02], 0.118, 0.142, tipped) }, { r: 'bud', p: oval([C[0] + 0.005, C[1] + 0.005], 0.066, 0.088, tipped) },
    { r: 'deep', p: petal(O, 96 + off(15, 3), 0.56, 0.24, { belly: 0.64, tip: 0.85, bend: -0.05 }) },
    { r: 'front', p: petal(O, 73 + off(16, 3), 0.55, 0.25, { belly: 0.62, tip: 0.85, bend: 0.08, hook: 0.03 }) },
    { r: 'inner', p: petal(O, 158 + off(19, 5), 0.47, 0.16, { belly: 0.6, tip: 0.75, bend: -0.17 }) },
    { r: 'front', p: petal(O, 24 + off(21, 5), 0.5, 0.18, { belly: 0.6, tip: 0.75, bend: 0.17 }) },
  ];
};
/** Four to six broad petals that lap over each other right to the middle, with a ruffled collar about a small disc. */
const poppy: Flower = ({ rnd, off }) => {
  const C: P = [0, 0.42], s = Math.floor(rnd(0) * 1e6), n = 4 + Math.floor(rnd(1) * 2.4), start = rnd(2) * 360, lean = rnd(3) * 360, small = 0.92 + 0.26 * rnd(4);
  // The flower is turned a little away: on that side its petals are shorter. The first one is laid on last and shows whole.
  const petals = Array.from({ length: n }, (_, i): Petal => { const a = start + 360 / n * (i + off(5 + i, 0.12)) + (i ? 0 : 7), far = 0.55 * (1 + 0.16 * Math.cos((a - lean) * RAD)) * (1 + off(12 + i, 0.07)), span = 360 / n + 34;
    return { r: i % 3 === 1 ? 'inner' : i === 0 ? 'back' : 'front', p: broad(C, far, a, span, 0.022, s + i) }; });
  return [...petals, { r: 'deep', p: ruffle(oval(C, 0.145 * small, 0.126 * small, start), 0.012, 0.12, s, () => 1) }, { r: 'bud', p: oval([C[0] + off(20, 0.012), C[1] + off(21, 0.012)], 0.076 * small, 0.066 * small, start) }];
};
/** Two rows of narrow pointed petals in a fan, those of the front row before the gaps of the one behind, as a water lily is seen from the bank. */
const lotus: Flower = ({ rnd, off }) => {
  const turn = off(1, 5), row = (r: Role, at: number[], long: number, wide: number): Petal[] => [...at].sort((a, b) => Math.abs(b) - Math.abs(a)).map(a => ({ r, p: petal(O, 90 + a + turn * Math.abs(a) / 90, long * (1 - 0.0016 * Math.abs(a)), wide, { belly: 0.58, tip: 0.95, bend: -a / 90 * 0.13 }) }));
  return [...row('back', [-78, -47, -16, 16, 47, 78], 0.98, 0.3), ...row(rnd(2) < 0.5 ? 'inner' : 'front', [-64, -32, 0, 32, 64], 0.72, 0.27)];
};
/** Round petals wound one behind the next about a heart that lies off the middle, as the flower is turned to one side. */
const rose: Flower = ({ rnd, off }) => {
  const start = rnd(2) * 360, aside = rnd(4) * 360, tilt = 0.06 + 0.2 * rnd(5), flat = 1 - 0.9 * tilt, n = 11, out: Petal[] = [], to: P = [Math.cos(aside * RAD), Math.sin(aside * RAD)], C: P = [to[0] * tilt * 0.6, 0.5 + to[1] * tilt * 0.6];
  const turned = (ring: P[]): P[] => ring.map(([x, y]): P => { const u = (x - C[0]) * to[0] + (y - C[1]) * to[1]; return [x + (flat - 1) * u * to[0], y + (flat - 1) * u * to[1]]; });
  for (let i = n - 1; i >= 0; i--) {
    // They wind round and grow as they go out, and most of all on the side that opens to the eye.
    const t = i / (n - 1), a = start + i * 137, r = 0.15 + 0.42 * t ** 0.85, wide = lerp(178, 108, t) + off(10 + i, 10), c: P = [C[0] - to[0] * tilt * 0.75 * t, C[1] - to[1] * tilt * 0.75 * t];
    out.push({ r: i > 7 ? 'back' : i > 4 ? 'front' : i % 2 ? 'inner' : 'deep', p: turned(cup(c, r * (1 + off(30 + i, 0.06)), a - wide / 2, a + wide / 2, { round: 0.32, ...i > 6 ? { ruffled: 0.016, every: 0.34, seed: i + Math.floor(rnd(3) * 1e5) } : {} })) });
  }
  return [...out, { r: 'inner', p: turned(oval(C, 0.125, 0.115, start)) }, { r: 'bud', p: turned(petal([C[0] - 0.08 * Math.cos(start * RAD), C[1] - 0.08 * Math.sin(start * RAD)], start, 0.2, 0.145, { belly: 0.55, tip: 0.6, bend: 0.12 })) }];
};
/** An easy closed line through a few points. */
const through = (at: P[]): P[] => at.flatMap((b, i) => { const n = at.length, a = at[(i + n - 1) % n], c = at[(i + 1) % n], d = at[(i + 2) % n]; return Array.from({ length: 8 }, (_, k): P => { const t = k / 8, f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); return [f(0), f(1)]; }); });
/** One leaf rolled into a funnel that flares to a wide lip with a curled tip, and a slim finger standing in it, over long split leaves. */
const calla: Flower = ({ rnd, off }) => {
  const u = off(3, 0.04), side = rnd(20) < 0.5 ? 1 : -1;
  return [
    ...leaf([0.03, 0.05], 28 + off(1, 9), 0.95, 0.34, 0.12), ...leaf([-0.03, 0.05], 158 + off(2, 9), 0.9, 0.33, -0.13), ...leaf([0, 0.02], 90 + side * (112 + off(5, 9)), 0.6, 0.26, side * 0.12),
    { r: 'back', p: through([[-0.33, 0.6], [-0.36, 0.74], [-0.25, 0.89], [-0.06, 0.96 + u], [0.07, 1.03 + u], [0.2, 1.13 + u], [0.19, 1 + u], [0.3, 0.87], [0.38, 0.73], [0.33, 0.6], [0.12, 0.42], [-0.12, 0.42]]) },
    { r: 'deep', p: through([[-0.23, 0.6], [-0.17, 0.68], [-0.05, 0.75], [0.07, 0.83], [0.16, 0.95 + u], [0.19, 0.8], [0.21, 0.68], [0.2, 0.56], [0.05, 0.42], [-0.1, 0.45]]) },
    { r: 'bud', p: petal([0.03, 0.38], 84 + off(4, 6), 0.35, 0.095, { belly: 0.6, tip: 0.5, bend: 0.05 }) },
    { r: 'front', p: through([[-0.03, -0.04], [-0.05, 0.14], [-0.13, 0.34], [-0.26, 0.5], [-0.35, 0.63], [-0.2, 0.61], [-0.06, 0.53], [0.1, 0.5], [0.24, 0.55], [0.35, 0.63], [0.27, 0.47], [0.14, 0.32], [0.06, 0.14], [0.04, -0.04]]) },
  ];
};

// ---------------------------------------------------------------- the lines
/** Draws every joint again as one long easy line. The grid leaves small steps in lines that lie nearly level or upright, and they show in a flower this large. Pieces on
 *  both sides of a line share its points, so each line is smoothed once for the two of them; where three meet, and at the rim, nothing moves. */
function silk(pieces: Piece[], w: number, h: number, soft = 0.6): Piece[] {
  const name = ([x, y]: P) => `${x.toFixed(6)},${y.toFixed(6)}`, near = new Map<string, Set<string>>(), step = soft / 3, tie = (a: string, b: string) => near.set(a, (near.get(a) ?? new Set()).add(b));
  for (const { p } of pieces) p.forEach((a, i) => { const m = name(a), n = name(p[(i + 1) % p.length]); tie(m, n); tie(n, m); });
  const rim = ([x, y]: P) => Math.abs(Math.abs(x) - w / 2) < 1e-6 || Math.abs(Math.abs(y) - h / 2) < 1e-6, node = (a: P) => rim(a) || near.get(name(a))!.size !== 2, done = new Map<string, P[]>();
  const weights = Array.from({ length: 19 }, (_, k) => Math.exp(-(((k - 9) * step / soft) ** 2) / 2)), sum = weights.reduce((a, b) => a + b, 0);
  const smoothed = (line: P[], closed: boolean): P[] => {
    let long = 0; const at = [0]; for (let i = 1; i < line.length; i++) at.push(long += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const n = Math.max(2, Math.round(long / step)); if (n < 4) return line;
    let k = 0; const even = Array.from({ length: n + 1 }, (_, i): P => { const d = long * i / n; while (k < line.length - 2 && at[k + 1] < d) k++; const t = clamp((d - at[k]) / (at[k + 1] - at[k] || 1)); return [lerp(line[k][0], line[k + 1][0], t), lerp(line[k][1], line[k + 1][1], t)]; });
    // Past its ends a line goes on turned about them, so that it still ends where it did.
    const get = (l: P[], i: number, j: 0 | 1): number => closed ? l[(i % n + n) % n][j] : i < 0 ? 2 * l[0][j] - l[Math.min(n, -i)][j] : i > n ? 2 * l[n][j] - l[Math.max(0, 2 * n - i)][j] : l[i][j];
    const once = (l: P[]) => l.map((_, i): P => [0, 1].map(j => weights.reduce((a, v, q) => a + v * get(l, i + q - 9, j as 0 | 1), 0) / sum) as P), a = once(even), b = once(a), out = a.map((p, i): P => [2 * p[0] - b[i][0], 2 * p[1] - b[i][1]]);
    if (!closed) { out[0] = line[0]; out[n] = line.at(-1)!; }
    const keep = new Uint8Array(n + 1), go: [number, number][] = closed ? [[0, n >> 1], [n >> 1, n]] : [[0, n]]; keep[0] = keep[n] = 1; if (closed) keep[n >> 1] = 1;
    while (go.length) { const [i, j] = go.pop()!, [ax, ay] = out[i], [bx, by] = out[j], l = Math.hypot(bx - ax, by - ay) || 1; let far = 0.006, m = -1; for (let q = i + 1; q < j; q++) { const d = Math.abs((bx - ax) * (out[q][1] - ay) - (by - ay) * (out[q][0] - ax)) / l; if (d > far) { far = d; m = q; } } if (m > 0) { keep[m] = 1; go.push([i, m], [m, j]); } }
    return out.filter((_, i) => keep[i]);
  };
  return pieces.map(({ s, p }) => {
    const from = p.findIndex(node), n = p.length;
    if (from < 0) return { s, p: smoothed([...p, p[0]], true).slice(0, -1) };
    const ring: P[] = []; let line: P[] = [p[from]];
    for (let i = 1; i <= n; i++) {
      const q = p[(from + i) % n]; line.push(q); if (!node(q)) continue;
      const back = name(line[0]) > name(q) || name(line[0]) === name(q) && name(line[1]) > name(line.at(-2)!), way = back ? [...line].reverse() : line, key = way.length > 2 ? name(way[0]) + name(way[1]) + name(way.at(-1)!) : '';
      let ready = done.get(key); if (!ready) { ready = line.every(rim) ? way : smoothed(way, false); if (key) done.set(key, ready); }
      ring.push(...(back ? [...ready].reverse() : ready).slice(0, -1)); line = [q];
    }
    return { s, p: ring };
  });
}

// ---------------------------------------------------------------- the garden
type Garden = {
  flower: Flower; /** Height of a flower in inches on a surface of about 60 x 60 in. */ size: number; /** The middle of the flower above its foot. */ heart: number;
  /** How close they stand, in flowers. */ apart: number; /** The way they lean: degrees at a place, both from -1 to 1. */ lean: (x: number, y: number) => number; loose: number; /** Sizes of the flowers: the least, the most, and the share of large ones. */ sizes?: [number, number, number];
  /** Petals of the flower behind, or leaves, that fill what is between. */ between: 'petals' | 'both' | 'pads'; ruffled: number; /** Stones that a flower keeps to, one of these sets for each. */ moods?: string[][];
  /** Stones for each role, and how much each is wanted. */ stones: Partial<Record<Role, Record<string, number>>> & { front: Record<string, number> };
};
/** What petals leave between them is often a crumb. Each goes whole to the neighbor it touches most, and rather to what lies behind than to a petal in front, which would lose its line. */
function settle(sheet: Sheet, roles: Role[], loose: number, least: number): void {
  const { nx, ny } = sheet, cell = sheet.cx * sheet.cy, stack = new Int32Array(nx * ny), behind = (r: Role) => r === 'skirt' || r === 'leaf';
  for (let round = 0; round < 4; round++) {
    const { lab } = sheet, seen = new Uint8Array(lab.length), found: { cells: number[]; role: Role; own: number; to: Map<number, number> }[] = [], most = new Map<number, number>();
    for (let p0 = 0; p0 < lab.length; p0++) {
      if (seen[p0]) continue;
      const l = lab[p0], cells: number[] = [], to = new Map<number, number>(); let top = 0; stack[top++] = p0; seen[p0] = 1;
      while (top) { const p = stack[--top], i = p % nx; cells.push(p); for (const q of [i ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, p - nx, p + nx < lab.length ? p + nx : -1]) { if (q < 0) continue; const b = lab[q]; if (b === l) { if (!seen[q]) { seen[q] = 1; stack[top++] = q; } } else if (b >= 0) to.set(b, (to.get(b) ?? 0) + 1); } }
      most.set(l, Math.max(most.get(l) ?? 0, cells.length)); found.push({ cells, role: l < 0 ? 'skirt' : roles[l], own: l, to });
    }
    let moved = false;
    for (const { cells, role, own, to } of found.sort((a, b) => a.cells.length - b.cells.length)) {
      if (own >= 0 && cells.length * cell >= (behind(role) ? loose : role === 'bud' ? 0 : least)) continue;
      const best = [...to].map(([b, n]) => [b, n * (roles[b] === 'skirt' ? 3 : roles[b] === 'leaf' ? role === 'leaf' ? 3 : 0.7 : roles[b] === 'back' ? 1.6 : roles[b] === 'bud' ? 0.01 : 1)]).sort((a, b) => b[1] - a[1])[0];
      if (best) { for (const p of cells) lab[p] = best[0]; moved = true; }
    }
    if (!moved) break;
  }
  // A part of a petal that shows on the other side of what lies on it is a piece of its own, with a stone of its own.
  const { lab } = sheet, seen = new Uint8Array(lab.length), first = new Set<number>();
  for (let p0 = 0; p0 < lab.length; p0++) {
    const l = lab[p0]; if (seen[p0] || l < 0) continue;
    let n = l; if (first.has(l)) { n = sheet.add('snow'); roles[n] = roles[l]; } first.add(l);
    const cells: number[] = []; let top = 0; stack[top++] = p0; seen[p0] = 1;
    while (top) { const p = stack[--top], i = p % nx; cells.push(p); for (const q of [i ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, p - nx, p + nx < lab.length ? p + nx : -1]) if (q >= 0 && lab[q] === l && !seen[q]) { seen[q] = 1; stack[top++] = q; } }
    if (n !== l) for (const p of cells) lab[p] = -2 - n;
  }
  for (let p = 0; p < lab.length; p++) if (lab[p] < -1) lab[p] = -2 - lab[p];
}
/** A piece longer than a shop can handle would be sawn straight through. It is parted here along a curve instead, as one petal lies over the next. */
const HANDLED = 21.5;
function part(sheet: Sheet, roles: Role[]): void {
  const { lab, nx, stones } = sheet, cells: number[][] = stones.map(() => []); lab.forEach((l, p) => { if (l >= 0) cells[l].push(p); });
  cells.forEach((all, l) => {
    const at = (p: number): P => [sheet.x(p % nx), sheet.y(Math.floor(p / nx))]; let x = 0, y = 0; for (const p of all) { const [a, b] = at(p); x += a / all.length; y += b / all.length; }
    let xx = 0, yy = 0, xy = 0; for (const p of all) { const [a, b] = at(p); xx += (a - x) ** 2; yy += (b - y) ** 2; xy += (a - x) * (b - y); }
    const turn = Math.atan2(2 * xy, xx - yy) / 2, c = Math.cos(turn), s = Math.sin(turn), along = (p: number): P => { const [a, b] = at(p); return [(a - x) * c + (b - y) * s, (b - y) * c - (a - x) * s]; };
    let low = Infinity, high = -Infinity; for (const p of all) { const u = along(p)[0]; low = Math.min(low, u); high = Math.max(high, u); }
    if (high - low <= HANDLED) return;
    const n = sheet.add('snow'); roles[n] = roles[l]; for (const p of all) { const [u, v] = along(p); if (u + 0.035 * v * v > (low + high) / 2 + 1) lab[p] = n; }
  });
}
function garden(w: number, h: number, way: number, g: Garden, id: number): Piece[] {
  const [little, large, often] = g.sizes ?? [0.86, 1.18, 0.4], sizeOf = (n: number) => { const a = hash(seed, n, 13), b = hash(seed, n, 19); return b < often || !n ? lerp((little + large) / 2, large, a) : lerp(little, (little + large) / 2, a); };
  const sheet = new Sheet(w, h), seed = id * 1000 + way, S = g.size * clamp((Math.sqrt(w * h) / 60) ** 0.35, 0.78, 1.28), over = 0.42 * S;
  // Each stands as near to the others as its size lets it, somewhere: close, but in no rows.
  const spots: { x: number; y: number; s: number }[] = [], tries = Math.ceil(500 + 60 * w * h / S / S), first = { x: (hash(seed, 1) - 0.5) * w * 0.7, y: (hash(seed, 2) - 0.5) * h * 0.7 };
  const any = Array.from({ length: tries }, (_, i) => ({ x: (hash(seed, i, 11) - 0.5) * (w + 2 * over), y: (hash(seed, i, 12) - 0.5) * (h + 2 * over), s: 1 }));
  for (let next: { x: number; y: number } | null = first; next;) {
    spots.push({ ...next, s: sizeOf(spots.length) });
    const s = sizeOf(spots.length); let best = Infinity; next = null;
    for (const c of any) { let near = Infinity, sum = 0, ok = true; for (const o of spots) { const d = Math.hypot(c.x - o.x, c.y - o.y) / ((s + o.s) / 2 * g.apart * S); if (d < 1) { ok = false; break; } near = Math.min(near, d); sum += Math.max(0, 1.7 - d); } if (ok && near - 0.12 * sum < best) { best = near - 0.12 * sum; next = c; } }
  }
  const roles: Role[] = [], mood: (string[] | undefined)[] = [], paint = (list: Petal[], at: P, turn: number, size: number, flip: boolean, keep?: string[]) => { const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD); for (const { r, p } of list) { mood[sheet.stones.length] = keep; roles[sheet.stones.length] = r; sheet.piece('snow', p.map(([x, y]): P => { const X = (flip ? -x : x) * size, Y = -(y - g.heart) * size; return [at[0] + X * c - Y * s, at[1] + X * s + Y * c]; })); } };
  const luck = (n: number): Luck => ({ rnd: k => hash(seed, n, 100 + k), off: (k, most) => (2 * hash(seed, n, 100 + k) - 1) * most });
  const blooms = spots.map((o, n) => ({ ...o, n, turn: g.lean(o.x / w * 2, o.y / h * 2) + (hash(seed, n, 14) * 2 - 1) * g.loose, flip: hash(seed, n, 15) < 0.5 }));
  // What is between comes first and so lies behind: each flower has a last row of broad loose petals, whole ones over those of the flower behind it.
  const heart: P = [0, g.heart], reach = 0.5 * g.apart + 0.34, order = [...blooms].sort((a, b) => hash(seed, a.n, 18) - hash(seed, b.n, 18));
  // On a pond these are broad round pads, which all lie level.
  if (g.between === 'pads') for (const o of order) for (let i = 0; i < 3; i++) { const l = luck(o.n + 500 + 100 * i), a = 120 * (i + l.rnd(0)) * RAD, far = 0.6 * S, r = lerp(0.46, 0.62, l.rnd(1)) * S; roles[sheet.stones.length] = 'skirt'; sheet.piece('snow', oval([o.x + far * Math.cos(a), o.y + far * Math.sin(a)], r, 0.72 * r)); }
  else for (const o of order) { const m = 5, l = luck(o.n + 500); for (let i = 0; i < m; i++) paint([{ r: 'skirt', p: petal(heart, 360 / m * (i + l.rnd(0) + l.off(i + 1, 0.2)), reach * (0.95 + 0.25 * l.rnd(i + 10)), 0.74, { belly: 0.7, tip: 0.5, bend: 0.1, ruffled: g.ruffled, every: 0.24, seed: seed + o.n * 9 + i }) }], [o.x, o.y], o.turn, S * o.s, o.flip); }
  // Where most is left between the flowers a leaf or a pointed petal grows from under one of them, and its tip ends in the open.
  const open: { x: number; y: number; d: number }[] = [], fine = S / 14;
  for (let y = -h / 2; y <= h / 2; y += fine) for (let x = -w / 2; x <= w / 2; x += fine) open.push({ x, y, d: Math.min(...spots.map(o => (Math.hypot(x - o.x, y - o.y) - 0.47 * S * o.s) / S)) });
  const gaps: typeof open = []; for (const c of open.sort((a, b) => b.d - a.d)) if (c.d > 0.1 && gaps.every(o => Math.hypot(o.x - c.x, o.y - c.y) > 0.55 * S)) gaps.push(c);
  if (g.between !== 'pads') gaps.reverse().forEach((c, n) => {
    const from = [...blooms].sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[Math.floor(hash(seed, n, 41) * 2.99) % blooms.length], dx = c.x - from.x, dy = c.y - from.y, l = Math.hypot(dx, dy) || 1, start = Math.max(0, 0.3 * S * from.s), long = l - start + (c.d + 0.06) * S, wide = Math.min(0.5 * long, (0.2 + 1.1 * c.d) * S), bend = (hash(seed, n, 42) < 0.5 ? -1 : 1) * lerp(0.08, 0.15, hash(seed, n, 43)), deg = -Math.atan2(dy, dx) / RAD;
    if (long < 0.3 * S || long > 1.2 * S) return;
    const at: P = [from.x + dx / l * start, from.y + dy / l * start], up = (list: Petal[]) => { for (const { r, p } of list) { roles[sheet.stones.length] = r; sheet.piece('snow', p.map(([x, y]): P => [at[0] + x, at[1] - y])); } };
    up(g.between === 'petals' ? [{ r: 'skirt', p: petal(O, deg, long, wide, { belly: 0.56, tip: 0.85, bend }) }] : leaf(O, deg, long, wide, bend));
  });
  // No leaf of one lies on the bloom of another.
  const flowers = order.map(o => ({ o, all: g.flower(luck(o.n)) }));
  for (const green of [true, false]) for (const { o, all } of flowers) paint(all.filter(q => (q.r === 'leaf') === green), [o.x, o.y], o.turn, S * o.s, o.flip, g.moods?.[Math.floor(hash(seed, o.n, 44) * g.moods.length)]);

  settle(sheet, roles, 0.026 * S * S, 0.0115 * S * S); part(sheet, roles);
  // The stones: the largest pieces choose first, each what suits its role and no neighbor has, and what there is too little of so far.
  const { lab, nx, ny } = sheet, size = new Float64Array(sheet.stones.length), beside = sheet.stones.map(() => new Map<number, number>());
  for (let p = 0; p < lab.length; p++) { const a = lab[p]; if (a < 0) continue; size[a]++; for (const q of [p % nx < nx - 1 ? p + 1 : p, p + nx < nx * ny ? p + nx : p]) { const b = lab[q]; if (b >= 0 && b !== a) { beside[a].set(b, (beside[a].get(b) ?? 0) + 1); beside[b].set(a, (beside[b].get(a) ?? 0) + 1); } } }
  const has = new Map<Role, Map<string, number>>(), got: (string | null)[] = sheet.stones.map(() => null);
  for (const n of [...size.keys()].sort((a, b) => size[b] - size[a])) {
    const role = roles[n], wish = g.stones[role] ?? g.stones.front, mine = has.get(role) ?? new Map<string, number>(), all = [...mine.values()].reduce((a, b) => a + b, 0) + size[n], total = Object.values(wish).reduce((a, b) => a + b, 0), rim = [...beside[n].values()].reduce((a, b) => a + b, 0) || 1;
    let best = '', least = Infinity;
    Object.entries(wish).forEach(([stone, much], k) => { let same = 0; for (const [b, l] of beside[n]) if (got[b] === stone) same += l; const cost = 2.2 * same / rim + ((mine.get(stone) ?? 0) + size[n]) / all / (much / total) * 0.55 + 0.5 * hash(seed, n, 30 + k) + (mood[n] && role !== 'bud' && role !== 'deep' && !mood[n]!.includes(stone) ? 1.6 : 0); if (cost < least) { least = cost; best = stone; } });
    got[n] = best; mine.set(best, (mine.get(best) ?? 0) + size[n]); has.set(role, mine);
  }
  sheet.stones = got.map(s => s!);
  return silk(sheet.cut(0.52, Math.max(1.1, 0.0062 * S * S)), w, h);
}

// ---------------------------------------------------------------- the list
const WAYS = 24;
let made = 0;
const bloom = (id: string, name: string, words: string, g: Garden, shelf: PictureArt['shelf'] = 'flowers'): PictureArt => { const n = ++made; return art(id, name, shelf, ['wall', 'panel', 'floor'], [30, 30], words, (w, h, way) => garden(w, h, way, g, n), { line: 'dark', ways: WAYS }); };
export const BLOOM_ART: PictureArt[] = [
  bloom('garden-rose', 'Garden roses', 'Round roses wound petal over petal about a small heart, in cream, blush and white marble, for a bedroom wall or a tub surround.', {
    flower: rose, size: 19, heart: 0.5, apart: 0.97, sizes: [0.8, 1.45, 0.3], lean: (x, y) => 30 * x + 20 * y, loose: 60, between: 'both', ruffled: 0.014,
    stones: { front: { ivory: 4, snow: 4, petal: 2.5 }, inner: { snow: 3, rosato: 1.6, ivory: 3 }, back: { paonazzo: 4, ivory: 3, snow: 2 }, deep: { rosato: 2, silver: 2, petal: 2 }, bud: { silver: 2, taupe: 1 }, skirt: { silver: 3, ivory: 3, paonazzo: 2 }, leaf: { silver: 3, taupe: 2.5 } } }),
  bloom('water-lily', 'Water lilies', 'Lilies with two rows of narrow pointed petals in white, cream and blush marble over quiet gray-green stone, for a shower or a pool wall.', {
    flower: lotus, size: 25, heart: 0.42, apart: 0.98, sizes: [0.74, 1.14, 0.4], lean: (x, y) => 16 * Math.sin(3 * x + y), loose: 24, between: 'pads', ruffled: 0, moods: [['snow', 'paonazzo'], ['petal', 'ivory'], ['snow', 'ivory']],
    stones: { front: { snow: 6, petal: 2, ivory: 2 }, inner: { snow: 4, petal: 3, ivory: 1.5 }, back: { paonazzo: 3, petal: 3, snow: 2, ivory: 2 }, skirt: { mist: 1 } } }),
  bloom('peony-wall', 'Peony wall', 'Big ruffled peonies in white, cream and warm gray marble that overlap from edge to edge, for a shower wall or behind a tub.', {
    flower: peony, size: 24, heart: 0.5, apart: 1.03, sizes: [0.86, 1.12, 0.4], lean: (x, y) => 24 * Math.sin(2 * x + 1.3 * y), loose: 42, between: 'petals', ruffled: 0.022,
    stones: { front: { snow: 5, paonazzo: 4, silver: 1.5, ivory: 1.5 }, inner: { snow: 4, silver: 1.5, ivory: 2.5, paonazzo: 2 }, back: { paonazzo: 4, ivory: 3, silver: 1.5, snow: 3 }, deep: { silver: 4, taupe: 1.5, ivory: 1.5 }, bud: { silver: 2, taupe: 1 }, skirt: { silver: 5, ivory: 1.6, paonazzo: 1, taupe: 2 } } }),
  bloom('poppy-meadow', 'Poppy meadow', 'Wide crumpled poppies seen from a little above, in blush, white and warm gray marble, for a powder room or a shower wall.', {
    flower: poppy, size: 21, heart: 0.42, apart: 0.95, sizes: [0.75, 1.2, 0.4], lean: (x, y) => 20 * x - 16 * y, loose: 60, between: 'petals', ruffled: 0.02,
    moods: [['petal', 'rosato'], ['snow', 'paonazzo', 'ivory'], ['snow', 'petal', 'ivory']],
    stones: { front: { petal: 4, snow: 4, rosato: 2.2, ivory: 2 }, inner: { rosato: 2, ivory: 3, petal: 2, snow: 2 }, back: { snow: 3, paonazzo: 3, petal: 3, rosato: 1 }, deep: { taupe: 3, silver: 1.5 }, bud: { graphite: 1 }, skirt: { silver: 4, ivory: 3, taupe: 0.8 } } }),
  bloom('night-calla', 'Night callas', 'White calla lilies that flare from a slim stem to a wide curled lip, over long split leaves in gray-green and dark gray stone, for a wall that is seen by lamplight.', {
    flower: calla, size: 24, heart: 0.55, apart: 0.86, sizes: [0.85, 1.1, 0.4], lean: (x, y) => -26 * Math.sin(1.5 * x + 0.8 * y), loose: 44, between: 'both', ruffled: 0,
    stones: { front: { snow: 4, paonazzo: 1.5 }, back: { paonazzo: 3, snow: 4 }, deep: { silver: 2, taupe: 1 }, bud: { ivory: 1 }, skirt: { graphite: 2, mist: 1 }, leaf: { mist: 4, silver: 1, graphite: 1 } } }),
];
