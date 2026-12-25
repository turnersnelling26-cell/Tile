// Animals in stone for pictureArt.ts. A bird is laid feather by feather from the wing tip inward, a fish scale row by scale row from the head back, and the
// water or the air runs round them: it is drawn as a flow that parts at the body, so its joints lead the eye along the animal.
import type { P, Piece } from './geoArt.ts';
import { blade, clamp, curve, drift, hash, lerp, past, ribbon, Sheet, tone, unit, type Post } from './pictureArtSheet.ts';

type Put = (x: number, y: number) => P;
/** From the frame an animal is drawn in to the picture: its middle, size, turn in degrees and whether it looks the other way. */
const frame = (x0: number, y0: number, size: number, turn = 0, flip = false): Put => { const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180); return (x, y) => { const a = (flip ? -x : x) * size, b = y * size; return [x0 + a * c - b * s, y0 + a * s + b * c]; }; };
const spot = (line: P[], t: number): P => { const k = clamp(t) * (line.length - 1), i = Math.min(line.length - 2, Math.floor(k)), f = k - i; return [lerp(line[i][0], line[i + 1][0], f), lerp(line[i][1], line[i + 1][1], f)]; };
const disc = ([x, y]: P, r: number): P[] => Array.from({ length: 24 }, (_, i): P => [x + r * Math.cos(i / 12 * Math.PI), y + r * Math.sin(i / 12 * Math.PI)]);
/** Feathers side by side along an arm, sharing their edges, so that no splinter lies between two. `stops` give angle (degrees, 0 to the right, 90 down) and length at places along the arm. */
function vanes(g: Sheet, at: Put, arm: P[], n: number, stops: [number, number, number][], stone: (k: number) => string, bend = 0.07, tip = 0.5): void {
  const edge = (t: number): P[] => { const i = Math.max(1, stops.findIndex(s => s[0] >= t - 1e-9)), p = stops[i - 1], q = stops[i], k = clamp((t - p[0]) / (q[0] - p[0])), a = lerp(p[1], q[1], k) * Math.PI / 180, l = lerp(p[2], q[2], k), [x, y] = spot(arm, t), c = Math.cos(a), s = Math.sin(a); return Array.from({ length: 9 }, (_, j): P => { const d = j / 8, off = bend * l * 4 * d * (1 - d); return [x + c * l * d - s * off, y + s * l * d + c * off]; }); };
  for (let i = 0; i < n; i++) {
    const a = edge(i / n), b = edge((i + 1) / n), p = a[8], q = b[8], wide = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = p[0] - a[6][0] + q[0] - b[6][0], dy = p[1] - a[6][1] + q[1] - b[6][1], l = Math.hypot(dx, dy) || 1;
    const end = Array.from({ length: 7 }, (_, j): P => { const t = (j + 1) / 8, f = tip * wide * Math.sqrt(4 * t * (1 - t)); return [lerp(p[0], q[0], t) + dx / l * f, lerp(p[1], q[1], t) + dy / l * f]; });
    g.piece(stone(i), [...a, ...end, ...b.reverse()].map(([x, y]) => at(x, y)));
  }
}
/** A long narrow part in pieces across: a neck or a leg. */
function limb(g: Sheet, line: P[], wide: (t: number) => number, n: number, stone: (k: number) => string): void {
  const m = line.length - 1;
  for (let k = 0; k < n; k++) { const a = Math.round(m * k / n), b = Math.round(m * (k + 1) / n); g.piece(stone(k), ribbon(line.slice(a, b + 1), t => wide((a + t * (b - a)) / m))); }
}

// ---------------------------------------------------------------- koi
const PROFILE: [number, number][] = [[0, 0.3], [0.03, 0.52], [0.1, 0.76], [0.2, 0.92], [0.36, 1], [0.55, 0.86], [0.74, 0.56], [0.9, 0.3], [1, 0.27]];
const profile = (t: number) => { const i = Math.max(1, PROFILE.findIndex(p => p[0] >= t)), [a, p] = PROFILE[i - 1], [b, q] = PROFILE[i]; return lerp(p, q, clamp((t - a) / (b - a))); };
type Coat = { base: string[]; patch: string[]; dark: string };
const COATS: Coat[] = [{ base: ['thassos', 'calacatta'], patch: ['terracotta', 'coral'], dark: 'rosso' }, { base: ['giallo', 'onyx'], patch: ['onyx', 'giallo'], dark: 'emperador' }, { base: ['thassos', 'carrara'], patch: ['nero', 'terracotta'], dark: 'nero' }, { base: ['terracotta', 'coral'], patch: ['coral', 'thassos'], dark: 'rosso' }];
function fish(g: Sheet, spine: P[], L: number, coat: Coat, seed: number): void {
  const W = 0.125 * L, m = spine.length - 1, way = (t: number) => { const [a, b] = spot(spine, t - 0.02), [c, d] = spot(spine, t + 0.02), l = Math.hypot(c - a, d - b); return [(c - a) / l, (d - b) / l]; };
  const side = (t: number, v: number): P => { const [x, y] = spot(spine, t), [dx, dy] = way(t); return [x - dy * v * W * profile(t), y + dx * v * W * profile(t)]; };
  const same: Put = (x, y) => [x, y], fin = (a: P, b: P, stops: [number, number, number][], n: number) => vanes(g, same, [a, b], n, stops, k => tone(fins, (k % 2) + hash(k, seed) * 0.4), 0.05, 0.35);
  const deg = (t: number) => { const [x, y] = way(t); return Math.atan2(y, x) * 180 / Math.PI; }, fins = coat.base[0] === 'giallo' ? ['crema', 'giallo'] : ['calacatta', 'carrara'];
  const end = deg(0.97), F = 1.15 * W;
  fin(side(0.97, -0.8), side(0.97, 0.8), [[0, end - 46, 0.33 * L], [0.5, end, 0.17 * L], [1, end + 38, 0.29 * L]], 5);
  // The pair of fins behind the head is spread like oars, the small pair lies back.
  for (const v of [-1, 1]) { fin(side(0.2, v * 0.8), side(0.33, v * 0.8), [[0, deg(0.24) + v * 78, 1.35 * F], [1, deg(0.24) + v * 28, 1.0 * F]], 3); fin(side(0.6, v * 0.75), side(0.7, v * 0.75), [[0, deg(0.64) + v * 62, 0.72 * F], [1, deg(0.64) + v * 26, 0.7 * F]], 2); }
  const body = ribbon(Array.from({ length: 41 }, (_, i) => spot(spine, i / 40)), t => 2 * W * profile(t));
  // Rows of scales, each bent back like a hood, in the colors of the coat: big patches that run over many scales.
  const near = (x: number, y: number) => { let k = 0, least = Infinity; for (let i = 0; i <= m; i++) { const d = (spine[i][0] - x) ** 2 + (spine[i][1] - y) ** 2; if (d < least) { least = d; k = i; } } const t = k / m, [dx, dy] = way(t); return { t, v: ((x - spine[k][0]) * -dy + (y - spine[k][1]) * dx) / (W * profile(t)) }; };
  const patch = (t: number, v: number) => Math.sin(t * 11 + seed * 2.3 + v * 0.9) + 0.4 * Math.sin(v * 2.5 + seed + t * 5) > 0.28 && t < 0.8, HEAD = 0.17, row = Math.max(1.15, 0.062 * L);
  g.rows((x, y) => { const { t, v } = near(x, y), back = t + 0.045 * v * v; return back < HEAD ? { row: 0, along: 0 } : { row: 1 + Math.floor((back - HEAD) * L / row), along: v * profile(t) * W / (row * 1.25) }; },
    (x, y, r, k) => { const { t, v } = near(x, y); return r === 0 ? coat.base[0] : patch(t, v) ? tone(coat.patch, hash(r, k, seed) * 1.3) : tone(coat.base, hash(r, k, seed) * 1.4); }, body);
  // A patch on the head, the eyes at its sides, and the fin along the back.
  g.piece(coat.patch[0], [[0.07, -0.25], [0.12, -0.42], [0.185, -0.4], [0.21, 0], [0.185, 0.4], [0.12, 0.42], [0.07, 0.25]].map(([t, v]) => side(t, v)));
  for (const v of [-1, 1]) g.piece('nero', disc(side(0.095, v * 0.62), Math.max(0.46, 0.017 * L)));
  limb(g, Array.from({ length: 31 }, (_, i) => side(0.33 + i / 30 * 0.34, 0)), t => Math.max(0.72, 0.034 * L) * (1.15 - 0.3 * t), 3, () => coat.dark);
}
export function koi(w: number, h: number): Piece[] {
  if (h > w) return koi(h, w).map(q => ({ s: q.s, p: q.p.map(([x, y]): P => [y, x]) }));
  const g = new Sheet(w, h), u = unit(w, h), n = Math.max(2, Math.round(w / h * 1.25)), L = Math.min(0.58 * h, 1.2 * w / n, 0.62 * w), all: P[][] = [];
  for (let i = 0; i < n; i++) {
    const room = w / 2 - 0.66 * L - u, reach = n === 2 && room < 0.66 * L ? Math.min(room, 0.18 * L) : room /* two whose tails would meet in the middle swim side by side */, x = reach * (2 * i / (n - 1) - 1), y = (i % 2 ? 0.215 : -0.215) * h, turn = (i % 2 ? 180 : 0) + 14 + 16 * (hash(i, 3) - 0.5), at = frame(x, y, L, turn, false);
    all.push(curve([[-0.6, 0.12], [-0.42, 0.02], [-0.2, -0.05], [0.02, -0.05], [0.2, 0.03], [0.36, 0.1]].map(([a, b]) => at(a, b)), false, 12));
  }
  const posts: Post[] = all.flatMap(s => [0.14, 0.34, 0.54, 0.74].map((t, k) => { const [x, y] = spot(s, t); return { x, y, r: 0.125 * L * [0.75, 0.8, 0.65, 0.4][k] }; })), flow = past(posts), S = h;
  const swell = (x: number, y: number) => 0.075 * S * Math.sin(x / (0.3 * S) + 1.3 * Math.sin(y / S * 2)) + 0.12 * x * (h / w);
  g.rows((x, y) => { const [a, b] = flow(x, y); return { row: drift((b + swell(x, y)) / (2.2 * u) + 300, a / (8.5 * u)), along: a / (8.5 * u) }; },
    (x, _, row, k) => tone(['charcoal', 'ocean', 'ocean', 'ocean', 'verde', 'ocean', 'macaubas'], 2.6 + 2.4 * Math.sin(row * 1.1 + x / (0.7 * S)) + (hash(row, k) - 0.5) * 2.2), undefined, 1, 0.3);
  all.forEach((s, i) => fish(g, s, L, COATS[i % COATS.length], i + 1));
  return g.cut(0.55, 0.42);
}

// ---------------------------------------------------------------- heron
export function heron(w: number, h: number): Piece[] {
  const g = new Sheet(w, h), u = unit(w, h), H = h / 2, tall = Math.min(0.84 * h, 1.45 * w), s = tall / 100, foot = H - 0.09 * h, x0 = w > 1.25 * h ? 0.12 * w : 0.02 * w, at = frame(x0 - 2 * s, foot - 97 * s, s), line = (...p: P[]) => curve(p.map(([x, y]) => at(x, y)), false, 12), least = (n: number) => Math.max(0.74, n * s);
  const water = foot - 0.05 * tall, posts: Post[] = [[-9, 8, 7], [-6, 28, 8], [4, 44, 12], [18, 52, 9]].map(([x, y, r]) => { const [a, b] = at(x, y); return { x: a, y: b, r: r * s }; }), flow = past(posts);
  // Morning mist: pale, a little warmer low down, in long bands that part round the bird.
  g.rows((x, y) => { const [a, b] = flow(x, y); return { row: drift((b + 1.6 * u * Math.sin(x / (9 * u) + y / (11 * u))) / (2.5 * u) + 300, a / (9.5 * u)), along: a / (9.5 * u) }; },
    (_, y, row, k) => tone(['jade', 'carrara', 'calacatta', 'crema', 'crema', 'travertine'], lerp(0, 4.6, (y + H) / (water + H)) + (hash(row, k) - 0.5) * 1.7), undefined, 1, 0.3);
  g.rows((x, y) => { const e = water + 0.5 * u * Math.sin(x / (6 * u)); return y < e ? null : { row: 700 + Math.max(0, (y - e) / (1.7 * u) + 0.3 * Math.sin(x / (5 * u) + y / (2.5 * u))), along: x / (7.5 * u) }; }, (_, __, row, k) => tone(['macaubas', 'ocean', 'ocean', 'verde'], lerp(0, 2.6, clamp((row - 700) / 4)) + (hash(row, k) - 0.5) * 1.6), undefined, 1, 0.3);
  // Reeds at both sides, never behind the head.
  const reed = (x: number, high: number, lean: number, k: number) => { const top = water + 1.5 * u - high; g.piece(tone(['verde', 'sage', 'verde'], hash(k, 8) * 2.4), ribbon(curve([[x, H + 1], [x + lean * 0.15, water + 1.5 * u - high * 0.4], [x + lean * 0.5, top + high * 0.12], [x + lean, top]], false, 12), t => u * lerp(1.35, 0.75, t ** 1.6)));
    if (k % 3 === 1) g.piece('emperador', blade([x + lean * 0.93, top + 1.2 * u], [x + lean * 1.12, top - 4.4 * u], 1.7 * u, 0, 0.5, 0.6)); };
  const left = at(-26, 0)[0], right = at(32, 0)[0], reeds = (a: number, b: number, dir: number) => { const n = Math.max(0, Math.round((b - a) / (3.7 * u))); for (let i = 0; i < n; i++) { const x = a + (b - a) * (i + 0.5) / n, k = i + (dir > 0 ? 40 : 0); reed(x + (hash(k, 1) - 0.5) * 1.2 * u, (0.3 + 0.36 * hash(k, 2)) * Math.min(h, 1.4 * w), dir * (2 + 5 * hash(k, 3)) * u, k); } };
  reeds(-w / 2 + 0.5 * u, Math.max(-w / 2 + 3 * u, left), 1); reeds(Math.min(w / 2 - 3 * u, right), w / 2 - 0.5 * u, -1);
  // Legs first, then body, wing, neck and head, as they lie on each other.
  const count = (l: number, wide = 1.7) => Math.max(3, Math.round(l * s / Math.max(wide, 0.062 * tall)));
  limb(g, line([14, 58], [18, 74], [15, 87], [14, 100]), t => least(lerp(2, 1.6, t)), 3, () => 'charcoal');
  limb(g, line([6, 60], [8, 76], [4, 88], [2, 101]), t => least(lerp(2.2, 1.7, t)), 3, () => 'emperador');
  g.piece('charcoal', blade(at(8, 54), at(8, 68), least(7), 0, 0.3, 0.4));
  g.piece('carrara', line([-8, 36], [-10, 45], [-6, 54], [3, 60], [13, 61], [18, 56], [12, 40], [4, 32]));
  const arm: P[] = curve([[10, 33], [3, 37], [-3, 43], [-6, 50]], false, 10);
  vanes(g, at, arm, count(23, 1.9), [[0, 50, 38], [0.4, 47, 35], [1, 30, 23]], k => tone(['nero', 'charcoal', 'bardiglio'], k * 0.9), 0.05);
  vanes(g, at, arm, count(23, 1.9), [[0, 50, 25], [0.5, 48, 23], [1, 34, 15]], k => tone(['bardiglio', 'macaubas'], (k % 2) + hash(k, 2) * 0.4), 0.05);
  vanes(g, at, arm, count(23, 1.6), [[0, 52, 13], [0.5, 50, 12], [1, 40, 9]], k => tone(['carrara', 'bardiglio', 'macaubas'], hash(k, 3) * 1.8), 0.04);
  g.piece('nero', ribbon(line([-9, 5], [-1, 4.5], [6, 8], [11, 13.5]), t => least(lerp(2.8, 1.6, t))));
  limb(g, line([1, 40], [-7, 39], [-12.5, 32], [-9, 23.5], [-4, 16], [-4.5, 9], [-9, 5.5]), t => s * lerp(11, 4.4, t ** 0.7), Math.max(4, Math.round(44 * s / 2.6)), k => ['carrara', 'bardiglio', 'macaubas'][k % 3]);
  vanes(g, at, [[-11, 40], [-1, 47]], count(9, 1.1), [[0, 92, 13], [1, 74, 17]], k => k % 2 ? 'thassos' : 'calacatta', 0.05, 0.8);
  g.piece('onyx', [[-14, 4.8], [-32, 9.6], [-32.4, 10.6], [-14, 9.4]].map(([a, b]) => at(a, b)));
  g.piece('thassos', line([-3, 5], [-6, 2], [-11, 2.2], [-15.5, 5], [-15.5, 9], [-10, 10], [-4, 9]));
  g.piece('nero', ribbon(line([-10, 2.8], [-6, 2.8], [-1, 4.4]), () => least(2.6)));
  g.piece('nero', disc(at(-11.4, 6.2), Math.max(0.42, 0.95 * s)));
  return g.cut(0.5, 0.4);
}

// ---------------------------------------------------------------- cranes
function crane(g: Sheet, at: Put, s: number, seed: number): void {
  const line = (...p: P[]) => curve(p.map(([x, y]) => at(x, y)), false, 12), least = (n: number) => Math.max(0.74, n * s), white = (k: number) => tone(['thassos', 'calacatta', 'carrara'], hash(k, seed) * 2.3), shade = (k: number) => tone(['carrara', 'bardiglio'], hash(k, seed, 2) * 1.2);
  const count = (l: number) => Math.max(4, Math.min(9, Math.round(l * s / 1.5)));
  // Both wings are lifted and spread like fans: the far one ahead, in shade, and the near one swept back over it.
  const far: P[] = curve([[9, -3], [17, -11], [25, -20]], false, 10), near: P[] = curve([[-7, -2], [2, -11], [7, -23]], false, 10), a = count(33), b = count(44);
  limb(g, line([-13, 0], [-27, 3], [-43, 7]), t => least(lerp(2.6, 1.6, t)), Math.max(2, Math.round(30 * s / 3)), () => 'charcoal');
  vanes(g, at, far, a, [[0, 244, 20], [0.5, 268, 25], [1, 312, 27]], k => k >= a * 0.5 ? 'nero' : shade(k), 0.05, 0.6);
  vanes(g, at, far, Math.max(3, a - 1), [[0, 248, 10], [0.5, 268, 12], [1, 306, 10]], k => shade(k + 20), 0.05);
  g.piece('calacatta', line([14, -2.5], [8, -6], [-3, -6], [-14, -2], [-22, 1.5], [-12, 4], [2, 5], [11, 2]));
  limb(g, line([11, -1.5], [20, -4], [29, -3.2], [37, -5]), t => least(lerp(6, 3, Math.sqrt(t))), Math.max(3, Math.round(28 * s / 2.4)), k => k >= Math.round(28 * s / 2.4) / 2 ? 'nero' : 'thassos');
  g.piece('travertine', [[40, -7], [54, -3.4], [54, -2.4], [40, -3]].map(([x, y]) => at(x, y)));
  g.piece('thassos', disc(at(39, -5.2), Math.max(0.75, 2.9 * s))); g.piece('rosso', disc(at(39, -7.6), Math.max(0.52, 1.8 * s)));
  vanes(g, at, near, b, [[0, 182, 25], [0.45, 214, 29], [1, 278, 33]], k => k >= b * 0.55 ? 'nero' : white(k), 0.05, 0.6);
  vanes(g, at, near, Math.max(3, b - 1), [[0, 186, 14], [0.45, 214, 17], [1, 270, 16]], k => white(k + 30), 0.05);
  vanes(g, at, near, Math.max(3, b - 2), [[0, 190, 6], [0.45, 214, 8], [1, 262, 6]], k => white(k + 50), 0.04);
}
export function cranes(w: number, h: number): Piece[] {
  const g = new Sheet(w, h), u = unit(w, h), H = h / 2, wide = w >= h;
  const spots: [number, number, number, number][] = wide ? w > 1.9 * h ? [[-0.3, 0.24, 1, -10], [0.03, 0.06, 0.84, -5], [0.32, 0.34, 0.78, -12]] : [[-0.2, 0.3, 1, -12], [0.21, 0.02, 0.84, -6]] : [[-0.05, 0.33, 1, -14], [0, -0.1, 0.92, -6]], size = Math.min(w * (spots.length === 3 ? 0.33 : wide ? 0.54 : 0.9) / 100, h * (wide ? 0.62 : 0.4) / 60);
  const posts: Post[] = spots.flatMap(([x, y, k, turn]) => { const at = frame(x * w, y * h, size * k, turn); return [[-4, 0, 7], [-12, -16, 11], [0, -30, 11], [22, -20, 9], [28, -3, 3]].map(([a, b, r]) => { const [X, Y] = at(a, b); return { x: X, y: Y, r: r * size * k }; }); }), flow = past(posts);
  g.rows((x, y) => { const [a, b] = flow(x, y); return { row: drift((b + 0.06 * h * Math.sin(x / (0.24 * w) + 0.7) + 0.14 * x * Math.min(1, h / w)) / (2.5 * u) + 300, a / (9.5 * u)), along: a / (9.5 * u) }; },
    (_, y, row, k) => tone(['ocean', 'ocean', 'macaubas', 'macaubas', 'bardiglio', 'travertine'], lerp(0, 4.6, ((y + H) / h) ** 1.2) + (hash(row, k) - 0.5) * 1.9), undefined, 1, 0.3);
  for (const [i, [x, y, k, turn]] of spots.entries()) crane(g, frame(x * w, y * h, size * k, turn), size * k, i + 1);
  return g.cut(0.5, 0.4);
}
