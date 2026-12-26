// Geometric opus sectile, drawn by rule for any rectangle: whole repeats that end cleanly at all four edges, with a border that takes up the
// difference. The construction principles are centuries old (guilloche, quincunx, star lattices from polygons in contact); the drawings are ours.
//
// As in any inlay design: inches, y down, 0, 0 in the middle. Later pieces lie on top of earlier ones, which is how one strap passes over another.
import type { InlayDesign, Part } from './inlayDesign.ts';
import { flame, fans, eclipse, meander, sunrise } from './geoArt2.ts';

export type Family = 'cosmatesque' | 'roman' | 'islamic' | 'deco' | 'modern';
export type GeoArt = {
  id: string; name: string; family: Family;
  /** One plain sentence for the picker, what it looks like and where it suits. */ words: string;
  /** Where it is meant for. */ suits: ('floor' | 'wall' | 'panel')[];
  /** Least width and height in inches at which it still reads and has no piece too small. */ least: [number, number];
  make: (w: number, h: number) => InlayDesign;
};
export type P = [number, number];
/** A piece of a stone, by the engine's name of the stone. */
export type Piece = { s: string; p: P[] };

// ---------------------------------------------------------------- tools
const RAD = Math.PI / 180;
/** The point at a distance and an angle (degrees, clockwise on the drawing) from another. */
export const polar = ([x, y]: P, r: number, deg: number): P => [x + r * Math.cos(deg * RAD), y + r * Math.sin(deg * RAD)];
/** Points along an arc. They stand at the same angles for every arc round one middle, so pieces on both sides of it share them. */
export function arc(c: P, r: number, from: number, to: number): P[] {
  const STEP = 3, out = [polar(c, r, from)];
  for (let k = Math.floor(from / STEP + 1e-6) + 1; k * STEP < to - 1e-6; k++) if (k * STEP - from > 0.5 && to - k * STEP > 0.5) out.push(polar(c, r, k * STEP));
  return [...out, polar(c, r, to)];
}
export const sector = (c: P, r0: number, r1: number, from: number, to: number): P[] => [...arc(c, r1, from, to), ...(r0 ? arc(c, r0, from, to).reverse() : [c])];
export const round = (c: P, r: number): P[] => arc(c, r, 0, 360).slice(0, -1);
export const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const areaOf = (p: P[]) => Math.abs(p.reduce((n, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return n + x * b - a * y; }, 0)) / 2;
/** What of a shape lies in a rectangle. */
export function clip(p: P[], x0: number, y0: number, x1: number, y1: number): P[] {
  const cut = (ring: P[], axis: 0 | 1, at: number, sign: 1 | -1): P[] => ring.flatMap((a, i): P[] => {
    const b = ring[(i + 1) % ring.length], da = (a[axis] - at) * sign, db = (b[axis] - at) * sign, k = da / (da - db);
    const cross: P[] = da > 1e-9 !== db > 1e-9 && Math.abs(da) > 1e-9 && Math.abs(db) > 1e-9 ? [[a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]] : [];
    return da >= -1e-9 ? [a, ...cross] : cross;
  });
  return cut(cut(cut(cut(p, 0, x0, 1), 0, x1, -1), 1, y0, 1), 1, y1, -1);
}
export const clipAll = (list: Piece[], X: number, Y: number): Piece[] => list.map(q => ({ ...q, p: clip(q.p, -X, -Y, X, Y) })).filter(q => q.p.length > 2 && areaOf(q.p) > 0.05);
export const swap = (list: Piece[]): Piece[] => list.map(q => ({ s: q.s, p: q.p.map(([x, y]): P => [y, x]) }));
export const times = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

/** A band round a rectangle with half sides X and Y, `t` wide, jointed about every `len` inches, with a square at each corner: two mitered points would both chip there. */
export function frame(X: number, Y: number, t: number, s: string, len = 10): Piece[] {
  return [[X, Y, 0], [Y, X, 1], [X, Y, 2], [Y, X, 3]].flatMap(([a, b, side]) => {
    const n = Math.max(1, Math.ceil(2 * a / len)), at = (k: number, v: number): P => { const u = k < 0 ? -a : -a + t + 2 * (a - t) * k / n, y = -b + v; return side === 0 ? [u, y] : side === 1 ? [-y, u] : side === 2 ? [-u, -y] : [y, -u]; };
    return times(n + 1, i => ({ s, p: [at(i - 1, 0), at(i, 0), at(i, t), at(i - 1, t)] }));
  });
}
/** A running pattern between two rectangles. It is drawn once, `u` along (0 to 1) and `v` across from the outside in (0 to 1). Whole repeats fill each side, and a corner has a square of its own. */
export function run(X: number, Y: number, t: number, repeat: number, draw: (at: (u: number, v: number) => P, k: number, n: number) => Piece[], corner: (at: (u: number, v: number) => P) => Piece[]): Piece[] {
  return [[X, Y, 0], [Y, X, 1], [X, Y, 2], [Y, X, 3]].flatMap(([a, b, side]) => {
    const long = 2 * a - 2 * t, n = Math.max(1, Math.round(long / repeat));
    const put = (x: number, v: number): P => { const y = -b + v * t; return side === 0 ? [x, y] : side === 1 ? [-y, x] : side === 2 ? [-x, -y] : [y, -x]; };
    return [...corner((u, v) => put(-a + u * t, v)), ...times(n, k => draw((u, v) => put(-a + t + (k + u) * long / n, v), k, n)).flat()];
  });
}

/** A big floor gets a bigger pattern: it is seen from further off, and a stone setter does not want a thousand pieces more. Up to about 56 in square nothing changes. */
export const grown = (w: number, h: number, most = 1.5) => Math.min(most, Math.max(1, Math.sqrt(w * h) / 56));
export type Fit = { nx: number; ny: number; /** Size of the module across and down. */ sx: number; sy: number; /** Width of the border. */ b: number; /** The size to draw. It is less than was asked where only a plain band on two sides keeps the module true; `design` adds that band. */ w: number; h: number };
/** No module is wider or taller than it should be by more than this. */
const SQUASH = 1.07;
/** Finds how many whole repeats fit and how wide the border then is, with the module as near its true proportion as can be. `wide` and `tall` say how many modules a count takes up. */
export function fit(w: number, h: number, want: { m: number; b: [number, number]; wide?: (n: number) => number; tall?: (n: number) => number; gap?: number; /** The least size of the module, as a part of `m`. */ floor?: number; ok?: (nx: number, ny: number) => boolean }): Fit {
  const { m, b: [lo, hi], wide = n => n, tall = n => n, gap = 0, floor = 0.6, ok = () => true } = want;
  let best: Fit | null = null, least = Infinity;
  const look = (w: number, h: number, extra: number) => {
    for (let i = 0; i <= 24; i++) {
      const b = lo + (hi - lo) * i / 24, W = w - 2 * b, H = h - 2 * b;
      for (let nx = 1; nx < 90; nx++) {
        const sx = W / wide(nx); if (sx > m * 1.7) continue; if (sx < m * floor) break;
        for (let ny = 1; ny < 90; ny++) {
          const sy = (H - (ny - 1) * gap) / tall(ny), off = Math.max(sx / sy, sy / sx); if (sy > m * 1.8) continue; if (sy < m * floor * 0.92) break;
          if (off > SQUASH || !ok(nx, ny)) continue;
          // Proportion counts most, then the size of the module, then a border that is neither starved nor fat.
          const bad = 250 * Math.log(off) ** 2 + 6 * Math.log(sx / m) ** 2 + 0.5 * (i / 24 - 0.4) ** 2 + extra;
          if (bad < least) { least = bad; best = { nx, ny, sx, sy, b, w, h }; }
        }
      }
    }
  };
  look(w, h, 0);
  // Where nothing fits well, a plain band on two opposite sides takes some of the length. Under an inch it would only be a strip that breaks.
  if (least > 0.6) for (let band = 1; band <= Math.min(w, h) / 4; band += 0.5) { look(w - 2 * band, h, 0.3 + 0.12 * band); look(w, h - 2 * band, 0.3 + 0.12 * band); }
  if (!best) throw new Error(`No whole repeat fits in ${w} x ${h} in.`);
  return best;
}

/** Puts letters on the pieces. Pieces of one stone that may touch get letters of their own (A1, A2), or the engine could join them. */
export function design(id: string, w: number, h: number, request: string, drawn: Piece[]): InlayDesign {
  // What `fit` left free on two sides gets a plain band in the stone of the outermost one.
  const far = (k: 0 | 1) => drawn.reduce((m, q) => q.p.reduce((n, p) => Math.max(n, p[k]), m), -Infinity), X = far(0), Y = far(1), rim = drawn.find(q => q.p.some(p => p[0] > X - 0.01 && p[1] > Y - 0.01))!.s, pieces = [...drawn];
  const band = (x0: number, y0: number, x1: number, y1: number) => { const down = y1 - y0 > x1 - x0, n = Math.max(1, Math.round((down ? y1 - y0 : x1 - x0) / 10)); for (let i = 0; i < n; i++) pieces.push({ s: rim, p: down ? box(x0, y0 + (y1 - y0) * i / n, x1, y0 + (y1 - y0) * (i + 1) / n) : box(x0 + (x1 - x0) * i / n, y0, x0 + (x1 - x0) * (i + 1) / n, y1) }); };
  if (w / 2 - X > 0.05) { band(-w / 2, -h / 2, -X, h / 2); band(X, -h / 2, w / 2, h / 2); }
  if (h / 2 - Y > 0.05) { band(-w / 2, -h / 2, w / 2, -Y); band(-w / 2, Y, w / 2, h / 2); }
  const names = [...new Set(pieces.map(q => q.s))], parts: Part[] = [], stones: Record<string, string> = { Z: names[0] }; // no piece shows the ground, so it must not bring a stone of its own into the job
  const put = new Map<string, { b: number[]; n: number }[]>();
  for (const { s, p } of pieces) {
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]), b = [Math.min(...xs) - 0.03, Math.min(...ys) - 0.03, Math.max(...xs) + 0.03, Math.max(...ys) + 0.03], same = put.get(s) ?? [];
    const taken = new Set(same.filter(o => o.b[0] < b[2] && o.b[2] > b[0] && o.b[1] < b[3] && o.b[3] > b[1]).map(o => o.n));
    let n = 1; while (taken.has(n)) n++;
    same.push({ b, n }); put.set(s, same);
    const code = String.fromCharCode(65 + names.indexOf(s)) + n;
    stones[code] = s;
    parts.push({ t: 'shape', s: code, p: p.map(([x, y]): P => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]) });
  }
  return { id, request, canvas: { rect: [w, h] }, sure: 1, ground: 'Z', stones, parts };
}

// ---------------------------------------------------------------- cosmatesque
/** The two bands that cross between two rounds, as in every guilloche: the lines that touch both circles from inside. `over` lies on top. */
function crossing(c0: P, r0: number, c1: P, r1: number, h: number, s: string): { under: Piece; over: Piece; /** Degrees from the line between the middles to where a band leaves its circle. */ open: number } {
  const D = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]), axis = Math.atan2(c1[1] - c0[1], c1[0] - c0[0]) / RAD, open = Math.acos((r0 + r1) / D) / RAD;
  const bar = (sign: number): Piece => { const a = axis + sign * open; return { s, p: [polar(c0, r0 - h, a), polar(c0, r0 + h, a), polar(c1, r1 - h, a + 180), polar(c1, r1 + h, a + 180)] }; };
  return { over: bar(1), under: bar(-1), open };
}
/** A band round a circle in `n` pieces, or part of one. */
const hoop = (c: P, r0: number, r1: number, from: number, to: number, n: number, s: (i: number) => string): Piece[] => times(n, i => ({ s: s(i), p: sector(c, r0, r1, from + (to - from) * i / n, from + (to - from) * (i + 1) / n) }));
/** A sharp point goes this far into what lies behind it. The engine rounds every point, and where many meet the hole would be big enough to get a crumb of stone. */
const NOSE = 0.17;
/** Sawteeth round a circle: triangles that point out, and the ones between them that point in. What bounds them is drawn on top. `turn` is where the middle of the last one that points in stands; no stone leaves it out. */
function teeth(c: P, r0: number, r1: number, n: number, out: (i: number) => string, inn: (i: number) => string | null, turn = 0, nose = NOSE): Piece[] {
  const d = 360 / n, at = (i: number) => turn + i * d, w = 0.15 / r0 / RAD; // the points that look inward are blunt, or a hole would stay where four meet
  return [...times(n, i => i).flatMap((i): Piece[] => { const stone = inn(i); return stone ? [{ s: stone, p: [...arc(c, r1, at(i + 0.5), at(i + 1.5)), polar(c, r0, at(i + 1) + w), polar(c, r0, at(i + 1) - w)] }] : []; }),
    ...times(n, i => ({ s: out(i), p: [...arc(c, r0, at(i) + w, at(i + 1) - w), polar(c, r1 + nose, at(i + 0.5))] }))];
}
/** A sawtooth border: triangles in two stones, with a square set on point at each corner. */
const sawtooth = (X: number, Y: number, t: number, repeat: number, dark: string, pale: string, gem: string): Piece[] => run(X, Y, t, repeat,
  (at, k, n) => [{ s: dark, p: [at(0, 1), at(0.5, 0), at(1, 1)] }, ...(k ? [] : [{ s: pale, p: [at(0, 0), at(0.5, 0), at(0, 1)] }]), { s: pale, p: k + 1 < n ? [at(0.5, 0), at(1.5, 0), at(1, 1)] : [at(0.5, 0), at(1, 0), at(1, 1)] }],
  at => t < 1.9 ? [{ s: gem, p: [at(0, 0), at(1, 0), at(1, 1), at(0, 1)] }] : [{ s: gem, p: [at(0.5, 0), at(1, 0.5), at(0.5, 1), at(0, 0.5)] }, ...([[0, 0], [1, 0], [1, 1], [0, 1]] as P[]).map(([u, v]) => ({ s: pale, p: [at(u, v), at(u, 0.5), at(0.5, v)] }))]);

function guilloche(w: number, h: number): Piece[] {
  if (h > w) return swap(guilloche(h, w));
  const gap = 1.3, { nx, ny, sx, sy, b, w: vw, h: vh } = fit(w, h, { m: 15 * grown(w, h, 1.45), b: [3.8, 7.5], gap, ok: nx => nx > 1 }), d = Math.min(sx, sy), R = 0.4 * d, t = 0.052 * d, X = vw / 2 - b, Y = vh / 2 - b;
  const base: Piece[] = [], under: Piece[] = [], over: Piece[] = [];
  for (let j = 0; j < ny; j++) {
    const y = -Y + sy / 2 + j * (sy + gap), c = (i: number): P => [-X + sx * (i + 0.5), y];
    if (j) base.push(...times(Math.round(2 * X / 8), i => { const n = Math.round(2 * X / 8), u = 2 * X / n; return { s: 'calacatta', p: box(-X + i * u, y - sy / 2 - gap, -X + (i + 1) * u, y - sy / 2) }; }));
    for (let i = 0; i < nx; i++) {
      const [x] = c(i), dark = (i + j) % 2 ? 'verde' : 'rosso', open = Math.acos(2 * R / sx) / RAD;
      // The ground above and below the bands, jointed over the middle of each round, where it is narrowest.
      for (const side of [-1, 1]) for (const e of [-1, 1]) base.push({ s: 'travertine', p: box(Math.min(x, x + e * sx / 2), Math.min(y, y + side * sy / 2), Math.max(x, x + e * sx / 2), Math.max(y, y + side * sy / 2)) });
      if (i + 1 < nx) {
        const cross = crossing(c(i), R, c(i + 1), R, t, 'calacatta'); under.push(cross.under); over.push(cross.over);
        for (const side of [-1, 1]) under.push({ s: dark === 'verde' ? 'rosso' : 'verde', p: round([x + sx / 2, y + side * 0.335 * sy], 0.095 * d) });
      }
      const from = i ? 180 + open : 90, to = i + 1 < nx ? 360 - open : 450;
      over.push(...hoop([x, y], R - t, R + t, from, 270, i ? 1 : 2, () => 'calacatta'), ...hoop([x, y], R - t, R + t, 270, to, i + 1 < nx ? 1 : 2, () => 'calacatta'));
      over.push(...hoop([x, y], R - t, R + t, i + 1 < nx ? open : 90, 90, i + 1 < nx ? 1 : 0, () => 'calacatta'), ...hoop([x, y], R - t, R + t, 90, 180 - open, i ? 1 : 0, () => 'calacatta'));
      // Inside the loop: a round of porphyry red or serpentine green in a ring of teeth. The ground beside it is the third stone.
      for (const e of [i ? -1 : 0, i + 1 < nx ? 1 : 0]) if (e) base.push({ s: 'giallo', p: [[x, y - R], [x + e * sx / 2, y], [x, y + R]] });
      base.push(...hoop([x, y], 0.255 * d, R - t, 0, 360, 12, k => k % 2 ? 'nero' : 'travertine'), { s: dark, p: round([x, y], 0.255 * d) });
    }
  }
  const e = b - 1.2;
  return [...base, ...under, ...over, ...frame(vw / 2, vh / 2, e * 0.42, 'travertine'), ...sawtooth(vw / 2 - e * 0.42, vh / 2 - e * 0.42, e * 0.58, Math.max(2.6, e * 0.8), 'rosso', 'calacatta', 'verde'), ...frame(X + 1.2, Y + 1.2, 1.2, 'calacatta')];
}

function quincunx(w: number, h: number): Piece[] {
  const small = Math.min(w, h), { nx, ny, sx, sy, b, w: vw, h: vh } = fit(w, h, { m: Math.min(44 * grown(w, h, 1.15), small - 9), b: [3.7, 8], floor: 0.82 }), S = Math.min(sx, sy), X = vw / 2 - b, Y = vh / 2 - b, out: Piece[] = [];
  const R = 0.222 * S, r = 0.128 * S, t = 0.021 * S, far = 0.302 * S;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c: P = [-X + (i + 0.5) * sx, -Y + (j + 0.5) * sy], x0 = c[0] - sx / 2, y0 = c[1] - sy / 2, x1 = x0 + sx, y1 = y0 + sy;
    out.push(...[box(x0, y0, c[0], c[1]), box(c[0], y0, x1, c[1]), box(c[0], c[1], x1, y1), box(x0, c[1], c[0], y1)].map(p => ({ s: 'travertine', p })));
    const over: Piece[] = [], under: Piece[] = [];
    let open = 0;
    // A dark ring round the teeth joins up the corners at the four crossings, which would be scraps by themselves.
    out.push({ s: 'nero', p: round(c, R - t) });
    for (let k = 0; k < 4; k++) {
      const a = 45 + 90 * k, q: P = polar(c, far * Math.SQRT2, a), cross = crossing(c, R, q, r, t, 'calacatta'), dark = k % 2 ? 'verde' : 'rosso'; open = cross.open;
      // The ground inside the crossing is dark, so that the bands stand out from it.
      out.push({ s: 'nero', p: [c, polar(c, R, a - open), polar(q, r, a + 180 - open), q, polar(q, r, a + 180 + open), polar(c, R, a + open)] });
      // One gap between the teeth looks at the crossing. The dark ground there fills it, in one piece with the corner behind it.
      const n = Math.min(10, Math.max(6, Math.round(0.62 * (r - t) * 3.4)));
      out.push(...teeth(q, 0.62 * (r - t), r - t, n, () => 'giallo', i => i === n - 1 ? null : 'nero', a + 180, 0.42), { s: dark, p: round(q, 0.62 * (r - t)) });
      under.push(cross.under); over.push(cross.over, ...hoop(q, r - t, r + t, a + 180 + open, a + 540 - open, 5, () => 'calacatta'));
      over.push(...hoop(c, R - t, R + t, a + open, a + 90 - open, 1, () => 'calacatta'));
      // Between two loops, at the middle of each side: a square on point in a frame.
      const m = polar(c, 0.378 * S, 90 * k), e = 0.072 * S, g = (f: number): P[] => times(4, n => polar(m, e * f, 90 * n));
      const o = g(1), hollow = g(0.6); out.push(...times(4, v => ({ s: 'giallo', p: [o[v], o[(v + 1) % 4], hollow[(v + 1) % 4], hollow[v]] })), { s: k % 2 ? 'rosso' : 'verde', p: hollow });
    }
    const I = (R - t) * (S < 37 ? 0.86 : 0.92), q = Math.min(5.7, 0.6 * I);
    out.push(...teeth(c, q + 0.12 * I, I, Math.min(18, 2 * Math.round((q + 0.12 * I) * 1.7)), () => 'giallo', n => n % 2 ? 'rosso' : 'verde'), ...hoop(c, q, q + 0.12 * I, 0, 360, 8, () => 'calacatta'), { s: 'rosso', p: round(c, q) }, ...under, ...over);
  }
  const e = b - 1.4;
  // A white band between two quincunxes, on top of the ground they share.
  for (let i = 1; i < nx; i++) out.push(...times(Math.ceil(2 * Y / 9), k => { const n = Math.ceil(2 * Y / 9), x = -X + i * sx; return { s: 'calacatta', p: box(x - 0.5, -Y + 2 * Y * k / n, x + 0.5, -Y + 2 * Y * (k + 1) / n) }; }));
  for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) out.push(...times(Math.ceil(sx / 9), k => { const n = Math.ceil(sx / 9), y = -Y + j * sy, a = -X + i * sx + (i ? 0.5 : 0), z = -X + (i + 1) * sx - (i + 1 < nx ? 0.5 : 0); return { s: 'calacatta', p: box(a + (z - a) * k / n, y - 0.5, a + (z - a) * (k + 1) / n, y + 0.5) }; }));
  return [...out, ...frame(X + 1.4, Y + 1.4, 1.4, 'calacatta'), ...sawtooth(X + 1.4 + e * 0.6, Y + 1.4 + e * 0.6, e * 0.6, Math.max(3, e * 0.85), 'verde', 'crema', 'rosso'), ...frame(vw / 2, vh / 2, e * 0.4, 'travertine')];
}

// ---------------------------------------------------------------- roman
function cubes(w: number, h: number): Piece[] {
  const q = Math.sqrt(3), { nx, ny, sx, sy, b, w: vw, h: vh } = fit(w, h, { m: Math.min(3.7 * grown(w, h), Math.min(w, h) / 11), b: [2.8, 6], wide: n => q * n, tall: n => 1.5 * n + 0.5 }), X = vw / 2 - b, Y = vh / 2 - b, out: Piece[] = [], tops: Piece[] = [];
  const W = q * sx;
  for (let j = 0; j < ny; j++) for (let i = 0; i <= nx - (j % 2 ? 0 : 1); i++) {
    const x = -X + W * (i + (j % 2 ? 0 : 0.5)), y = -Y + sy * (1 + 1.5 * j), at = (u: number, v: number): P => [x + u * W / 2, y + v * sy];
    // Every third cube along each of the three directions has a red top: calm between them, and a large figure from afar.
    const col = i - Math.ceil(j / 2), gem = ((col - j) % 3 + 3) % 3 === 0 && ((col + 2 * j) % 3 + 3) % 3 === 0;
    // Six points meet at each side of a top. The right one of every top goes a little too far, on top of the others, and closes that hole.
    tops.push({ s: gem ? 'terracotta' : 'calacatta', p: [at(0, -1), at(1 + 2 * NOSE / W, -0.5), at(0, 0), at(-1, -0.5)] });
    out.push({ s: 'bardiglio', p: [at(-1, -0.5), at(0, 0), at(0, 1), at(-1, 0.5)] }, { s: 'nero', p: [at(1, -0.5), at(0, 0), at(0, 1), at(1, 0.5)] });
  }
  for (const side of [-1, 1]) for (let i = 0; i <= nx; i++) {
    const last = side > 0 && !(ny % 2), x = -X + W * (i + (last ? 0.5 : 0)), y = side * Y;
    out.push({ s: 'travertine', p: [[x - W / 2, y], [x + W / 2, y], [x, y - side * sy / 2]] });
  }
  const e = b - 1;
  return [...clipAll([...out, ...tops], X, Y), ...frame(X + 1, Y + 1, 1, 'nero'), ...frame(vw / 2, vh / 2, e, 'travertine')];
}

function shield(w: number, h: number): Piece[] {
  const small = Math.min(w, h), { nx, ny, sx, sy, b, w: vw, h: vh } = fit(w, h, { m: Math.min(46 * grown(w, h, 1.2), small - 7), b: [2.6, 7] }), S = Math.min(sx, sy), X = vw / 2 - b, Y = vh / 2 - b, out: Piece[] = [];
  const R = S / 2 - 1.1, N = S < 34 || nx * ny > 2 ? 16 : nx * ny === 2 ? 20 : 24, d = 360 / N, ratio = 1 + d * RAD * 0.9, rings = Math.max(3, Math.round(Math.log(R / 4.8) / Math.log(ratio))), k0 = R / ratio ** rings;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c: P = [-X + (i + 0.5) * sx, -Y + (j + 0.5) * sy], x0 = c[0] - sx / 2, y0 = c[1] - sy / 2, x1 = x0 + sx, y1 = y0 + sy;
    out.push(...[box(x0, y0, c[0], c[1]), box(c[0], y0, x1, c[1]), box(c[0], c[1], x1, y1), box(x0, c[1], c[0], y1)].map(p => ({ s: 'terracotta', p })));
    // A small round in each corner, as far from the big one as from the edges.
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const r = 0.062 * S, at: P = [c[0] + u * (sx / 2 - r - 0.035 * S), c[1] + v * (sy / 2 - r - 0.035 * S)]; out.push({ s: 'crema', p: round(at, r) }, ...(r > 1.5 ? [{ s: 'nero', p: round(at, r * 0.5) }] : [])); }
    out.push(...hoop(c, R, R + 0.75, 0, 360, N, () => 'crema'));
    const pale: Piece[] = [], dark: Piece[] = [];
    for (let k = 0; k < rings; k++) {
      // Six points would meet at every joint and leave a hole there. So the two that face each other are blunt, 0.4 in wide, and lie flat together.
      const r0 = k0 * ratio ** k, r1 = r0 * ratio, turn = k % 2 ? 0.5 : 0, last = k === rings - 1, w0 = 0.2 / r0 / RAD, w1 = 0.2 / r1 / RAD;
      for (let n = 0; n < N; n++) {
        const a = (n + turn) * d;
        dark.push({ s: k < rings / 3 ? 'terracotta' : k < rings * 2 / 3 ? 'emperador' : 'nero', p: [polar(c, r0, a + w0), polar(c, r0, a + d - w0), polar(c, r1, a + d / 2 + w1), polar(c, r1, a + d / 2 - w1)] });
        const from = a + d / 2 + w1, to = a + 1.5 * d - w1;
        pale.push({ s: 'crema', p: [...(last ? arc(c, r1, from, to) : [polar(c, r1, from), polar(c, r1, to)]), polar(c, r0, a + d + w0), polar(c, r0, a + d - w0)] });
      }
    }
    out.push(...pale, ...dark, ...hoop(c, k0 * 0.62, k0, 0, 360, N / 2, n => n % 2 ? 'crema' : 'giallo'), { s: 'nero', p: round(c, k0 * 0.62) });
  }
  const e = b - 1;
  return [...out, ...frame(X + 1, Y + 1, 1, 'nero'), ...frame(vw / 2, vh / 2, e, 'crema')];
}

function forum(w: number, h: number): Piece[] {
  const { nx, ny, sx, sy, b, w: vw, h: vh } = fit(w, h, { m: 17 * grown(w, h, 1.09), b: [2.2, 5.5], ok: (nx, ny) => nx > 1 && ny > 1 }), X = vw / 2 - b, Y = vh / 2 - b, t = 0.75, out: Piece[] = [];
  const turned = (c: P, d: number): P[] => times(4, n => polar(c, d, 90 * n));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c: P = [-X + (i + 0.5) * sx, -Y + (j + 0.5) * sy], x = sx / 2 - t, y = sy / 2 - t, s = Math.min(x, y), q: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]], at = (p: Piece[]) => out.push(...p.map(o => ({ s: o.s, p: o.p.map(([u, v]): P => [u + c[0], v + c[1]]) })));
    if ((i + j) % 2) {
      // A round of red in a pale ring, on a ground of four pieces that meet where it is narrowest.
      out.push(...q.map(([u, v]) => ({ s: 'travertine', p: box(Math.min(c[0], c[0] + u * x), Math.min(c[1], c[1] + v * y), Math.max(c[0], c[0] + u * x), Math.max(c[1], c[1] + v * y)) })));
      const r = Math.min(5.8, 0.68 * s); out.push(...hoop(c, r, r + 0.15 * s, 0, 360, 8, () => 'calacatta'), { s: 'rosso', p: round(c, r) });
    } else {
      at(frame(x, y, 0.2 * s, 'bardiglio', 9));
      const a = x - 0.2 * s, z = y - 0.2 * s, d = Math.min(a, z);
      out.push(...q.map(([u, v]) => ({ s: 'calacatta', p: box(Math.min(c[0], c[0] + u * a), Math.min(c[1], c[1] + v * z), Math.max(c[0], c[0] + u * a), Math.max(c[1], c[1] + v * z)) })), { s: 'verde', p: turned(c, d - 0.6) }, { s: 'calacatta', p: turned(c, d * 0.42) });
    }
  }
  // White bands between the squares, with a dark square where they cross.
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
    const x = -X + i * sx, y = -Y + j * sy;
    if (i < nx) out.push({ s: 'calacatta', p: box(x + t, y - t, x + sx - t, y + t) });
    if (j < ny) out.push({ s: 'calacatta', p: box(x - t, y + t, x + t, y + sy - t) });
    out.push({ s: 'rosso', p: box(x - t, y - t, x + t, y + t) });
  }
  return [...out, ...frame(vw / 2, vh / 2, b - t, 'bardiglio')];
}

// ---------------------------------------------------------------- islamic
/** Stars by the method of polygons in contact: from the middle of every side of a tiling two lines go in at one angle, until they meet the lines of the
 *  sides next to it. That gives a star in each polygon and a shape round each corner. Straps follow the lines and pass over and under in turn. */
function stars(tiling: P[][], angle: number, half: number, paint: { star: (n: number, c: P) => string; petal: (n: number, c: P) => string | null; corner: (v: P, count: number) => string; strap: string }, X: number, Y: number): Piece[] {
  // Two polygons work out a shared point each for themselves, a hair apart: the first to name it gives the name.
  const names = new Map<string, string>(), key = ([x, y]: P) => {
    const a = Math.round(x * 10), b = Math.round(y * 10);
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const seen = names.get(`${a + i},${b + j}`); if (seen) return seen; }
    names.set(`${a},${b}`, `${a},${b}`); return `${a},${b}`;
  }, faces: Piece[] = [];
  const corners = new Map<string, { v: P; q: P[]; m: Map<string, P> }>(), sides = new Map<string, { over: P[][]; under: P[][] }>();
  for (const ring of tiling) {
    const n = ring.length, c: P = [ring.reduce((s, p) => s + p[0], 0) / n, ring.reduce((s, p) => s + p[1], 0) / n], gamma = 90 - 180 / n;
    const mid = ring.map((p, i): P => { const q = ring[(i + 1) % n]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; });
    // By the corner after side i: where the lines meet, and the two ends of the miter of the strap there.
    const bend = ring.map((_, i) => {
      const v = ring[(i + 1) % n], e = Math.hypot(v[0] - ring[i][0], v[1] - ring[i][1]) / 2, far = Math.hypot(v[0] - c[0], v[1] - c[1]), u: P = [(v[0] - c[0]) / far, (v[1] - c[1]) / far];
      const d = far - e * Math.sin(angle * RAD) / Math.sin((angle + gamma) * RAD), o = half / Math.sin((180 - angle - gamma) * RAD), at = (r: number): P => [c[0] + u[0] * r, c[1] + u[1] * r];
      return { q: at(d), out: at(d + o), in: at(d - o), r: d };
    });
    const petal = paint.petal(n, c), star = paint.star(n, c);
    if (petal) {
      const k = mid.map((m, i): P => { const f = bend[i].r * 0.52 / Math.hypot(m[0] - c[0], m[1] - c[1]); return [c[0] + (m[0] - c[0]) * f, c[1] + (m[1] - c[1]) * f]; });
      mid.forEach((m, i) => faces.push({ s: petal, p: [m, bend[i].q, k[i], bend[(i + n - 1) % n].q] }));
      faces.push({ s: star, p: mid.flatMap((_, i) => [k[i], bend[i].q]) });
    } else faces.push({ s: star, p: mid.flatMap((m, i) => [m, bend[i].q]) });
    ring.forEach((_, i) => {
      const v = ring[(i + 1) % n], at = corners.get(key(v)) ?? { v, q: [] as P[], m: new Map<string, P>() };
      at.q.push(bend[i].q); for (const m of [mid[i], mid[(i + 1) % n]]) at.m.set(key(m), m);
      corners.set(key(v), at);
      const side = sides.get(key(mid[i])) ?? { over: [], under: [] }, prev = bend[(i + n - 1) % n];
      side.over.push([bend[i].out, bend[i].in]); side.under.push([prev.in, prev.out]);
      sides.set(key(mid[i]), side);
    });
  }
  for (const { v, q, m } of corners.values()) if (q.length === m.size) faces.push({ s: paint.corner(v, q.length), p: [...q, ...m.values()].sort((a, b) => Math.atan2(a[1] - v[1], a[0] - v[0]) - Math.atan2(b[1] - v[1], b[0] - v[0])) });
  const bars = (which: 'over' | 'under') => [...sides.values()].filter(s => s[which].length === 2).map((s): Piece => ({ s: paint.strap, p: [...s[which][0], ...s[which][1]] }));
  return clipAll([...faces, ...bars('under'), ...bars('over')], X, Y);
}
const ngon = (c: P, n: number, r: number, turn: number): P[] => times(n, i => polar(c, r, turn + 360 * i / n));
const stretched = (list: Piece[], ky: number): Piece[] => ky === 1 ? list : list.map(q => ({ s: q.s, p: q.p.map(([x, y]): P => [x, y * ky]) }));

function eightStars(w: number, h: number): Piece[] {
  const { nx, ny, sx, sy, b, w: vw, h: vh } = fit(w, h, { m: 14.5 * grown(w, h), b: [3, 6] }), X = vw / 2 - b, Y = vh / 2 - b, e = sx * (Math.SQRT2 - 1), tiling: P[][] = [], ky = sy / sx;
  for (let j = -1; j <= ny; j++) for (let i = -1; i <= nx; i++) {
    const c: P = [-X + (i + 0.5) * sx, -ny * sx / 2 + (j + 0.5) * sx];
    tiling.push(ngon(c, 8, sx / 2 / Math.cos(Math.PI / 8), 22.5), ngon([c[0] + sx / 2, c[1] + sx / 2], 4, e / Math.SQRT2, 0));
  }
  const field = stretched(stars(tiling, 62, 0.024 * sx, { star: n => n === 8 ? 'calacatta' : 'giallo', petal: n => n === 8 ? 'ocean' : null, corner: () => 'verde', strap: 'crema' }, X, ny * sx / 2), ky);
  return [...field, ...frame(X + 1, Y + 1, 1, 'crema'), ...frame(vw / 2 - (b - 1) * 0.45, vh / 2 - (b - 1) * 0.45, (b - 1) * 0.55, 'verde'), ...frame(vw / 2, vh / 2, (b - 1) * 0.45, 'crema')];
}

function twelveStars(w: number, h: number): Piece[] {
  const { nx, ny, sx, sy, b, w: vw, h: vh } = fit(w, h, { m: 23 * grown(w, h), b: [2.6, 7] }), X = vw / 2 - b, Y = vh / 2 - b, e = sx / (2 + Math.sqrt(3)), tiling: P[][] = [];
  for (let j = -1; j <= ny; j++) for (let i = -1; i <= nx; i++) {
    const c: P = [-X + (i + 0.5) * sx, -ny * sx / 2 + (j + 0.5) * sx], k: P = [c[0] + sx / 2, c[1] + sx / 2];
    tiling.push(ngon(c, 12, sx / 2 / Math.cos(Math.PI / 12), 15), ngon(k, 4, e / Math.SQRT2, 45), ...times(4, n => ngon(polar(k, e * (0.5 + Math.sqrt(3) / 6), 90 * n), 3, e / Math.sqrt(3), 90 * n)));
  }
  const field = stretched(stars(tiling, 60, 0.0165 * sx, { star: n => n === 12 ? 'nero' : n === 4 ? 'terracotta' : 'travertine', petal: n => n === 12 ? 'travertine' : null, corner: () => 'emperador', strap: 'calacatta' }, X, ny * sx / 2), sy / sx);
  return [...field, ...frame(X + 1.1, Y + 1.1, 1.1, 'nero'), ...frame(vw / 2, vh / 2, b - 1.1, 'travertine')];
}

// ---------------------------------------------------------------- modern
/** Every square holds two quarter rings round opposite corners. Whichever way a square is turned the bands run on, and the ground on their two sides always differs. */
function ribbons(w: number, h: number): Piece[] {
  const { nx, ny, sx, sy, b, w: vw, h: vh } = fit(w, h, { m: 13 * grown(w, h), b: [1.6, 4.5] }), s = Math.min(sx, sy), X = vw / 2 - b, Y = vh / 2 - b, out: Piece[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c: P = [-X + (i + 0.5) * sx, -Y + (j + 0.5) * sy], turn = (i * 2 + j * 3 + Math.floor(i / 3) + Math.floor(j / 2) * i) % 3 !== 0, kx = sx / s, ky = sy / s;
    const even = (i + j + (turn ? 1 : 0)) % 2 === 0, near = even ? 'travertine' : 'calacatta', other = even ? 'calacatta' : 'travertine';
    const put = (list: Piece[]) => out.push(...list.map(q => ({ s: q.s, p: q.p.map(([u, v]): P => [c[0] + (turn ? -u : u) * kx, c[1] + v * ky]) })));
    put([{ s: other, p: box(-s / 2, -s / 2, s / 2, s / 2) }]);
    for (const [q, a] of [[[-s / 2, -s / 2], 0], [[s / 2, s / 2], 180]] as [P, number][]) put([{ s: near, p: sector(q, 0, 0.34 * s, a, a + 90) }, ...hoop(q, 0.34 * s, 0.44 * s, a, a + 90, 1, () => 'ocean'), ...hoop(q, 0.44 * s, 0.56 * s, a, a + 90, 2, () => 'bardiglio'), ...hoop(q, 0.56 * s, 0.66 * s, a, a + 90, 2, () => 'ocean')]);
  }
  return [...out, ...frame(vw / 2, vh / 2, b, 'ocean')];
}

// ---------------------------------------------------------------- the list
const art = (id: string, name: string, family: Family, suits: GeoArt['suits'], least: [number, number], words: string, draw: (w: number, h: number) => Piece[]): GeoArt =>
  ({ id, name, family, words, suits, least, make: (w, h) => design(id, w, h, `${name}: ${words}`, draw(w, h)) });
export const GEO_ART: GeoArt[] = [
  art('guilloche-rounds', 'Guilloche rounds', 'cosmatesque', ['floor', 'panel'], [30, 30], 'Rows of red and green rounds with a white band woven round them, for an entry or a hall.', guilloche),
  art('perspective-cubes', 'Perspective cubes', 'roman', ['floor', 'wall'], [30, 30], 'Cubes in white, gray and black that seem to stand out of the floor, with red tops set far apart, for a bathroom or a hall.', cubes),
  art('forum-squares', 'Forum squares', 'roman', ['floor'], [30, 30], 'Large squares that hold a red round or a green diamond in turn, in a grid of white bands, for a big entry or a kitchen.', forum),
  art('meander-rug', 'Meander rug', 'roman', ['floor'], [36, 36], 'A quiet field of octagons in a wide Greek key border that turns every corner, like a rug set into the floor.', meander),
  art('eight-star-lattice', 'Eight-point star lattice', 'islamic', ['floor', 'wall'], [30, 30], 'Eight-point stars in blue and green with pale straps woven over and under, for a shower wall, a niche wall or a floor.', eightStars),
  art('twelve-star-court', 'Twelve-point star court', 'islamic', ['floor', 'wall', 'panel'], [30, 30], 'Large twelve-point stars in brown, black and travertine, tied by white straps, for a floor or a feature wall.', twelveStars),
  art('deco-fans', 'Deco fans', 'deco', ['wall', 'floor'], [30, 30], 'Rows of open fans with green ribs and a pale rim, for a shower wall or a powder room.', fans),
  art('sunrise', 'Sunrise', 'deco', ['wall', 'panel'], [30, 30], 'Long rays from a low sun set off the middle, dark to pale in steps, for a wall behind a tub, a range or a fireplace.', sunrise),
  art('flame-stitch', 'Flame stitch', 'modern', ['floor', 'wall'], [30, 30], 'Tall and short peaks in seven stones from dark to pale, like woven flame stitch, for a wall or a long hall.', flame),
  art('winding-ribbons', 'Winding ribbons', 'modern', ['floor', 'wall'], [30, 30], 'Broad blue ribbons that wind and close into rounds over two pale stones, for a wall or a large floor.', ribbons),
  art('eclipse', 'Eclipse', 'modern', ['wall', 'panel'], [30, 30], 'One great disc set off the middle across level courses of stone, light where the wall is dark and dark where it is light, for a feature wall.', eclipse),
  // the two built round a middle come last: the owner is not looking for medallions (inlay/designs/batch-001/FINDINGS.md)
  art('quincunx', 'Quincunx', 'cosmatesque', ['floor', 'panel'], [30, 30], 'One great round and four small ones, tied by a single white band that loops over and under itself, for the middle of a floor.', quincunx),
  art('shield-roundel', 'Shield roundel', 'roman', ['floor', 'panel'], [30, 30], 'Curved rows of triangles that grow from the middle outward like a round shield, for an entry.', shield),
];

/** Draws one of them for a size in inches. */
export function geoArt(id: string, w: number, h: number): InlayDesign {
  const one = GEO_ART.find(a => a.id === id);
  if (!one) throw new Error(`There is no geometric design "${id}". There are: ${GEO_ART.map(a => a.id).join(', ')}.`);
  if (!(w >= one.least[0] && h >= one.least[1])) throw new Error(`${one.name} needs at least ${one.least[0]} x ${one.least[1]} in, and this is ${w} x ${h} in.`);
  return one.make(w, h);
}
