// Live oaks over a creek with bluebonnets in front: the Texas hill country in a few flat tones.
import { Hand, polar, through, type Grid, type Pt } from './muralArtBrush.ts';

type C = Record<'paper' | 'haze' | 'far' | 'sage' | 'green' | 'dark' | 'bark' | 'blue' | 'red' | 'sun', string>;
/** A tuft of small leaves, as one form. */
const tuft = (b: Hand, p: Pt, r: number): Pt[] => { const k = 6, off = b.of(0, 3); return Array.from({ length: k * 2 }, (_, i) => { const a = off + (i + b.of(-0.2, 0.2)) / k * Math.PI, d = r * (i % 2 ? b.of(0.72, 0.84) : b.of(0.94, 1.16)); return [p[0] + Math.cos(a) * d * 1.12, p[1] + Math.sin(a) * d * 0.86]; }); };
/** A limb that tapers and is never quite straight: its form, the shade below it, and the bark in brush lines that run with it. */
function limb(b: Hand, c: C, line: Pt[], wide: number, thin: number, bark = true) {
  const p = through(line, 4), k = p.length - 1, off = b.of(0, 6), at = (i: number, s: number): Pt => { const u = p[Math.max(0, i - 1)], v = p[Math.min(k, i + 1)], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, w = (thin + (wide - thin) * (1 - i / k) ** 1.25) / 2 * s * (1 + 0.13 * Math.sin(i * 1.9 + off + s)); return [p[i][0] - (v[1] - u[1]) / l * w, p[i][1] + (v[0] - u[0]) / l * w]; }, all = p.map((_, i) => i);
  b.fill([...all.map(i => at(i, 1)), ...all.toReversed().map(i => at(i, -1))], c.bark); if (!bark) return;
  // The shade lies on whichever side looks down, or to the right on the way up.
  const low = p.at(-1)![0] > p[0][0] ? 1 : -1; b.fill([...all.map(i => at(i, low)), ...all.toReversed().map(i => at(i, low * (0.42 + 0.16 * Math.sin(i * 2.3))))], c.dark);
  for (let i = 1; i < k - 3; i++) for (const s of [-0.5, -0.12, 0.2]) { if (b.rnd() < 0.34) continue; const e = Math.min(k, i + 2 + Math.floor(b.rnd() * 3)), q = s * low * b.of(0.8, 1.2); b.pull([at(i, q), at(Math.floor((i + e) / 2), q + b.of(-0.12, 0.12)), at(e, q * 0.8)], (thin + (wide - thin) * (1 - i / k)) * b.of(0.05, 0.085) + 0.7, c.dark, 0.2, 0.05, 2); }
}
/** An old live oak: a short trunk, limbs that go out low, dip and rise again, and small tufts of leaves with the sky between. Measures are shares of `r`, up from the foot. */
function oak(b: Hand, c: C, foot: Pt, r: number, high: number) {
  const at = ([x, y]: Pt): Pt => [foot[0] + x * r, foot[1] - y * r * (y > 0.3 ? 1 + (high - 1) * (y - 0.3) / y : 1)];
  const limbs: [Pt[], number][] = [
    [[[0.03, 0.02], [0.05, 0.3], [0.05, 0.5], [0.14, 0.7], [0.07, 0.88], [0.15, 1.08]], 0.17],
    [[[-0.02, 0.02], [0, 0.28], [-0.09, 0.5], [-0.3, 0.63], [-0.42, 0.84], [-0.68, 0.95]], 0.18],
    [[[0.05, 0.02], [0.06, 0.27], [0.2, 0.5], [0.42, 0.62], [0.52, 0.84], [0.8, 0.95]], 0.18],
    [[[0.07, 0], [0.06, 0.18], [0.18, 0.36], [0.43, 0.4], [0.68, 0.53], [0.93, 0.47], [1.2, 0.58]], 0.2],
    [[[-0.06, 0], [-0.04, 0.18], [-0.15, 0.35], [-0.4, 0.43], [-0.64, 0.38], [-0.88, 0.47], [-1.16, 0.44]], 0.22]];
  // Pads of leaves: where, how wide, and whether they lie behind the limbs.
  const pads: [number, number, number, boolean][] = [[-0.2, 0.86, 0.2, true], [0.3, 0.88, 0.21, true], [-0.56, 0.66, 0.15, true], [0.64, 0.72, 0.16, true], [0.0, 1.06, 0.22, true],
    [-1.17, 0.52, 0.17, false], [-0.9, 0.6, 0.17, false], [-0.98, 0.82, 0.17, false], [-0.72, 1.0, 0.21, false], [-0.42, 1.12, 0.2, false], [-0.44, 0.88, 0.13, false], [-0.12, 1.24, 0.22, false], [0.22, 1.26, 0.22, false], [0.06, 0.98, 0.14, false], [0.55, 1.12, 0.22, false], [0.42, 0.86, 0.12, false], [0.84, 0.98, 0.2, false], [1.02, 0.74, 0.19, false], [1.24, 0.62, 0.17, false], [0.78, 0.64, 0.12, false], [-0.66, 0.5, 0.09, false]];
  const spread = (x: number, y: number, s: number, count: number, size: number, color: string, up: number, share: number) => { for (let i = 0; i < count; i++) { const a = i * 2.4 + b.of(-0.3, 0.3), d = Math.sqrt((i + 0.5) / count) * share, v = Math.sin(a) * d; b.fill(tuft(b, at([x + Math.cos(a) * d * s * 1.12 - up * 0.3 * s, y + up * s + v * s * (v < 0 ? 0.42 : 0.72)]), r * size * b.of(0.8, 1.2)), color); } };
  for (const [x, y, s, back] of pads) if (back) { spread(x, y, s, Math.round(s * 75), 0.05, c.dark, 0, 1); spread(x, y, s, Math.round(s * 34), 0.036, c.green, 0.1, 0.85); }
  for (const [line, w] of limbs) { const p = through(line.map(at), 6), n = p.length - 1;
    // Each limb divides, and divides again.
    for (const [i, t] of [0.5, 0.63, 0.76, 0.88].entries()) { const k = Math.round(n * t), q = p[k], a = Math.atan2(p[k + 1][1] - q[1], p[k + 1][0] - q[0]), side = Math.abs(Math.sin(a)) > 0.75 ? i % 2 ? 1 : -1 : Math.cos(a) > 0 ? -1 : 1, l = r * (0.36 - t * 0.16), e = polar(q, a + side * 0.55, l * 0.5), f = polar(e, a + side * 0.95, l * 0.5); limb(b, c, [q, e, f], r * w * (1.05 - t) * 0.62 + 2, 2.4, false); for (const d of [-0.5, 0.35]) limb(b, c, [e, polar(e, a + side * 0.7 + d, l * 0.26), polar(e, a + side * 0.9 + d * 1.9, l * 0.55)], r * 0.02, 1.8, false); }
    limb(b, c, line.map(at), r * w, r * 0.014); }
  // The foot: roots that run out into the ground, and the hollows between them.
  b.fill([at([-0.34, -0.035]), at([-0.2, 0.015]), at([-0.135, 0.1]), at([-0.125, 0.22]), at([-0.02, 0.3]), at([0.1, 0.26]), at([0.15, 0.2]), at([0.15, 0.09]), at([0.22, 0.01]), at([0.38, -0.04]), at([0.17, -0.03]), at([0.08, -0.055]), at([-0.03, -0.025]), at([-0.14, -0.06])], c.bark);
  b.fill([at([0.38, -0.04]), at([0.22, 0.01]), at([0.15, 0.09]), at([0.155, 0.22]), at([0.1, 0.24]), at([0.09, 0.1]), at([0.12, 0.0]), at([0.17, -0.03])], c.dark);
  for (const [x, w, bow] of [[-0.09, 0.014, -0.05], [-0.055, 0.024, -0.03], [-0.02, 0.012, 0.01], [0.015, 0.026, 0], [0.05, 0.014, 0.02], [-0.075, 0.01, -0.09]]) b.pull([at([x * 1.5 + bow, b.of(-0.02, 0.02)]), at([x + bow * 0.2, 0.1]), at([x * 0.9 + 0.01, 0.2]), at([x * 1.2 + bow * 0.3, b.of(0.29, 0.36)])], r * w, c.dark, 0.3, 0.05);
  b.fill([at([0.0, 0.13]), at([0.022, 0.16]), at([0.03, 0.2]), at([0.012, 0.225]), at([-0.012, 0.19])], c.dark);
  for (const [x, y, s, back] of pads) if (!back) { spread(x, y, s, Math.round(s * 92), 0.05, c.dark, 0, 1); spread(x, y, s, Math.round(s * 80), 0.039, c.green, 0.14, 0.9); spread(x, y, s, Math.round(s * 62), 0.026, c.sage, 0.34, 0.72); }
  for (const [x, y, s] of pads) for (let i = 0; i < s * 30; i++) { const a = b.of(0, 6.28), q = at([x + Math.cos(a) * s * 1.3, y + Math.sin(a) * s * (Math.sin(a) < 0 ? 0.62 : 0.95)]), t = b.of(0, 6.28); b.pull([q, polar(q, t, r * 0.034)], r * 0.02, i % 3 ? c.dark : c.green, 0.5, 0.1); }
}
/** A bluebonnet: a loose spike of small pea flowers, each with its white fleck, in whorls that close to a pale tip. */
function bonnet(b: Hand, c: C, foot: Pt, tall: number, lean: number, leaves: boolean) {
  const top: Pt = [foot[0] + lean * tall, foot[1] - tall], stem = through([foot, [foot[0] + lean * tall * 0.15, foot[1] - tall * 0.5], top], 10), at = (t: number) => stem[Math.round(Math.min(1, t) * 20)];
  b.pull([foot, at(0.5), at(0.97)], tall * 0.032, c.green, 0.9, 0.5);
  if (leaves) for (const [t, side] of [[0.1, 1], [0.2, -1]]) { const p: Pt = [at(t)[0] + side * tall * 0.15, at(t)[1] - tall * 0.05]; b.pull([at(t), p], tall * 0.02, c.green, 0.8, 0.6); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.72 + side * 0.4; b.leaf(p, a, tall * b.of(0.14, 0.2), { wide: 0.36, lit: i % 2 ? c.sage : c.green, deep: i % 2 ? c.green : c.dark, belly: 0.6 }); } }
  const rows = tall > 90 ? 7 : 5, one = tall * (rows > 5 ? 0.07 : 0.092);
  for (let r = rows - 1; r >= 0; r--) { const k = r / (rows - 1), p = at(0.34 + 0.53 * k ** 0.9), size = one * (1.12 - 0.5 * k), reach = size * (1.55 - 0.75 * k), turn = b.of(-0.35, 0.35);
    for (const s of r === rows - 1 ? [-0.6, 0.6] : [-1, 1, -0.48, 0.52, 0]) { const x = s + turn * (1 - Math.abs(s)), q: Pt = [p[0] + x * reach + b.of(-0.1, 0.1) * size, p[1] - Math.abs(x) * size * 0.25 + (1 - Math.abs(x)) * size * 0.6 + b.of(-0.2, 0.2) * size], a = -Math.PI / 2 + x * 1.15;
      // The banner, dark where it turns away, and its white fleck.
      const f = (u: number, v: number): Pt => polar(polar(q, a + x * 0.5, u * size), a + x * 0.5 + Math.PI / 2, v * size), away = Math.abs(x) > 0.3 ? Math.sign(x) : 0; b.fill([f(-0.6, 0), f(0.05, -0.42), f(0.68, -0.38), f(1, 0), f(0.68, 0.38), f(0.05, 0.42)], c.blue);
      if (away) b.fill([f(-0.55, 0), f(0.2, away * 0.1), f(0.85, away * 0.15), f(0.66, away * 0.37), f(0.05, away * 0.41)], c.dark); if (Math.abs(x) < 0.8 && r < rows - 1 && (rows > 5 || Math.abs(s) < 0.5)) b.fill([f(0.2, -0.3), f(0.66, 0), f(0.2, 0.3), f(0.32, 0)], (r + Math.round(s * 2)) % 3 ? c.paper : c.haze); } }
  for (const [t, s] of [[0.88, -0.8], [0.9, 0.8], [0.95, 0]]) { const p = at(t), a = -Math.PI / 2 + s * 0.8, l = one * 1.05; b.fill([p, polar(p, a - 0.5, l * 0.6), polar(p, a, l), polar(p, a + 0.5, l * 0.6)], s < 0 ? c.haze : c.paper); }
}
/** The head of a paintbrush: ragged bracts that stand up and spread, the lowest widest, green where they begin. */
function brush(b: Hand, c: C, top: Pt, size: number) {
  for (const [y, reach, count] of [[0.02, 0.5, 3], [0.13, 0.72, 4], [0.25, 0.95, 5], [0.37, 1.05, 4]]) for (let i = 0; i < count; i++) { const s = i / (count - 1) * 2 - 1, p: Pt = [top[0] + s * size * 0.02, top[1] + (y + 0.06) * size], a = -Math.PI / 2 + s * reach + b.of(-0.1, 0.1), l = size * b.of(0.17, 0.23), f = (u: number, v: number) => polar(p, a + v, l * u); b.fill([p, f(0.55, -0.3), f(0.95, -0.22), f(0.86, -0.04), f(1.12, 0.03), f(0.84, 0.13), f(0.55, 0.28)], (i + count) % 3 ? c.red : c.bark); }
}
/** One far off: a dab that narrows to a pale tip. */
function speck(b: Hand, c: C, [x, y]: Pt, r: number, color: string) { b.fill([[x - r * 0.75, y], [x - r * 0.6, y - r * 1.5], [x - r * 0.1, y - r * 3.2], [x + r * 0.3, y - r * 2.9], [x + r * 0.7, y - r * 1.3], [x + r * 0.6, y + r * 0.1]], color); if (color === c.blue && r > 4) { b.dot([x + r * 0.1, y - r * 3.3], r * 0.42, c.paper); b.dot([x - r * 0.15, y - r * 1.4], r * 0.24, c.haze); } }
export function hillCountry(w: number, h: number, c: C, _grid: Grid | null): Hand {
  const b = new Hand(w, h, 7), tall = h > w, sky = tall ? 0.5 : 0.47, ridge = (y: number, swing: number, k: number, off: number) => (x: number) => h * y - swing * (Math.sin(x / w * k + off) + 0.45 * Math.sin(x / w * k * 2.3 + off * 1.7));
  const land = (f: (x: number) => number, color: string) => b.fill([[-60, h + 60], [-60, f(-60)], ...Array.from({ length: 25 }, (_, i): Pt => [w * i / 24, f(w * i / 24)]), [w + 60, f(w + 60)], [w + 60, h + 60]], color);
  // Evening sky: a low pale sun and long clouds that thin out.
  const sun: Pt = [w * (tall ? 0.22 : 0.25), h * (sky - (tall ? 0.33 : 0.16))]; b.fill(b.round(sun, 62, 0.02, 14), c.sun);
  for (let i = 0; i < (tall ? 13 : 9); i++) { const x = b.of(-0.12, 0.75) * w, y = h * sky * (0.08 + 0.8 * (i + b.of(0, 0.6)) / (tall ? 13 : 9)), l = b.of(0.25, 0.6) * w; b.pull([[x, y], [x + l * 0.3, y - b.of(4, 14)], [x + l * 0.7, y + b.of(-2, 8)], [x + l, y - b.of(0, 8)]], b.of(8, 26), c.haze, 0.05, 0.05, 4); }
  const f1 = ridge(sky, 24, 5.2, 0.6), f2 = ridge(sky + 0.045, 30, 6.4, 3), f3 = ridge(sky + 0.115, 26, 4.4, 5.1);
  land(f1, c.haze); land(f2, c.far);
  for (let i = 0; i < 22; i++) { const x = b.of(0, 1) * w, y = f2(x) + b.of(8, 30); b.pull([[x, y], [x + 30, f2(x + 30) + y - f2(x) + 4], [x + b.of(50, 110), f2(x + 80) + y - f2(x) + 12]], b.of(4, 10), c.haze); }
  land(f3, c.sage);
  // Oaks far off: dark dabs in rows along the slopes.
  for (let i = 0; i < 34; i++) { const x = b.of(0, 1) * w, k = b.of(0, 1), y = f3(x) + 4 + k * h * 0.09, r = 9 + k * 17; for (const [u, v, z] of [[-0.75, 0, 0.62], [0.8, 0.05, 0.6], [0.05, -0.35, 0.85]]) b.fill(tuft(b, [x + u * r, y + (v - 0.45) * r], r * z), i % 4 ? c.green : c.dark); b.pull([[x - r * 1.2, y + r * 0.35], [x + r * 1.5, y + r * 0.3]], r * 0.36, c.green); }
  const f4 = ridge(sky + 0.225, 14, 3.4, 2.2); land(f4, c.green);
  for (let i = 0; i < 30; i++) { const x = b.of(-0.05, 0.95) * w, y = f4(x) + b.of(6, 0.12 * h), l = b.of(50, 150); b.pull([[x, y], [x + l * 0.5, y - b.of(2, 9)], [x + l, y + b.of(-2, 7)]], b.of(5, 13), c.sage); }
  // The creek comes round the slope in three bends, each wider than the one behind, between ledges of limestone.
  const y0 = h * (sky + 0.17), y1 = h + 40, line: [number, number, number][] = Array.from({ length: 25 }, (_, i) => { const t = i / 24, y = y0 + (y1 - y0) * t ** 1.55; return [w * (0.47 + 0.03 * t) + Math.sin(t * 7.4 + 0.5) * w * (0.05 + 0.13 * t) * (1 - 0.35 * t), y, 5 + 150 * t ** 1.35 * Math.min(1, w / 900)]; });
  const band = (k: number, more: number, dy = 0): Pt[] => [...line.map(([x, y, r], i): Pt => [x - r * k - more * (i / 24) * (1 + 0.3 * Math.sin(i * 2.1)), y + dy]), ...line.toReversed().map(([x, y, r], i): Pt => [x + r * k + more * (1 - i / 24) * (1 + 0.3 * Math.sin(i * 1.7)), y + dy])];
  b.fill(band(1.16, 22, 9), c.dark); b.fill(band(1.12, 22), c.paper); b.fill(band(0.98, 0), c.far);
  for (const [i, [x, y, r]] of line.entries()) if (i > 5) { const s = i % 2 ? 1 : -1; b.pull([[x - r * 0.7 * s, y], [x - r * 0.1 * s, y - 3], [x + r * b.of(0.2, 0.6) * s, y + 3]], 2 + r * 0.075, i % 3 ? c.haze : c.paper); }
  for (const [i, [x, y, r]] of line.entries()) if (i > 9 && i % 2) for (const s of [-1, 1]) { const q: Pt = [x + s * (r * 1.12 + 10 * i / 24), y]; b.pull([[q[0] - r * 0.22, q[1]], [q[0], q[1] - 3], [q[0] + r * 0.24, q[1] + 2]], r * 0.09, c.haze); }
  // The old oak stands on the right bank and is cut by the edge of the panel.
  const rx = tall ? Math.min(400, w * 0.56) : Math.min(430, w * 0.34, h * 0.62), foot: Pt = [w * (tall ? 0.66 : 0.74), h * (sky + (tall ? 0.24 : 0.28))], high = tall ? 1.3 : Math.min(1.12, foot[1] / rx / 1.38);
  for (let i = 0; i < 9; i++) { const y = foot[1] + b.of(-6, 30); b.pull([[foot[0] - rx * b.of(0.45, 0.72), y], [foot[0], y + b.of(-6, 6)], [foot[0] + rx * b.of(0.6, 1.1), y + b.of(-4, 4)]], b.of(9, 22), c.dark); }
  oak(b, c, foot, rx, high);
  // Flowers: far ones as dabs, then in rows that grow towards the front and leave the water open.
  const creek = (y: number) => line.reduce((a, l) => Math.abs(l[1] - y) < Math.abs(a[1] - y) ? l : a), open = (x: number, y: number, room: number) => { const [cx, , r] = creek(y); return Math.abs(x - cx) > r * 1.12 + room; };
  for (let d = 0; d < 26; d++) { const mid: Pt = [b.of(-0.02, 1.02) * w, b.of(0.03, 0.98)]; for (let i = 0; i < 13; i++) { const k = Math.max(0, Math.min(1, mid[1] + b.of(-0.1, 0.1))), y = h * (sky + 0.25 + 0.2 * k), x = mid[0] + b.of(-1, 1) * (45 + 60 * k); if (!open(x, y, 16 + 14 * k) || Math.hypot(x - foot[0], (y - foot[1]) * 3) < rx * 0.42) continue; speck(b, c, [x, y], 2.6 + 4.6 * k, d % 9 === 4 ? c.red : c.blue); } }
  const rows = h < 700 ? 3 : 4; for (let r = 0; r < rows; r++) { const k = r / (rows - 1), y = h * (sky + 0.39 + (0.66 - sky) * k), size = (64 + 125 * k) * Math.min(1, h / 720), step = Math.max(size * 0.66, w / 25); 
    for (let x = -step * 0.6 + (r % 2) * step / 2; x < w + step; x += step * b.of(0.75, 1.3)) { const fy = y + b.of(-14, 16); if (!open(x, fy, size * 0.3)) continue; for (let i = 0; i < 2; i++) { const g: Pt = [x + b.of(-step, step) * 0.6, fy + 6], l = b.of(-0.35, 0.35); if (open(g[0], g[1], 6)) b.pull([g, [g[0] + l * size * 0.2, g[1] - size * 0.35], [g[0] + l * size * 0.6, g[1] - size * b.of(0.5, 0.72)]], size * 0.055, i ? c.sage : c.dark, 0.9, 0.05); }
      if (b.rnd() < 0.07 && r) { const t = size * 0.75, q: Pt = [x, fy - t]; b.pull([[x, fy], [x + 2, fy - t * 0.5], q], size * 0.03, c.dark, 0.9, 0.5); brush(b, c, q, size * 0.74); continue; }
      bonnet(b, c, [x, fy], size * b.of(0.86, 1.14), b.of(-0.12, 0.12), r > 1); } }
  return b;
}
