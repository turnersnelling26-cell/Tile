// Glaze as it dries on a tile that is painted by hand. A brush leaves one color in several strengths: it gathers darker at the rim and where the brush stops, and lies thin in the middle.
// Each strength is a plain shape in a plain color, two or three of one glaze on top of each other and no gradient, so films, screens and jars can be made of it like of any other drawing.
import { chance, jog, stroke, type Spot } from './tileBrush.ts';

/** One glaze: as it lies, where it gathers, and where it is thin (left out where the ground may not shine through). */
export type Glaze = { body: string; pool: string; thin?: string };
// One figure behind the point is 0.15 mm on a 6 in tile, finer than any screen, and keeps the text short.
const f = (v: number) => String(Math.round(v * 10) / 10 + 0), q = ([x, y]: Spot) => `${f(x)} ${f(y)}`;
const loop = (all: Spot[]) => { const mid = (i: number): Spot => { const a = all[i % all.length], b = all[(i + 1) % all.length]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }; let d = `M${q(mid(0))}`; for (let i = 1; i <= all.length; i++) d += `Q${q(all[i % all.length])} ${q(mid(i))}`; return d + 'Z'; };
const shape = (at: Spot[], color: string) => `<path d="${loop(at)}" fill="${color}"/>`;
/** From -1 to 1 along a closed way, slow and never the same for two seeds: the tremble of a hand and the drift of wet glaze. */
export const drift = (seed: number) => { const [a, b, c] = [1, 2, 3].map(i => chance(seed, i) * 2 * Math.PI); return (t: number) => (Math.sin(2 * Math.PI * t + a) * 0.5 + Math.sin(4 * Math.PI * t + b) * 0.32 + Math.sin(10 * Math.PI * t + c) * 0.18); };
/** Points on the soft closed line that these handles pull. */
export function rounded(handles: Spot[], each = 3): Spot[] {
  const k = handles.length; return handles.flatMap((h, i) => { const a = handles[(i + k - 1) % k], b = handles[(i + 1) % k], from: Spot = [(a[0] + h[0]) / 2, (a[1] + h[1]) / 2], to: Spot = [(h[0] + b[0]) / 2, (h[1] + b[1]) / 2]; return Array.from({ length: each }, (_, j): Spot => { const t = j / each, u = 1 - t; return [u * u * from[0] + 2 * u * t * h[0] + t * t * to[0], u * u * from[1] + 2 * u * t * h[1] + t * t * to[1]]; }); });
}
const turnOf = (at: Spot[]) => Math.sign(at.reduce((t, [x, y], i) => { const [u, v] = at[(i + 1) % at.length]; return t + x * v - u * y; }, 0)) || 1;
/** The same line drawn inward by so much at each point. */
export function inward(at: Spot[], by: (t: number, q: Spot) => number): Spot[] {
  const s = turnOf(at), k = at.length; return at.map((o, i) => { const a = at[(i + k - 1) % k], b = at[(i + 1) % k], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, h = by(i / k, o); return [o[0] - s * dy / l * h, o[1] + s * dx / l * h]; });
}
/** Both halves alike: the right one and its mirror. For what lies along a joint, where the next tile shows the other half and a fine line may not come out beside itself. */
function evened(at: Spot[]): Spot[] { const k = at.length, from = at.findIndex((o, i) => o[0] >= 0 && at[(i + k - 1) % k][0] < 0), right: Spot[] = []; for (let i = 0; i < k && at[(from + i) % k][0] >= 0; i++) right.push(at[(from + i) % k]); return [...right, ...right.toReversed().map(([x, y]): Spot => [-x, y])]; }
/** A shape filled with a full brush: dark at the rim, broadest toward `low` (the side the glaze ran to, in the numbers of the shape), a thin place near the middle. */
export function wash(handles: Spot[], g: Glaze, seed: number, { rim = 1, low = [0, 1] as Spot, thin = 0, tips = [] as Spot[], even = false } = {}): string {
  const x = handles.map(h => h[0]), y = handles.map(h => h[1]), mx = (Math.min(...x) + Math.max(...x)) / 2, my = (Math.min(...y) + Math.max(...y)) / 2, spans = [Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)], size = Math.max(...spans) / 2 || 1, slim = Math.min(...spans) / 2, d = drift(seed), e = drift(seed + 57);
  const half = (all: Spot[]) => even ? evened(all) : all, near = (o: Spot) => tips.reduce((k, p) => Math.min(k, Math.hypot(o[0] - p[0], o[1] - p[1]) / (size * 0.45)), 1), at = half(inward(rounded(handles), (t, o) => d(t) * 0.03 * size * near(o))), toward = ([u, v]: Spot) => ((u - mx) * low[0] + (v - my) * low[1]) / size;
  // At a sharp tip there is no room for a rim, so it runs out there.
  const inside = half(inward(at, (t, o) => rim * Math.max(0.12, 0.5 + e(t) * 0.42 + Math.max(0, toward(o)) * 1.1) * near(o)));
  // Where the brush went thin it leaves a few streaks that run away from the low side, none as long as the next.
  const patch = thin && g.thin ? (even ? [-0.34, 0.34] : [-0.34, -0.02, 0.3]).map((x, n) => { const i = even ? 0 : n, u = low[1], v = -low[0], l = Math.hypot(u, v), side = (x + (even ? 0 : jog(seed, i + 70, 0.09))) * thin * slim, a = (0.3 + jog(seed, i + 73, 0.16)) * size, b = -(0.62 + jog(seed, i + 76, 0.12)) * size, on = (k: number, bend: number): Spot => [mx + (u / l) * (side * (1 + bend)) + (low[0] / l) * k, my + (v / l) * (side * (1 + bend)) + (low[1] / l) * k]; return hair([on(a * 0.6, -0.4), on((a + b) / 2, 0), on(b, 0.25)], g.thin!, slim * thin * (i === 1 ? 0.3 : 0.2), seed + i + 80, 0.3, 0.15); }).join('') : '';
  return shape(at, g.pool) + shape(inside, g.body) + patch;
}
/** How a pointed round brush presses: it lands full and is drawn off to a hair (`peak` near 0), or the other way round (near 1). */
export const comma = (w: number, peak = 0.3, land = 0.45, lift = 0.04) => (t: number) => { const s = t < peak ? land + (1 - land) * Math.sin(t / peak * Math.PI / 2) : lift + (1 - lift) * Math.cos((t - peak) / (1 - peak) * Math.PI / 2) ** 0.85; return w / 2 * s; };
/** One stroke of a full brush through these points. The glaze gathers along one side and where the brush landed. */
export function touch(at: Spot[], g: Glaze, w: number, seed: number, { peak = 0.3, land = 0.45, lift = 0.04, side = 1 } = {}): string {
  const d = drift(seed), half = comma(w, peak, land, lift), k = at.length - 1, out = (t: number) => half(t) * (1 + d(t) * 0.1); let far = 0;
  const line = (list: Spot[], h: (t: number) => number) => stroke(list, h).replace(/-?\d+\.\d+/g, v => f(+v));
  const inner = at.map((o, i): Spot => { const a = at[Math.max(0, i - 1)], b = at[Math.min(k, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, h = out(i / k) * 0.2 * side; return [o[0] - dy / l * h, o[1] + dx / l * h]; }), from = Math.max(1, Math.round(k * 0.1)); far = k - from;
  const mid = inner.slice(from), body = `<path d="${line(mid, t => out((from + t * far) / k) * 0.74)}" fill="${g.body}"/>`, dry = g.thin && w > 4 ? `<path d="${line(inner.slice(Math.round(k * 0.4), Math.round(k * 0.85) + 1), t => w * 0.07 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)))}" fill="${g.thin}"/>` : '';
  return `<path d="${line(at, out)}" fill="${g.pool}"/>` + body + dry;
}
/** A thin line of a pointed brush, as goes round a shape: it swells once or twice and is gone at both ends. */
export const hair = (at: Spot[], color: string, w: number, seed: number, land = 0.35, lift = 0.1): string => { const d = drift(seed); return `<path d="${stroke(at, t => w / 2 * ((land + (lift - land) * t) + (1 - (land + (lift - land) * t)) * Math.sin(Math.PI * t) ** 0.7) * (1 + d(t) * 0.35)).replace(/-?\d+\.\d+/g, v => f(+v))}" fill="${color}"/>`; };
/** The line round part of a shape, from one share of the way round to another. It does not sit quite on the rim: a hand never meets it. */
export function outline(handles: Spot[], from: number, to: number, color: string, w: number, seed: number): string {
  const all = rounded(handles), k = all.length, out = inward(all, t => -0.35 + drift(seed)(t) * 0.55), a = Math.round(from * k), b = Math.round(to * k); return hair(Array.from({ length: b - a + 1 }, (_, i) => out[((a + i) % k + k) % k]), color, w, seed);
}

// --- What is painted with it, all growing up from the origin ---
/** A petal with a notch or a wave in its rim. No two seeds have the same. */
export function petalAt(L: number, W: number, seed: number, notch = 0.1): Spot[] {
  const j = (i: number, by: number) => jog(seed, i, by), lean = j(9, 0.07) * W;
  return [[0, L * 0.06], [-W * (0.2 + j(1, 0.03)), -L * 0.22], [-W * (0.56 + j(2, 0.06)), -L * (0.6 + j(3, 0.05))], [-W * (0.5 + j(4, 0.06)) + lean, -L * (0.98 + j(5, 0.06))], [-W * 0.16 + lean, -L * (1.06 + j(6, 0.05))], [lean, -L * (1.03 - notch)], [W * 0.18 + lean, -L * (1.09 + j(7, 0.05))], [W * (0.52 + j(8, 0.06)) + lean, -L * (0.94 + j(10, 0.06))], [W * (0.57 + j(11, 0.06)), -L * (0.56 + j(12, 0.05))], [W * (0.2 + j(13, 0.03)), -L * 0.2]];
}
/** A leaf in two strokes, one to each side, with the bare ground between them for a vein; it closes toward the tip, and now and then the second stroke stops short. */
export function leafAt(L: number, W: number, one: Glaze, two: Glaze, seed: number, bow = 0.12): string {
  const b = L * bow, w = W / 2, wide = [1 + jog(seed, 1, 0.14), 0.9 + jog(seed, 2, 0.16)], mid = (t: number) => b * t * t, gap = Math.max(0.3, W * 0.045) * (1 + jog(seed, 3, 0.35)), short = 0.93 - chance(seed, 4) * 0.13;
  const half = (s: number, k: number, end: number, close: number): Spot[] => [[s * gap * 0.6, 0], [s * w * 0.8 * k, -L * (0.13 + jog(seed, 5 + s, 0.03))], [s * w * 1.36 * k + mid(0.4), -L * (0.4 + jog(seed, 8 + s, 0.05))], [s * w * 0.95 * k + mid(0.75), -L * end * 0.76], [mid(end) + s * 0.15, -L * end], [mid(end * 0.96), -L * end * 0.97], [mid(0.7) + s * close, -L * 0.7 * end], [mid(0.4) + s * gap, -L * 0.4], [s * gap * 1.2, -L * 0.16]];
  const rim = Math.min(1.5, W * 0.12), tips = (e: number): Spot[] => [[mid(e), -L * e], [0, 0]];
  return wash(half(-1, wide[0], 1, -0.05), one, seed, { rim, low: [-0.7, 0.5], tips: tips(1) }) + wash(half(1, wide[1], short, 0.2), two, seed + 31, { rim, low: [0.7, 0.5], tips: tips(short) })
    + (one.thin && W > 9 ? hair([[-w * 0.4, -L * 0.2], [-w * 0.62 + mid(0.45), -L * 0.45], [-w * 0.3 + mid(0.7), -L * 0.72]], one.thin, W * 0.07, seed + 7, 0.3, 0.1) : '');
}
const put = (x: number, y: number, deg: number, body: string) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(deg)})">${body}</g>`;
const blob = (x: number, y: number, r: number, seed: number): Spot[] => Array.from({ length: 7 }, (_, i) => { const a = i / 7 * 2 * Math.PI, k = r * (1.1 + jog(seed, i, 0.14)); return [x + k * Math.cos(a), y + k * Math.sin(a)]; });
/** A dab of the tip of the brush, never quite round. */
export const dab = (x: number, y: number, r: number, color: string, seed: number) => shape(blob(x, y, r, seed), color);
/** A petal: the wash, a broken line round it and a few hairs drawn out from its foot. */
export function painted(L: number, W: number, g: Glaze, line: string, seed: number, { notch = 0.1, hairs = 3, w = 1.1, vein = line, even = false } = {}): string {
  const at = petalAt(L, W, seed, notch), long = (i: number) => L * (0.62 + jog(seed, 40 + i, 0.16)), body = { rim: Math.max(0.8, W * 0.075), low: (even ? [0, 0.8] : [0.12, 0.8]) as Spot, thin: 0.9, even };
  if (even) { const all = evened(inward(rounded(at), () => -0.2)), side = all.slice(1, all.length / 2 + 1), hair2 = (points: Spot[], k: number, by: number, ...ends: [number, number]) => [1, -1].map(s => hair(points.map(([x, y]): Spot => [x * s, y]), k === w ? line : vein, k, seed + by, ...ends)).join('');
    return wash(all.filter((_, i) => i % 2 === 0), g, seed, body) + hair2(side, w, 3, 0.3, 0.9) + hair([[0, -L * 0.1], [0, -L * 0.34], [0, -long(1)]], vein, w * 1.4, seed + 1, 0.8, 0.05) + (hairs > 1 ? hair2([[W * 0.06, -L * 0.1], [W * 0.17, -L * 0.34], [W * 0.27, -long(0)]], w * 1.25, 2, 0.8, 0.05) : ''); }
  return wash(at, g, seed, body) + outline(at, 0.1 + jog(seed, 21, 0.03), 0.56 + jog(seed, 22, 0.05), line, w * 1.5, seed + 3) + outline(at, 0.6 + jog(seed, 23, 0.03), 0.93, line, w, seed + 5)
    + Array.from({ length: hairs }, (_, i) => { const s = (i - (hairs - 1) / 2) / Math.max(1, hairs - 1), y = long(i); return hair([[s * W * 0.12, -L * 0.1], [s * W * 0.34, -L * 0.34], [s * W * 0.52 + jog(seed, 50 + i, 0.6), -y]], vein, w * 1.25, seed + i, 0.8, 0.05); }).join('');
}
/** A full flower seen from the front: petals over each other, the inner ones upright and darker, and a dotted heart. */
export function openFlower(R: number, k: number, out: Glaze, inner: Glaze, line: string, light: string, seed: number): string {
  const ring = (count: number, L: number, from: number, g: Glaze, by: number, order: number[]) => order.map(i => put(0, 0, from + i * 360 / count + jog(seed + by, i, 7), painted(L * (1 + jog(seed + by, i + 20, 0.1)), L * 2.55 / count * 2 * (1 + jog(seed + by, i + 30, 0.08)), g, line, seed + by + i * 7, { notch: 0.1 + jog(seed, i, 0.07) }))).join('');
  const order = (count: number) => [...Array(count).keys()].sort((a, b) => (a % 2) - (b % 2));
  return ring(k, R, jog(seed, 1, 20), out, 0, order(k)) + ring(k - 1, R * 0.6, jog(seed, 2, 30), inner, 100, order(k - 1)) + dab(0, 0, R * 0.17, line, seed) + Array.from({ length: 9 }, (_, i) => { const a = i * 40 + jog(seed, 60 + i, 9), r = R * (0.27 + jog(seed, 70 + i, 0.035)); return put(0, 0, a, dab(0, -r, R * 0.034 + 0.25, i % 3 ? line : light, seed + i)); }).join('') + dab(-R * 0.04, -R * 0.04, R * 0.05, light, seed + 4);
}
/** A tulip from the side: a back petal, two that fold round it and one that curls away. */
export function tulipAt(L: number, W: number, g: Glaze, back: Glaze, line: string, seed: number, feather = line): string {
  const w = W / 2, j = (i: number, by: number) => jog(seed, i, by), lean = j(0, 0.1) * W;
  const middle: Spot[] = [[0, 0], [-w * 0.62, -L * 0.3], [-w * 0.5, -L * 0.72], [lean - 0.4, -L * (1.1 + j(1, 0.03))], [lean + 0.4, -L * 1.08], [w * 0.52, -L * 0.7], [w * 0.6, -L * 0.3]];
  const side = (s: number, k: number): Spot[] => [[s * -w * 0.12, L * 0.05], [s * w * 0.72, L * 0.05], [s * w * 1.25, -L * 0.3], [s * w * 0.98, -L * 0.62], [s * w * (1.22 + k), -L * (0.96 + j(3 + s, 0.05))], [s * w * (1.3 + k), -L * 1.0], [s * w * 0.62, -L * 0.8], [s * w * 0.3, -L * 0.5], [s * w * -0.06, -L * 0.2]];
  const a = side(-1, 0.12), b = side(1, 0.02 + j(8, 0.1));
  return wash(middle, back, seed, { rim: 1, low: [0, 1] }) + outline(middle, 0.2, 0.8, line, 1.4, seed + 1) + [a, b].map((s, i) => wash(s, g, seed + 5 + i, { rim: W * 0.05, low: [i ? 0.35 : -0.35, 0.9], thin: 0.5 }) + outline(s, 0.06, 0.52, line, 1.7, seed + 9 + i) + outline(s, 0.58, 0.95, line, 1.1, seed + 11 + i)).join('')
    + [[-0.5, 0.62], [-0.72, 0.46], [0.5, 0.58], [0.74, 0.4]].map(([x, y], i) => hair([[x * w * 0.4, -L * 0.08], [x * w * 1.02, -L * y * 0.5], [x * w * 1.05, -L * y]], feather, 1.3, seed + 20 + i, 0.8, 0.05)).join('');
}
/** A carnation from the side: strokes fanned out of a calyx, each with a ragged end. */
export function pinkAt(L: number, g: Glaze, dark: Glaze, line: string, seed: number): string {
  const frond = (a: number, k: number, i: number) => { const W = L * 0.42, at: Spot[] = [[0, 0], [-W * 0.2, -L * 0.35], [-W * 0.62, -L * 0.8], [-W * 0.42, -L * (1.06 + jog(seed, i, 0.05))], [-W * 0.26, -L * 0.9], [-W * 0.02, -L * (1.12 + jog(seed, i + 9, 0.06))], [W * 0.16, -L * 0.9], [W * 0.46, -L * (1.06 + jog(seed, i + 19, 0.05))], [W * 0.6, -L * 0.78], [W * 0.2, -L * 0.35]]; return put(0, 0, a + jog(seed, i + 29, 4), `<g transform="scale(${k})">` + wash(at, i % 2 ? dark : g, seed + i, { rim: 0.9, low: [0.1, 0.8], thin: 0.6 }) + outline(at, 0.2, 0.86, line, 1.3, seed + i + 2) + hair([[0, -L * 0.2], [W * 0.04, -L * 0.5], [-W * 0.05, -L * 0.78]], line, 1.2, seed + i, 0.8, 0.05) + '</g>'); };
  return [[-66, 0.88], [64, 0.86], [-36, 1], [34, 1.02], [0, 1.04]].map(([a, k], i) => frond(a, k, i)).join('') + wash([[0, L * 0.42], [-L * 0.17, L * 0.26], [-L * 0.2, -L * 0.04], [-L * 0.3, -L * 0.3], [-L * 0.06, -L * 0.16], [0, -L * 0.34], [L * 0.07, -L * 0.16], [L * 0.29, -L * 0.28], [L * 0.2, -L * 0.03], [L * 0.16, L * 0.26]], dark, seed + 40, { rim: 1, low: [0.6, 0.6] }) + outline([[0, L * 0.42], [-L * 0.17, L * 0.26], [-L * 0.2, -L * 0.04], [-L * 0.3, -L * 0.3], [-L * 0.06, -L * 0.16], [0, -L * 0.34], [L * 0.07, -L * 0.16], [L * 0.29, -L * 0.28], [L * 0.2, -L * 0.03], [L * 0.16, L * 0.26]], 0.02, 0.4, line, 1.4, seed + 41);
}
/** A small flower of so many dabs with a dot for its heart. */
export const starFlower = (R: number, k: number, g: Glaze, heart: string, seed: number) => Array.from({ length: k }, (_, i) => put(0, 0, i * 360 / k + jog(seed, i, 9), touch([[0, -R * (1 + jog(seed, i + 9, 0.1))], [R * 0.05, -R * 0.72], [0, -R * 0.45], [0, -R * 0.14]], g, R * 0.62, seed + i, { land: 0.6 }))).join('') + dab(0, 0, R * 0.17, heart, seed);
