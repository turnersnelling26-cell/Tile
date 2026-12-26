// Wisteria on an old vine, with two birds.
import { bird, Hand, polar, through, type Grid, type Pt } from './muralArtBrush.ts';

type C = Record<'paper' | 'haze' | 'lilac' | 'violet' | 'leaf' | 'moss' | 'bark' | 'ink' | 'rust', string>;
/** One hanging bunch along a line that bends. The flowers open from the top: wide ones above, then half closed ones, then buds that shrink to nothing. `back` ones hang behind, in fewer tones. */
function bunch(b: Hand, c: C, top: Pt, long: number, sway: number, full: number, back = false) {
  const axis = through([top, [top[0] + sway * long * 0.1, top[1] + long * 0.34], [top[0] + sway * long * 0.42, top[1] + long * 0.7], [top[0] + sway * long, top[1] + long * (1 - Math.abs(sway) * 0.3)]], 8), at = (t: number) => axis[Math.min(24, Math.round(t * 24))], rows = Math.round(long / 18.5);
  b.pull([top, at(0.4), at(0.8), at(1)], 4.5, c.moss, 0.8, 0.3);
  for (let r = rows; r >= 1; r--) { // from the tip up, so that each row hangs over the one below
    const t = r / rows, p = at(t), n = at(Math.min(1, t + 0.05)), m = at(Math.max(0, t - 0.05)), down = Math.atan2(n[1] - m[1], n[0] - m[0]), open = 1 - t, wide = (26 + long * 0.1) * full * Math.min(1, 0.45 + t * 3.2) * open ** 0.72 + 2, size = (8.5 + 16.5 * open ** 0.7) * Math.min(1.15, 0.72 + long / 900) * b.of(0.92, 1.08), count = wide > 44 ? 5 : wide > 28 ? 4 : wide > 14 ? 3 : t > 0.9 ? 1 : 2;
    for (const i of [0, count - 1, 1, count - 2, 2].filter((i, k, l) => i >= 0 && i < count && l.indexOf(i) === k)) { const s = count === 1 ? b.of(-0.4, 0.4) : (i / (count - 1) * 2 - 1) * b.of(0.8, 1.1) + (r % 2 ? 0.14 : -0.14), q: Pt = polar(polar(p, down - Math.PI / 2, s * wide), down, b.of(-6, 6) - Math.abs(s) * 3), a = down - s * 0.75 + b.of(-0.3, 0.3), pale = b.rnd() < 0.3;
      if (back) { b.fill(b.round(q, size * 0.78, 0.12, 6, 0.8, a), i % 2 ? c.haze : c.lilac); b.leaf([q[0], q[1] - size * 0.2], a, size * 1.2, { wide: 0.55, lit: c.lilac, deep: s > 0.2 ? c.violet : c.lilac, side: -1 }); continue; }
      if (t > 0.84) { b.leaf(polar(q, a, -size * 0.5), a, size * 1.5, { wide: 0.5, lit: c.violet, deep: s > -0.2 ? c.ink : c.violet, belly: 0.6, side: s > 0 ? 1 : -1 }); continue; }
      if (t > 0.6) { b.leaf(polar(q, a, -size * 0.7), a, size * 1.7, { wide: 0.62, lit: i % 2 ? c.lilac : c.violet, deep: i % 2 || s < 0 ? c.violet : c.ink, belly: 0.6, side: s > 0 ? 1 : -1 }); continue; }
      // Open: the banner folded back above, seen from the front in the middle and from the side at the rims, and the keel that hangs out of it.
      const front = Math.abs(s) < 0.55, f = (x: number, y: number): Pt => polar(polar(q, a, x * size), a - Math.PI / 2, y * size), side = s > 0 ? 1 : -1;
      if (front) { b.fill([f(0.15, 0), f(-0.05, 0.62), f(-0.55, 0.88), f(-0.98, 0.5), f(-0.84, 0), f(-0.98, -0.5), f(-0.55, -0.88), f(-0.05, -0.62)], pale ? c.haze : c.lilac); b.fill([f(-0.12, 0), f(-0.42, 0.24), f(-0.68, 0), f(-0.42, -0.24)], pale ? c.lilac : c.paper); }
      else b.fill([f(0.2, 0), f(-0.1, 0.5 * side), f(-0.62, 0.95 * side), f(-1.08, 0.72 * side), f(-0.95, 0.15 * side), f(-0.55, -0.18 * side)], pale ? c.haze : c.lilac);
      b.leaf(f(-0.42, 0), a + (front ? 0 : -0.25 * side), size * b.of(1.15, 1.45), { wide: front ? 0.72 : 0.52, bend: front ? 0 : -0.5 * side, lit: c.violet, deep: s > 0.3 || front && r % 4 === 0 ? c.ink : c.violet, belly: 0.52, side: s > 0 ? -1 : 1 }); } }
}
/** A leaf of the vine: pairs of leaflets along a stalk that hangs over. */
function spray(b: Hand, c: C, p: Pt, a: number, long: number, bend: number) {
  const pairs = 4, line: Pt[] = [p]; for (let i = 1; i <= 8; i++) line.push(polar(line[i - 1], a + bend * i / 8, long / 8)); b.pull([line[0], line[3], line[6], line[8]], long * 0.024, c.leaf, 0.9, 0.4);
  const end = a + bend; for (let i = 0; i < pairs; i++) { const k = 2 + Math.round(i * 1.75), along = a + bend * k / 8; for (const s of [-1, 1]) { const dark = b.rnd() < 0.42; b.leaf(line[k], along + s * b.of(0.75, 1.1), long * b.of(0.27, 0.36) * (1 - i * 0.05), { wide: b.of(0.36, 0.46), bend: s * -0.5, lit: dark ? c.leaf : c.moss, deep: dark ? c.ink : c.leaf, rib: dark ? c.moss : c.paper, side: s as 1 | -1, belly: 0.4 }); } } b.leaf(line[8], end, long * 0.36, { wide: 0.4, bend: 0.3, lit: c.moss, deep: c.leaf, rib: c.paper });
}
function wood(b: Hand, c: C, line: Pt[], wide: number, thin: number) {
  const p = through(line, 5), k = p.length - 1, off = (d: number): Pt[] => p.map(([x, y], i) => { const a = p[Math.max(0, i - 1)], e = p[Math.min(k, i + 1)], l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1, w = (wide + (thin - wide) * i / k) * d; return [x - (e[1] - a[1]) / l * w, y + (e[0] - a[0]) / l * w]; });
  const outer = (s: number) => off(s).map(([x, y], i): Pt => [x + 2.6 * Math.sin(i * 1.7 + s), y + 2.6 * Math.cos(i * 1.3)]); b.lined([...outer(0.5), ...outer(-0.5).reverse()], c.bark, c.ink, wide * 0.09);
  // Bark: long pulls that wind round the stem.
  for (let i = 0; i < k - 3; i += 2) { const s = i % 4 ? 1 : -1, len = Math.min(k, i + 6), a = off(0.36 * s), m = off(0.02), e = off(-0.32 * s); b.pull([a[i], m[Math.floor((i + len) / 2)], e[len]], (wide + (thin - wide) * i / k) * 0.12, i % 3 ? c.ink : c.rust, 0.2, 0.05, 3); }
}
/** The other bird: it sits upright, its breast to us, and turns its head back over the shoulder to the left. Its tail hangs down behind the twig. */
function looking(b: Hand, foot: Pt, long: number, c: { ink: string; coat: string; pale: string; breast: string; white: string }, name: string) {
  const k = long / 150, was: Pt = [foot[0] - 7 * k, foot[1] - 84 * k], to = b.clear(was, 25 * k), o: Pt = [foot[0] + to[0] - was[0], foot[1] + to[1] - was[1]], r = (list: Pt[]) => list.map(([x, y]): Pt => [o[0] + x * k, o[1] + y * k]);
  b.pull(r([[12, -10], [20, 22], [27, 56]]), 13 * k, c.ink, 0.8, 0.6); b.pull(r([[6, -10], [13, 22], [17, 60]]), 12 * k, c.coat, 0.8, 0.55); b.pull(r([[9, 8], [14, 30], [18, 52]]), 2.2 * k, c.pale);
  b.lined(r([[-12, -106], [6, -105], [18, -94], [21, -78], [29, -60], [33, -38], [27, -14], [12, 0], [-6, 1], [-21, -10], [-29, -32], [-27, -54], [-24, -70], [-27, -86], [-23, -99]]), c.pale, c.ink, 3.4 * k);
  b.fill(r([[-23, -66], [-10, -60], [6, -62], [17, -50], [20, -30], [13, -10], [0, -2], [-14, -8], [-25, -30], [-26, -50]]), c.breast);
  b.fill(r([[-26, -89], [-22, -100], [-12, -106], [6, -105], [18, -94], [21, -78], [12, -72], [2, -80], [-10, -88]]), c.coat);
  // One wing shows whole, of the other only the edge.
  b.fill(r([[17, -74], [27, -64], [34, -42], [31, -16], [22, 8], [15, -8], [13, -32], [12, -56]]), c.coat); for (const [x, y] of [[29, -4], [24, 4]] as Pt[]) b.pull(r([[23, -46], [x + 1, -24], [x - 1, y]]), 6 * k, c.ink, 0.5, 0.1); b.pull(r([[18, -54], [20, -34], [20, -10]]), 2 * k, c.pale); b.pull(r([[-23, -60], [-30, -40], [-26, -14]]), 7 * k, c.coat, 0.4, 0.1);
  for (const [x, y] of [[-12, -46], [-3, -50], [6, -45], [-8, -34], [2, -36]] as Pt[]) b.pull(r([[x - 3, y - 2], [x, y + 2], [x + 3, y - 2]]), 2.6 * k, c.ink);
  b.pull(r([[-27, -86], [-16, -86], [-4, -82], [6, -74]]), 5 * k, c.ink, 0.4, 0.1); b.fill(r([[-25, -91], [-43, -83], [-25, -80], [-27, -85]]), c.ink);
  const eye = r([[-14, -91]])[0]; b.dot(eye, 5 * k, c.white); b.dot(eye, 3.3 * k, c.ink); b.dot([eye[0] - 1.2 * k, eye[1] - 1.4 * k], 1.1 * k, c.white);
  // The legs reach the twig also where the head was moved off a joint.
  const down = (foot[1] - o[1]) / k; for (const x of [-8, 7]) { b.pull(r([[x, -2], [x, 5 + down / 2], [x, 12 + down]]), 3.2 * k, c.ink, 0.8, 0.8); b.pull(r([[x - 6, 14 + down], [x, 10 + down], [x + 6, 14 + down]]), 3 * k, c.ink, 0.5, 0.3); }
  b.keep(name, to, 20 * k);
}
export function wisteria(w: number, h: number, c: C, grid: Grid | null): Hand {
  const b = new Hand(w, h, 23, grid), tall = h > w, at = (x: number, y: number): Pt => [x * w, y * h];
  const trunk: Pt[] = tall ? [at(0.1, 1.04), at(0.15, 0.82), at(0.06, 0.6), at(0.13, 0.36), at(0.09, 0.16), at(0.3, 0.07), at(0.62, 0.075), at(1.04, 0.03)] : [at(0.07, 1.06), at(0.1, 0.76), at(0.045, 0.46), at(0.1, 0.2), at(0.28, 0.1), at(0.52, 0.12), at(0.76, 0.06), at(1.04, 0.1)];
  const perch: Pt[] = tall ? [at(0.12, 0.8), at(0.32, 0.785), at(0.58, 0.815), at(1.04, 0.76)] : [at(0.1, 0.745), at(0.3, 0.76), at(0.62, 0.785), at(1.04, 0.69)], mid: Pt[] = tall ? [at(0.1, 0.46), at(0.34, 0.425), at(0.66, 0.44), at(1.03, 0.4)] : [];
  const second = trunk.map(([x, y], i): Pt => [x + (i % 2 ? 26 : -22), y + (i % 2 ? 18 : -10)]);
  wood(b, c, second, 24, 9); if (mid.length) wood(b, c, mid, 24, 9); wood(b, c, perch, 27, 8); wood(b, c, trunk, 48, 17);
  const sprays: [number, number, number, number, number][] = tall
    ? [[0.2, 0.09, 2.4, 170, -0.8], [0.45, 0.06, 0.5, 170, 0.9], [0.8, 0.05, 2.2, 180, -0.6], [0.93, 0.06, 1.9, 190, 0.5], [0.12, 0.3, 0.1, 175, 0.9], [0.1, 0.5, 0.4, 170, 0.8], [0.72, 0.44, 0.3, 170, 0.8], [0.9, 0.42, 2.6, 170, -0.8], [0.13, 0.68, 0.3, 165, 0.8], [0.14, 0.9, -0.1, 200, 0.9], [0.85, 0.79, 0.7, 170, 0.8], [0.52, 0.81, 1.5, 170, 0.5], [0.95, 0.78, -0.9, 120, 0.9]]
    : [[0.14, 0.15, 2.1, 160, 0.5], [0.2, 0.12, 0.2, 165, 0.9], [0.42, 0.11, 2.5, 165, -0.8], [0.6, 0.1, 0.4, 170, 0.9], [0.83, 0.07, 2.5, 170, -0.8], [0.95, 0.09, 1.9, 190, 0.5], [0.06, 0.45, 0.1, 165, 0.9], [0.08, 0.62, 0.4, 150, 0.8], [0.12, 0.8, 0.6, 165, 0.5], [0.85, 0.75, 0.6, 165, 0.6], [0.72, 0.78, 1.7, 150, -0.6], [0.96, 0.7, -0.8, 115, 0.9]];
  const back = sprays.filter((_, i) => i % 3 === 0), front = sprays.filter((_, i) => i % 3); for (const [x, y, a, l, d] of back) spray(b, c, at(x, y), a, l, d);
  // The bunches hang in groups with air between them, short and long, some blown to one side. The space over the birds stays open.
  type Bunch = [number, number, number, number, number]; const k = Math.min(1, h / (tall ? 1330 : 780));
  const far: Bunch[] = tall ? [[0.44, 0.08, 270, 0.1, 0.8], [0.82, 0.06, 330, -0.1, 0.8], [0.54, 0.44, 250, -0.1, 0.8], [0.95, 0.41, 270, 0.1, 0.8]] : [[0.27, 0.12, 250, 0.14, 0.8], [0.61, 0.12, 200, -0.2, 0.7], [0.72, 0.09, 275, 0.1, 0.8], [0.96, 0.09, 300, -0.12, 0.8]];
  const list: Bunch[] = tall
    ? [[0.25, 0.1, 210, 0.2, 0.85], [0.35, 0.075, 390, 0.12, 1.1], [0.57, 0.08, 255, -0.16, 0.95], [0.71, 0.065, 430, -0.1, 1.15], [0.92, 0.05, 330, 0.14, 1], [0.27, 0.44, 180, 0.24, 0.8], [0.43, 0.435, 330, 0.13, 1], [0.66, 0.44, 235, -0.2, 0.9], [0.84, 0.425, 400, -0.1, 1.1]]
    : [[0.2, 0.14, 215, 0.24, 0.85], [0.33, 0.115, 355, 0.14, 1.05], [0.43, 0.12, 165, -0.2, 0.8], [0.57, 0.12, 270, 0.16, 0.95], [0.67, 0.1, 185, -0.22, 0.8], [0.79, 0.07, 455, -0.12, 1.15], [0.9, 0.09, 290, 0.2, 0.95]];
  for (const [x, y, l, s, f] of far) bunch(b, c, at(x, y), l * k, s, f, true); for (const [x, y, l, s, f] of list) bunch(b, c, at(x, y), l * k, s, f); for (const [x, y, a, l, d] of front) spray(b, c, at(x, y), a, l, d);
  const coat = { ink: c.ink, coat: c.violet, pale: c.haze, breast: c.rust, white: c.paper }, line = through(perch, 12), on = (x: number): Pt => { const [u, v] = line.reduce((a, l) => Math.abs(l[0] - x * w) < Math.abs(a[0] - x * w) ? l : a); return [u, v - 13]; }, [p, q] = tall ? [on(0.42), on(0.7)] : [on(0.47), on(0.66)], size = tall ? 180 : Math.min(165, h * 0.21);
  bird(b, p, size, 1, 0.12, coat, 'Head of the left bird'); looking(b, q, size * 0.94, { ...coat, coat: c.leaf, pale: c.moss }, 'Head of the right bird');
  // Petals that have fallen.
  for (let i = 0; i < 13; i++) { const k = at(b.of(0.25, 0.95), b.of(0.86, 0.985)); b.leaf(k, b.of(-0.6, 0.6), b.of(15, 25), { wide: 0.62, lit: i % 3 ? c.lilac : c.violet, deep: i % 3 ? c.violet : c.ink }); }
  return b;
}
