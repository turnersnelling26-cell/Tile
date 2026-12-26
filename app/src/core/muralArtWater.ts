// Koi between lily pads, seen from above.
import { grow, Hand, mix, polar, type Grid, type Pt } from './muralArtBrush.ts';

type C = Record<'water' | 'deep' | 'ripple' | 'leaf' | 'moss' | 'white' | 'red' | 'gold' | 'ink', string>;
const half = (t: number) => { const at: Pt[] = [[0, 0.034], [0.05, 0.06], [0.13, 0.082], [0.26, 0.106], [0.4, 0.108], [0.55, 0.09], [0.7, 0.07], [0.86, 0.052], [1, 0.044]]; const i = Math.max(1, at.findIndex(a => a[0] >= t)), [a, b] = [at[i - 1], at[i]]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))); };

/** One fish: its head at `head`, looking to `a`, its body in a bow of `bow`. `coat` are the patches as [along, across, long, wide]. */
function koi(b: Hand, c: C, start: Pt, a: number, long: number, bow: number, coat: { base: string; tone: string; scale: string; patch: string; patches: number[][]; second?: string; more?: number[][] }, name: string) {
  // The spine swings one way behind the gills and back again at the tail, and the tail fin follows it.
  const near = b.clear(polar(start, a + Math.PI, long * 0.07), long * 0.085), head = polar(near, a, long * 0.07), k = 24, all = 36, spine: Pt[] = [head], way: number[] = [a + Math.PI];
  for (let i = 1; i <= all; i++) { const t = i / k; way.push(a + Math.PI + bow * (0.62 * Math.sin(Math.max(0, t - 0.1) * 5.1) + 0.2 * t)); spine.push(polar(spine[i - 1], way[i], long / k)); }
  const on = (t: number, s: number, wide = half(Math.min(1, t))): Pt => { const f = Math.max(0, Math.min(all, t * k)), i = Math.min(all - 1, Math.floor(f)), p = mix(spine[i], spine[i + 1], f - i), d = way[i] + (way[i + 1] - way[i]) * (f - i); return polar(p, d + Math.PI / 2, s * wide * long); };
  const frame = (t: number, s: number, side: number) => { const o = on(t, s), d = way[Math.round(t * k)]; return (x: number, y: number): Pt => polar(polar(o, d, x * long), d + side * Math.PI / 2, y * long); };
  const sides = [0, 0.04, 0.12, 0.24, 0.38, 0.52, 0.66, 0.8, 0.92, 1], body: Pt[] = [polar(head, a, long * 0.022), ...sides.map(t => on(t, 1)), ...sides.toReversed().map(t => on(t, -1))];
  const tail = (x: number, y: number) => on(1 + x, y, 1), up = bow > 0 ? 1 : -1, fan = ([[-0.12, 0.05], [0.02, 0.046], [0.11, 0.08], [0.21, 0.135], [0.32, 0.185], [0.43, 0.19], [0.385, 0.135], [0.3, 0.075], [0.235, 0.02], [0.205, -0.01], [0.24, -0.04], [0.3, -0.075], [0.35, -0.125], [0.36, -0.165], [0.27, -0.155], [0.17, -0.105], [0.09, -0.065], [0.02, -0.046], [-0.12, -0.05]] as Pt[]).map(([x, y]) => tail(x, y * up));
  // Its shade on the ground.
  for (const form of [fan, body]) b.fill(form.map(([x, y]): Pt => [x + long * 0.05, y + long * 0.09]), c.deep);
  const fins: (() => void)[] = [];
  for (const side of [1, -1]) for (const [t, size] of [[0.21, 1], [0.6, 0.52]]) {
    const f = frame(t, side * 0.8, side), z = size * (side === up ? 1.05 : 0.92), sweep = side === up ? 0.02 : 0.07, p = (x: number, y: number) => f((x + y * sweep * 5) * z, y * z);
    b.lined([p(-0.025, -0.03), p(-0.02, 0.06), p(0.01, 0.14), p(0.055, 0.205), p(0.105, 0.232), p(0.128, 0.205), p(0.16, 0.19), p(0.163, 0.155), p(0.18, 0.125), p(0.16, 0.09), p(0.115, 0.045), p(0.06, -0.03)], c.white, c.ink, long * 0.008);
    fins.push(() => { for (const [x, y] of [[0.035, 0.15], [0.07, 0.19], [0.105, 0.185], [0.13, 0.155], [0.145, 0.115]]) b.pull([p(0.005 + x * 0.12, 0.01), p(x * 0.45, y * 0.55), p(x, y)], long * 0.012 * z, coat.tone, 0.6, 0.1); });
  }
  for (const f of fins) f();
  // Body and tail are one form: both lines first, then the tail, then the body that runs out in a point over it.
  const line = long * 0.0095, edge = (p: Pt[]) => grow(p, (x, y, i) => line * (0.62 + 0.5 * (x * 0.6 + y * 0.8) + 0.22 * Math.sin(i * 1.9))); b.fill(edge(fan), c.ink); b.fill(edge([...body.slice(0, 10), ...body.slice(11)]), c.ink); b.fill(fan, c.white);
  for (const [x, y] of [[0.36, 0.165], [0.34, 0.125], [0.27, 0.095], [0.22, 0.045], [0.2, 0.005], [0.22, -0.045], [0.27, -0.085], [0.31, -0.125], [0.25, -0.13]]) b.pull([tail(-0.02, y * 0.1 * up), tail(x * 0.5, y * 0.4 * up), tail(x, y * up)], long * 0.012, coat.tone, 0.6, 0.08);
  b.fill([...body.slice(0, 10), tail(0.0, 0.041), tail(0.07, 0.027), tail(0.13, 0.002), tail(0.07, -0.027), tail(0.0, -0.041), ...body.slice(12)], coat.base);
  // Second tone along the lower flank, then the patches, which end short of the outline.
  const low = Math.sin(a + Math.PI / 2 + Math.PI) > 0 || Math.abs(Math.sin(a)) > 0.9 && Math.cos(a) < 0 ? 1 : -1;
  b.fill([...[0.1, 0.25, 0.42, 0.6, 0.78, 0.96].map(t => on(t, low * 0.96)), ...[0.96, 0.78, 0.6, 0.42, 0.25, 0.1].map((t, i) => on(t, low * (0.6 + 0.1 * (i % 2))))], coat.tone);
  const patch = (list: number[][], color: string) => { for (const [t, s, lt, ls] of list) b.fill(Array.from({ length: 13 }, (_, i) => { const u = i / 13 * Math.PI * 2, j = b.of(0.8, 1.16); return on(Math.max(0.015, Math.min(0.99, t + Math.cos(u) * lt * j)), Math.max(-0.95, Math.min(0.95, s + Math.sin(u) * ls * j))); }), color); };
  patch(coat.patches, coat.patch); if (coat.more) patch(coat.more, coat.second!);
  // Scales lie in rows, each row between the two before it; quiet, so in the second tone, and left off here and there.
  for (let r = 0; r < 19; r++) { const t = 0.235 + r * 0.037, n = 4, w = 0.86 / n; for (let i = 0; i < n + r % 2; i++) { const s = (i - (n - 1 + r % 2) / 2) * 2 * w; if (Math.abs(s) > 0.8 || b.rnd() < 0.07) continue; b.pull([on(t - 0.017, s - w * 0.88), on(t + 0.004, s - w * 0.6), on(t + 0.012, s), on(t + 0.004, s + w * 0.6), on(t - 0.017, s + w * 0.88)], long * 0.0065, coat.scale, 0.3, 0.3, 1); } }
  // Gill, back fin, eyes and barbels.
  for (const s of [1, -1]) b.pull([on(0.15, s * 0.9), on(0.185, s * 0.55), on(0.165, s * 0.2)], long * 0.012, c.ink);
  b.fill([on(0.31, 0), on(0.37, 0.24), on(0.46, 0.36), on(0.55, 0.32), on(0.62, 0.34), on(0.66, 0.1), on(0.55, -0.03), on(0.42, 0)], c.white); b.pull([on(0.31, 0), on(0.42, 0.02), on(0.54, -0.02), on(0.67, 0.08)], long * 0.009, c.ink, 0.5, 0.1); for (const t of [0.38, 0.44, 0.5, 0.56]) b.pull([on(t, 0), on(t + 0.035, 0.24 - (t - 0.38) * 0.4)], long * 0.007, coat.tone);
  for (const s of [1, -1]) { b.dot(on(0.075, s * 0.74), long * 0.0125, c.ink); b.dot(on(0.069, s * 0.72), long * 0.004, c.white); b.pull([on(0.005, s * 0.7), polar(on(0, s * 1.2), a, long * 0.02), polar(on(0, s * 2), a, long * 0.015)], long * 0.008, c.ink, 0.7, 0.1); b.dot(on(0.022, s * 0.3), long * 0.0045, c.ink); }
  b.keep(name, near, long * 0.075);
}
function pad(b: Hand, c: C, p: Pt, r: number, notch: number, light: boolean) {
  const [lit, deep] = light ? [c.moss, c.leaf] : [c.leaf, c.ink], at = (a: number, k: number) => polar(p, notch + a, r * k), edge = Array.from({ length: 23 }, (_, i) => at(0.13 + i / 22 * (Math.PI * 2 - 0.26), b.of(0.965, 1.035))), whole: Pt[] = [at(0, 0.1), ...edge];
  b.fill(whole.map(([x, y]): Pt => [x + r * 0.1, y + r * 0.16]), c.deep); b.lined(whole, lit, c.ink, r * 0.045);
  const s = b.of(0.6, 1.4); b.fill([at(s, 0.08), ...Array.from({ length: 9 }, (_, i) => at(s + i * 0.24, b.of(0.86, 0.95))), at(s + 1.2, 0.4)], deep === c.ink ? c.leaf : deep);
  for (let i = 0; i < 11; i++) { const a = 0.42 + i * 0.545 + b.of(-0.07, 0.07), long = b.of(0.78, 0.93); b.pull([at(a, 0.08), at(a + 0.05, long * 0.5), at(a + b.of(-0.03, 0.05), long)], r * 0.036, light ? c.ink : c.moss, 0.7, 0.05); if (i % 2) b.pull([at(a + 0.04, long * 0.55), at(a + 0.13, long * 0.75), at(a + 0.22, long * 0.93)], r * 0.024, light ? c.ink : c.moss, 0.5, 0.05); }
  b.pull([at(3.5, 0.93), at(4, 0.945), at(4.5, 0.93), at(5, 0.945)], r * 0.05, light ? c.white : c.moss);
}
function lily(b: Hand, c: C, p: Pt, r: number, turn: number, petal: string, tone: string) {
  for (const [count, long, wide, off] of [[9, 1, 0.44, 0], [8, 0.8, 0.46, 0.3], [6, 0.55, 0.5, 0.1]]) for (let i = 0; i < count; i++) {
    const a = turn + off + i / count * Math.PI * 2 + b.of(-0.09, 0.09), l = r * long * b.of(0.88, 1.1) * (1 - 0.16 * Math.abs(Math.sin(a))); b.leaf(polar(p, a, r * 0.08), a, l, { wide, bend: b.of(-0.3, 0.3), lit: petal, deep: tone, ink: c.ink, line: r * 0.032, belly: 0.58, side: Math.cos(a) > 0 ? 1 : -1 });
    b.pull([polar(p, a, l * 0.35), polar(p, a + 0.03, l * 0.75)], r * 0.024, c.ink); }
  for (let i = 0; i < 12; i++) { const a = turn + i * 0.53; b.pull([polar(p, a, r * 0.03), polar(p, a + 0.15, r * b.of(0.17, 0.25))], r * 0.075, c.gold, 0.5, 0.9); } b.dot(p, r * 0.075, c.red);
}

export function koiPond(w: number, h: number, c: C, grid: Grid | null): Hand {
  const b = new Hand(w, h, 41, grid), tall = h > w, at = (x: number, y: number): Pt => [x * w, y * h], u = Math.min(1, Math.min(w, h) / 700);
  // Water: broad bows of the brush round a middle that lies outside, darker below, and long light ripples.
  for (let i = 0; i < 9; i++) { const y = h * (i + 0.5) / 9 + b.of(-20, 20), x = b.of(-0.1, 0.5) * w, l = b.of(0.5, 0.9) * w; b.pull([[x, y], [x + l * 0.3, y - b.of(10, 45)], [x + l * 0.65, y + b.of(-8, 30)], [x + l, y - b.of(0, 30)]], b.of(24, 62), i % 3 ? c.deep : c.ripple, 0.1, 0.05, 4); }
  for (let i = 0; i < 26; i++) { const x = b.of(-0.05, 0.85) * w, y = b.of(0.03, 0.97) * h, l = b.of(90, 300); b.pull([[x, y], [x + l * 0.35, y - b.of(5, 20)], [x + l * 0.7, y + b.of(0, 12)], [x + l, y - b.of(0, 14)]], b.of(4, 12), c.ripple); }
  const long = 455 * u * (tall ? Math.min(1, w / 790) : 1), red = { base: c.white, tone: c.ripple, scale: c.ripple, patch: c.red, patches: [[0.1, 0, 0.055, 0.62], [0.33, 0.1, 0.1, 0.85], [0.6, -0.15, 0.09, 0.9], [0.86, 0.1, 0.05, 0.8]] }, three = { base: c.white, tone: c.ripple, scale: c.ripple, patch: c.red, patches: [[0.13, 0.2, 0.09, 0.7], [0.45, -0.2, 0.11, 0.8], [0.78, 0.2, 0.08, 0.8]], second: c.ink, more: [[0.28, -0.6, 0.05, 0.34], [0.31, 0.6, 0.035, 0.3], [0.6, 0.45, 0.045, 0.42], [0.68, -0.6, 0.035, 0.3]] }, gold = { base: c.gold, tone: c.red, scale: c.red, patch: c.gold, patches: [] };
  // They swim after one another in a loose ring.
  const fish: [Pt, number, number, number, typeof red, string][] = tall
    ? [[at(0.84, 0.17), -1.5, long * 1.02, 1.1, red, 'Head of the red and white koi'], [at(0.27, 0.65), 1.71, long * 0.98, 1, three, 'Head of the spotted koi'], [at(0.67, 0.765), -0.33, long * 0.8, -0.9, gold, 'Head of the golden koi']]
    : [[at(w > h * 2 ? 0.66 : 0.655, 0.28), -0.12, long, 1, red, 'Head of the red and white koi'], [at(w > h * 2 ? 0.2 : 0.25, 0.61), 3.4, long * 0.98, 0.95, three, 'Head of the spotted koi'], [at(0.945, 0.19), -0.66, long * 0.8, -0.8, gold, 'Head of the golden koi']];
  for (const [p, a, l, bow, coat, name] of fish) koi(b, c, p, a, l, bow, coat, name);
  // Pads in two opposite corners, running out of the picture, with a few small ones that drift.
  const pads: [number, number, number, number, boolean][] = tall
    ? [[0.02, 0.04, 175, 0.9, false], [0.4, 0.015, 120, 1.9, true], [0.06, 0.19, 105, 0.2, true], [0.3, 0.13, 70, 2.5, false], [1.0, 0.98, 185, 3.8, false], [0.6, 1.0, 135, 4.4, true], [0.98, 0.83, 115, 3.1, true], [0.72, 0.9, 82, 5.3, false], [0.02, 0.46, 62, 5.8, true], [0.99, 0.6, 58, 2.7, false]]
    : [[0.03, 0.05, 185, 0.8, false], [0.21, 0.03, 120, 1.7, true], [0.04, 0.36, 105, 0.2, true], [0.17, 0.27, 68, 2.4, false], [0.98, 0.95, 190, 3.9, false], [0.79, 1.0, 130, 4.5, true], [0.99, 0.64, 105, 3.0, true], [0.84, 0.78, 72, 5.3, false], [0.17, 0.97, 62, 5.8, true], [0.8, 0.07, 62, 2.7, false]];
  for (const [x, y, r, n, light] of pads) pad(b, c, at(x, y), r * u, n, light);
  if (tall) { lily(b, c, at(0.21, 0.095), 112 * u, 0.2, c.white, c.ripple); lily(b, c, at(0.8, 0.92), 98 * u, 0.7, c.white, c.ripple); } else { lily(b, c, at(0.115, 0.15), 112 * u, 0.2, c.white, c.ripple); lily(b, c, at(0.885, 0.86), 98 * u, 0.7, c.white, c.ripple); }
  return b;
}
