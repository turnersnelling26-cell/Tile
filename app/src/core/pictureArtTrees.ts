// Trees in stone for pictureArt.ts: a birch wood and a live oak.
import type { P, Piece } from './geoArt.ts';
import { blade, clamp, curve, drift, hash, lerp, past, ribbon, Sheet, smooth, tone, unit, type Post } from './pictureArtSheet.ts';

export function birches(w: number, h: number): Piece[] {
  const g = new Sheet(w, h), u = unit(w, h), H = h / 2;
  // The wood behind: trunk behind trunk, dark near the ground and pale where the light comes in, and a floor of fallen leaves.
  const floor = (x: number) => H - 0.17 * h + 0.03 * h * Math.sin(x / (0.17 * w) + 1);
  g.rows((x, y) => { const a = y / (9.5 * u); return { row: drift((x + 0.03 * w * Math.sin(y / (0.3 * h))) / (2.5 * u) + 200, a), along: a }; },
    (_, y, row, k) => tone(['crema', 'jade', 'sage', 'verde', 'verde', 'charcoal'], lerp(-0.4, 4.4, (y + H) / h / 0.83) + (row % 2 ? 0.7 : -0.5) + (hash(row, k) - 0.5) * 1.2), undefined, 1, 0.12);
  g.rows((x, y) => { const e = floor(x), a = x / (6.5 * u); return y < e ? null : { row: 600 + (y - e) / (1.9 * u) * (1 + 0.14 * Math.sin(x / (8 * u))), along: a }; }, (_, __, row, k) => tone(['onyx', 'travertine', 'emperador', 'emperador', 'terracotta'], hash(row, k) * 3.6), undefined, 1, 0.3);
  const step = clamp(w / Math.max(3, Math.round(w / (10.5 * u))), 7, 40), n = Math.round(w / step);
  type Trunk = { x: number; d: number; lean: number; bow: number; foot: number; seed: number };
  // Thin trunks far off end higher up; the thick ones in front stand on the lower edge.
  const trunks: Trunk[] = Array.from({ length: n }, (_, i) => { const far = i % 3 === 1; return { x: -w / 2 + step * (i + 0.5 + 0.36 * (hash(i, 1) - 0.5)), d: u * (far ? 1.7 : 2.7 + 0.9 * hash(i, 2)), lean: (hash(i, 3) - 0.5) * 0.09 * h, bow: (hash(i, 4) - 0.5) * 0.05 * h, foot: H, seed: i }; }).sort((a, b) => a.d - b.d);
  for (const t0 of trunks) { const t = t0;
    const mid = (y: number) => { const k = (H - y) / h; return t.x + t.lean * k + t.bow * Math.sin(k * 3 + t.seed); }, wide = (y: number) => t.d * lerp(1.05, 0.72, (H - y) / h) * (1 + 0.5 * smooth(H - 5 * u, H, y));
    // A limb or two, always from the side with more room.
    for (let k = 0; k < 2; k++) { const y = -H + h * (0.14 + 0.24 * k + 0.12 * hash(t.seed, k, 5)), dir = (t.seed + k) % 2 ? 1 : -1, l = step * 0.62, line = curve([[mid(y), y], [mid(y) + dir * l * 0.5, y - l * 0.45], [mid(y) + dir * l, y - l * 1.15]]);
      g.piece(t.d > 2 * u ? 'carrara' : 'bardiglio', ribbon(line, s => lerp(1.05, 0.62, s) * u));
      for (const [q, t, turn] of [[0, 1, 0.1], [1, 0.72, -1.35], [2, 0.66, 1.3], [3, 0.4, -1.2]]) { const at = line[Math.round((line.length - 1) * t)], a = -Math.PI / 2 + dir * (0.55 + turn), L = u * (3.6 + 0.8 * hash(q, k, t0.seed)); g.piece(tone(['giallo', 'onyx', 'lemon'], hash(t0.seed, k, q) * 2.2), blade(at, [at[0] + Math.cos(a) * L, at[1] + Math.sin(a) * L], 1.9 * u, 0.08, 0.55, 0.35)); } }
    const ring: P[] = ribbon(Array.from({ length: 60 }, (_, i): P => { const y = -H - 1 + (h + 2) * i / 59; return [mid(y), y]; }), s => wide(-H + h * s));
    const front = t.d > 2 * u;
    g.rows((x, y) => ({ row: t.seed, along: (y + 0.35 * t.d * ((x - mid(y)) / wide(y) * 2) ** 2) / (4.4 * u) }), (_, __, ___, k) => front ? tone(['thassos', 'calacatta', 'carrara'], hash(k, t.seed) * 2.4) : tone(['carrara', 'bardiglio'], hash(k, t.seed) * 1.3), ring, 0.8);
    // The dark marks: a wedge from one bark edge, bent like a lid, and never across the whole trunk.
    for (let y = -H + 2.5 * u + 3 * u * hash(t.seed, 9), k = 0; y < H - 2 * u; y += u * (4.2 + 5 * hash(t.seed, k, 11)), k++) { const side = hash(t.seed, k, 12) < 0.5 ? -1 : 1, d = wide(y), long = d * (0.5 + 0.2 * hash(t.seed, k, 13)), x0 = mid(y) + side * (d / 2 + 0.1), tall = u * (front ? 1.15 : 0.95);
      g.over([[x0, y - tall / 2], [x0 - side * long * 0.6, y - tall * 0.18], [x0 - side * long, y + tall * 0.2], [x0 - side * long * 0.5, y + tall * 0.42], [x0, y + tall / 2]], (() => { const id = g.add(k % 3 ? 'nero' : 'charcoal'); return (i: number, X: number) => { if (Math.abs(X - mid(y)) <= d / 2 + 0.06) g.lab[i] = id; }; })()); }
  }
  return g.cut(0.55, 0.55);
}

// ---------------------------------------------------------------- live oak
export function oak(w: number, h: number): Piece[] {
  const g = new Sheet(w, h), u = unit(w, h), H = h / 2, tall = Math.min(0.74 * h, 0.66 * w), foot = H - 0.13 * h, s = tall / 100, x0 = -clamp(w / 2 - 76 * s - u, 0, 0.1 * w); // off the middle where there is room beside the crown
  const sky = foot - 0.27 * tall;
  g.rows((x, y) => { const a = x / (9.5 * u); return { row: drift((y + 1.2 * u * Math.sin(x / (10 * u) + y / (9 * u))) / (2.3 * u) + 100, a), along: a }; }, (_, y, row, k) => tone(['macaubas', 'bardiglio', 'carrara', 'calacatta', 'crema'], lerp(-0.2, 4.4, clamp((y + H) / (sky + H))) + (hash(row, k) - 0.5) * 1.4), undefined, 1, 0.3);
  // Hills, each nearer one lower, warmer and darker, then grass that runs up to the tree.
  const hills: { top: (x: number) => number; s: string[] }[] = [
    { top: x => sky - 0.03 * tall - 0.075 * tall * Math.sin(x / (0.24 * tall) + 0.4) - 0.03 * tall * Math.sin(x / (0.1 * tall)), s: ['bardiglio', 'macaubas'] },
    { top: x => sky + 0.09 * tall - 0.06 * tall * Math.sin(x / (0.3 * tall) + 2.6), s: ['ocean', 'macaubas', 'ocean'] },
    { top: x => sky + 0.17 * tall - 0.035 * tall * Math.sin(x / (0.2 * tall) + 5), s: ['verde', 'sage', 'sage'] },
    { top: x => foot - 0.02 * tall + 0.055 * tall * Math.cos((x - x0) / (0.34 * tall) + Math.PI), s: ['travertine', 'crema', 'onyx', 'travertine', 'sage'] }];
  hills.forEach((l, n) => g.rows((x, y) => { const e = l.top(x); return y < e ? null : { row: 1000 * (n + 1) + (y - e) / (n === 3 ? 1.75 * u : 2 * u) * (1 + 0.16 * Math.sin(x / (7 * u) + n)), along: x / (8 * u) }; }, (_, __, row, k) => tone(l.s, hash(row, k, n) * (l.s.length - 0.4) - 0.2), undefined, 1, 0.35));
  const at = (x: number, y: number): P => [x0 + x * s, foot + 3 * s - y * s], line = (...p: P[]) => curve(p.map(([x, y]) => at(x, y)), false, 10);
  // The crown is many round masses of leaf, each lit from above. A mass in front covers part of the one behind.
  const masses = ([[0, 78, 20], [-24, 72, 18], [25, 73, 19], [-44, 60, 17], [46, 61, 17], [-10, 60, 17], [14, 58, 17], [-30, 52, 14], [33, 51, 14], [-58, 48, 11], [59, 47, 12]] as const).map(([x, y, r]) => { const [a, b] = at(x, y); return { x: a, y: b, r: r * s }; });
  const mass = (x: number, y: number) => { for (let i = masses.length - 1; i >= 0; i--) { const m = masses[i]; if (((x - m.x) / 1.12) ** 2 + (y - m.y) ** 2 < m.r ** 2) return i; } return -1; };
  const leaves: Parameters<Sheet['pebbles']>[0] = [], size = Math.max(0.85, 0.92 * u);
  for (let i = 0; i < 6000; i++) { const x = x0 + (hash(i, 1) - 0.5) * 150 * s, y = foot - (32 + 70 * hash(i, 2)) * s, m = mass(x, y); if (m < 0) continue; const r = size * (0.85 + 0.4 * hash(i, 3)); if (leaves.some(p => Math.hypot(p.x - x, p.y - y) < 0.92 * (p.r + r))) continue;
    const c = masses[m], up = (y - c.y) / c.r + 0.25 * (x - c.x) / c.r; leaves.push({ x, y, r, turn: Math.atan2(y - c.y, x - c.x) + Math.PI / 2, long: 1.35, s: tone(['jade', 'sage', 'sage', 'verde', 'verde', 'charcoal'], 2.2 + 2.4 * up + (hash(i, 4) - 0.5) * 1.2) }); }
  const wood = (l: P[], a: number, b: number, n: number, seed: number) => { const m = l.length - 1; for (let k = 0; k < n; k++) { const i = Math.round(m * k / n), j = Math.round(m * (k + 1) / n); g.piece(tone(['emperador', 'charcoal', 'emperador'], hash(seed, k) * 2.2), ribbon(l.slice(i, j + 1), t => Math.max(0.8, s * lerp(a, b, (i + t * (j - i)) / m)))); } };
  g.pebbles(leaves, (x, y) => mass(x, y) >= 0);
  // Limbs reach far out and low, as those of an old live oak do, and go up into the leaves.
  const n = (l: number) => Math.max(2, Math.round(l * s / (3.6 * u)));
  wood(line([-2, 24], [-16, 36], [-33, 40], [-50, 46]), 8, 3, n(56), 1); wood(line([3, 24], [18, 34], [36, 38], [52, 44]), 8, 3, n(56), 2);
  wood(line([-2, 26], [-9, 42], [-20, 54], [-25, 66]), 7, 2.6, n(46), 3); wood(line([2, 26], [9, 44], [20, 54], [26, 68]), 7, 2.6, n(48), 4); wood(line([0, 24], [1, 44], [-1, 62]), 8, 3, n(38), 5);
  g.rows((x, y) => ({ row: 1 + ((x - x0) / s + 2.2 * Math.sin(y / (5 * s))) / Math.max(4.4, 1.5 / s) + 20, along: y / (6 * u) }), (_, __, row, k) => tone(['emperador', 'charcoal', 'emperador', 'travertine'], hash(row, k) * 2.7), line([-13, -1], [-7.5, 6], [-6, 16], [-9, 29], [-3, 31], [3, 31], [9, 29], [6, 16], [8, 6], [14, -1], [4, -2.5], [-4, -2.5]), 0.8, 0.2);
  return g.cut(0.6, 0.6);
}

// ---------------------------------------------------------------- moon
export function moonrise(w: number, h: number): Piece[] {
  const g = new Sheet(w, h), u = unit(w, h), H = h / 2, S = Math.min(w, h), shore = H - 0.27 * h, r = 0.145 * S, mx = w > 1.2 * h ? 0.17 * w : 0.1 * w, my = -H + Math.min(0.31 * h, 0.72 * w), post: Post = { x: mx, y: my, r: r * 1.02 }, flow = past([post]);
  // Night air: long bands that open round the moon, paler the nearer they are to it.
  g.rows((x, y) => { const [a, b] = flow(x, y), sway = 0.07 * S * Math.sin(x / (0.34 * S) + 2) * smooth(0.1, 0.5, Math.hypot(x - mx, y - my) / S); return { row: drift((b - my + sway) / (2.2 * u) + 300, a / (9 * u)), along: a / (9 * u) }; },
    (x, y, row, k) => { const d = Math.hypot(x - mx, y - my) / r; return tone(['bardiglio', 'macaubas', 'ocean', 'sodalite', 'charcoal', 'nero'], lerp(0.1, 5.3, clamp((d - 1.15) / 3.4) ** 0.62) + (hash(row, k) - 0.5) * 1.3); }, undefined, 1, 0.3);
  // Stars, few and set apart, on the dark side.
  for (let i = 0, put: P[] = []; i < 90 && put.length < Math.round(w * h / u / u / 170); i++) { const x = (hash(i, 21) - 0.5) * (w - 4 * u), y = -H + 2 * u + hash(i, 22) * (shore + H - 0.3 * h), q = u * (0.62 + 0.2 * hash(i, 23)); if (Math.hypot(x - mx, y - my) < 2.3 * r || put.some(p => Math.hypot(p[0] - x, p[1] - y) < 7 * u)) continue; put.push([x, y]); g.piece(i % 3 ? 'calacatta' : 'crema', [[x, y - 1.25 * q], [x + q, y], [x, y + 1.25 * q], [x - q, y]]); }
  const ring = Array.from({ length: 60 }, (_, i): P => [mx + r * Math.cos(i / 30 * Math.PI), my + r * Math.sin(i / 30 * Math.PI)]);
  // The moon in a few large pieces along soft curves, its gray seas to one side.
  g.rows((x, y) => { const X = (x - mx) / r, Y = (y - my) / r; return { row: 5 + (X * 0.9 + Y * 0.42 + 0.24 * Math.sin(Y * 3)) * clamp(r / (2.3 * u), 1.1, 2.4), along: 0.5 + (Y * 0.9 - X * 0.42) * 0.8 }; }, (_, __, row, k) => tone(['thassos', 'calacatta', 'crema', 'carrara'], hash(row, k, 6) * 3.3), ring, 0.8);
  const hill = (n: number) => (x: number) => shore - (n ? 0.035 : 0.12) * h - (n ? 0.06 : 0.075) * Math.min(h, w) * Math.sin(x / ((n ? 0.24 : 0.17) * S) + (n ? 3.6 : 1)) - (n ? 0 : 0.02) * h * Math.sin(x / (0.07 * S));
  for (const n of [0, 1]) g.rows((x, y) => { const e = hill(n)(x); return y < e || y > shore ? null : { row: 1000 * (n + 1) + 50 + (y - shore - 0.35 * (e - shore)) / (2.1 * u), along: x / (7.5 * u) }; }, (_, __, row, k) => n ? tone(['nero', 'charcoal'], hash(row, k) * 1.2) : tone(['ocean', 'charcoal', 'verde'], hash(row, k) * 2.2), undefined, 1, 0.35);
  // The path of light grows wider and more broken towards the one who looks.
  const deep = (H - shore) / Math.max(3, Math.round((H - shore) / (1.6 * u))), half = (y: number) => lerp(0.75 * r, 1.5 * r, (y - shore) / (H - shore));
  g.rows((x, y) => { if (y < shore) return null; const row = 5000 + Math.max(0, (y - shore) / deep + 0.28 * Math.sin(x / (6 * u) + y / (3 * u)) * smooth(1, 3, (y - shore) / u) * smooth(0, 2.5, (H - y) / u)), n = Math.floor(row), e = half(y) * (0.65 + 0.6 * hash(n, 31)), X = x - mx - (hash(n, 32) - 0.5) * r * 0.6; return { row, along: Math.abs(X) < e ? 0.5 + X / e * 0.49 : X < 0 ? (X + e) / (7.5 * u) : 1 + (X - e) / (7.5 * u) }; },
    (x, y, row, k) => k === 0 ? tone(['calacatta', 'crema', 'thassos'], hash(row, 41) * 2) : Math.abs(x - mx) < half(y) + 5 * u && hash(row, k) < 0.55 ? tone(['macaubas', 'bardiglio'], hash(row, k, 2)) : tone(['ocean', 'sodalite', 'charcoal', 'nero'], hash(row, k, 3) * 2.8), undefined, 0, 0.12);
  return g.cut(0.6, 0.6);
}
