// Two pictures for a kitchen or entry: a jar of flowers, and artichokes, figs, lemons and olives on their branches.
import { bird, grow, Hand, mix, polar, through, type Grid, type Pt } from './muralArtBrush.ts';

type V = Record<'paper' | 'pale' | 'mid' | 'blue' | 'ink' | 'leaf' | 'moss' | 'gold' | 'rust' | 'shade', string>;
/** A petal like a fan with a wavy rim, from `p` out to `a`. */
function petal(b: Hand, p: Pt, a: number, long: number, wide: number, fill: string, tone: string, ink: string, line: number) {
  const q = (t: number, s: number) => polar(polar(p, a, long * t), a + Math.PI / 2, long * wide * s), rim = [[0.62, -0.5], [0.86, -0.46], [0.97, -0.24], [0.92, -0.04], [1.02, 0.18], [0.9, 0.42], [0.64, 0.5]].map(([t, s]) => q(t * b.of(0.95, 1.05), s)), whole: Pt[] = [q(0, 0), q(0.28, -0.26), ...rim, q(0.28, 0.26)];
  b.fill(grow(whole, (x, y) => line * (0.95 + 0.4 * (x * 0.6 + y * 0.8))), ink); b.fill(whole, fill); b.fill([q(0.02, 0.02), q(0.3, 0.22), q(0.62, 0.42), q(0.78, 0.38), q(0.6, 0.18), q(0.35, 0.04)], tone);
  for (const s of [-0.24, -0.02, 0.2]) b.pull([q(0.12, s * 0.3), q(0.4, s * 0.9), q(b.of(0.62, 0.8), s * 1.2)], long * 0.032, ink, 0.5, 0.05, 2);
}
function peony(b: Hand, c: V, p: Pt, r: number, turn: number, lit: string, tone: string) {
  for (const [count, long, wide, back] of [[7, 1, 0.98, 0], [6, 0.76, 1, 0.12], [5, 0.52, 1, 0.16]]) { const o: Pt = [p[0] + r * back * Math.cos(turn), p[1] + r * back * 0.8]; for (let i = 0; i < count; i++) { const a = turn + i / count * Math.PI * 2 + b.of(-0.12, 0.12) + long; petal(b, o, a, r * long * b.of(0.9, 1.08) * (Math.sin(a) > 0.3 ? 0.84 : 1), wide, long < 0.6 ? tone : lit, long < 0.6 ? c.ink : tone, c.ink, r * 0.026); } }
  const o: Pt = [p[0] + r * 0.17 * Math.cos(turn), p[1] + r * 0.14]; for (let i = 0; i < 11; i++) { const a = i * 0.57 + turn; b.pull([o, polar(o, a, r * b.of(0.14, 0.2))], r * 0.05, c.gold, 0.5, 1); } b.dot(o, r * 0.07, c.ink);
}
/** A full one, its heart still closed: petal over petal, and none of the face of the open one. */
function globe(b: Hand, c: V, p: Pt, r: number, turn: number, lit: string, tone: string) {
  const o = (k: number): Pt => [p[0] + r * k * Math.cos(turn), p[1] + r * k * 0.7 * Math.sin(turn)]; for (const [count, long, wide, off] of [[8, 1, 0.92, 0], [7, 0.8, 0.98, 0.1], [6, 0.6, 1.05, 0.18]]) for (let i = 0; i < count; i++) petal(b, o(off), turn + long * 3 + i / count * Math.PI * 2 + b.of(-0.12, 0.12), r * long * b.of(0.92, 1.06), wide, lit, tone, c.ink, r * 0.026);
  // The heart: four small petals that wrap each other.
  const h = o(0.24); for (const [d, l] of [[0, 0.4], [1.9, 0.38], [3.9, 0.36], [2.9, 0.24]]) petal(b, polar(h, turn + d, -r * 0.06), turn + d, r * l, 1.15, tone, lit, c.ink, r * 0.026);
}
/** One seen from the side, half open, on its green cup; `a` is the way it looks. */
function cup(b: Hand, c: V, p: Pt, r: number, a: number, lit: string, tone: string) {
  const foot = polar(p, a + Math.PI, r * 0.7); for (const [d, long, wide] of [[-0.3, 1.5, 0.6], [0.32, 1.48, 0.6], [0, 1.6, 0.6], [-0.92, 1.32, 0.62], [0.92, 1.3, 0.62], [-0.5, 1.22, 0.74], [0.5, 1.2, 0.74], [0.04, 1.08, 0.92]]) petal(b, foot, a + d, r * long * b.of(0.95, 1.05), wide, Math.abs(d) < 0.35 && long > 1.4 ? tone : lit, Math.abs(d) < 0.35 && long > 1.4 ? c.ink : tone, c.ink, r * 0.028);
  for (const d of [-1.1, 1.1, -0.35, 0.4]) b.leaf(polar(foot, a, -r * 0.08), a + d, r * 0.62, { wide: 0.42, bend: d * -0.5, lit: c.moss, deep: c.leaf, ink: c.ink, line: r * 0.02 });
}
function bud(b: Hand, c: V, p: Pt, r: number, a: number, lit: string, tone: string) { b.leaf(polar(p, a, -r * 0.7), a, r * 2, { wide: 0.62, lit, deep: tone, ink: c.ink, line: r * 0.07, belly: 0.45 }); for (const d of [-0.42, 0.42, 0]) b.leaf(polar(p, a, -r * 0.85), a + d, r * (d ? 1.35 : 1.1), { wide: 0.3, bend: -d, lit: c.moss, deep: c.leaf }); }
function daisy(b: Hand, c: V, p: Pt, r: number, look: number, lit: string, tone: string) {
  const squash = 0.72, q = (a: number, k: number): Pt => { const x = Math.cos(a) * r * k, y = Math.sin(a) * r * k * squash; return [p[0] + x * Math.cos(look) - y * Math.sin(look), p[1] + x * Math.sin(look) + y * Math.cos(look)]; };
  for (let i = 0; i < 15; i++) { const a = i * 0.419 + b.of(-0.07, 0.07), long = b.of(0.86, 1.08), end = q(a, long), o = q(a, 0.15), l = Math.hypot(end[0] - o[0], end[1] - o[1]); b.leaf(o, Math.atan2(end[1] - o[1], end[0] - o[0]), l, { wide: 0.34, bend: b.of(-0.25, 0.25), lit, deep: tone, ink: c.ink, line: r * 0.02, belly: 0.64 }); }
  b.lined(b.round([p[0], p[1] - r * 0.05], r * 0.28, 0.05, 9, 0.8, look), c.gold, c.ink, r * 0.04); b.fill(b.round([p[0] + r * 0.05, p[1] + r * 0.03], r * 0.17, 0.08, 7, 0.7, look), c.rust); for (let i = 0; i < 9; i++) b.dot(polar([p[0], p[1] - r * 0.05], i * 0.7, r * (i % 2 ? 0.2 : 0.12)), r * 0.022, c.ink);
}
function tulip(b: Hand, c: V, p: Pt, r: number, a: number, lit: string, tone: string) {
  const one = (d: number, l: number, w: number, s: 1 | -1, bend: number) => b.leaf(polar(p, a + Math.PI, r * 0.55), a + d, r * l, { wide: w, bend, lit, deep: tone, ink: c.ink, line: r * 0.036, belly: 0.4, side: s }); one(-0.16, 1.6, 0.42, 1, 0.1); one(0.2, 1.62, 0.42, -1, -0.1); one(-0.42, 1.55, 0.5, -1, 0.75); one(0.42, 1.5, 0.5, 1, -0.75); const s = one(0, 1.38, 0.56, 1, 0.12); for (const d of [-0.1, 0.1]) b.pull([s[1], polar(s[4], a + Math.PI / 2, r * d), polar(s[7], a + Math.PI / 2, r * d * 0.7)], r * 0.035, c.ink);
}
function bells(b: Hand, c: V, from: Pt, to: Pt, size: number, sag: number, lit: string) {
  const m = mix(from, to, 0.55), line = through([from, [m[0], m[1] - sag], to], 10), k = line.length - 1; b.pull([line[0], line[7], line[14], line[k]], size * 0.2, c.leaf, 0.9, 0.3);
  for (let i = 7; i <= k; i++) { const s = i % 2 ? 1 : -1, z = size * (1.15 - 0.6 * i / k), q: Pt = [line[i][0] + s * z * 0.35, line[i][1] + z * 0.3], a = Math.PI / 2 - s * 0.5; b.pull([line[i], q], size * 0.1, c.leaf, 0.8, 0.8); b.leaf(q, a, z * 1.2, { wide: 0.72, lit, deep: c.ink, belly: 0.68, side: s as 1 | -1 }); if (i < k - 3) b.pull([polar(q, a - 0.42, z * 1.1), polar(q, a, z * 0.95), polar(q, a + 0.42, z * 1.1)], z * 0.16, c.paper); }
}
export function flowerJar(w: number, h: number, c: V, grid: Grid | null): Hand {
  const b = new Hand(w, h, 5, grid), wide = w > h * 1.2, mid = w / 2, jarH = Math.min(h * (wide ? 0.36 : 0.35), w * 0.46, 380), base = h - 72, r = jarH * 0.45, mouth = base - jarH, top = 84, room = mouth - top, ry = room * (wide ? 0.74 : 0.78), cy = top + ry, rx = Math.min(w * 0.44 - 36, ry * (w > h * 2.1 ? 2.3 : wide ? 1.75 : 1.3));
  // The table: long pulls of pale blue under the foot.
  for (let i = 0; i < 8; i++) { const y = base - 8 + i * 6, l = Math.min(w * 0.42, 460) * (1 - i * 0.09); b.pull([[mid - l * b.of(0.85, 1), y], [mid - l * 0.3, y - 5], [mid + l * 0.4, y + 3], [mid + l * b.of(0.85, 1), y]], b.of(10, 20), i % 3 ? c.shade : c.pale, 0.05, 0.05, 4); }
  // Where the heads sit: a dome, filled by a spiral so that no side mirrors the other. Below the middle it is open, so that the stems show; at the sides it hangs over.
  const size = 96 * Math.min(1.05, Math.min(rx, ry * 1.5) / 370 + 0.1), count = Math.max(9, Math.round(rx * ry * 1.9 / (size * size * 1.75))), heads = Array.from({ length: count }, (_, i) => { const k = Math.sqrt((i + 0.4) / count), a = i * 2.39996 + 0.9, x = Math.cos(a) * k * 0.87, y = Math.sin(a) * k; return { p: [mid + x * rx, cy - ry * 0.4 + (y < 0 ? y * 0.5 : y * 0.42 + x * x * 0.2) * ry] as Pt, k, i }; });
  const neck: Pt = [mid, mouth + 10], stem = (to: Pt, i: number, thick = 9) => { const x = to[0] - mid, n: Pt = [mid + r * 0.3 * Math.max(-1, Math.min(1, x / rx * 1.3)), neck[1]]; b.pull([n, [n[0] + x * 0.22, n[1] - (n[1] - to[1]) * 0.42 - Math.abs(x) * 0.08], [n[0] + (to[0] - n[0]) * 0.68, n[1] + (to[1] - n[1]) * 0.8 - Math.abs(x) * 0.06], to], thick, i % 3 ? c.leaf : c.moss, 0.95, 0.6, 5); };
  for (const { p, i } of heads) stem(p, i);
  // A few leaves still on the stems.
  for (const [x, y, a] of [[-0.3, 0.32, -2.5], [0.34, 0.42, -0.75], [-0.12, 0.62, -2.1], [0.16, 0.7, -1.0]]) { const gap = mouth - cy; if (gap > 90) b.leaf([mid + x * r * (1 + y), mouth - y * gap], a, Math.min(150, gap * 0.75), { wide: 0.3, bend: a < -1.57 ? -0.6 : 0.6, lit: y > 0.5 ? c.moss : c.leaf, deep: y > 0.5 ? c.leaf : c.ink, rib: y > 0.5 ? c.paper : c.moss, side: a < -1.57 ? 1 : -1 }); }
  // Leaves behind, large and dark, out past the flowers.
  for (let i = 0; i < 40; i++) { const a = i * 2.39996, k = 0.3 + 0.7 * b.rnd(), p: Pt = [mid + Math.cos(a) * rx * k * 0.72, cy - ry * 0.36 + Math.sin(a) * ry * k * 0.42], out = Math.atan2(p[1] - neck[1] + 60, p[0] - mid) + b.of(-0.5, 0.5), long = b.of(100, 170), tip = polar(p, out, long); if (tip[1] > cy + ry * 0.16 || tip[0] < 80 || tip[0] > w - 80 || tip[1] < 74) continue; b.leaf(p, out, long, { wide: b.of(0.26, 0.46), bend: b.of(-0.7, 0.7), lit: i % 3 ? c.moss : c.leaf, deep: i % 3 ? c.leaf : c.ink, rib: i % 3 ? c.paper : c.moss, belly: b.of(0.36, 0.5), side: i % 2 ? 1 : -1, teeth: i % 4 ? 0 : 0.12 }); }
  for (const [x, y, s] of [[-1.04, 0.42, 70], [1.06, 0.3, 80]]) bells(b, c, [mid + x * rx * 0.3, cy], [mid + x * rx, cy + y * ry], 30, s, x > 0 ? c.blue : c.mid);
  // Buds on thin stems stand out past the rest.
  for (const [i, [a, k]] of ([[-2.75, 1.02], [-2.2, 1.0], [-1.72, 1.02], [-1.12, 1.03], [-0.62, 0.99], [-0.28, 1.05]] as Pt[]).entries()) { const p: Pt = [mid + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k * (0.94 + 0.03 * (i % 3))], from: Pt = [mid + Math.cos(a) * rx * 0.55, cy + Math.sin(a) * ry * 0.5]; b.pull([from, [mix(from, p, 0.6)[0], mix(from, p, 0.6)[1] - 10], p], 7, c.leaf, 0.9, 0.7); const look = Math.atan2(p[1] - cy, p[0] - mid) + (i % 2 ? 0.25 : -0.2); bud(b, c, p, size * (i % 2 ? 0.26 : 0.32), look, i % 3 ? c.mid : c.pale, i % 3 ? c.blue : c.mid); }
  // From the rim inwards, the large ones last, in front. Those at the rim are seen from the side.
  const kinds = heads.map(o => ({ ...o, kind: o.i < 4 ? (['peony', 'globe', 'daisy', 'globe'] as const)[o.i] : o.k > 0.72 ? (['cup', 'tulip', 'daisy', 'tulip', 'cup', 'daisy', 'globe'] as const)[o.i % 7] : (['daisy', 'tulip', 'cup', 'peony', 'daisy'] as const)[o.i % 5] })).sort((x, y) => y.k - x.k);
  for (const { p, k, i, kind } of kinds) { const a = Math.atan2(p[1] - cy - ry * 0.3, p[0] - mid), z = size * b.of(0.9, 1.1);
    if (kind === 'peony' || kind === 'globe') { for (const d of [-0.8, 0.9]) { const e = polar(p, a + d, z * 1.6); if (e[1] > 70 && e[0] > 70 && e[0] < w - 70) b.leaf(p, a + d, z * 1.5, { wide: 0.36, bend: d * 0.5, lit: c.leaf, deep: c.ink, rib: c.moss }); } (kind === 'peony' ? peony : globe)(b, c, p, z * (1.1 - 0.22 * k), i * 1.3, i % 2 ? c.paper : c.pale, i % 2 ? c.pale : c.mid); }
    else if (kind === 'cup') cup(b, c, p, z * 0.82, a + b.of(-0.3, 0.3), i % 2 ? c.pale : c.paper, i % 2 ? c.mid : c.pale); else if (kind === 'tulip') tulip(b, c, p, z * 0.7, a + b.of(-0.3, 0.3), i % 2 ? c.rust : c.mid, i % 2 ? c.ink : c.blue); else daisy(b, c, p, z * 0.82, b.of(-0.6, 0.6), i % 4 === 1 ? c.gold : c.paper, i % 4 === 1 ? c.rust : c.pale); }
  for (const s of [-1, 1]) for (let i = 1; i < 4; i++) b.leaf([mid + s * r * (0.05 + i * 0.12), mouth + 4], Math.PI / 2 - s * (1.35 - i * 0.12) + (i % 2 ? -0.4 * s : 0), r * b.of(0.5, 0.72), { wide: 0.34, bend: s * 0.9, lit: i % 2 ? c.moss : c.leaf, deep: i % 2 ? c.leaf : c.ink, rib: i % 2 ? c.paper : c.moss });
  // The jar.
  const shape: Pt[] = [[0.4, 0], [0.42, 0.035], [0.33, 0.09], [0.36, 0.15], [0.74, 0.27], [0.95, 0.42], [0.94, 0.57], [0.78, 0.76], [0.61, 0.9], [0.6, 0.95], [0.67, 1]], side = (k: number) => shape.map(([x, y]): Pt => [mid + x * r * k, mouth + y * jarH]), jar = [...side(1), ...side(-1).reverse()];
  b.fill(grow(jar, (x, y) => 5.5 + 2.5 * (x * 0.7 + y * 0.6)), c.ink); b.fill(jar, c.paper);
  b.fill([...shape.slice(2).map(([x, y]): Pt => [mid + x * r * 0.97, mouth + y * jarH - 1]), ...shape.slice(2).reverse().map(([x, y]): Pt => [mid + x * r * (0.62 + 0.1 * Math.sin(y * 9)), mouth + y * jarH - 1])], c.shade);
  const bow = (y: number, k: number, wide: number, color: string) => { const x = r * k, y0 = mouth + y * jarH; b.pull([[mid - x, y0 - 5], [mid - x * 0.5, y0 + 6], [mid, y0 + 10], [mid + x * 0.5, y0 + 6], [mid + x, y0 - 5]], wide, color, 0.8, 0.8, 3); };
  bow(0.02, 0.41, 14, c.ink); bow(0.12, 0.33, 6, c.blue); bow(0.155, 0.36, 4, c.blue); bow(0.245, 0.66, 12, c.blue); bow(0.285, 0.76, 4, c.ink); bow(0.72, 0.81, 4, c.ink); bow(0.765, 0.76, 12, c.blue); bow(0.985, 0.64, 13, c.ink);
  // On its belly a scroll with one open flower, painted in two blues.
  const f: Pt = [mid - r * 0.08, mouth + jarH * 0.52]; for (const s of [-1, 1]) { const q = (x: number, y: number): Pt => [f[0] + s * x * r, f[1] + y * jarH]; b.pull([q(0.15, 0.02), q(0.38, 0.09), q(0.62, 0.02), q(s > 0 ? 0.78 : 0.68, -0.1)], 6, c.ink, 0.6, 0.2, 4); for (const [x, y, a, l] of [[0.34, 0.08, 0.9, 0.2], [0.44, 0.08, -0.9, 0.24], [0.6, 0.03, 0.6, 0.2], [0.64, 0, -1.9, 0.2], [0.3, 0.07, -1.3, 0.2]]) b.leaf(q(x, y), s > 0 ? a : Math.PI - a, l * r, { wide: 0.44, lit: c.mid, deep: c.blue, ink: c.ink, line: 2.5, side: s as 1 | -1 }); }
  for (let i = 0; i < 8; i++) petal(b, f, i * 0.785 + 0.2, r * 0.27, 0.8, c.mid, c.blue, c.ink, 2.6); b.dot(f, r * 0.07, c.gold);
  // What has fallen on the table.
  globe(b, c, [mid + Math.min(r * 1.5, w / 2 - 175), base - 30], size * 0.55, 2.4, c.pale, c.blue); b.leaf([mid + r * 1.2, base - 6], 2.9, 95, { wide: 0.34, bend: 0.5, lit: c.moss, deep: c.leaf, rib: c.paper }); for (const [x, y, a] of [[-1.35, 0, 0.3], [-1.65, 14, -0.4], [-1.1, 22, 0.1]]) b.leaf([mid + x * r, base + y - 8], a, 40, { wide: 0.6, lit: c.pale, deep: c.mid, ink: c.ink, line: 2.5 });
  if (wide) { const coat = { ink: c.ink, coat: c.blue, pale: c.pale, breast: c.rust === c.blue ? c.mid : c.rust, white: c.paper }; bird(b, [Math.max(236, mid - r * 2.75), base - 30], 165, 1, 0.04, coat, 'Head of the bird'); }
  // The frame: two hand-pulled lines, and a sprig in each corner that differs.
  const line = (m: number, wide: number, color: string) => { const p: Pt[] = [[m, m], [w - m, m], [w - m, h - m], [m, h - m]]; p.forEach((q, i) => { const e = p[(i + 1) % 4], at = (t: number): Pt => { const [x, y] = mix(q, e, t); return [x + b.of(-1.6, 1.6), y + b.of(-1.6, 1.6)]; }; b.pull([at(0), at(0.25), at(0.5), at(0.75), at(1)], wide, color, 0.85, 0.85, 3); }); }; line(20, 15, c.blue); line(40, 4.5, c.ink);
  for (const [x, y, a] of [[46, 46, 0.785], [w - 46, 46, 2.356], [w - 46, h - 46, -2.356], [46, h - 46, -0.785]]) for (const d of [-0.62, 0, 0.62]) b.leaf([x, y], a + d, (d ? 58 : 74) * b.of(0.92, 1.08), { wide: 0.34, bend: d * 0.6, lit: c.mid, deep: c.blue });
  return b;
}

type K = Record<'paper' | 'haze' | 'silver' | 'leaf' | 'dark' | 'plum' | 'rose' | 'gold' | 'bark', string>;
function artichoke(b: Hand, c: K, p: Pt, r: number, a: number) {
  const q = (x: number, y: number): Pt => [p[0] + (x * Math.cos(a) - y * Math.sin(a)) * r, p[1] + (x * Math.sin(a) + y * Math.cos(a)) * r], up = a - Math.PI / 2;
  b.pull([q(0, 0.7), q(0.05, 1.2), q(-0.05, 1.75)], r * 0.26, c.dark, 0.9, 0.9); b.pull([q(-0.04, 0.8), q(0, 1.2), q(-0.09, 1.7)], r * 0.09, c.silver, 0.8, 0.6);
  // Scales from the tip down; each lower row stands before the one above it.
  const rows = [[2, 0.2, -0.42], [3, 0.42, -0.3], [4, 0.62, -0.12], [5, 0.78, 0.1], [5, 0.86, 0.34], [4, 0.72, 0.56], [3, 0.44, 0.74]];
  for (const [ri, [count, half, y]] of rows.entries()) { const order = Array.from({ length: count }, (_, i) => i / (count - 1) * 2 - 1).sort((m, n) => Math.abs(n) - Math.abs(m)); for (const s of order) { const lean = s * (0.62 - ri * 0.02), long = r * (0.62 + 0.05 * ri) * b.of(0.93, 1.07), s2 = q(s * half * 0.86, y + 0.12 + 0.1 * Math.abs(s)), d = up + lean; const sp = b.leaf(s2, d, long, { wide: 0.72, bend: -s * 0.35, lit: (ri + Math.round(s * 2)) % 3 ? c.silver : c.leaf, deep: (ri + Math.round(s * 2)) % 3 ? c.leaf : c.dark, ink: c.dark, line: r * 0.032, belly: 0.36, side: s < 0 ? -1 : 1 }); b.pull([sp[6], sp[8], polar(sp[9], d, r * 0.03)], r * 0.13, c.plum, 0.2, 0.15, 2); b.pull([sp[1], sp[4], sp[6]], r * 0.024, c.paper); } }
}
/** The large leaf of an artichoke: a rib with lobes that hang to both sides. */
function thistle(b: Hand, c: K, p: Pt, a: number, long: number, bend: number) {
  const line: Pt[] = [p]; for (let i = 1; i <= 12; i++) line.push(polar(line[i - 1], a + bend * i / 12, long / 12));
  for (let i = 2; i <= 10; i += 1.6) { const at = Math.round(i), d = a + bend * i / 12, l = long * 0.4 * Math.sin(Math.PI * Math.min(1, (i + 1.5) / 13)); for (const s of [-1, 1]) b.leaf(line[at], d + s * b.of(0.7, 0.95), l * b.of(0.88, 1.12), { wide: 0.5, bend: s * -0.6, lit: s > 0 ? c.leaf : c.silver, deep: s > 0 ? c.dark : c.leaf, belly: 0.42, side: s as 1 | -1 }); }
  b.leaf(line[10], a + bend, long * 0.24, { wide: 0.42, lit: c.silver, deep: c.leaf }); b.pull([line[0], line[4], line[8], line[12]], long * 0.04, c.haze, 0.9, 0.2, 3);
}
function fig(b: Hand, c: K, p: Pt, r: number, a: number, cut: boolean) {
  const q = (x: number, y: number, k = 1): Pt => [p[0] + (x * Math.cos(a) - y * Math.sin(a)) * r * k, p[1] + (x * Math.sin(a) + y * Math.cos(a)) * r * k], form: Pt[] = [[0, -1.25], [0.16, -1.05], [0.42, -0.66], [0.84, -0.12], [0.9, 0.38], [0.58, 0.8], [0.02, 0.93], [-0.56, 0.8], [-0.9, 0.36], [-0.82, -0.14], [-0.4, -0.68], [-0.15, -1.05]], ring = (k: number, d = 0) => form.map(([x, y]) => q(x * k, y * k + d));
  b.pull([q(0, -1.1), q(0.05, -1.35), q(0.2, -1.6)], r * 0.2, c.leaf, 0.9, 0.9);
  if (!cut) { b.lined(ring(1), c.plum, c.dark, r * 0.045); b.fill([q(0.1, -1), q(0.42, -0.6), q(0.8, -0.08), q(0.85, 0.38), q(0.54, 0.76), q(0.06, 0.88), q(0.4, 0.5), q(0.46, 0), q(0.24, -0.5)], c.dark); for (const x of [-0.6, -0.34, -0.06, 0.24]) b.pull([q(x * 0.3, -0.92), q(x, -0.2), q(x * 1.08, 0.3), q(x * 0.7, 0.7)], r * 0.055, c.rose, 0.2, 0.1, 3); b.pull([q(-0.62, -0.1), q(-0.68, 0.2), q(-0.5, 0.52)], r * 0.13, c.haze); return; }
  b.lined(ring(1), c.plum, c.dark, r * 0.045); b.fill(ring(0.88, 0.02), c.paper); b.fill(ring(0.66, 0.1).map(([x, y]): Pt => [x + b.of(-0.05, 0.05) * r, y + b.of(-0.05, 0.05) * r]), c.rose); b.fill(ring(0.3, 0.16), c.plum);
  for (let i = 0; i < 26; i++) { const t = i * 2.4, k = 0.24 + 0.32 * ((i * 7) % 10) / 10, o = q(Math.cos(t) * k, Math.sin(t) * k * 1.05 + 0.14); b.pull([o, polar(o, a + t, r * 0.09)], r * 0.05, i % 3 ? c.gold : c.paper, 0.5, 0.9); }
}
function lemon(b: Hand, c: K, p: Pt, r: number, a: number) {
  const q = (x: number, y: number): Pt => [p[0] + (x * Math.cos(a) - y * Math.sin(a)) * r, p[1] + (x * Math.sin(a) + y * Math.cos(a)) * r], form: Pt[] = [[1.52, 0.02], [1.3, 0.24], [1.02, 0.55], [0.45, 0.88], [-0.25, 0.9], [-0.85, 0.62], [-1.16, 0.14], [-1.12, -0.26], [-0.78, -0.68], [-0.15, -0.92], [0.5, -0.84], [1.02, -0.5], [1.3, -0.2]];
  b.lined(form.map(([x, y]) => q(x, y)), c.gold, c.dark, r * 0.045); b.fill([[1.4, 0.05], [1.0, 0.5], [0.44, 0.82], [-0.24, 0.84], [-0.8, 0.56], [-0.2, 0.6], [0.4, 0.5], [0.95, 0.2]].map(([x, y]) => q(x, y)), c.bark); b.pull([q(-0.8, -0.25), q(-0.45, -0.62), q(0.1, -0.68), q(0.5, -0.56)], r * 0.18, c.paper, 0.2, 0.1); for (let i = 0; i < 9; i++) b.dot(q(-0.6 + (i * 5 % 9) * 0.18, -0.3 + (i % 4) * 0.2), r * 0.035, c.bark);
}
function olives(b: Hand, c: K, from: Pt, a: number, long: number, bend: number) {
  const line: Pt[] = [from]; for (let i = 1; i <= 12; i++) line.push(polar(line[i - 1], a + bend * i / 12, long / 12)); b.pull([line[0], line[4], line[8], line[12]], long * 0.028, c.bark, 1, 0.3, 3);
  for (let i = 1; i <= 12; i++) { const s = i % 2 ? 1 : -1, d = a + bend * i / 12, dark = b.rnd() < 0.45; b.leaf(line[i], i === 12 ? d : d + s * b.of(0.45, 0.95), long * b.of(0.24, 0.33), { wide: b.of(0.19, 0.26), bend: s * b.of(-0.5, 0.2), lit: dark ? c.leaf : c.silver, deep: dark ? c.dark : c.leaf, rib: c.haze, side: s }); if (i % 3 === 1 && i < 11) { const o = polar(line[i], d - s * 1.1, long * 0.1), z = long * 0.052; b.pull([line[i], o], z * 0.25, c.bark, 0.8, 0.8); const f = b.round(o, z, 0.04, 9, 1.32, 0.3 * s); b.lined(f, i % 2 ? c.plum : c.leaf, c.dark, z * 0.12); b.pull([polar(o, 3.6, z * 0.6), polar(o, 4.1, z * 0.75)], z * 0.3, c.haze, 0.4, 0.4); } }
}
/** Half a lemon, its cut face towards us. */
function half(b: Hand, c: K, p: Pt, r: number, turn: number) {
  b.lined(b.round(p, r, 0.02, 14), c.gold, c.dark, r * 0.05); b.fill(b.round(p, r * 0.86, 0.02, 14), c.paper);
  for (let i = 0; i < 9; i++) { const a = turn + i * Math.PI * 2 / 9, q = (d: number, k: number) => polar(p, a + d, r * k); b.fill([q(0, 0.12), q(-0.2, 0.45), q(-0.27, 0.7), q(-0.12, b.of(0.75, 0.8)), q(0.13, b.of(0.75, 0.8)), q(0.27, 0.69), q(0.2, 0.45)], c.gold); b.pull([q(0.05, 0.3), q(0.1, 0.52), q(0.1, 0.7)], r * 0.06, i % 3 ? c.paper : c.bark, 0.3, 0.2, 2); }
}
export function kitchenGarden(w: number, h: number, c: K, _grid: Grid | null): Hand {
  const b = new Hand(w, h, 17), rows = Math.max(1, Math.round(h / 400)), cols = Math.max(2, Math.round(w / 400)), R = Math.min(w / cols / 2.75, h / rows / 2.75, 165), at = (i: number, j: number): Pt => [w * (i + 0.5) / cols + (rows > 1 ? (j % 2 ? 0.17 : -0.13) * w / cols : 0) + b.of(-0.1, 0.1) * R, h * (j + 0.5) / rows + ((i + j) % 2 ? 0.16 : -0.12) * R];
  const faint = { ...c, silver: c.haze, leaf: c.haze, dark: c.haze, bark: c.haze, plum: c.haze, haze: c.paper }; for (let i = 0; i < cols * rows * 2; i++) olives(b, faint, [w * ((i * 0.618) % 1), h * (i + 0.5) / cols / rows / 2], b.of(-3, 3), R * b.of(2.2, 3), b.of(-0.8, 0.8));
  // Each kind has three groupings, and what comes a fourth time is turned about. Every twig and leaf starts behind the fruit it belongs to.
  const seen = [0, 0, 0], spots = Array.from({ length: rows * cols }, (_, k) => { const i = k % cols, j = Math.floor(k / cols), kind = (i + j * (cols % 3 === 2 ? 1 : 2)) % 3, nth = seen[kind]++; return { p: at(i, j), kind, s: ([1, -1, 1, -1, 1, -1] as const)[nth % 6], k, way: nth % 3 }; });
  for (const { p, kind, s, way } of spots) { const q = (x: number, y: number): Pt => [p[0] + x * R * s, p[1] + y * R], turn = (a: number) => s > 0 ? a : Math.PI - a;
    if (!kind) for (const [y, a, l, d] of [[[0.95, -2.6, 2.3, 0.75], [1.0, -0.5, 2.3, -0.8], [1.1, 2.7, 1.8, -0.5]], [[0.7, 2.9, 2.1, -0.6], [0.8, -0.35, 2.2, 0.7]], [[0.9, -2.7, 2.2, -0.6], [0.95, 0.15, 2.1, 0.6], [0.9, -0.75, 2.2, 0.5]]][way]) thistle(b, c, q(0, y), turn(a), R * l, s * d);
    else for (const [x, y, a, l, d] of kind === 1 ? [[[-0.3, 0.2, 2.8, 2.0, -0.6], [0.4, 0.3, 0.45, 2.0, 0.6]], [[0.2, 0.2, -0.35, 2.2, 0.7], [-0.2, 0.5, 2.3, 1.8, 0.6]], [[-0.2, -0.2, -2.8, 2.1, -0.7], [0.3, 0.5, 0.9, 1.7, -0.7]]][way] : [[[0.2, 0.2, 0.3, 2.1, 0.6], [-0.2, 0.4, 2.6, 1.9, -0.6]], [[-0.3, 0, 3.0, 2.1, 0.7], [0.2, -0.2, -0.6, 2.0, 0.8]], [[0.1, 0.4, 2.2, 1.9, 0.8], [0.3, 0.1, 0.1, 2.0, -0.7]]][way]) olives(b, c, q(x, y), turn(a), R * l, s * d); }
  for (const { p, kind, s, way } of spots) { const q = (x: number, y: number): Pt => [p[0] + x * R * s, p[1] + y * R], turn = (a: number) => s > 0 ? a : Math.PI - a, leaf = (x: number, y: number, a: number, l: number, dark = true) => b.leaf(q(x, y), turn(a), l * R, { wide: kind === 1 ? 0.48 : 0.42, bend: b.of(-0.45, 0.45), lit: dark ? c.leaf : c.silver, deep: dark ? c.dark : c.leaf, rib: dark ? c.silver : c.haze, ink: c.dark, line: 3 });
    if (!kind) { if (way === 1) { artichoke(b, c, q(0.78, 0.42), R * 0.58, 0.55 * s); artichoke(b, c, q(-0.22, -0.2), R * 0.98, -0.22 * s); } else if (way === 2) { artichoke(b, c, q(-0.72, -0.42), R * 0.62, -0.5 * s); artichoke(b, c, q(0.62, -0.35), R * 0.7, 0.42 * s); artichoke(b, c, q(-0.02, 0.32), R * 0.74, 0.04 * s); } else artichoke(b, c, q(0, -0.15), R * 1.1, 0.1 * s); }
    else if (kind === 1) {
      if (way === 0) { leaf(0, -0.4, -2.5, 1.5); leaf(0.3, -0.4, -0.7, 1.5); leaf(-0.4, 0.3, 2.7, 1.25); fig(b, c, q(-0.62, -0.2), R * 0.78, -0.25 * s, false); fig(b, c, q(0.72, -0.05), R * 0.72, 0.3 * s, false); fig(b, c, q(-0.02, 0.72), R * 0.74, 0.06, true); }
      else if (way === 1) { leaf(0, -0.5, -1.9, 1.35); leaf(0.3, -0.2, -0.35, 1.6); leaf(-0.3, 0.2, 3.0, 1.45); fig(b, c, q(0.12, -0.42), R * 0.76, 0.12 * s, false); fig(b, c, q(-0.6, 0.55), R * 0.72, -0.75 * s, true); fig(b, c, q(0.62, 0.62), R * 0.72, 0.7 * s, true); }
      else { leaf(-0.2, -0.3, -2.2, 1.5); leaf(0.2, -0.5, -1.0, 1.4); leaf(0.5, 0.4, 0.35, 1.3); fig(b, c, q(0.5, -0.3), R * 0.7, 0.5 * s, true); fig(b, c, q(-0.35, 0.3), R * 0.92, -0.35 * s, false); fig(b, c, q(0.62, 0.85), R * 0.5, 0.95 * s, false); } }
    else if (way === 0) { leaf(-0.35, -0.3, -2.45, 1.75); leaf(0.05, -0.1, -1.6, 1.6, false); leaf(0.3, -0.35, -0.5, 1.7); leaf(-0.3, 0.4, 2.5, 1.25, false); lemon(b, c, q(0.6, -0.2), R * 0.64, turn(-0.95)); lemon(b, c, q(-0.55, -0.02), R * 0.68, turn(2.5)); half(b, c, q(0.2, 0.72), R * 0.68, 0.3); }
    else if (way === 1) { leaf(0.1, -0.3, -2.0, 1.55); leaf(0.4, 0, -0.75, 1.5, false); leaf(0.2, 0.4, 0.5, 1.45); lemon(b, c, q(0.3, -0.42), R * 0.62, turn(-0.15)); lemon(b, c, q(-0.62, 0.22), R * 0.66, turn(2.0)); lemon(b, c, q(0.42, 0.68), R * 0.68, turn(0.55)); }
    else { leaf(-0.1, -0.4, -1.1, 1.5); leaf(-0.4, -0.2, -2.7, 1.6, false); leaf(0.5, 0.3, 0.1, 1.4); leaf(0, 0.5, 1.9, 1.3); lemon(b, c, q(0.05, -0.38), R * 0.78, turn(-0.45)); half(b, c, q(-0.55, 0.5), R * 0.58, 0.8); half(b, c, q(0.56, 0.58), R * 0.64, 0.1); }
  }
  return b;
}
