// Patterns of our own to paint or print on square tile. Each is drawn here from curves, so any color can change and every number gives the same text again.
//
// One tile is 100 x 100 with y down. What crosses an edge has to go on next door, so nothing is drawn for one tile alone: `turned` and `beside` draw the neighbors' copies
// too, and the frame of the picture cuts them off. The third kind, for free turns, lets only a stem or a band through the middle of each edge, or the same rings on all four.

import { arc, jog, n, p, press, curve, ring, stroke, type Spot } from './tileBrush.ts';
import * as Paint from './tilePaint.ts';

export type PatternColor = { key: string; name: string; hex: string };
export type TilePattern = {
  id: string; name: string; manner: 'majolica' | 'blue-white' | 'encaustic' | 'moorish' | 'arts-crafts' | 'botanical' | 'modern';
  /** One line for a contractor: where it suits. */ about: string;
  /** How many variations it has. */ ways: number;
  colors: PatternColor[];
  /** Other ready sets of the same colors. */ colorWays: { id: string; name: string; colors: Record<string, string> }[];
  /** Rows from the bottom, quarter turns counterclockwise, as `Print.turns`. */ turns: (0 | 1 | 2 | 3)[][];
  /** Some come in more than one drawing, so that no two tiles side by side are quite alike: how many there are beside the first, and which lies where, in rows from the bottom as `turns`. Any of them joins any other. */
  mates?: number; mix?: number[][];
  /** A second tone of one of its colors, where the glaze lies thicker or thinner: so much of the way (0 to 1) from `of` to `to`. Two at most, because each is one more glaze or screen. The drawing knows it as `of` with a + behind. */
  tones?: { of: string; to: string; part: number }[];
  /** The border that goes with it. A border tile names itself here: the straight one lies along the bottom of a field and the corner one at its bottom left; one quarter turn more for each side counterclockwise. */
  border?: { id: string; corner: string };
};
type Colors = Record<string, string>;
type Draw = (c: Colors, way: number, mate: number) => string;

/** The second tones: [color, the color it leans to, how far]. They are mixed from the pattern's own colors, so they follow when a color is changed. */
const TONES: Record<string, [string, string, number][]> = {
  'sunflower-court': [['petal', 'tone', 0.34], ['blue', 'pale', 0.26]], 'tulip-rounds': [['red', 'blue', 0.24]], 'canal-carnation': [['wash', 'mid', 0.3]], 'porch-star': [['mid', 'dark', 0.24], ['warm', 'dark', 0.26]],
  'cloister-scroll': [['warm', 'dark', 0.24], ['mid', 'dark', 0.24]], 'veranda-rings': [['mid', 'dark', 0.24], ['warm', 'dark', 0.2]], 'medina-star': [['strap', 'gold', 0.2], ['green', 'strap', 0.2]], 'mission-tulip': [['flower', 'dark', 0.26], ['leaf', 'ground', 0.24]],
  'lemon-grove': [['lemon', 'shade', 0.4]], 'half-moon': [['two', 'ground', 0.16], ['one', 'two', 0.2]], 'patio-rosette': [['pale', 'blue', 0.28], ['gold', 'red', 0.3]],
  'chapel-cross': [['mid', 'dark', 0.2], ['dark', 'mid', 0.2]], 'alcove-lantern': [['deep', 'light', 0.13], ['gold', 'dark', 0.2]], 'olive-trail': [['fruit', 'dark', 0.5]], 'fern-lattice': [['flower', 'dark', 0.24]],
  'ginkgo-fall': [['leaf', 'tone', 0.5]], 'garden-walk': [['flower', 'dark', 0.3], ['leaf', 'dark', 0.4]], 'ribbon-run': [['ribbon', 'ground', 0.17], ['edge', 'dot', 0.3]], 'fan-court': [['mid', 'dark', 0.2]],
};
const between = (a: string, b: string, part: number) => '#' + [1, 3, 5].map(i => { const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16); return Math.round(x + (y - x) * part).toString(16).padStart(2, '0'); }).join('');
/** The tone that goes with a color in the pattern that is being drawn. */
let second = new Map<string, string>();

// --- The brushes ---
const fill = (d: string, color: string) => `<path d="${d}" fill="${color}"/>`;
const line = (d: string, color: string, w: number) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
const edged = (d: string, color: string, edge: string, w: number) => `<path d="${d}" fill="${color}" stroke="${edge}" stroke-width="${n(w)}" stroke-linejoin="round"/>`;
const dot = (x: number, y: number, r: number, color: string) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${color}"/>`;
const hoop = (x: number, y: number, r: number, color: string, w: number) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="${color}" stroke-width="${n(w)}"/>`;
const ground = (color: string) => `<rect x="-1" y="-1" width="102" height="102" fill="${color}"/>`;
const put = (x: number, y: number, deg: number, body: string) => `<g transform="translate(${p(x, y)}) rotate(${n(deg)})">${body}</g>`;
/**
 * So many copies round the origin. Of six, eight or sixteen every second one lies on top, so nothing shows where the ring begins, and a quarter turn changes nothing.
 * With other numbers each lies over the one before; that order breaks where the last meets the first, which has to fall between two edges and not on a joint: see `atA` and `atC`.
 */
const round = (k: number, body: string | ((seed: number, even: boolean) => string), from = 0) => {
  // Drawn by a hand no two petals are alike. Each quarter has the same ones, so that the flower still meets when it is made of four turned tiles;
  // and what lies along a joint is `even`, alike on both sides of its own middle, because the next tile shows its other half.
  const all = Array.from({ length: k }, (_, i) => { const a = from + (i - Math.floor(k / 8)) * 360 / k; return `<g transform="rotate(${n(a)})">${typeof body === 'string' ? body : body(1 + (k % 4 ? i : i % (k / 4)), k % 4 === 0 && Math.abs(a / 90 - Math.round(a / 90)) < 1e-6)}</g>`; });
  return (k % 2 === 0 && k % 8 !== 4 ? [...all.filter((_, i) => i % 2 === 0), ...all.filter((_, i) => i % 2)] : all).join('');
};
const about = (deg: number, x: number, y: number, body: string) => `<g transform="rotate(${deg} ${x} ${y})">${body}</g>`;
/** With the copies on the neighbors, for four tiles turned round their bottom left corner (A) and so also round their top right one (C). */
const turned = (body: string) => about(90, 0, 100, body) + about(-90, 0, 100, body) + about(90, 100, 0, body) + about(-90, 100, 0, body) + body;
/** With the copies on the neighbors, for tiles that all lie the same way. Part by part and always in the same order, so what lies on top on one side of a joint does so on the other. */
const beside = (parts: string[]) => parts.map(body => [-100, 0, 100].flatMap(x => [-100, 0, 100].map(y => `<g transform="translate(${x} ${y})">${body}</g>`)).join('')).join('');
const corners = (body: string) => [[0, 0], [100, 0], [0, 100], [100, 100]].map(([x, y]) => put(x, y, 0, body)).join('');
/** The middles of the four edges, the body pointing up at the bottom and the top one, and to the side at the two others. */
const middles = (body: string) => put(50, 0, 0, body) + put(50, 100, 0, body) + put(0, 50, 90, body) + put(100, 50, 90, body);
/** The flowers four turned tiles make round their corners A and C. They are drawn a quarter turn round, which looks the same, so that the break of `round` lies out of the tile. */
const atA = (body: string) => put(0, 100, -90, body), atC = (body: string) => put(100, 0, 90, body);
/** The two corners four turned tiles do not turn round: what lies there has to look the same after half a turn, and the second is a quarter turn on. */
const sides = (body: string) => put(0, 0, 0, body) + put(100, 100, 90, body);

/** A stroke of a loaded brush along a curve: thin where it lands and lifts, full between. */
const brush = (a: number[], color: string, w: number, start = 0.25, end = 0.12): string => fill(stroke(curve(a), press(w, start, end)), color);
/** The same through any points. */
const sweep = (at: Spot[], color: string, w: number, start = 0.25, end = 0.12): string => fill(stroke(at, press(w, start, end)), color);
/** A ring of uneven width round a flower. */
const wet = (r: number, color: string, w: number, seed = 1) => fill(ring(0, 0, r, w, seed), color);

/** The same mirrored in the diagonal from A to C. */
const mirrored = (body: string) => `<g transform="matrix(0 -1 -1 0 100 100)">${body}</g>`;

// --- Petals and leaves, all growing up from the origin ---
type Kind = 'point' | 'round' | 'ogee' | 'heart';
function petal(kind: Kind, L: number, W: number): string {
  const w = W / 2;
  if (kind === 'point') return `M0 0C${p(w * 1.25, -L * 0.25)} ${p(w * 1.2, -L * 0.68)} ${p(0, -L)}C${p(-w * 1.2, -L * 0.68)} ${p(-w * 1.25, -L * 0.25)} 0 0Z`;
  if (kind === 'round') return `M0 0C${p(w * 0.4, -L * 0.25)} ${p(w, -L * 0.45)} ${p(w, -L * 0.72)}C${p(w, -L * 1.09)} ${p(-w, -L * 1.09)} ${p(-w, -L * 0.72)}C${p(-w, -L * 0.45)} ${p(-w * 0.4, -L * 0.25)} 0 0Z`;
  if (kind === 'ogee') return `M0 0C${p(w * 0.9, -L * 0.12)} ${p(w * 1.35, -L * 0.52)} ${p(w * 0.62, -L * 0.74)}C${p(w * 0.34, -L * 0.83)} ${p(w * 0.12, -L * 0.88)} ${p(0, -L)}C${p(-w * 0.12, -L * 0.88)} ${p(-w * 0.34, -L * 0.83)} ${p(-w * 0.62, -L * 0.74)}C${p(-w * 1.35, -L * 0.52)} ${p(-w * 0.9, -L * 0.12)} 0 0Z`;
  return `M0 0C${p(w * 0.35, -L * 0.25)} ${p(w * 1.05, -L * 0.42)} ${p(w, -L * 0.75)}C${p(w * 0.95, -L * 1.06)} ${p(w * 0.25, -L * 1.06)} ${p(0, -L * 0.86)}C${p(-w * 0.25, -L * 1.06)} ${p(-w * 0.95, -L * 1.06)} ${p(-w, -L * 0.75)}C${p(-w * 1.05, -L * 0.42)} ${p(-w * 0.35, -L * 0.25)} 0 0Z`;
}
/** Half of a pointed leaf, for a darker side. */
const half = (L: number, W: number) => `M0 0C${p(W * 0.625, -L * 0.25)} ${p(W * 0.6, -L * 0.68)} ${p(0, -L)}Z`;
/** A pointed leaf as a hand paints it: a little bowed, the dark side laid in wet, a vein that thins out and a few side strokes. */
const brushed = (L: number, W: number, color: string, dark: string, vein: string, bow = 0.1) => { const w = W / 2, b = L * bow;
  return fill(`M0 0C${p(w * 1.3, -L * 0.22)} ${p(w * 1.25 + b, -L * 0.66)} ${p(b, -L)}C${p(-w * 1.1 + b, -L * 0.7)} ${p(-w * 1.35, -L * 0.28)} 0 0Z`, color) + fill(`M0 0C${p(w * 1.3, -L * 0.22)} ${p(w * 1.25 + b, -L * 0.66)} ${p(b, -L)}C${p(b * 0.2 + w * 0.3, -L * 0.72)} ${p(w * 0.16 - b * 0.3, -L * 0.3)} 0 0Z`, dark) + brush([0, -L * 0.03, -b * 0.2, -L * 0.3, b * 0.1, -L * 0.62, b * 0.7, -L * 0.88], vein, Math.max(1, W * 0.13), 0.7, 0.12)
    + (L < 21 ? '' : [0.3, 0.46, 0.62].map(t => brush([0, -L * t, -w * 0.2, -L * (t + 0.05), -w * 0.44, -L * (t + 0.1), -w * 0.6, -L * (t + 0.17)], vein, Math.max(0.9, W * 0.07), 0.8, 0.2)).join('')); };
/** A leaf that bends to one side, as a brush leaves it. */
const bent = (L: number, W: number, color: string, side = 1) => { const s = side * W; return fill(`M0 0C${p(-s * 0.7, -L * 0.3)} ${p(-s * 0.45, -L * 0.8)} ${p(s * 0.45, -L)}C${p(s * 0.55, -L * 0.62)} ${p(s * 0.5, -L * 0.22)} 0 0Z`, color); };
/** A shape with a line round it that is broad on one side and thin on the other, as a brush goes round a petal: `shape` is drawn once larger in the color of the line. */
const lined = (shape: (L: number, W: number) => string, L: number, W: number, body: string, edge: string, w: number, side = 1) => fill(shape(L + w * 1.5, W + w * 1.9), edge) + `<g transform="translate(${p(-side * w * 0.36, -w * 0.62)})">${fill(shape(L - w * 0.2, W - w * 0.1), body)}</g>`;
/** A painted petal: an uneven outline, the body, strokes of a second tone pulled out from the foot and a light one on one side. With a `seed` it is a little longer, wider or more slanted than the next. */
/** Where the paint gathers as it dries: a dark edge along one side of a petal, broadest at the shoulder and gone before the tip. */
const pooled = (kind: Kind, L: number, W: number, tone: string) => { const w = W / 2, [x, y] = { point: [0.72, 0.5], round: [0.84, 0.66], ogee: [0.74, 0.52], heart: [0.84, 0.66] }[kind]; return brush([w * x * 0.55, -L * (y - 0.26), w * x * 1.02, -L * (y - 0.08), w * x * 1.04, -L * (y + 0.1), w * x * (kind === 'point' || kind === 'ogee' ? 0.52 : 0.78), -L * (y + 0.24)], tone, Math.max(1.2, W * 0.09), 0.2, 0.12); };
/** Where the glaze lay thicker when the brush went over a petal: a broad stroke up the shaded side and a short dry one beside it. */
const pool = (kind: Kind, L: number, W: number, body: string, even = false) => { const tone = second.get(body); if (!tone || W < 8) return ''; const w = W / 2, y = kind === 'point' || kind === 'ogee' ? 0.5 : 0.64;
  const side = (s: number, k: number) => brush([s * w * 0.12, -L * 0.14, s * w * 0.62, -L * (y - 0.16), s * w * 0.66, -L * (y + 0.08), s * w * (kind === 'point' || kind === 'ogee' ? 0.2 : 0.5), -L * (y + (kind === 'point' || kind === 'ogee' ? 0.36 : 0.22))], tone, W * k, 0.3, 0.2);
  return even ? side(1, 0.24) + side(-1, 0.24) : side(1, 0.34) + brush([-w * 0.3, -L * 0.3, -w * 0.36, -L * 0.42, -w * 0.34, -L * 0.5, -w * 0.26, -L * (y + 0.06)], tone, W * 0.1, 0.5, 0.1); };
/** Broad strokes that follow a disc, so many tones of radius, from, to (degrees within a quarter) and width: alike in every quarter, none over a joint. */
const swept = (color: string, list: number[][]) => list.length ? round(4, list.map(([r, a, b, w]) => sweep(arc(0, 0, r, a, b, 10), color, w, 0.25, 0.15)).join('')) : '';
/** The place on one of these stems nearest to a point, so that what grows there grows out of the stem. */
const rooted = (stems: number[][], x: number, y: number): Spot => stems.flatMap(a => curve(a, 40)).reduce((m, q) => Math.hypot(q[0] - x, q[1] - y) < Math.hypot(m[0] - x, m[1] - y) ? q : m);
function painted(kind: Kind, L0: number, W0: number, body: string, tone: string, light: string, edge: string, w = 1.6, seed = 0, even = false): string {
  const L = L0 * (1 + (seed && jog(seed, 1, 0.045))), W = W0 * (1 + (seed && jog(seed, 2, 0.07))), far = 1 + (seed && jog(seed, 3, 0.16)), tip = (x: number, y: number, k: number) => brush([0, -L * 0.04, x * 0.7, -y * 0.3, x * 1.2, -y * 0.62, x, -y], tone, k, 0.5, 0.1);
  const all = lined((l, v) => petal(kind, l, v), L, W, body, edge, w, even ? 0 : 1) + pool(kind, L, W, body, even) + (W < 12 || even ? '' : pooled(kind, L, W, tone)) + tip(0, L * 0.72 * far, W * 0.3) + tip(W * 0.2, L * 0.6, W * 0.2) + tip(-W * (even ? 0.2 : 0.19), L * (even ? 0.6 : 0.52 * far), W * (even ? 0.2 : 0.18)) + brush([-W * 0.27, -L * 0.48, -W * 0.37, -L * 0.6, -W * 0.34, -L * 0.74, -W * 0.15, -L * 0.84], light, W * 0.13, 0.4, 0.2);
  return seed && !even ? `<g transform="rotate(${n(jog(seed, 4, 2.6))})">${all}</g>` : all;
}
/** A petal with a toothed rim, as of a carnation. */
function frill(L: number, W: number, k: number): string {
  let d = `M0 0C${p(-W * 0.12, -L * 0.3)} ${p(-W * 0.42, -L * 0.5)} ${p(-W / 2, -L * 0.8)}`;
  const rim = (t: number) => [W * (t - 0.5), -L * (0.8 + 0.12 * Math.sin(Math.PI * t))];
  for (let i = 0; i < k; i++) { const a = rim((i + 0.5) / k), b = rim((i + 1) / k); d += `L${p(a[0], a[1] - L * 0.09)}L${p(b[0], b[1])}`; }
  return d + `C${p(W * 0.42, -L * 0.5)} ${p(W * 0.12, -L * 0.3)} 0 0Z`;
}
/** A petal with a soft, wavy rim: `k` waves, no two of the same height. */
function ruffle(L: number, W: number, k: number, seed = 0, even = false): string {
  const own = (i: number) => even ? Math.min(i, k - 1 - i) : i, up = (i: number, end: number) => 0.13 + (even ? jog(own(i), seed, 0.03) : jog(i, seed + end, 0.03));
  const rim = (t: number, out = 0): Spot => { const a = (t - 0.5) * 1.9, r = 1 + out; return [W * 0.62 * Math.sin(a) * r, -L * (0.62 + 0.38 * Math.cos(a)) * r]; };
  let d = `M0 0C${p(-W * 0.1, -L * 0.3)} ${p(-W * 0.42, -L * 0.46)} ${p(...rim(0))}`;
  for (let i = 0; i < k; i++) d += `C${p(...rim((i + 0.12) / k, up(i, 0)))} ${p(...rim((i + 0.88) / k, up(i, 1)))} ${p(...rim((i + 1) / k))}`;
  return d + `C${p(W * 0.42, -L * 0.46)} ${p(W * 0.1, -L * 0.3)} 0 0Z`;
}
const star = (k: number, R: number, r: number, from = 0) => 'M' + Array.from({ length: k * 2 }, (_, i) => { const a = (from + i * 180 / k) * Math.PI / 180, q = i % 2 ? r : R; return p(q * Math.sin(a), -q * Math.cos(a)); }).join('L') + 'Z';
/** A ring of half round scales on a circle. */
const scales = (k: number, R: number, r: number, color: string, from = 0) => round(k, dot(0, -R, r, color), from);
/** A tulip in three petals. */
const tulip = (L: number, W: number, body: string, tone: string, light: string, edge: string) => {
  const w = W / 2, side = (s: number) => `M0 0C${p(s * w * 0.9, -L * 0.02)} ${p(s * w * 1.25, -L * 0.42)} ${p(s * w * 0.95, -L)}C${p(s * w * 0.55, -L * 0.8)} ${p(s * w * 0.15, -L * 0.6)} 0 0Z`;
  return lined((l, v) => petal('point', l, v), L * 0.94, W * 0.62, tone, edge, 1.3) + edged(side(1), body, edge, 1) + edged(side(-1), body, edge, 1.5) + (second.has(body) && W > 12 ? [1, -1].map(s => brush([s * w * 0.3, -L * 0.1, s * w * 0.8, -L * 0.2, s * w * 0.72, -L * 0.45, s * w * 0.78, -L * 0.72], second.get(body)!, W * 0.15, 0.3, 0.15)).join('') : '') + brush([-w * 0.62, -L * 0.2, -w * 0.82, -L * 0.42, -w * 0.88, -L * 0.6, -w * 0.84, -L * 0.82], light, W * 0.12, 0.3, 0.1) + brush([w * 0.42, -L * 0.14, w * 0.8, -L * 0.36, w * 0.92, -L * 0.6, w * 0.84, -L * 0.84], tone, W * 0.1, 0.3, 0.1);
};

const ALL: { info: TilePattern; draw: Draw }[] = [];
const QUARTER: TilePattern['turns'] = [[2, 3], [1, 0]], SAME: TilePattern['turns'] = [[0]];
/** Twelve tiles make one loop with four lobes, and small circles stand between. */
const LOOPS: TilePattern['turns'] = [[0, 1, 0, 1], [3, 1, 0, 2], [0, 2, 3, 1], [3, 2, 3, 2]];
const color = (text: string): PatternColor[] => text.split('|').map(t => { const [key, name, hex] = t.split(':'); return { key, name, hex }; });
/** `ways` of colors as "id:Name:hex,hex", in the order of the colors. */
function add(id: string, name: string, manner: TilePattern['manner'], about: string, ways: number, colors: string, sets: string[], turns: TilePattern['turns'], draw: Draw, border?: string, mix?: number[][]) {
  const cs = color(colors), colorWays = sets.map(s => { const [i, nm, hex] = s.split(':'), h = hex.split(','); return { id: i, name: nm, colors: Object.fromEntries(cs.map((c, k) => [c.key, h[k]])) }; });
  ALL.push({ info: { id, name, manner, about, ways, colors: cs, colorWays, turns, ...(mix ? { mix, mates: Math.max(...mix.flat()) } : {}), ...(TONES[id] ? { tones: TONES[id].map(([of, to, part]) => ({ of, to, part })) } : {}), ...(border ? { border: { id: border, corner: border + '-corner' } } : {}) }, draw });
}

// --- Four tiles turned round a corner ---
add('sunflower-court', 'Sunflower court', 'majolica', 'Kitchen backsplash or stair risers; four tiles make one flower and a leafy garland frames it, so plan the field in even numbers.', 4,
  'ground:Tin white:#f4ecd9|blue:Cobalt:#21417f|pale:Pale blue:#7f9fc6|petal:Straw yellow:#e3ab35|tone:Burnt orange:#bd5f2a|leaf:Copper green:#50784f', ['indigo:Blue and white:#f1efe6,#1f3a75,#a9bfd9,#6388bd,#2f5597,#7f9fc6', 'clay:Clay and olive:#f2e6cf,#4a3a33,#b9a582,#c8703f,#8d3f27,#74794a'], QUARTER, (c, w) => {
    const k = [12, 16, 8, 12][w], kind: Kind = (['ogee', 'point', 'heart', 'round'] as Kind[])[w], W = [22.5, 16, 36, 23][w];
    // The garland runs from one of the small corners to the other, bowed away from the sunflower, and so links them all.
    const lf = (x: number, y: number, a: number, L: number, bow = 0.12) => put(x, y, a, brushed(L, L * 0.46, c.leaf, c.blue, c.ground, bow)), berry = (x: number, y: number) => dot(x, y, 3.1, c.blue) + dot(x - 0.3, y - 0.3, 2.3, c.tone) + dot(x - 0.9, y - 1, 0.8, c.ground);
    const garland = brush([6, 5, 36, 10, 90, 64, 95, 94], c.blue, 3.4, 0.9, 0.9) + lf(24, 12, 62, 19) + lf(38, 21, 128, 18, -0.12) + lf(44, 26, 48, 20) + lf(76, 58, 48, 20, -0.12) + lf(80, 64, -38, 18) + lf(89, 77, 28, 18, -0.12)
      + brush([59, 40, 64, 36, 66, 35, 69, 33], c.blue, 2.2, 0.9, 0.7) + berry(60, 32.6) + berry(68, 40.4) + berry(70.4, 31.6);
    return ground(c.ground) + garland + atA(round(k, (s, even) => painted('point', 70, W * 0.86, c.leaf, c.blue, c.pale, c.blue, 1.5, s + 10, even), 180 / k) + round(k, (s, even) => painted(kind, 60, W, c.petal, c.tone, c.ground, c.blue, 1.7, s, even)) + dot(0, 0, 25.6, c.blue) + round(16, s => dot(0, -20.6, 2 + jog(s, 5, 0.4), c.ground)) + dot(0, 0, 16, c.petal) + round(8, fill(petal('round', 14, 5), c.tone), 22.5) + dot(0, 0, 4, c.blue))
      + atC(round(8, (s, even) => painted('point', 36, 17, c.pale, c.blue, c.ground, c.blue, 1.5, s + 20, even), 0) + dot(0, 0, 12, c.blue) + round(8, fill(petal('round', 9.6, 5.2), c.ground)) + dot(0, 0, 3.2, c.petal))
      + sides(round(4, painted('round', 25, 16, c.blue, c.pale, c.ground, c.blue, 1), 45) + round(4, brush([0, -8, 0, -13, 0, -17, 0, -23], c.tone, 3.6, 0.4, 0.2)) + dot(0, 0, 5, c.petal) + dot(0, 0, 2, c.tone));
  }, 'garland-border');

add('tulip-rounds', 'Tulip rounds', 'majolica', 'Behind a range or round a window; reads as circles from afar and as tulips from near by.', 3,
  'ground:Tin white:#f5eedd|blue:Cobalt:#24468a|pale:Pale blue:#8fabcd|gold:Honey yellow:#dfa437|red:Terracotta:#b4502e|green:Leaf green:#5c8354', ['blue:Blue and white:#f3f0e6,#203f80,#a5bcd8,#7d9dc9,#355c9e,#5b81b8', 'sage:Sage and plum:#f1ebdc,#4b3350,#b6a2b3,#cda85c,#8a4560,#7d8f69'], QUARTER, (c, w) => {
    const rim = [42, 46, 38][w], curl = (s: number) => brush([s * 5, -13, s * 18, -13, s * 27, -21, s * 22, -31], c.blue, 3, 0.3, 0.8) + brush([s * 22, -31, s * 18, -37, s * 11, -32, s * 15, -27], c.blue, 2.6, 0.9, 0.5) + dot(s * 15, -27, 2, c.blue);
    return ground(c.ground) + atA(round(20, s => dot(0, -rim - 9, 4.4 + jog(s, 1, 0.7), c.blue), 9) + dot(0, 0, rim + 8, c.blue) + dot(0, 0, rim + 5.8, c.gold) + round(24, s => dot(0, -rim - 1, 2.1 + jog(s, 2, 0.4), c.red), 7.5) + wet(rim - 4, c.blue, 3, 2) + dot(0, 0, rim - 4, c.blue) + round(w === 1 ? 16 : 8, (s, even) => painted(w === 2 ? 'heart' : 'ogee', rim - 7, w === 1 ? 11.5 : 22, c.ground, c.pale, c.ground, c.pale, 0.9, s, even)) + dot(0, 0, w === 1 ? 16 : 13, c.gold) + round(8, dot(0, -9.6, 1.4, c.red), 22.5) + dot(0, 0, 6, c.red))
      + turned(put(39, 61, 45, curl(1) + curl(-1) + brush([0, 6, 0, -4, 0, -14, 0, -26], c.green, 3.4, 1, 0.9) + bent(30, 14, c.green, 1) + bent(27, 13, c.green, -1) + put(0, -24, 0, tulip(35, 28, c.red, c.gold, c.ground, c.blue))))
      + atC(round(8, (s, even) => painted('round', 24, 15, c.pale, c.blue, c.ground, c.blue, 1.2, s + 3, even)) + dot(0, 0, 7.6, c.gold) + round(8, dot(0, -7.6, 1.2, c.red)) + dot(0, 0, 3, c.blue))
      + sides(round(4, (s, even) => painted('point', 31, 13, c.pale, c.blue, c.ground, c.blue, 1, s, even), 0) + round(4, painted('round', 15, 9, c.gold, c.red, c.ground, c.blue, 0.9), 45) + dot(0, 0, 4.6, c.blue) + dot(0, 0, 2, c.gold));
  }, 'garland-border');

add('canal-carnation', 'Canal carnation', 'blue-white', 'Fireplace surround or kitchen wall in blue on white; the scrolls wind on from tile to tile.', 3,
  'ground:Milk white:#eff1ec|deep:Deep blue:#1d3a78|mid:Mid blue:#4a70ae|wash:Blue wash:#a9bfda', ['manganese:Manganese purple:#f2eee9,#4a2f4c,#7e5b7f,#c5afc3', 'green:Copper green:#f1f1e6,#23503f,#4f7f66,#aeccb9'], QUARTER, (c, w) => {
    // One stem swings from the wide flower to the small one, with a side shoot that ends in a flower seen from the side. Every rim is wavy, none is toothed.
    const stems = [[14, 86, 58, 96, 38, 44, 88, 14], [44, 75, 52, 84, 64, 86, 70, 78], [55, 44, 46, 40, 36, 36, 34, 25]].map((a, i) => i ? [...rooted([[14, 86, 58, 96, 38, 44, 88, 14]], a[0], a[1]), ...a.slice(2)] : a);
    const lf = (x: number, y: number, a: number, L: number, bow = 0.12, t = c.mid, d = c.deep) => put(...rooted(stems, x, y), a, brushed(L, L * 0.46, t, d, c.ground, bow));
    const leaf = (L: number, W: number, k: number, s: number, body: string, even = false) => lined((l, v) => ruffle(l, v, k, s, even), L, W, body, c.deep, 1.3, even ? 0 : 1) + (L < 16 ? '' : pool('round', L, W, body, even) + line(ruffle(L * 0.86, W * 0.8, k, s, even), c.mid, 1)) + [-0.24, 0, 0.24].map((x, i) => brush([x * W * 0.2, -L * 0.2, x * W * 0.5, -L * 0.4, x * W * 0.9, -L * 0.6, x * W * 1.15, -L * (0.8 + (even ? 0 : jog(i, s, 0.06)))], c.mid, W * 0.09, 0.8, 0.15)).join('');
    const side = (L: number) => [[-58, 0.84], [58, 0.84], [-30, 0.96], [30, 0.96], [0, 1]].map(([a, q], i) => put(0, 0, a, leaf(L * q, L * 0.72, 3, i, i % 2 ? c.wash : i === 4 ? c.ground : c.wash))).join('') + fill(`M0 5C${p(L * 0.3, 3)} ${p(L * 0.3, -L * 0.28)} ${p(L * 0.2, -L * 0.44)}L0 ${n(-L * 0.26)}L${p(-L * 0.2, -L * 0.44)}C${p(-L * 0.3, -L * 0.28)} ${p(-L * 0.3, 3)} 0 5Z`, c.deep);
    const vine = brush(stems[0], c.deep, 3.6, 0.9, 0.7) + brush(stems[1], c.deep, 3, 0.9, 0.9) + brush(stems[2], c.deep, 2.8, 0.9, 0.7)
      + lf(45, 74, -34, 25) + lf(52, 51, -76, 24, -0.12) + lf(54, 47, 74, 28) + lf(69, 28, -26, 18, 0.12) + lf(74, 23, 112, 20, -0.12) + lf(55, 82, 142, 17, 0.1, c.wash, c.mid) + lf(38, 34, -92, 17, -0.1, c.wash, c.mid) + lf(34, 27, 10, 18) ;
    const big = w === 2 ? 12 : 8;
    return ground(c.ground) + turned(vine + put(72, 76, 36, side(w === 1 ? 19 : 21))) + atA(round(big, (s, even) => leaf(41 + (even ? 0 : jog(s, 2, 1.6)), big === 12 ? 27 : 36, 4, s, c.wash, even)) + round(8, (s, even) => leaf(27, 24, 3, s + 4, c.ground, even), 22.5) + round(8, (s, even) => leaf(15, 14, 3, s + 9, c.wash, even)) + dot(0, 0, 4, c.deep) + dot(0, 0, 1.5, c.ground))
      + atC(round(8, (s, even) => w === 1 ? painted('ogee', 27, 15, c.mid, c.deep, c.ground, c.deep, 1.2, s, even) : painted('round', 25, 15, c.wash, c.mid, c.ground, c.deep, 1.3, s, even)) + dot(0, 0, 7, c.deep) + dot(0, 0, 3, c.ground))
      + sides(round(4, fill(petal('point', 24, 11), c.mid) + brush([0, -5, 0, -9, 0, -13, 0, -19], c.deep, 2.2)) + round(4, painted('round', 14, 9, c.wash, c.mid, c.ground, c.deep, 1), 45) + dot(0, 0, 4, c.deep));
  }, 'canal-border');

add('porch-star', 'Porch star', 'encaustic', 'Porch, entry or powder room floor; matte, with a plain tile round the edge.', 4,
  'ground:Bone:#e9e1cf|dark:Charcoal:#3b4147|mid:Smoke blue:#7f939c|warm:Brick:#a4583f', ['olive:Olive and ink:#e8e2cd,#2f3b38,#8d9472,#b98a45', 'rose:Rose and slate:#efe6dc,#4a5058,#b9a59a,#a8646a'], QUARTER, (c, w) => {
    // One faceted star in two sizes on the same brushed blue; their rims run into each other, so the wall is a chain of rounds and not a row of compasses.
    // Slender at the foot, so that beside a joint each keeps to its own tile.
    const side = (L: number, w: number) => `M0 0C${p(w * 0.5, -L * 0.2)} ${p(w * 1.35, -L * 0.5)} ${p(w * 0.62, -L * 0.75)}C${p(w * 0.34, -L * 0.85)} ${p(w * 0.12, -L * 0.9)} ${p(0, -L)}Z`, leaf = (L: number, W: number, a: string, b: string) => fill(side(L, W / 2), a) + `<g transform="scale(-1 1)">${fill(side(L, W / 2), b)}</g>`;
    const [light, between, disc] = [[c.ground, 'warm', 'mid'], [c.ground, 'mid', 'warm'], [c.mid, 'warm', 'ground'], [c.ground, 'mid', 'mid']][w];
    const rays = (R: number) => fill(petal('ogee', R * 0.76, R * 0.3), c[between]) + (c[between + '+'] ? brush([0, -R * 0.34, 0, -R * 0.44, 0, -R * 0.52, 0, -R * 0.68], w === 3 ? c.ground : c[between + '+'], R * 0.08, 0.6, 0.15) : '');
    const face = (R: number, size: number) => dot(0, 0, R, c.dark) + dot(0, 0, R - 5, c.ground) + dot(0, 0, R - 8.6, c[disc]) + (c[disc + '+'] ? swept(c[disc + '+'], size > 0.8 ? [[67.4, 5, 85, 8], [57, 30, 60, 7]] : [[51.4, 5, 85, 7.4], [42, 30, 60, 6]]) : '')
      + round(8, rays(R - 8)) + round(8, leaf(R - 11, R * (size > 0.8 ? 0.26 : 0.24), light, c.dark), 22.5) + dot(0, 0, R * 0.21, c.dark) + dot(0, 0, R * 0.175, c.warm) + round(8, fill(petal('round', R * 0.145, R * 0.072), c.ground), 22.5);
    const spear = (L: number, W: number) => fill(petal('point', L, W), c.warm) + brush([0, -L * 0.2, 0, -L * 0.4, 0, -L * 0.6, 0, -L * 0.84], c['warm+'], W * 0.4, 0.5, 0.15);
    return ground(c.ground) + atA(face(80, 1)) + atC(face(64, 0.7)) + sides(round(2, spear(33, 11), 90) + round(2, spear(17, 9)) + dot(0, 0, 3.4, c.dark));
  }, 'chain-border');

add('cloister-scroll', 'Cloister wreath', 'encaustic', 'Hall or bathroom floor in the look of old cement tile; the leaves close into a wreath.', 3,
  'ground:Chalk:#e7dfcd|dark:Graphite blue:#34424f|mid:Dove:#8ba592|warm:Ochre:#bf8a3f', ['clay:Clay and cream:#eadfc9,#7a3d2c,#cfae8c,#46544f', 'green:Green and cream:#e9e4d2,#2f4d42,#a3b39c,#b0653f'], QUARTER, (c, w) => {
    // A laurel wreath round A, its leaves laid in pairs along a ring, with a cut rose in it; between four wreaths a cross of four lilies.
    const g = w === 1 ? c.dark : c.ground, f = w === 1 ? c.ground : c.dark, R = 69, k = w === 2 ? 24 : 16;
    const pair = (s: number) => put(0, -R, 90, put(0, 0, 32, bent(25, 11.5, f, 1)) + put(0, 0, -32, bent(23, 11, s % 2 ? f : c.mid, -1) + (s % 2 ? '' : brush([-1, -3, 2.4, -9, 1.6, -14, -2, -19], c['mid+'], 3, 0.3, 0.2))));
    const lily = fill(petal('ogee', 47, 21), f) + [1, -1].map(s => brush([0, -12, s * 14, -13, s * 20, -25, s * 15, -34], f, 6.4, 0.7, 0.5) + dot(s * 13.4, -33.4, 3.1, f)).join('') + fill(petal('point', 33, 7), g);
    return ground(g) + atA(hoop(0, 0, R, f, 2.8) + round(k, pair, w === 2 ? 5 : 7) + round(8, fill(petal('ogee', 49, 23), c.mid) + pool('ogee', 49, 23, c.mid), 22.5) + round(8, fill(petal('ogee', 49, 21), f) + fill(petal('ogee', 38, 13), c.warm) + pool('ogee', 38, 13, c.warm) + fill(petal('point', 27, 4), g)) + dot(0, 0, 13, f) + round(8, fill(petal('round', 11, 6), g)) + dot(0, 0, 3.4, c.warm))
      + atC(round(4, lily, 0) + round(4, fill(petal('ogee', 37, 17), c.warm) + fill(petal('point', 24, 5), g), 45) + dot(0, 0, 9, f) + dot(0, 0, 4.6, g))
      + sides(round(4, fill('M0 -4L5.4 -11L0 -22L-5.4 -11Z', c.warm)) + dot(0, 0, 3, f));
  }, 'chain-border');

add('veranda-rings', 'Veranda rings', 'encaustic', 'Porch or sunroom floor; big circles that lie well under a table or a rug-size field.', 3,
  'ground:Oat:#e6ddc8|dark:Ink green:#2f463f|mid:Celadon:#9db09b|warm:Rust:#ad5f3c', ['blue:Harbor blue:#e9e6dc,#2f4a66,#9fb4c1,#c09a55', 'black:Black and bone:#ebe5d8,#33322f,#b5ac9b,#8c6a48'], QUARTER, (c, w) => {
    const big = 88, small = 141.42 - big;
    // Full petals with a shaded side, and scallops that grow out of the rim: nothing in it is thinner than a brush.
    const kind: Kind = w === 2 ? 'round' : 'ogee', wide = (L: number, W: number, k: string) => fill(petal(kind, L, W), k), dash = (from: number, to: number, k: string, W: number) => brush([0, -from, 0.5, -(from * 2 + to) / 3, -0.5, -(from + to * 2) / 3, 0, -to], k, W, 0.5, 0.15);
    const rim = dot(0, 0, big, c.dark) + dot(0, 0, big - 6, c.ground) + (w === 1 ? scales(32, big - 11.4, 3.8, c.warm, 5.625) : scales(24, big - 6, 8.4, c.warm, 7.5)) + hoop(0, 0, big - 3, c.dark, 6) + hoop(0, 0, big - 17.4, c.dark, 2.6);
    return ground(c.warm) + sides(round(4, fill(petal('point', 27, 11), c.ground), 0) + dot(0, 0, 4.6, c.dark))
      + atA(rim + round(8, wide(62, 34, c.dark) + wide(54, 24, c.warm) + dash(20, 46, c['warm+'], 8), 22.5) + round(8, wide(67, 40, c.dark) + wide(63, 34.4, c.mid) + pool(kind, 63, 34, c.mid, true) + wide(44, 17, c.ground) + dash(16, 36, c.dark, 4.4)) + dot(0, 0, 14.6, c.dark) + round(8, `<g transform="translate(0 -3)">${fill(petal('round', 9.4, 5), c.ground)}</g>`) + dot(0, 0, 3.4, c.warm))
      + atC(dot(0, 0, small, c.dark) + dot(0, 0, small - 5, c.mid) + swept(c['mid+'], [[41, 14, 72, 6]]) + round(4, fill(petal('round', small - 9, 24), c.dark) + fill(petal('round', small - 13, 17), c.warm) + dash(18, 34, c['warm+'], 6), 45) + round(4, fill(petal('heart', small - 7, 33), c.dark) + fill(petal('heart', small - 10, 28), c.ground) + dash(12, 32, c.mid, 7), 0) + dot(0, 0, 7, c.dark) + dot(0, 0, 3, c.ground));
  }, 'chain-border');

/** The chords that make a star of the zellige kind, as straps, and the cells between them. */
const chords = (R: number, step: number) => { const at = (i: number) => { const a = i * Math.PI / 4; return p(R * Math.sin(a), -R * Math.cos(a)); }; return Array.from({ length: 8 }, (_, i) => `M${at(i)}L${at(i + step)}`).join(''); };
add('medina-star', 'Medina star', 'moorish', 'Fountain wall, entry or shower niche; eight-point stars with straps between them.', 3,
  'strap:Ivory strap:#f1e9d6|green:Bottle green:#1f5a4c|blue:Lapis:#264a86|gold:Honey:#d3963a|dark:Aubergine:#33283a', ['sea:Sea blues:#eef0e8,#2d7580,#1f4775,#89b4b4,#20304a', 'clay:Clay and sand:#efe3cc,#8a4a32,#5b3a33,#d2a05c,#3c302c'], QUARTER, (c, w) => {
    // Where the chords of an eight-point star cross, from the outside in: 0.541 and 0.414 of its radius.
    const R = 100, r3 = R * 0.5412, r4 = R * 0.4142, s = 3.4;
    // Every second wedge is light, and the green ones show the strokes they were filled with.
    const streak = w === 1 ? '' : round(8, [-1, 1].map(s => brush([s * 3, -57, s * 6.4, -64, s * 4.6, -74, s * 1.4, -88], c['green+'], 4.8, 0.5, 0.15)).join(''));
    const bud = round(8, `<g transform="translate(0 -53)">${fill(petal('ogee', 32, 14), c.gold)}${fill(petal('ogee', 22, 7), c[w === 1 ? 'green' : 'blue'])}</g>`, 22.5);
    return ground([c.blue, c.green, c.dark][w]) + atC(fill(star(8, 41.42, 31), c.gold) + line(star(8, 41.42, 31), c.strap, s) + fill(star(8, 28, 19), c.dark) + line(star(8, 28, 19), c.strap, 2.2) + round(8, fill(petal('point', 15, 6.4), c.gold)))
      + atA(fill(star(4, R, R), c['strap+']) + fill(star(8, R, r3), [c.green, c.blue, c.green][w]) + streak + fill(star(8, r3, r4, 22.5), [c.gold, c.gold, c.blue][w]) + bud + line(chords(R, 3), c.strap, s) + line(star(4, R, R), c.strap, s)
      + fill(star(8, 34, 24, 22.5), c.dark) + line(star(8, 34, 24, 22.5), c.strap, 2.4) + round(8, fill(petal('ogee', 27, 9.5), c.gold), 22.5) + dot(0, 0, 6, c.dark) + dot(0, 0, 3.4, c.strap));
  }, 'chain-border');

add('mission-tulip', 'Mission tulip', 'arts-crafts', 'Fireplace, bungalow kitchen or mudroom; matte glazes and a square, quiet drawing.', 3,
  'ground:Pale moss:#c3c29c|dark:Umber:#3b3629|light:Parchment:#efe6c8|flower:Old rose:#b24f39|leaf:Bottle green:#3f6349', ['blue:Slate and wheat:#b7c5c8,#2b3841,#efe6cb,#c98436,#3f6179', 'wheat:Wheat and green:#d8c594,#453723,#f3ead0,#a5482a,#5a7044'], QUARTER, (c, w) => {
    const d = c.dark, side = (s: number, by = 0) => `M0 ${n(by)}C${p(s * (13 + by), by)} ${p(s * (20 + by * 1.3), -14)} ${p(s * (17 + by * 0.8), -35 - by * 1.3)}C${p(s * 9, -30 - by)} ${p(s * (4 - by), -22 - by)} ${p(-s * by * 0.6, -10)}Z`;
    const inner = lined((l, v) => petal('point', l, v), 33, 17, c.light, d, 2.2) + brush([0, -14, 1, -20, 0, -25, 0, -30], c.flower, 3.4, 0.2, 0.3);
    const head = w === 1 ? lined((l, v) => petal('ogee', l, v), 39, 35, c.flower, d, 2.4) + inner : [1, -1].map(s => fill(side(s, 1.7), d) + `<g transform="translate(${-s * 0.4} -0.4)">${fill(side(s), c.flower)}</g>` + brush([s * 11, -5, s * 16, -12, s * 17, -21, s * 15.4, -29], c.light, 2.6, 0.2, 0.2)).join('') + inner;
    // A band runs along the joints from flower to flower and through a square half way, so that four tulips stand in one frame.
    const ty = (L: number, a: string, b: string) => { const q = (r: number, k: string) => fill(`M${n(-r)} ${n(-r)}H${n(r)}V${n(r)}H${n(-r)}Z`, k); return q(L + 1.8, a) + q(L, b); };
    const strip = (r: number, k: string) => fill(`M-1 -1H${n(r)}V${n(100 - r)}H101V101H-1Z`, k), band = strip(8, d) + strip(6.2, w === 1 ? c.light : c.leaf) + (w === 1 ? strip(2.6, c.flower) : strip(1.7, c.light));
    const swing = [0, 100, 20, 74, 40, 66, 57, 43], long = curve(swing, 24);
    const blade = (at: number, a: number, L: number, bow: number) => put(...long[at], a, fill(petal('point', L + 3.4, L * 0.44 + 3.4), d) + `<g transform="translate(0 -1.2)">${brushed(L, L * 0.44, c.leaf, c['leaf+'], c.light, bow)}</g>`);
    const rose = round(4, lined((l, v) => petal('point', l, v), 25, 15, c.leaf, d, 1.7), 45) + round(4, lined((l, v) => petal('heart', l, v), 24, 24, c.flower, d, 1.8, 0) + pool('heart', 24, 24, c.flower, true) + brush([0, -8, 0, -12, 0, -16, 0, -19.5], c.light, 3.2, 0.5, 0.3)) + dot(0, 0, 6.6, d) + dot(0, 0, 4.4, c.light);
    return ground(c.ground) + fill(stroke(long, () => 3.6), d) + fill(stroke(long, () => 2), c.leaf)
      + blade(11, 2, 42, 0.04) + blade(13, 96, 36, -0.04) + put(57, 44, 42, `<g transform="scale(1.1)">${head}</g>`)
      + band + atA((w === 2 ? ty(33, d, c.leaf) : '') + ty(29, d, c.light) + rose)
      + atC(put(0, 0, 45, ty(17, d, c.leaf)) + round(4, lined((l, v) => petal('point', l, v), 18, 10, c.light, d, 1.4)) + ty(5, d, c.flower)) + sides(ty(13, d, c.light) + round(4, fill(petal('heart', 11.4, 11), c.flower)) + dot(0, 0, 2.6, d));
  });

add('lemon-grove', 'Lemon grove', 'botanical', 'Kitchen backsplash or outdoor counter wall; lemons ring a blossom on every four tiles.', 3,
  'ground:Warm white:#f5f0e1|lemon:Lemon:#e8bd3a|shade:Amber:#c98a27|leaf:Leaf green:#5f8a56|dark:Deep green:#2f5a45|blue:Cobalt:#2f5596', ['orange:Oranges:#f5efe0,#dd8a3a,#b45a26,#66895a,#34563f,#31547f', 'blue:All blue:#f2f2ec,#9bb5d8,#5c82bb,#6f93c6,#25477f,#25477f'], QUARTER, (c, w, mate) => {
    const skin = 'M0 24C-4 24 -6 21 -9 19C-20 12 -20 -10 -9 -17C-5.5 -19.5 -5 -25 0 -25.5C5 -25 5.5 -19.5 9 -17C20 -10 20 12 9 19C6 21 4 24 0 24Z';
    // `lit` is the side the light falls on; the strokes follow the round of the fruit.
    const fruit = (size: number, lit = 1) => `<g transform="scale(${n(size * lit)} ${n(size)})">` + `<g transform="scale(1.09 1.06)">${fill(skin, c.dark)}</g><g transform="translate(-0.5 -0.4)">${fill(skin, c.lemon)}</g>` + fill('M8 -17C20 -10 20 12 9 19C6 21 4 22.6 0 23C9 14 13 -3 8 -17Z', c['lemon+']) + fill('M9.6 -16.6C20 -10 20 12 9 19C6 21 4 22.6 0 23C12 13 15.6 -3 9.6 -16.6Z', c.shade) + brush([3, 18, 7.4, 9, 6.4, -6, 1, -15], c['lemon+'], 4, 0.2, 0.1) + brush([-3, 15, 1, 6, 0, -2, -3, -10], c['lemon+'], 2.4, 0.3, 0.1) + brush([-10, 11, -15, 2, -14, -7, -8, -14], c.ground, 2.6, 0.2, 0.1) + dot(0, -22.6, 1.5, c.dark) + '</g>';
    const big = (L: number, W: number, bow = 0.08) => brushed(L, W, c.leaf, c.dark, c.ground, bow), blossom = (k: number, L: number) => round(k, (s, even) => painted('round', L, L * 0.62, c.ground, c.blue, c.ground, c.blue, 1.4, s, even)) + dot(0, 0, L * 0.27, c.lemon) + round(8, dot(0, -L * 0.27, 1, c.shade));
    const at = w === 1 ? 180 : 0, end = [put(69, 36, 78, big(25, 12)) + put(64, 31, 8, big(24, 12)) + put(52, 48, 45 + at, fruit(1)),
      put(58, 34, -8, big(27, 12, -0.08)) + put(70, 45, 104, big(23, 11)) + put(66, 33, 42, big(25, 11)) + put(53, 47, 62 + at, fruit(0.9, -1)),
      put(60, 30, 20, big(25, 11)) + put(68, 50, 64, big(26, 12)) + put(47, 40, 14 + at, fruit(0.72)) + put(62, 55, 88 + at, fruit(0.76, -1))][mate];
    return ground(c.ground) + turned(brush([4, 96, 14, 72, 24, 66, 34, 66], c.dark, 3.4, 0.9, 0.8) + put(12, 74, 6, big(38, 17)) + put(27, 86, 74, big(46, 19, -0.08)) + put(34, 63, -34, big(33, 15)))
      + (mate ? brush(mate === 1 ? [32, 66, 37, 66, 37, 61, 35, 55] : [32, 66, 38, 66, 42, 62, 45, 55], c.dark, 3, 0.9, 0.8) : '') + end + atA(round(8, s => bent(31, 12 + jog(s, 1, 1), c.leaf, s % 2 ? 1 : -1), 22.5) + blossom(8, 21)) + atC(round(4, big(24, 12), 45) + (w === 2 ? blossom(4, 17) : blossom(8, 15)))
      + sides(round(2, put(0, -4, 0, fill(petal('point', 20, 9), c.leaf) + brush([0, -3, 0, -7, 0, -11, 0, -16], c.dark, 2.6))) + round(2, dot(0, -9, 3, c.blue), 90) + dot(0, 0, 2.6, c.blue));
  }, 'garland-border', [[0, 1, 2, 0], [2, 0, 0, 1], [1, 2, 0, 2], [0, 0, 1, 0]]);

add('half-moon', 'Half moon', 'modern', 'Powder room floor, bar front or shower wall; moons in two colors wax and wane from tile to tile, laid with one wide brush, and roll about as the tiles are turned.', 4,
  'ground:Shell:#ece4d6|one:Clay pink:#c98d74|two:Deep teal:#2f5a5e', ['mono:Ink and stone:#e9e5dc,#a8a59c,#33373b', 'green:Greens:#e8e6d6,#a9ad72,#2f4d3f'], [[0, 1, 3, 2], [2, 0, 1, 3], [1, 3, 2, 0], [3, 2, 0, 1]], (c, w, mate) => {
    // Every moon stands whole on its tile; only the small ones on the corners cross a joint, so any turn will do. The strokes get thinner from the rim inward, as the brush runs dry.
    const [dark, warm] = w === 1 ? ['one', 'two'] : ['two', 'one'], R = 45, k = (key: string) => c[key], wet2 = (key: string) => c[key + '+'];
    const halfDisc = (r: number, key: string) => fill(`M${n(-r)} 0.6C${p(-r * 0.4, 1.8)} ${p(r * 0.5, -0.8)} ${n(r)} 0.8A${n(r)} ${n(r)} 0 0 0 ${n(-r)} 0.6Z`, k(key));
    const lap = (r: number, a: number, b: number, key: string, wide: number, start = 0.15, end = 0.1) => sweep(arc(0, 0, r, a, b, 24), key, wide, start, end);
    /** The solid half with the marks of the brush in it, and the half in open strokes, the outermost the heaviest. */
    const solid = (key: string) => halfDisc(R, key) + lap(39.6, 194, 312, wet2(key), 8) + lap(29, 226, 338, wet2(key), 5) + (w === 2 ? lap(26, 190, 350, c.ground, 5.4) : '');
    const open = (key: string) => [[40.6, 9.6, 6, 176], [28.8, 6.8, 9, 170], [19, 4.6, 14, 162]].map(([r, wide, a, b], i) => lap(r, a + jog(i, mate, 3), b + jog(i, mate + 5, 3), k(key), wide, 0.42, 0.24)).join('') + `<g transform="rotate(180) translate(0 -2.6)">${halfDisc(9.6, key)}</g>` + lap(42.4, 40, 120, wet2(key), 3.4);
    const crescent = (key: string) => dot(0, 0, R, k(key)) + dot(12, -12, 34, c.ground) + lap(39.6, 62, 208, wet2(key), 6);
    const moon = [
      solid(dark) + open(warm),
      solid(warm) + open(dark),
      crescent(dark) + dot(12.5, -12.5, 19.6, k(warm)) + `<g transform="translate(12.5 -12.5)">${lap(13.6, 20, 190, wet2(warm), 6)}${lap(6, 200, 330, wet2(warm), 4)}</g>`,
      dot(0, 0, R, k(dark)) + lap(39.2, 10, 178, wet2(dark), 10) + lap(27, 44, 120, wet2(dark), 6) + lap(35, 206, 318, c.ground, w === 3 ? 11 : 8.4),
    ][mate];
    return ground(c.ground) + put(50, 50, 0, moon) + corners(w === 3 ? dot(0, 0, 13, c.one) + dot(0, 0, 6, c.ground) : dot(0, 0, 11.4, c.one));
  }, undefined, [[0, 2, 1, 0], [1, 0, 3, 1], [3, 1, 0, 2], [0, 1, 2, 0]]);

// --- Whole on each tile ---
add('canal-posy', 'Canal posy', 'blue-white', 'Fireplace or kitchen wall; three posies change places, on every tile or scattered among plain white.', 3,
  'ground:Milk white:#eef1ed|deep:Deep blue:#1e3b79|mid:Mid blue:#4c73b0|wash:Blue wash:#abc0db', ['manganese:Manganese purple:#f2eee9,#4a2f4c,#7e5b7f,#c5afc3', 'sepia:Sepia:#f3ecdc,#4d3524,#8a6544,#cfb591'], SAME, (c, w, mate) => {
    // Three posies, none the same on its left and right: a wide bloom with a bud, a tulip among small flowers, and a carnation from the side.
    const bloom = (k: number, L: number, W: number) => round(k, s => painted('round', L, W, c.wash, c.mid, c.ground, c.deep, 1.3, s)) + dot(0, 0, L * 0.27, c.deep) + round(5, dot(0, -L * 0.14, L * 0.055, c.ground)), lf = (x: number, y: number, a: number, L: number, bow: number, t = c.mid, d = c.deep) => put(x, y, a, brushed(L, L * 0.4, t, d, c.ground, bow));
    const bud = (x: number, y: number, a: number, L: number) => put(x, y, a, tulip(L, L * 0.82, c.wash, c.mid, c.ground, c.deep) + bent(L * 0.5, L * 0.34, c.deep, 1) + bent(L * 0.5, L * 0.34, c.mid, -1)), stem = (...a: number[]) => brush(a, c.deep, 3, 0.9, 0.5);
    const berries = (x: number, y: number, a: number) => put(x, y, a, stem(0, 4, 1, -7, -1, -13, 1, -21) + [[-4.6, -11], [4.8, -14], [-3.8, -18], [1, -23]].map(([u, v]) => brush([0, v + 6, u * 0.3, v + 4, u * 0.7, v + 2, u, v], c.deep, 2, 0.9, 0.8) + dot(u, v, 2.7, c.mid) + dot(u - 0.7, v - 0.8, 0.9, c.ground)).join(''));
    const foot = brush([40, 87, 46, 82, 54, 83, 61, 86], c.deep, 3, 0.2, 0.2), frills = [[-62, 19], [62, 18], [-34, 23], [35, 24], [0, 25]].map(([a, L], i) => put(0, 0, a, lined((l, v) => frill(l, v, 4), L, L * 0.72, i === 4 ? c.wash : i % 2 ? c.wash : c.ground, c.deep, 1.3) + brush([0, -L * 0.3, 1, -L * 0.45, 0, -L * 0.6, 0, -L * 0.8], c.mid, 3))).join('');
    const spray = [foot + stem(52, 84, 56, 70, 54, 58, 45, 42) + stem(54, 68, 60, 62, 68, 60, 72, 50) + stem(54, 74, 44, 70, 34, 70, 27, 62) + lf(54, 76, 68, 25, 0.16) + lf(53, 79, -62, 24, -0.14, c.wash, c.mid) + lf(62, 62, 96, 17, 0.1, c.wash, c.mid) + bud(71, 53, 22, 17) + bud(29, 64, -46, 13) + put(44, 38, 0, bloom(8, 22, 15)),
      foot + stem(48, 84, 46, 72, 50, 64, 55, 50) + stem(48, 74, 40, 68, 32, 62, 30, 46) + stem(49, 72, 58, 72, 66, 70, 70, 62) + lf(47, 78, -70, 25, -0.14) + lf(49, 77, 78, 26, 0.16, c.wash, c.mid) + lf(50, 63, -34, 16, 0.1) + berries(69, 64, 24) + put(30, 43, 0, bloom(6, 12, 10.6)) + bud(54, 54, 9, 33),
      foot + stem(53, 84, 50, 72, 46, 64, 48, 52) + stem(50, 72, 58, 66, 68, 66, 73, 57) + stem(50, 76, 42, 74, 34, 72, 30, 66) + lf(51, 79, 60, 26, 0.18) + lf(50, 75, -48, 27, -0.16, c.wash, c.mid) + berries(31, 68, -34) + put(74, 54, 0, bloom(5, 11.6, 11)) + put(48, 54, -6, bent(13, 9, c.deep, 1) + bent(13, 9, c.mid, -1) + put(0, -7, 0, frills))][(w + mate) % 3];
    return ground(c.ground) + put(50, 50, 0, wet(44.6, c.deep, 1.9, 1)) + spray + middles(fill('M0 -4L4 0L0 4L-4 0Z', c.deep))
      + corners(round(4, painted('ogee', 26, 11, c.mid, c.deep, c.ground, c.deep, 0.8), 45) + round(4, brush([0, -6, 0, -10, 0, -15, 0, -23], c.mid, 3, 0.6, 0.2)) + dot(0, 0, 6.4, c.deep) + dot(0, 0, 2.4, c.ground));
  }, 'canal-border', [[0, 1, 2, 0], [2, 0, 1, 1], [1, 2, 0, 2], [0, 2, 1, 0]]);

add('patio-rosette', 'Patio rosette', 'majolica', 'Stair risers, sink splash or a table top; whole on each tile, so any number of tiles works out.', 4,
  'ground:Tin white:#f4ecda|blue:Cobalt:#23448a|pale:Pale blue:#89a7cb|gold:Honey yellow:#e0a637|red:Terracotta:#b5502d|green:Leaf green:#5a8152', ['blue:Blue and white:#f2efe5,#203f80,#a9bfda,#88a6cf,#3c63a4,#5d83b9', 'garden:Green and gold:#f3ecd8,#2f5a45,#a5bd98,#dcab43,#b9743a,#6c8f5c'], SAME, (c, w) => {
    const k = [8, 8, 6, 8][w], kind = (['round', 'ogee', 'heart', 'heart'] as Kind[])[w], W = [22, 22, 31, 24][w], light = w === 3;
    const curl = (s: number) => brush([s * 3, -20, s * 6, -39, s * 21, -42, s * 21, -32], c.green, 3.4, 0.7, 0.5) + dot(s * 19.6, -31.4, 2, c.green) + put(s * 10, -36, s * 58, bent(14, 7.5, c.green, s)) + put(s * 7, -31, s * -8, bent(13, 6.4, c.green, -s));
    return ground(light ? c.pale : c.ground) + put(50, 50, 0, round(4, curl(1) + curl(-1)))
      + corners(round(8, (s, even) => painted('ogee', 32, 16, c.gold, c.red, c.ground, c.blue, 1.4, s + 4, even)) + dot(0, 0, 11, c.blue) + round(8, dot(0, -7.4, 1.7, c.ground)) + dot(0, 0, 3.8, c.gold))
      + middles(round(2, painted('point', 18, 11, c.blue, c.pale, c.ground, c.blue, 0.8, 0, true)) + round(2, dot(0, -7, 2.4, c.red), 90))
      + put(50, 50, 0, round(k, s => brush([0, -10, 0, -20, 0, -29, 0, -38 - jog(s, 6, 1.6)], c.blue, 4.4, 0.8, 0.3), 180 / k) + round(k, (s, even) => painted(kind, 34, W, light ? c.ground : c.pale, light ? c.red : c.blue, c.ground, c.blue, 1.9, s, even)) + round(k, (s, even) => painted('point', 19, 8, c.gold, c.red, c.ground, c.blue, 0.9, s + 7, even), 180 / k) + dot(0, 0, 8.4, c.blue) + dot(0, 0, 6.4, c.red) + round(6, dot(0, -4, 1, c.gold)) + dot(0, 0, 1.6, c.ground));
  }, 'garland-border');

add('chapel-cross', 'Chapel cross', 'encaustic', 'Entry, laundry or bathroom floor; whole on each tile, easy to start from a doorway.', 3,
  'ground:Limestone:#ece4d4|dark:Aubergine:#46324a|mid:Shell pink:#d9a08c|warm:Saffron:#c98f35', ['blue:Blue and sand:#eae2cf,#2f4d6b,#93a9b5,#c08c45', 'plum:Plum and grey:#ebe5dc,#4d3a45,#aea6a4,#9b5a55', 'red:Sage and tile red:#e5dcc8,#3d4245,#96a38d,#a14f38'], SAME, (c, w) => {
    // A full, cupped petal with a wavy shoulder; the brush strokes in it are left to be seen. Between them stand lilies that meet their like over the joints.
    const cup = (L: number, W: number) => { const v = W / 2; return `M0 0C${p(v * 0.5, -L * 0.1)} ${p(v * 1.05, -L * 0.28)} ${p(v, -L * 0.5)}C${p(v * 0.96, -L * 0.62)} ${p(v * 0.66, -L * 0.64)} ${p(v * 0.7, -L * 0.74)}C${p(v * 0.72, -L * 0.86)} ${p(v * 0.24, -L * 0.88)} ${p(0, -L)}C${p(-v * 0.24, -L * 0.88)} ${p(-v * 0.72, -L * 0.86)} ${p(-v * 0.7, -L * 0.74)}C${p(-v * 0.66, -L * 0.64)} ${p(-v * 0.96, -L * 0.62)} ${p(-v, -L * 0.5)}C${p(-v * 1.05, -L * 0.28)} ${p(-v * 0.5, -L * 0.1)} 0 0Z`; };
    const one = lined(cup, 53, 37, w === 1 ? c.ground : c.mid, c.dark, 1.8, 0) + (w === 1 ? '' : [1, -1].map(s => brush([s * 5, -13, s * 15, -20, s * 15.6, -28, s * 10, -35], c['mid+'], s > 0 ? 6.4 : 4.4, 0.4, 0.2)).join('')) + fill(cup(36, 17), c.dark) + fill(cup(31, 12.4), c.warm) + brush([0.4, -9, -0.6, -14, 0.6, -20, 0, -27], c.ground, 3, 0.7, 0.15);
    const lily = brush([0, -8, 0, -20, 0, -30, 0, -50.4], c.dark, 7, 0.55, 0.6) + [1, -1].map(s => brush([0, -22, s * 4, -31, s * 11, -33, s * 14, -43], c.dark, 7.4, 0.5, 0.25)).join('') + brush([0, -27, 0, -33, 0, -38, 0, -44], c.warm, 3.4, 0.5, 0.3);
    return ground(w === 1 ? c.mid : c.ground) + put(50, 50, 0, round(4, lily) + round(4, one, 45) + dot(0, 0, 9.4, c.dark) + (w === 2 ? fill(star(8, 8, 4), c.warm) : round(4, fill(petal('round', 8, 6.6), c.ground)) + dot(0, 0, 2.2, c.warm)))
      + corners(round(4, lined((l, v) => petal('round', l, v), 15, 11, c.warm, c.dark, 1.6, 0) + brush([0, -5, 0, -7, 0, -10, 0, -13], c['dark+'], 3, 0.4, 0.3)) + dot(0, 0, 4.4, c.dark) + dot(0, 0, 1.9, c.ground));
  }, 'chain-border');

add('star-and-cross', 'Star and cross', 'moorish', 'Shower wall, bar or patio table; the old star and cross, drawn on a square tile that any setter can lay.', 3,
  'strap:Ivory strap:#f0e8d4|star:Lapis:#25508c|cross:Sea green:#2f7a6e|gold:Honey:#d79a3c|dark:Night blue:#1c2c4d', ['clay:Clay:#efe4cf,#a4512f,#6b7f6a,#dfb060,#4d2c22', 'white:White and sand:#c9b48f,#f1ece0,#e6dcc8,#b8894a,#8a7350'], SAME, (c, w) => {
    const r = 50 * Math.cos(Math.PI / 4) / Math.cos(Math.PI / 8), big = star(8, 50, r);
    return ground(c.cross) + corners(round(4, fill(petal('ogee', 41, 17), c.dark) + fill(petal('ogee', 32, 9), c.strap) + brush([0, -5, 0, -10, 0, -15, 0, -22], c.gold, 3)) + round(4, fill(petal('point', 17, 8), c.gold), 45) + dot(0, 0, 5, c.dark) + dot(0, 0, 2.2, c.gold))
      + put(50, 50, 0, fill(big, c.star) + line(big, c.strap, 3.6) + (w === 0 ? fill(star(8, 38, 27), c.dark) + round(8, painted('ogee', 35, 14, c.strap, c.gold, c.strap, c.dark, 1)) : w === 1 ? line(chords(41, 3), c.strap, 2.6) + fill(star(8, 16, 11.5, 22.5), c.gold) : round(8, fill(petal('ogee', 40, 14), c.gold)) + round(8, fill(petal('point', 27, 10), c.strap), 22.5)) + dot(0, 0, 10, c.dark) + fill(star(8, 8, 4.6), c.gold) + dot(0, 0, 2.2, c.strap));
  }, 'chain-border');

add('alcove-lantern', 'Alcove lantern', 'moorish', 'Backsplash or shower wall; interlocking lanterns run past the joints and hide them.', 3,
  'light:Ivory:#f0e7d3|deep:Peacock:#1f5a6b|gold:Honey:#cf9438|green:Jade:#6c9c86|dark:Night:#22323f', ['red:Oxblood and bone:#efe5d2,#7a3328,#c79350,#a98f73,#3b2420', 'blue:Blues:#eef0ea,#2b518f,#8fb0d3,#6b93c4,#1d2f55'], SAME, (c, w) => {
    const s = 'M50 0C56 16 66 14 75 25C84 36 84 44 100 50C84 56 86 66 75 75C64 84 56 84 50 100C44 84 34 86 25 75C16 64 16 56 0 50C16 44 14 34 25 25C36 16 44 16 50 0Z';
    // Between the petals a slender bud, and from its foot two tendrils that thin out as they curl.
    const bud = (e: string) => fill(petal('ogee', 28, 7.6), e) + [1, -1].map(k => brush([0, -9, k * 3, -16, k * 11, -17, k * 9.6, -24], e, 3.6, 0.7, 0.2)).join('');
    const palm = (a: string, b: string, e: string) => round(4, bud(e), 45) + round(4, fill(petal('ogee', 36, 15), a) + pool('ogee', 36, 15, a, true) + fill(petal('point', w === 2 ? 28 : 25, w === 2 ? 8 : 6), b) + (w === 2 ? brush([0, -5, 0, -10, 0, -15, 0, -22], a, 3) : '')) + dot(0, 0, 6.4, e) + dot(0, 0, 2.8, b);
    return ground(c.light) + fill(s, c.deep) + put(50, 50, 0, round(4, brush([4.4, -39, 10, -31, 17, -30, 23, -22], c['deep+'], 4, 0.3, 0.15) + brush([39, -3.6, 31, -9, 30, -14, 27, -18], c['deep+'], 3, 0.3, 0.15))) + corners(w === 1 ? palm(c.gold, c.light, c.deep) : palm(c.deep, c.light, c.gold)) + put(50, 50, 0, palm(w === 1 ? c.light : c.gold, c.deep, w === 1 ? c.gold : c.green)) + beside([line(s, c.dark, 4.4), line(s, w === 1 ? c.gold : c.green, 1.8)]);
  });

add('olive-trail', 'Olive trail', 'botanical', 'Kitchen or bath wall; an olive branch climbs slantwise from tile to tile; good for a whole wall.', 3,
  'ground:Plaster:#eeeadd|leaf:Olive leaf:#7f8e63|dark:Deep olive:#4c5c42|fruit:Ripe olive:#574559|stem:Bark:#75654c', ['blue:Blue on white:#eff1ec,#7f9fc8,#2f5596,#1f3b75,#4a70ae', 'night:Night garden:#2b3a3b,#8fa58a,#5d7a68,#d9b36a,#b8a27c'], SAME, (c, w, mate) => {
    // One branch climbs slantwise over the tile and comes back a tile higher. What crosses a joint is the same on every tile; twigs, leaves and olives inside it are not.
    const lv = ([x, y, a, L]: number[]) => put(x, y, a, brushed(L, L * 0.28, c.leaf, c.dark, c.ground, (L % 3 - 1) * 0.07)), twig = (...a: number[]) => brush(a, c.stem, 2.6, 1, 0.4);
    const stem = sweep([[34, 117.7], ...curve([40, 112, 58, 95, 56, 74, 80, 60], 10), ...curve([80, 60, 104, 46, 122, 29, 140, 12], 10).slice(1), [146, 6.3]], c.stem, 3.8, 1, 1);
    const one = (x: number, y: number, a: number, s = 1) => put(x, y, a, `<g transform="scale(${n(s)})">` + fill('M0 0C8.6 -0.4 8.8 -16.4 0.4 -17C-8.4 -16.6 -8.4 -0.6 0 0Z', c.dark) + fill('M0 -0.8C7.6 -1 7.6 -15.6 0 -16C-8 -15.6 -7.6 -0.8 0 -0.8Z', c.fruit) + brush([1.4, -2.4, 5.4, -4, 5.6, -10.6, 2.6, -14], c['fruit+'], 3.2, 0.3, 0.2) + brush([-3, -4, -5, -7.6, -4.2, -11, -1.4, -13], c.ground, 1.9, 0.3, 0.2) + '</g>');
    const bunch = (x: number, y: number, a: number, most: number, k = w === 1 ? 1 : most) => put(x, y, a, brush([0, 0, 1, -4, 0, -8, 0, -14], c.stem, 2.2, 1, 0.8) + one(-4, -7, -48, 0.94) + (k > 1 ? one(4.4, -8, 42) : '') + (k > 2 ? one(0, -12, -4, 1.06) : ''));
    const cross = [[55, 90, -30, 32], [55, 88, 80, 35], [66, 71, 98, 32], [91, 53, 108, 36]];
    const inside = [
      [twig(63, 76, 50, 72, 38, 73, 26, 80), ...[[50, 73, -34, 25], [40, 73.6, -132, 24], [38, 73.6, -50, 24], [27, 79, -112, 22], [77, 62, -14, 37], [94, 51, -34, 34], [12, 38, 86, 31], [16, 35, -10, 28], [27, 24, 104, 31]].map(lv), bunch(79, 60.6, 172, 3), bunch(22, 30, 158, 2), ...(w === 2 ? [bunch(41, 72.6, 232, 3)] : [])],
      [twig(30, 21, 46, 20, 60, 24, 70, 18), ...[[42, 20.6, 128, 23], [54, 21.4, 34, 17], [57, 21.6, 112, 26], [69, 18.6, 62, 24], [60, 80, -44, 37], [59, 84, -98, 34], [78, 61.4, -8, 32], [14, 37, 112, 29], [15, 36, -8, 29]].map(lv), bunch(75, 63, 176, 1), bunch(65, 72.4, -52, 3), ...(w ? [bunch(24, 27, 176, 2)] : [])],
      [twig(80, 60, 78, 48, 82, 36, 78, 24), ...[[79, 49, -48, 24], [80, 42, 38, 20], [80.4, 36, -46, 23], [78, 25, -12, 21], [58, 84, -66, 38], [61, 78, -30, 32], [11, 39, 78, 32], [20, 31, -4, 26], [29, 22, 92, 32]].map(lv), bunch(76, 62, 184, 2), bunch(18, 33, 152, 3), ...(w === 2 ? [bunch(60, 82, -70, 3)] : [])]][mate];
    return ground(c.ground) + beside([stem, ...cross.map(lv)]) + inside.join('');
  }, undefined, [[0, 1, 2, 1], [1, 2, 0, 0], [2, 0, 1, 2], [0, 2, 1, 0]]);

add('fern-lattice', 'Fern lattice', 'botanical', 'Garden room, bath wall or powder room; a diagonal trellis that makes a small room look taller.', 3,
  'ground:Cream:#f0ebda|leaf:Fern:#6d9068|dark:Forest:#35563f|flower:Coral:#c9694f|heart:Straw:#e2b553', ['blue:Blue and white:#eff1ec,#6e92c4,#27488a,#9db6d8,#27488a', 'dusk:Dusk:#e9e0d4,#9a8f7a,#5a5348,#a4596a,#d9b06a'], LOOPS, (c, w) => {
    // Fronds from every corner to the middle. Their leaflets are rounded and grow and shrink slowly, so the frond keeps a calm edge.
    const frond = brush([0, -7, 1, -25, -1, -42, 0, -66], c.dark, 3, 0.9, 0.4) + Array.from({ length: 6 }, (_, i) => { const y = -15 - i * 7.6, L = 19.5 * Math.sin(Math.PI * (0.3 + i * 0.09)); return [1, -1].map(s => put(0, y - (s < 0 ? 3.8 : 0), s * 56, fill(petal('round', L, 7.2), c.leaf) + brush([0, 0, 0, -L * 0.3, 0, -L * 0.5, 0, -L * 0.8], c.dark, 2.4, 0.9, 0.2))).join(''); }).join('');
    const bloom = (L: number, k: number, by: number) => round(k, (s, even) => painted(w === 1 ? 'heart' : 'round', L, L * (k === 5 ? 0.96 : 0.68), c.flower, c.heart, c.ground, c.dark, 1.4, s + by, even)) + dot(0, 0, L * 0.26, c.dark) + round(6, s => dot(0, -L * 0.17 + jog(s, by, 0.5), 1.2, c.heart));
    return ground(c.ground) + corners(round(4, frond, 45)) + put(50, 50, 0, round(7, s => put(0, 0, jog(s, 3, 9), bent(30, 11, s % 2 ? c.leaf : c.dark, s % 2 ? 1 : -1)), 12) + bloom(23, w === 2 ? 5 : 7, 0))
      + corners(round(4, (s, even) => painted('ogee', 15, 9, c.heart, c.flower, c.ground, c.dark, 1, s, even)) + dot(0, 0, 3.4, c.dark)) + middles(round(4, fill(petal('round', 9, 6), c.flower) + brush([0, 0, 0, -2, 0, -4, 0, -7], c.heart, 2.2)) + dot(0, 0, 1.8, c.dark));
  });

add('ginkgo-fall', 'Ginkgo fall', 'arts-crafts', 'Bath wall, fireplace or tub surround; gold leaves come down in drifts with open wall between them.', 3,
  'ground:Parchment:#ebe3cd|leaf:Old gold:#d0a040|tone:Bronze:#a37430|line:Bark:#4d4a34|light:Pale gold:#efd694', ['night:Gold on dark teal:#2d4a4a,#c9a04c,#a07632,#1c3031,#e6cd8c', 'sage:Sage and cream:#e8e2ca,#8fa07a,#6f8462,#4a5a45,#b9c4a0', 'rust:Rust and sand:#e6d6b8,#b8683a,#8f4a2a,#4e2f22,#dd9f68'], [[0, 2], [2, 0]], (c, w, mate) => {
    // Every second tile is turned upside down, so each edge meets only its own like. One of the four has a pair of leaves over it, the one as the other after half a turn round the middle of the edge; nothing crosses the others.
    const fan = (s: number, back: boolean, seed: number) => { const q = (x: number, y: number) => p(x * s, y * s), d = `M0 0C${q(3, -10)} ${q(12, -13)} ${q(26, -15)}C${q(30, -18)} ${q(27, -22)} ${q(25, -24)}C${q(25, -29)} ${q(20, -31)} ${q(17, -32)}C${q(14, -37)} ${q(8, -38)} ${q(4, -36)}C${q(3, -32)} ${q(1.4, -27)} ${q(0, -20)}C${q(-1.4, -27)} ${q(-2, -31)} ${q(-4, -34)}C${q(-8, -36)} ${q(-13, -35)} ${q(-16, -31)}C${q(-20, -31)} ${q(-24, -28)} ${q(-24, -23)}C${q(-28, -21)} ${q(-29, -17)} ${q(-26, -14)}C${q(-12, -13)} ${q(-3, -10)} 0 0Z`;
      const vein = (a: number, to: number, k: string, wide: number) => { const r = a * Math.PI / 180, x = Math.sin(r), y = -Math.cos(r); return brush([x * 5 * s, -7 * s, x * 12 * s, y * 12 * s - 3 * s, x * to * 0.75 * s, y * to * 0.75 * s, x * to * s, y * to * s], k, wide * s, 0.2, 0.35); };
      const stem = brush([0, -3 * s, 0, 9 * s, 3 * s, 17 * s, 12 * s, 24 * s], c.tone, 3.8 * s, 0.6, 1);
      return stem + (back ? fill(d, c.tone) + [-52, -26, 26, 52].map((a, i) => vein(a, 27 + jog(i, seed, 2), c.ground, 1.5)).join('') : `<g transform="scale(1.06) translate(0 ${n(0.8 * s)})">${fill(d, c.line)}</g>` + fill(d, c.leaf) + [-62, -46, -30, -15, 14, 29, 45, 61].map((a, i) => vein(a, 29 + jog(i, seed, 2.6) + (Math.abs(a) < 40 ? 4 : 0), i % 2 ? c.light : c.tone, i % 2 ? 1.9 : 3)).join('') + brush([-20 * s, -20 * s, -17 * s, -28 * s, -9 * s, -31 * s, -5 * s, -30 * s], c['leaf+'], 5 * s, 0.3, 0.2) + brush([5 * s, -31 * s, 13 * s, -32 * s, 20 * s, -27 * s, 23 * s, -20 * s], c['leaf+'], 4 * s, 0.3, 0.2)); };
    const one = ([x, y, a, s, back]: number[], i: number) => put(x, y, a, `<g transform="translate(0 ${n(16 * s)})">${fan(s, !!back, i + 1)}</g>`);
    const pair = (x: number, y: number, leaf: number[], i: number) => one(leaf, i) + `<g transform="rotate(180 ${x} ${y})">${one(leaf, i)}</g>`;
    const right = [[97, 24, 40, 0.56, 0], [96, 24, 66, 0.6, 0], [98.5, 24, -108, 0.56, 0]][w], near = pair(100, 50, right, 0);
    // A drift comes down slantwise: the thick of it, its edge, a leaf that has come loose, and open wall.
    const inside = [
      [[41, 63, -28, 0.98, 0], [33, 25, 104, 0.64, 0], [64, 27, -72, 0.6, 1], [23, 74, 58, 0.48, 1], [70, 73, 24, 0.5, 1]],
      [[36, 38, 146, 0.94, 0], [62, 70, 36, 0.68, 0], [20, 78, 70, 0.46, 1]],
      [[44, 58, 74, 0.6, 0], [62, 26, -30, 0.38, 1]],
      []][mate];
    return ground(c.ground) + inside.filter(l => l[4]).map(one).join('') + near + inside.filter(l => !l[4]).map(one).join('');
  }, undefined, [[0, 1, 2, 3, 3, 2, 3, 1], [1, 0, 1, 3, 2, 3, 3, 3], [3, 1, 0, 0, 1, 2, 3, 3], [3, 3, 2, 1, 0, 1, 3, 2], [2, 3, 3, 3, 1, 0, 1, 3], [1, 2, 3, 3, 2, 1, 0, 0]]);

add('leaf-lens', 'Leaf lens', 'modern', 'Backsplash or shower wall; circles of leaves with brushed veins, easy to line up.', 4,
  'ground:Soft white:#f0ede4|leaf:Eucalyptus:#7c9a8b|dark:Pine:#31564e|dot:Brass:#c79a4b', ['blue:Blues:#eef0ee,#7f9fbe,#2c4a6e,#c97f5a', 'clay:Clay:#f1e8db,#d09a7c,#8f4a35,#3f5551'], SAME, (c, w) => {
    const g = w === 3 ? c.dark : c.ground, L = 70.71, [one, two] = w === 3 ? [c.ground, c.leaf] : [c.leaf, c.dark];
    // Veins of the ground's own color, combed out of the leaf; they reach less far toward both ends.
    const vein = (y: number, s: number, i: number) => { const out = 10.4 * Math.sin(Math.PI * (y + 5) / 76) ** 0.9 + jog(i, s + 3, 0.7); return brush([0, -y, s * out * 0.4, -y - 1.6, s * out * 0.75, -y - 4.4, s * out, -y - 9], g, 2.1, 0.6, 0.15); };
    const leafy = fill(petal('point', L, 24), one) + fill(half(L, 24), two) + brush([0, -5, 0, -26, 0, -46, 0, -66], g, 2.6, 0.8, 0.3) + (w === 1 ? '' : Array.from({ length: 7 }, (_, i) => vein(11 + i * 6.6, 1, i) + vein(13 + i * 6.6, -1, i)).join(''));
    const seed = round(4, () => painted('round', 10.4, 7, c.dot, w === 3 ? c.ground : c.dark, g, g, 0.8, 0, true), 0) + dot(0, 0, 2, w === 3 ? c.dark : c.dark);
    return ground(g) + corners(round(4, leafy, 45)) + (w === 2 ? middles(round(2, fill(petal('point', 20, 9), c.leaf) + brush([0, -4, 0, -8, 0, -12, 0, -16], g, 1.4))) + corners(dot(0, 0, 6, c.dot)) + put(50, 50, 0, dot(0, 0, 6, c.dot)) : middles(seed));
  });

add('garden-walk', 'Garden walk', 'botanical', 'Kitchen or sunroom wall; roses, daisies and tulips on a vine that winds slantwise over the wall; four drawings change places.', 3,
  'ground:Cream:#f2ecdb|stem:Vine:#5d7a52|leaf:Leaf green:#7b9a68|dark:Deep green:#3d5f46|flower:Dusty rose:#c7776a|heart:Straw:#e4b85a', ['blue:Blue and white:#eff1ec,#355c9e,#8fabd0,#27488a,#5f86be,#dfe6ea', 'gold:Night and gold:#28383c,#8a9a74,#9fb08a,#5f7a66,#d9a24a,#f0e2bd'], SAME, (c, w, mate) => {
    // The vine crosses every edge at the same place and with the same slant, and the leaves and the small flower that lie over the joints are the same on every tile. Inside, each of the four drawings goes its own way and carries another flower.
    const rose: Paint.Glaze = { body: c.flower, pool: c['flower+'], thin: c.heart }, deepRose: Paint.Glaze = { body: c['flower+'], pool: c['flower+'], thin: c.flower }, straw: Paint.Glaze = { body: c.heart, pool: c.flower, thin: c.ground }, pale: Paint.Glaze = { body: c.leaf, pool: c['leaf+'] }, deep: Paint.Glaze = { body: c.dark, pool: c.dark, thin: c['leaf+'] };
    const W1 = [[0, 36, 30, 47, 60, 50, 64, 100], [64, 0, 68, 24, 78, 27, 100, 36]], paths = [W1, [[0, 36, 26, 46, 57, 54, 64, 0], [64, 100, 57, 60, 66, 23, 100, 36]], [[0, 36, 34, 49, 62, 21, 100, 36], [64, 100, 60, 80, 45, 62, 47.6, 43]], W1][mate];
    // Thin at the joints, thick and thin again on its way; it is drawn a little past both ends, straight on.
    const along = (a: number[]) => { const at = curve(a, 22), on = (q: Spot, r: Spot): Spot => { const l = Math.hypot(q[0] - r[0], q[1] - r[1]); return [q[0] + (q[0] - r[0]) / l * 9, q[1] + (q[1] - r[1]) / l * 9]; }; return fill(stroke([on(at[0], at[1]), ...at, on(at[22], at[21])], t => 1.5 + 0.9 * Math.max(0, Math.sin(Math.PI * (t * 1.3 - 0.15))) * (0.75 + 0.5 * Math.cos(t * 9 + mate))), c.stem); };
    const shoots = [[[31, 46, 40, 56, 36, 64, 30, 70], [58, 68, 64, 60, 74, 66, 80, 74], [70, 16, 56, 6, 40, 8, 30, 16]], [[60, 64, 52, 58, 40, 62, 32, 68], [70, 36, 80, 50, 86, 60, 82, 74], [42, 42, 30, 32, 24, 24, 26, 14]], [[52, 60, 40, 62, 30, 70, 25, 80], [57, 78, 66, 68, 76, 66, 82, 70], [34, 41, 24, 32, 24, 22, 28, 14]], [[31, 46, 40, 56, 32, 64, 22, 66], [58, 68, 66, 60, 78, 62, 83, 70], [70, 16, 56, 6, 42, 8, 32, 18]]][mate].map((a): number[] => [...rooted(paths, a[0], a[1]), ...a.slice(2)]);
    const lf = (x: number, y: number, a: number, L: number, s: number, bow = 0.16) => put(x, y, a, Paint.leafAt(L, L * (0.44 + jog(s, 3, 0.06)), s % 3 ? pale : deep, s % 3 ? deep : pale, s, bow)), leaf = (x: number, y: number, a: number, L: number, s: number, bow = 0.16) => lf(...rooted([...paths, ...shoots], x, y), a, L, s, bow);
    const star5 = (x: number, y: number, r: number, s: number, g = rose) => put(x, y, s * 17, Paint.starFlower(r, 5, g, c.dark, s) + Paint.dab(0, 0, r * 0.09, c.heart, s));
    const daisy = (x: number, y: number, R: number, s: number) => put(x, y, s * 9, [...Array(11).keys()].sort((a, b) => a % 2 - b % 2).map(i => put(0, 0, i * 360 / 11 + jog(s, i, 5), Paint.painted(R * (1 + jog(s, i + 20, 0.09)), R * 0.5, straw, c['flower+'], s + i * 3, { hairs: 1, w: 0.9, notch: 0.02 }))).join('') + Paint.dab(0, 0, R * 0.3, c.dark, s) + [0, 1, 2, 3, 4, 5, 6].map(i => put(0, 0, i * 51, Paint.dab(0, -R * (0.17 + jog(s, i, 0.03)), R * 0.05, c.heart, i))).join('') + Paint.dab(0, 0, R * 0.07, c.heart, 3));
    const cup = (x: number, y: number, a: number, L: number, s: number, g = rose) => put(x, y, a, put(0, L * 0.12, 0, Paint.leafAt(L * 0.6, L * 0.3, pale, deep, s, 0.7)) + Paint.tulipAt(L, L * 0.86, g, g === rose ? straw : rose, c.dark, s, g === rose ? c.heart : c['flower+']));
    const big = (x: number, y: number, R: number, s: number) => put(x, y, s, Paint.openFlower(R, 6, rose, deepRose, c.dark, c.heart, s)), kind = [[0, 1, 2, 3], [1, 0, 3, 2], [2, 1, 0, 3]][w][mate];
    /** The large one of this tile, at the end of the first shoot. */
    const chief = (x: number, y: number, a: number) => kind === 0 ? big(x, y, 20.5, 11) : kind === 1 ? daisy(x, y, 19.5, 4) : kind === 2 ? cup(x + 11, y + 1, a, 27, 23) : star5(x, y, 13, 6) + star5(x + 17, y + 13, 9, 9, straw);
    const inside = [
      [leaf(18, 42, 158, 24, 3), leaf(46, 52, 34, 25, 4), leaf(60, 78, 64, 22, 5, -0.16), leaf(62, 86, -64, 25, 6), leaf(38, 58, 96, 16, 7), leaf(50, 8, 150, 17, 8), leaf(44, 9, -150, 16, 9), leaf(24, 42, 12, 23, 10, -0.16), star5(29, 18, 10, 7, straw), cup(79, 67, 154, 20, 13, straw), chief(27, 72, -40)],
      [leaf(18, 42, 176, 20, 13), leaf(30, 44, 86, 22, 14, -0.16), leaf(54, 30, -52, 22, 15), leaf(63, 70, 78, 21, 16), leaf(61, 82, -74, 25, 17), leaf(82, 50, 58, 15, 18), leaf(45, 62, -28, 20, 19), leaf(74, 33, 162, 24, 20), star5(27, 16, 11, 8), star5(82, 76, 11, 12, rose), chief(27, 73, -40)],
      [leaf(18, 41, 170, 22, 21), leaf(42, 38, 28, 24, 22), leaf(66, 30, -24, 22, 23, -0.16), leaf(78, 30, 158, 25, 24), leaf(50, 56, 62, 24, 25), leaf(60, 84, -68, 25, 26), leaf(38, 63, -46, 20, 27), leaf(70, 68, 20, 16, 28), daisy(29, 17, 12.5, 7), star5(83, 73, 11, 14, straw), chief(26, 73, -46)],
      [leaf(18, 42, 164, 22, 33), leaf(46, 52, 30, 26, 34), leaf(60, 78, 70, 20, 35), leaf(62, 86, -66, 24, 36), leaf(37, 57, 104, 15, 37), leaf(50, 7, 176, 20, 38), leaf(24, 42, 10, 24, 39), leaf(80, 26, 170, 20, 40), star5(30, 19, 9, 15), cup(79, 65, 160, 23, 17), chief(24, 70, -40)]][mate].join('');
    const joint = [lf(95, 33.6, 132, 24, 41), lf(104.6, 37.6, 40, 23, 42, -0.16), lf(63.4, 94.6, 138, 24, 43), lf(64.4, 104.6, -124, 21, 44)];
    return ground(c.ground) + shoots.map((a, i) => Paint.hair(curve(a, 9), c.stem, 2.8, i + mate, 0.9, 0.5)).join('') + paths.map(along).join('') + beside(joint) + inside;
  }, undefined, [[0, 2, 1, 3], [1, 3, 0, 2], [2, 0, 3, 1], [3, 1, 2, 0]]);

// --- Free turns: sixteen tiles make the figure. Only the middle of each edge is crossed, or all four edges are alike. ---
add('ribbon-run', 'Ribbon run', 'modern', 'Feature wall or floor; one broad brushed ribbon wanders over the wall the turns may be changed freely.', 3,
  'ground:Warm white:#efe9dc|ribbon:Marine:#2f4f6f|edge:Apricot:#d99a6c|dot:Clay:#b5583c', ['green:Moss:#ebe7d6,#4a5f45,#b7b27a,#a8632f', 'grey:Greys:#ecebe6,#55595c,#b1b0aa,#2c2f32'], [[1, 3, 0, 2], [3, 1, 1, 3], [0, 3, 1, 2], [2, 0, 0, 2]], (c, w) => {
    // Laid so, no ribbon closes to a ring: each wanders on over the wall. Round two opposite corners goes a ribbon, broader in the middle of its way than at the joints, where it always stands alike: so any turn goes on. The marks of the brush in it differ from one bend to the other.
    const bend = (from: number, r: number, wide: number, more: number, k: string) => fill(stroke(arc(0, 0, r, from - 6, from + 96, 34), t => { const a = Math.min(1, Math.max(0, (t * 102 - 6) / 90)); return wide / 2 + more * Math.sin(Math.PI * a) ** 2; }), k);
    const marks = (i: number, from: number, list: number[][], k: string) => list.map(([r, a, b, wide], q) => sweep(arc(0, 0, r + jog(i, q, 1), from + a + jog(i, q + 4, 5), from + b + jog(i, q + 8, 5), 16), k, wide, 0.2, 0.08)).join('');
    const one = (i: number, from: number) => w === 0 ? bend(from, 50, 37, -2.4, c.ribbon) + marks(i, from, [[62, 8, 66, 5], [58.4, 44, 84, 3.6], [42, 6, 50, 4.4], [37, 34, 82, 4.4]], c['ribbon+']) + bend(from, 50, 6, 1.5, c.edge)
      : w === 1 ? bend(from, 50, 40, -2, c.edge) + marks(i, from, [[64, 10, 70, 4], [36, 20, 80, 4]], c['edge+']) + bend(from, 50, 20, 1.8, c.ribbon) + marks(i, from, [[55, 12, 64, 4], [46, 34, 80, 4]], c['ribbon+'])
      : bend(from, 67, 9, 1, c.ribbon) + marks(i, from, [[68, 12, 70, 3.4]], c['ribbon+']) + bend(from, 50, 13, 1, c.edge) + marks(i, from, [[52, 24, 78, 4], [47.4, 8, 46, 3]], c['edge+']) + bend(from, 33, 9, 1, c.ribbon) + marks(i, from, [[33, 20, 74, 3]], c['ribbon+']);
    const bud = round(4, fill(petal('round', 14, 10), c.dot) + brush([0, -5, 0, -7, 0, -9, 0, -11.6], c.ground, 2.2, 0.5, 0.3)) + dot(0, 0, 2.4, c.ground);
    return ground(c.ground) + put(0, 100, 0, one(1, -90)) + put(100, 0, 0, one(2, 90)) + corners(bud);
  });

add('palace-strap', 'Palace strapwork', 'moorish', 'Entry floor or a tall wall; woven octagons with a star in each, and every tile may lie any way round.', 3,
  'ground:Lapis:#27497f|strap:Ivory:#efe6d1|edge:Night:#1d2740|gold:Honey:#cf953c|green:Jade:#4b8a78', ['clay:Clay:#a35637,#f0e4cd,#43261d,#dcae62,#6f7a5b', 'ivory:Ivory and grey:#e9e1d0,#6a7479,#3a4247,#b98d4f,#a9b0a8'], LOOPS, (c, w) => {
    // An octagon stands on every corner of the tile and reaches 60 out of it, so four of them cross in each tile, over and under by turns. Any turn fits.
    const strap = (e: string, d = e) => `<path d="${e}" fill="none" stroke="${c.edge}" stroke-width="9.6" stroke-linejoin="miter"/><path d="${d}" fill="none" stroke="${c.strap}" stroke-width="6.6" stroke-linejoin="miter"/>` + (w === 1 ? `<path d="${d}" fill="none" stroke="${c.gold}" stroke-width="1.8" stroke-linejoin="miter"/>` : '');
    const four = (e: string, d = e) => [0, 90, 180, 270].map(a => put(50, 50, a, strap(e, d))).join(''), cell = 'M-52 -10H-25L-15 0L-25 10H-52Z';
    const cells = round(4, fill(cell, c.green) + (w === 2 ? '' : fill('M-50 -4.6L-28 0L-50 4.6Z', c.strap)));
    const rose = fill(star(8, 34, 24.5), c.edge) + fill(star(8, 31, 22.4), [c.gold, c.strap, c.gold][w]) + fill(star(8, 23.5, 16.6, 22.5), c.edge) + (w === 2 ? round(8, fill(petal('ogee', 21, 9), c.strap)) + round(8, fill(petal('point', 14, 4), c.gold)) : round(8, fill(petal('point', 20.5, 8.4), w ? c.gold : c.strap), 22.5) + round(8, fill(petal('point', 13, 5), c.green)));
    return ground(c.ground) + corners(rose + dot(0, 0, 4.4, c.edge) + dot(0, 0, 2.4, c.gold)) + put(50, 50, 0, cells + fill('M0 -15L15 0L0 15L-15 0Z', c.edge) + fill(star(4, 9, 3.4, 45), c.gold)) + four('M-54 -10H-25.15L10 25.15V54') + four('M-21 -5.85L-9.3 5.85', 'M-21.5 -6.35L-8.8 6.35');
  });

add('fan-court', 'Fan court', 'encaustic', 'Hall or porch floor; overlapping fans turn four ways, so sixteen tiles pass before it repeats.', 3,
  'ground:Bone:#e8dfcc|dark:Slate blue:#3f5566|mid:Mist:#9db4b8|warm:Terracotta:#c06f4a', ['green:Green:#e9e4d2,#365245,#a7b598,#c39a4f', 'black:Black and cream:#ece4d2,#35322e,#b7a88e,#8f4a35'], [[0, 1, 1, 0], [3, 2, 2, 3], [3, 2, 0, 1], [0, 1, 3, 2]], (c, w) => {
    // Every edge meets the rings at the same steps from either end, so any turn fits any other.
    const g = w === 1 ? c.dark : c.ground, f = w === 1 ? c.ground : c.dark, k = w === 2 ? 5 : 4, ribs = Array.from({ length: k }, (_, i) => (i + 0.5) * 90 / k);
    const fan = (x: number, y: number, turn: number) => put(x, y, turn, dot(0, 0, 80, f) + dot(0, 0, 74.5, g) + ribs.map((t, i) => put(0, 0, t, put(0, -28, jog(i, 3, 0.9), fill(petal('round', 43, [18.6, 18.6, 14.6][w]), i % 2 ? c.mid : f) + (i % 2 ? brush([3, -14, 7.4, -22, 7.6, -31, 4, -39], c['mid+'], 5, 0.3, 0.2) : '') + brush([1, -9, 3, -19, 2, -28, 0, -37 + jog(i, 5, 2)], g, 4.4, 0.4, 0.5)))).join('')
      + ribs.slice(1).map(t => put(0, 0, t - 45 / k, dot(0, -66, 2.8, c.warm) + brush([0, -58, 0, -50, 0, -42, 0, -32], c.warm, 2.6, 0.3, 0.8))).join('') + dot(0, 0, 26, f) + dot(0, 0, 20, c.warm) + round(8, `<g transform="translate(0 -5.6)">${fill(petal('point', 11.4, 5.4), g)}</g>`, 22.5));
    return ground(c.warm) + fan(100, 0, 180) + fan(0, 100, 0);
  });

// --- Borders: the straight tile has its outside at the bottom, the corner tile at the bottom and on the left ---
/** Lines along the outside and the inside of a border, round the corner if asked: distance from the outside, and width. */
const rails = (list: [number, number, string][], corner: boolean) => list.map(([at, wide, k]) => corner ? fill(`M${n(at)} -1V${n(100 - at)}H101V${n(100 - at - wide)}H${n(at + wide)}V-1Z`, k) : fill(`M-1 ${n(100 - at - wide)}H101V${n(100 - at)}H-1Z`, k)).join('');
function addBorder(id: string, name: string, manner: TilePattern['manner'], text: string, ways: number, colors: string, sets: string[], draw: (c: Colors, way: number, corner: boolean) => string) {
  add(id, name, manner, text, ways, colors, sets, SAME, (c, w) => draw(c, w, false), id); add(id + '-corner', name + ', corner', manner, 'The corner tile of ' + name + '; one quarter turn more for each corner.', ways, colors, sets, SAME, (c, w) => draw(c, w, true), id);
}
addBorder('garland-border', 'Garland border', 'majolica', 'Finishes a painted backsplash or frames a window or a range panel.', 2,
  'ground:Tin white:#f4ecda|blue:Cobalt:#23448a|pale:Pale blue:#89a7cb|gold:Honey yellow:#e0a637|red:Terracotta:#b5502d|green:Leaf green:#5a8152', ['blue:Blue and white:#f2efe5,#203f80,#a9bfda,#88a6cf,#3c63a4,#5d83b9', 'garden:Green and gold:#f3ecd8,#2f5a45,#a5bd98,#dcab43,#b9743a,#6c8f5c'], (c, w, corner) => {
    const frame = rails([[0, 9, c.blue], [9, 6, c.gold], [15, 1.6, c.blue], [82, 1.6, c.blue], [84, 5, c.gold], [89, 11, c.blue]], corner), bloom = (L: number) => round(8, painted(w ? 'ogee' : 'round', L, L * 0.62, w ? c.gold : c.blue, w ? c.red : c.pale, c.ground, c.blue, 1.2)) + dot(0, 0, L * 0.32, w ? c.blue : c.gold) + dot(0, 0, L * 0.14, c.red);
    // The stem hangs lowest and lies level at every joint, so it runs on without a kink into the next tile and round the corner; each flower is whole on its tile.
    const lf = (x: number, y: number, a: number, L: number, s: number, k = c.green) => put(x, y, a, bent(L, L * 0.5, k, s)), head = tulip(20, 17, c.red, c.gold, c.ground, c.blue);
    const half = (s: number) => put(s * 35, 58, s * 4, brush([0, 1, 0, -2, 0, -4, 0, -7], c.green, 2.6, 1, 1) + put(0, -5, 0, bent(13, 7, c.green, 1) + bent(13, 7, c.green, -1) + head)) + lf(s * 26, 50, s * 140, 23, -s);
    if (!corner) return ground(c.ground) + frame + line('M-10 60.6C-6 61.6 -3 62 0 62C20 62 30 38 50 38C70 38 80 62 100 62C103 62 106 61.6 110 60.6', c.green, 3) + put(50, 0, 0, half(1) + half(-1)) + put(50, 48, 0, round(4, fill(petal('point', 25, 11), c.green), 45) + bloom(21));
    const side = put(87, 60.4, 4, brush([0, 1, 0, -2, 0, -4, 0, -7], c.green, 2.6, 1, 1) + put(0, -5, 0, bent(13, 7, c.green, 1) + bent(13, 7, c.green, -1) + head)) + lf(78, 58, 142, 21, -1) + lf(72, 55, 16, 19, 1);
    return ground(c.ground) + frame + line('M38 -2V0A62 62 0 0 0 100 62H102', c.green, 3) + side + mirrored(side) + put(45, 55, 0, round(8, fill(petal('point', 28, 11), c.green), 22.5) + bloom(23.5));
  });

addBorder('canal-border', 'Canal border', 'blue-white', 'Frames a blue and white field, a fireplace opening or a single row at counter height.', 2,
  'ground:Milk white:#eff1ec|deep:Deep blue:#1d3a78|mid:Mid blue:#4a70ae|wash:Blue wash:#a9bfda', ['manganese:Manganese purple:#f2eee9,#4a2f4c,#7e5b7f,#c5afc3', 'sepia:Sepia:#f3ecdc,#4d3524,#8a6544,#cfb591'], (c, w, corner) => {
    const frame = rails([[0, 8, c.deep], [10.5, 1.8, c.mid], [86, 1.8, c.mid], [90, 10, c.deep]], corner), flower = (L: number, k = 8) => round(k, (s, even) => w ? lined((l, v) => frill(l, v, 3), L, L * 0.72, c.wash, c.deep, 1.1) + brush([0, -L * 0.3, 0, -L * 0.45, 0, -L * 0.6, 0, -L * 0.82], c.mid, 2.4) : painted('round', L, L * 0.66, c.wash, c.mid, c.ground, c.deep, 1.2, s, even)) + dot(0, 0, L * 0.28, c.deep) + dot(0, 0, L * 0.11, c.ground);
    const lf = (x: number, y: number, a: number, L: number, s: number, k = c.mid) => put(x, y, a, bent(L, L * 0.5, k, s)), bud = (x: number, y: number, a: number) => put(x, y, a, brush([0, 0, 0, -3, 0, -6, 0, -10], c.deep, 2.2, 1, 0.8) + put(0, -8, 0, tulip(16, 14, c.wash, c.mid, c.ground, c.deep)));
    // The vine lies level and lowest at every joint and stands off the outside by the same all round, so the corner is a plain quarter circle.
    const side = (s: number) => bud(50 + s * 37, 60, s * 8) + lf(50 + s * 41, 65, s * -62, 15, s, c.wash) + lf(50 + s * 29, 57, s * 128, 17, -s) + lf(50 + s * 24, 47, s * 62, 15, s) + lf(50 + s * 20, 42, s * -30, 14, -s, c.wash);
    if (corner) { const arm = bud(82, 61, 20) + lf(91, 65, -64, 15, 1, c.wash) + lf(75, 60, 126, 17, -1) + lf(72, 57, 34, 16, 1); return ground(c.ground) + frame + sweep([[34, -4], ...arc(100, 0, 66, 180, 90, 20), [104, 66]], c.deep, 3, 1, 1) + arm + mirrored(arm) + put(50, 50, 0, round(4, fill(petal('point', 30, 12), c.mid), 0) + flower(21)); }
    return ground(c.ground) + frame + sweep([...curve([-6, 66, 22, 66, 30, 32, 50, 32], 14), ...curve([50, 32, 70, 32, 78, 66, 106, 66], 14).slice(1)], c.deep, 3, 1, 1) + side(1) + side(-1) + put(50, 51, 0, round(4, fill(petal('point', 25, 10), c.mid), 45) + flower(17));
  });

addBorder('chain-border', 'Chain border', 'encaustic', 'Edges a porch, entry or shower floor in a woven chain; keep it one tile off the wall.', 2,
  'ground:Bone:#e9e1cf|dark:Charcoal:#3b4147|mid:Smoke blue:#7f939c|warm:Brick:#a4583f', ['olive:Olive and ink:#e8e2cd,#2f3b38,#8d9472,#b98a45', 'jade:Jade and ivory:#efe6d1,#1f4a45,#6c9c86,#cf953c'], (c, w, corner) => {
    const frame = rails([[0, 9, c.dark], [13, 3, c.warm], [81, 3, c.warm], [88, 12, c.dark]], corner), strand = (d: string, k: string) => `<path d="${d}" fill="none" stroke="${c.dark}" stroke-width="13"/><path d="${d}" fill="none" stroke="${k}" stroke-width="8.6"/>`, eye = dot(0, 0, 7, c.dark) + dot(0, 0, 4, w ? c.warm : c.ground);
    const g = ground(w ? c.mid : c.ground) + frame;
    if (corner) return g + strand('M101 34.5H92C76 34.5 65.5 24 65.5 8V-1', c.ground) + strand('M101 67.5H60C42 67.5 32.5 58 32.5 40V-1', w ? c.warm : c.mid) + put(100, 51, 0, eye) + put(49, 0, 0, eye) + put(55, 45, 0, round(8, fill(petal('ogee', 14, 7.4), c.dark)) + dot(0, 0, 5, c.warm) + dot(0, 0, 2, c.ground));
    // Two strands that change places twice on a tile; the first is laid over the second again at the second crossing.
    const y = (s: number, x: number) => 51 + s * 16.5 * Math.cos(x * Math.PI / 50), path = (s: number, a: number, b: number) => 'M' + Array.from({ length: 41 }, (_, i) => { const x = a + (b - a) * i / 40; return p(x, y(s, x)); }).join('L');
    const one = w ? c.warm : c.mid;
    return g + strand(path(-1, -2, 102), c.ground) + strand(path(1, -2, 102), one) + strand(path(-1, 60, 90), c.ground) + put(0, 51, 0, eye) + put(100, 51, 0, eye) + put(50, 51, 0, eye);
  });

export const TILE_PATTERNS: TilePattern[] = ALL.map(a => a.info);
/** Whether it is a tile of a border and not of a field. */
export const isBorder = (t: TilePattern): boolean => t.border?.id === t.id || t.border?.corner === t.id;

/** One square tile as SVG text. A way past the last one starts again at the first; `mate` is the drawing of `TilePattern.mix`, 0 for the first. Colors that are not given, or are no #rrggbb, stay as they are in the library. */
export function patternSvg(id: string, way = 0, colors: Record<string, string> = {}, mate = 0): string {
  const found = ALL.find(a => a.info.id === id); if (!found) throw new Error(`There is no tile pattern "${id}".`);
  const { info, draw } = found, c = Object.fromEntries(info.colors.map(k => { const own = colors[k.key]; return [k.key, own && /^#[0-9a-f]{6}$/i.test(own) ? own.toLowerCase() : k.hex]; }));
  const tones = info.tones ?? []; for (const t of tones) c[t.of + '+'] = between(c[t.of], c[t.to], t.part);
  second = new Map(tones.map(t => [c[t.of], c[t.of + '+']]));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">${draw(c, ((Math.trunc(way) % info.ways) + info.ways) % info.ways, mate)}</svg>`;
}
/** The second tones of a pattern in these colors, as #rrggbb: what its drawing holds beside the colors one can choose. */
export function tonesOf(id: string, colors: Record<string, string> = {}): string[] {
  const t = TILE_PATTERNS.find(t => t.id === id), at = (key: string) => colors[key] ?? t!.colors.find(c => c.key === key)!.hex;
  return (t?.tones ?? []).map(q => between(at(q.of), at(q.to), q.part));
}
