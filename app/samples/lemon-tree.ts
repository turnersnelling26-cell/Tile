// The painted panel of the sample “painted kitchen”: a lemon tree in a footed blue pot with two birds, drawn for this app stroke by stroke, as with a loaded brush on white glaze.
// Our own drawing. The same every time. Written into steps/painted-kitchen.json with: node samples/lemon-tree.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

type P = [number, number];
const W = 360, H = 300, n = (v: number) => +v.toFixed(1);
const C = { paper: '#fbf8ef', ink: '#1d3a6b', blue: '#3d68a8', pale: '#a9c0dd', leaf: '#4b6b3c', light: '#8fa65a', dark: '#2f4a35', lemon: '#f0c33c', glow: '#f9e08a', shade: '#cf9322', bark: '#7b5a3c', barkDark: '#563d2a', ochre: '#c9853a', earth: '#b86a3e' };
let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, between = (a: number, b: number) => a + rnd() * (b - a);
/** A point on a smooth curve through four. */
const curve = (a: P, b: P, c: P, d: P, t: number): P => { const u = 1 - t; return [0, 1].map(i => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]) as P; };
/** Smooth outline through points. */
function smooth(p: P[], closed = true): string {
  const k = p.length, at = (i: number) => closed ? p[(i + k) % k] : p[Math.max(0, Math.min(k - 1, i))]; let d = `M${n(p[0][0])} ${n(p[0][1])}`;
  for (let i = 0; i < (closed ? k : k - 1); i++) { const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`; }
  return d + (closed ? 'Z' : '');
}
/** One pull of the brush along a curve: it swells in the middle and lifts at the ends, a little unevenly. */
function stroke(a: P, b: P, c: P, d: P, wide: number, from = 0.15, to = 0.05, steps = 7): string {
  const left: P[] = [], right: P[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, p = curve(a, b, c, d, t), q = curve(a, b, c, d, Math.min(1, t + 0.02)), o = curve(a, b, c, d, Math.max(0, t - 0.02)), dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1;
    const w = wide / 2 * ((1 - t) * from + t * to + (1 - ((1 - t) * from + t * to)) * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.8) * between(0.9, 1.1);
    left.push([p[0] - dy / l * w, p[1] + dx / l * w]); right.push([p[0] + dy / l * w, p[1] - dx / l * w]);
  }
  return smooth([...left, ...right.reverse()]);
}
const out: string[] = [], put = (d: string, fill: string) => out.push(`<path d="${d}" fill="${fill}"/>`);
const polar = (p: P, a: number, r: number): P => [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r];

/** A leaf in two pulls: the light half, the dark half over it, and its rib left as a thin light line. */
function leaf(p: P, a: number, long: number, tone: number) {
  const tip = polar(p, a + between(-0.12, 0.12), long), nx = -Math.sin(a), ny = Math.cos(a), wide = long * between(0.17, 0.23), bend = between(-0.06, 0.1) * long;
  const mid = (t: number, w: number): P => [p[0] + (tip[0] - p[0]) * t + nx * (w + bend * Math.sin(Math.PI * t)), p[1] + (tip[1] - p[1]) * t + ny * (w + bend * Math.sin(Math.PI * t))];
  const [lit, deep] = tone < 0.3 ? [C.light, C.leaf] : tone < 0.72 ? [C.leaf, C.dark] : [C.dark, '#22372b'];
  put(smooth([p, mid(0.3, wide), mid(0.6, wide * 0.92), mid(0.86, wide * 0.38), tip, mid(0.86, -wide * 0.38), mid(0.6, -wide * 0.92), mid(0.3, -wide)]), lit);
  put(smooth([mid(0.02, -0.2), mid(0.4, -wide * 0.12), mid(0.8, -wide * 0.06), tip, mid(0.86, -wide * 0.38), mid(0.6, -wide * 0.92), mid(0.3, -wide)]), deep);
  put(stroke(mid(0.04, 0), mid(0.35, 0), mid(0.65, 0), mid(0.92, 0), 0.8, 0.15, 0.05, 2), tone < 0.3 ? '#dfe4b4' : '#a9bd80');
}
/** A lemon hanging from its stalk: body, shaded side, light, and a nipple at the end. */
function lemon(p: P, a: number, r: number) {
  const ring = (k: number, off = 0): P[] => Array.from({ length: 14 }, (_, i) => { const t = i / 14 * Math.PI * 2, x = Math.cos(t) * r * 1.28 * k + (Math.abs(t) < 0.3 || t > 5.98 ? r * 0.24 * k : 0), y = Math.sin(t) * r * 0.94 * k + off; return [p[0] + Math.cos(a) * x - Math.sin(a) * y, p[1] + Math.sin(a) * x + Math.cos(a) * y]; });
  put(smooth(ring(1)), C.shade); put(smooth(ring(0.93, -r * 0.05)), C.lemon);
  const q = (x: number, y: number): P => [p[0] + Math.cos(a) * x * r - Math.sin(a) * y * r, p[1] + Math.sin(a) * x * r + Math.cos(a) * y * r];
  put(stroke(q(-0.85, -0.1), q(-0.6, -0.72), q(0.1, -0.78), q(0.65, -0.42), r * 0.42), C.glow);
  put(stroke(q(-0.7, 0.45), q(-0.2, 0.86), q(0.5, 0.75), q(1.05, 0.2), r * 0.2), C.shade);
}
/** Five pale petals and a dot of gold. */
function blossom(p: P, r: number, turn: number) { for (let i = 0; i < 5; i++) { const a = turn + i * Math.PI * 0.4; put(stroke(p, polar(p, a - 0.35, r * 0.5), polar(p, a - 0.2, r * 0.95), polar(p, a + 0.05, r), r * 0.62, 0.2, 0.35, 5), i % 2 ? '#ffffff' : '#f1ead8'); put(stroke(polar(p, a, r * 0.25), polar(p, a, r * 0.4), polar(p, a, r * 0.6), polar(p, a, r * 0.75), 0.6), C.pale); } put(smooth(Array.from({ length: 7 }, (_, i) => polar(p, i * 0.9, r * 0.2))), C.ochre); }
/** A small bird that looks to the right (1) or left (-1). */
function bird(p: P, s: number, k: number, lift: number) {
  const q = (x: number, y: number): P => [p[0] + (x * Math.cos(lift) - y * Math.sin(lift)) * k * s, p[1] + (x * Math.sin(lift) + y * Math.cos(lift)) * k];
  put(stroke(q(-9, 3), q(-16, 6), q(-24, 9), q(-33, 11), 5, 0.7, 0.35), C.ink); put(stroke(q(-9, 5), q(-15, 9), q(-22, 13), q(-29, 17), 4, 0.7, 0.3), C.blue);
  put(smooth([q(13, -9), q(9, -13.5), q(3, -12.5), q(-3, -7), q(-11, 0), q(-13, 5), q(-6, 10), q(4, 9), q(11, 3), q(14.5, -4)]), C.pale);
  put(smooth([q(13.4, -6), q(12, -1), q(8, 5), q(0, 8.8), q(-6, 9.4), q(1, 4), q(7, -1), q(9, -6)]), C.earth);
  put(smooth([q(13.5, -9.5), q(9, -14.2), q(2.5, -13), q(-3, -7.5), q(3, -7), q(9, -7.4)]), C.blue);
  for (const [i, c] of [C.ink, C.blue, C.ink].entries()) put(stroke(q(4 - i, -5 + i * 2.6), q(-3, -5 + i * 3), q(-10, -1 + i * 3), q(-18 + i * 2, 5 + i * 2.4), 5.4 - i * 0.6, 0.55, 0.1), c);
  put(stroke(q(3, -4.4), q(-2, -4), q(-7, -1.4), q(-12, 2), 0.9), C.pale);
  put(smooth([q(13, -9.6), q(20, -7.4), q(13.4, -6.2)]), C.barkDark); put(smooth(Array.from({ length: 6 }, (_, i) => polar(q(9.6, -9.6), i * 1.05, 1.25 * k))), '#1a2333'); put(smooth(Array.from({ length: 5 }, (_, i) => polar(q(10, -10), i * 1.26, 0.42 * k))), '#ffffff');
  for (const x of [-1, 3]) put(stroke(q(x, 8.6), q(x + 0.6, 11), q(x + 0.4, 13), q(x + 1.4, 15), 1.2, 0.7, 0.6), C.barkDark);
}

export function lemonTree(): string {
  seed = 11; out.length = 0; const mid = W / 2;
  // Ground: a few long pulls of pale blue and tufts of grass.
  for (let i = 0; i < 9; i++) { const y = 270 + i * 1.6, half = 128 - i * 11; put(stroke([mid - half + between(-14, 14), y], [mid - half / 2, y - between(1, 4)], [mid + half / 2, y + between(0, 3)], [mid + half + between(-14, 14), y], between(3, 6), 0.05, 0.05), i % 3 ? C.pale : '#c9d6e6'); }
  for (let i = 0; i < 26; i++) { const x = mid + (i % 2 ? 1 : -1) * between(60, 118), y = between(271, 281), lean = between(-6, 6); put(stroke([x, y], [x + lean * 0.2, y - 4], [x + lean * 0.6, y - 8], [x + lean, y - between(9, 16)], 1.7, 0.9, 0.05, 5), i % 3 ? C.leaf : C.blue); }
  // Trunk: two stems that twist round each other, painted dark, then light along one side.
  const foot = 219, crown: P = [mid, 124];
  put(stroke([mid - 5, foot], [mid - 17, 192], [mid + 13, 160], [mid - 4, 112], 12, 0.9, 0.5), C.barkDark); put(stroke([mid + 6, foot], [mid + 18, 190], [mid - 12, 158], [mid + 7, 110], 10.5, 0.9, 0.5), C.bark);
  put(stroke([mid + 4, foot - 3], [mid + 14, 190], [mid - 12, 160], [mid + 4, 112], 2.6, 0.4, 0.2), '#b08a5f'); put(stroke([mid - 7, foot - 5], [mid - 16, 192], [mid + 9, 162], [mid - 5, 116], 2, 0.4, 0.2), C.bark);
  // Boughs from the crown, and on each its twigs with leaves: first those behind, dark, then nearer ones, lighter.
  const boughs = Array.from({ length: 13 }, (_, i) => { const a = -Math.PI * (0.03 + 0.94 * i / 12), long = 92 + 26 * Math.sin(i * 1.7) * 0.4 + (Math.abs(i - 6) < 3 ? -8 : 10), end: P = [crown[0] + Math.cos(a) * long * 1.12, crown[1] + 6 + Math.sin(a) * long * 0.9 + (Math.abs(Math.cos(a)) > 0.85 ? 22 : 0)]; return { a, end, b: [crown[0] + Math.cos(a) * long * 0.3, crown[1] - 14 + Math.sin(a) * long * 0.4] as P, c: [crown[0] + Math.cos(a) * long * 0.8, crown[1] - 10 + Math.sin(a) * long * 0.8] as P }; });
  for (const b of boughs) put(stroke([crown[0] + Math.cos(b.a) * 4, crown[1] - 2], b.b, b.c, b.end, 3.6, 0.8, 0.15, 5), C.barkDark);
  const leaves: { p: P; a: number; long: number; tone: number }[] = [];
  for (const [i, b] of boughs.entries()) for (let k = 0; k < 17; k++) { const t = 0.2 + 0.8 * k / 16, p = curve(crown, b.b, b.c, b.end, t), q = curve(crown, b.b, b.c, b.end, Math.min(1, t + 0.03)), along = Math.atan2(q[1] - p[1], q[0] - p[0]) || b.a, side = k === 16 ? 0 : (k % 2 ? 1 : -1) * between(0.55, 1.25); leaves.push({ p: polar(p, along + Math.sign(side) * 1.4, between(0, 5)), a: along + side, long: between(16, 25) * (0.75 + 0.35 * t), tone: (i * 7 + k * 5) % 10 / 10 * 0.7 + between(0, 0.3) }); }
  // Leaves that hang over the fork, and a few sprigs that droop below the crown.
  for (let i = 0; i < 46; i++) { const a = between(-Math.PI, Math.PI), r = 34 * Math.sqrt(rnd()); leaves.push({ p: [crown[0] + Math.cos(a) * r * 1.5, crown[1] - 8 + Math.sin(a) * r * 0.62], a: Math.PI / 2 + Math.cos(a) * -1.1 + between(-0.4, 0.4), long: between(15, 21), tone: between(0.1, 0.95) }); }
  for (const [x, long, lean] of [[-66, 34, -8], [-38, 28, -3], [44, 30, 5], [74, 36, 9]]) { const top: P = [mid + x, 126], end: P = [top[0] + lean, top[1] + long]; put(stroke([top[0], top[1] - 14], [top[0], top[1]], [end[0] - lean * 0.4, end[1] - 10], end, 2, 0.9, 0.2, 5), C.barkDark); for (let k = 0; k < 7; k++) { const t = k / 6; leaves.push({ p: [top[0] + lean * t * t, top[1] - 6 + (long + 4) * t], a: Math.PI / 2 + (k === 6 ? 0 : (k % 2 ? 1 : -1) * between(0.5, 0.95)), long: between(13, 18), tone: between(0, 0.6) }); } }
  leaves.sort((a, b) => b.tone - a.tone); const back = Math.floor(leaves.length * 0.6);
  leaves.slice(0, back).forEach(l => leaf(l.p, l.a, l.long, l.tone));
  const fruit: [number, number, number, number][] = [[-84, 98, 1.75, 11], [-56, 60, 1.45, 11.5], [-20, 47, 1.7, 10.5], [27, 55, 1.35, 11.5], [62, 72, 1.75, 11], [92, 104, 1.4, 11.5], [-32, 104, 1.5, 12], [40, 112, 1.7, 11.5], [2, 88, 1.6, 11], [-100, 134, 1.6, 10], [72, 150, 1.6, 10], [-62, 152, 1.5, 9.5]];
  for (const [x, y, a, r] of fruit) { const p: P = [mid + x, y]; put(stroke([p[0] - 3, p[1] - r * 2.3], [p[0] - 1, p[1] - r * 1.9], [p[0], p[1] - r * 1.6], [p[0], p[1] - r * 1.1], 1.8, 0.8, 0.8, 4), C.barkDark); lemon(p, a, r); for (const s of [-1, 1]) leaf([p[0], p[1] - r * 1.35], Math.PI / 2 + s * between(1.15, 1.5), between(15, 19), between(0.1, 0.6)); }
  leaves.slice(back).filter(l => !fruit.some(([x, y, , r]) => Math.hypot(l.p[0] + Math.cos(l.a) * l.long * 0.6 - mid - x, l.p[1] + Math.sin(l.a) * l.long * 0.6 - y) < r * 1.35)).forEach(l => leaf(l.p, l.a, l.long, l.tone));
  for (const [x, y, r, t] of [[-70, 82, 7, 0.2], [-6, 52, 6.5, 0.7], [50, 34, 6.5, 0.1], [80, 86, 7, 0.5], [-14, 126, 6.5, 0.9], [24, 136, 6, 0.4], [-88, 116, 6, 0.3]]) blossom([mid + x, y], r, t);
  // The pot: turned, footed, with a band of our own leaves between two lines.
  const pot = (y: number, half: number): P => [mid + half, y], shape: [number, number][] = [[219, 39], [224, 41], [228, 35], [240, 40], [253, 33], [263, 18], [268, 15], [272, 24], [276, 26]], side = shape.map(([y, w]) => pot(y, w));
  const whole = smooth([...side, ...side.map(([x, y]): P => [2 * mid - x, y]).reverse()]); put(whole, '#eef2f5');
  put(smooth([[mid + 14, 222], [mid + 40, 222], [mid + 36, 229], [mid + 39, 240], [mid + 32, 253], [mid + 17, 264], [mid + 23, 275], [mid + 8, 275], [mid + 10, 262], [mid + 21, 250], [mid + 25, 238], [mid + 22, 229]]), C.pale);
  put(smooth([[mid - 37, 218], [mid - 20, 214.4], [mid, 213.4], [mid + 20, 214.4], [mid + 37, 218], [mid + 20, 222.6], [mid, 223.6], [mid - 20, 222.6]]), '#4a3526'); put(stroke([mid - 7, 220], [mid - 4, 219], [mid + 5, 219], [mid + 9, 220], 6, 0.5, 0.5), C.barkDark);
  put(stroke([mid - 40, 219], [mid - 20, 224.5], [mid + 20, 224.5], [mid + 40, 219], 5, 0.7, 0.7), C.ink); put(stroke([mid - 34, 230], [mid - 15, 234], [mid + 15, 234], [mid + 34, 230], 2, 0.6, 0.6), C.blue); put(stroke([mid - 33, 251], [mid - 14, 256], [mid + 14, 256], [mid + 33, 251], 2.2, 0.6, 0.6), C.blue); put(stroke([mid - 25, 275], [mid - 10, 277.4], [mid + 10, 277.4], [mid + 25, 275], 4, 0.6, 0.6), C.ink);
  for (let i = -3; i <= 3; i++) { const x = mid + i * 10.4, y = 243.5 - Math.abs(i) * 0.9; put(stroke([x, y + 6], [x - 4, y + 2], [x - 3.4, y - 3], [x, y - 6.4], 3.6, 0.2, 0.1, 5), C.ink); put(stroke([x, y + 6], [x + 4, y + 2], [x + 3.4, y - 3], [x, y - 6.4], 3, 0.2, 0.1, 5), C.blue); if (i < 3) put(smooth(Array.from({ length: 6 }, (_, k) => polar([x + 5.2, y + 0.6], k * 1.05, 1.1))), C.ochre); }
  bird([mid - 92, 260], 1, 1.12, 0); bird([mid + 98, 260.5], -1, 1.05, 0.12);
  // Two fallen lemons beside the pot.
  lemon([mid + 52, 271], 0.2, 8.5); leaf([mid + 43, 267], -2.5, 15, 0.2);
  // The frame: two lines pulled by hand, the outer one heavier, and a leaf in every corner.
  const line = (a: P, b: P, w: number, c: string) => { const at = (t: number): P => [a[0] + (b[0] - a[0]) * t + between(-0.5, 0.5), a[1] + (b[1] - a[1]) * t + between(-0.5, 0.5)]; put(stroke(at(0), at(0.33), at(0.67), at(1), w, 0.8, 0.8, 12), c); };
  for (const [i, w, c] of [[8, 4.4, C.ink], [14.5, 1.5, C.blue]] as const) { line([i, i], [W - i, i], w, c); line([W - i, i], [W - i, H - i], w, c); line([W - i, H - i], [i, H - i], w, c); line([i, H - i], [i, i], w, c); }
  for (const [x, y, a] of [[19, 19, Math.PI / 4], [W - 19, 19, Math.PI * 0.75], [W - 19, H - 19, -Math.PI * 0.75], [19, H - 19, -Math.PI / 4]]) for (const [turn, long, c] of [[-0.55, 21, C.blue], [0.55, 21, C.blue], [0, 25, C.ink]] as const) put(stroke([x, y], polar([x, y], a + turn, long * 0.35), polar([x, y], a + turn * 0.9, long * 0.7), polar([x, y], a + turn * 0.75, long), long * 0.24, 0.15, 0.05, 5), c);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${C.paper}"/>${out.join('')}</svg>`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv[2]; if (at) writeFileSync(at, lemonTree());
  else { const file = new URL('./steps/painted-kitchen.json', import.meta.url), steps = JSON.parse(readFileSync(file, 'utf8')) as [string, Record<string, unknown>][]; for (const [name, args] of steps) if (name === 'picture_on_tile' && args.svg !== undefined) args.svg = lemonTree(); writeFileSync(file, `[${steps.map(s => JSON.stringify(s)).join(',\n')}]\n`); }
}
