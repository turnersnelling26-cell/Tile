// Patterns of our own to paint or print on square tile. Each is drawn here from curves, so any color can change and every number gives the same text again.
//
// One tile is 100 x 100 with y down. What crosses an edge has to go on next door, so nothing is drawn for one tile alone: `turned` and `beside` draw the neighbors' copies
// too, and the frame of the picture cuts them off. The third kind, for free turns, lets only a stem or a band through the middle of each edge, or the same rings on all four.

export type PatternColor = { key: string; name: string; hex: string };
export type TilePattern = {
  id: string; name: string; manner: 'majolica' | 'blue-white' | 'encaustic' | 'moorish' | 'arts-crafts' | 'botanical' | 'modern';
  /** One line for a contractor: where it suits. */ about: string;
  /** How many variations it has. */ ways: number;
  colors: PatternColor[];
  /** Other ready sets of the same colors. */ colorWays: { id: string; name: string; colors: Record<string, string> }[];
  /** Rows from the bottom, quarter turns counterclockwise, as `Print.turns`. */ turns: (0 | 1 | 2 | 3)[][];
  /** The border that goes with it. A border tile names itself here: the straight one lies along the bottom of a field and the corner one at its bottom left; one quarter turn more for each side counterclockwise. */
  border?: { id: string; corner: string };
};
type Colors = Record<string, string>;
type Draw = (c: Colors, way: number) => string;

// --- The brushes ---
const n = (v: number) => String(Math.round(v * 100) / 100 + 0);
const p = (x: number, y: number) => `${n(x)} ${n(y)}`;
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
const round = (k: number, body: string, from = 0) => {
  const all = Array.from({ length: k }, (_, i) => `<g transform="rotate(${n(from + (i - Math.floor(k / 8)) * 360 / k)})">${body}</g>`);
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
function brush(a: number[], color: string, w: number, start = 0.25, end = 0.12): string {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = a, left: number[][] = [], right: number[][] = [], N = 12;
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t, x = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, y = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
    const dx = u * u * (x1 - x0) + 2 * u * t * (x2 - x1) + t * t * (x3 - x2), dy = u * u * (y1 - y0) + 2 * u * t * (y2 - y1) + t * t * (y3 - y2), l = Math.hypot(dx, dy) || 1;
    const base = start + (end - start) * t, h = w / 2 * (base + (1 - base) * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.8);
    left.push([x - dy / l * h, y + dx / l * h]); right.push([x + dy / l * h, y - dx / l * h]);
  }
  const all = [...left, ...right.reverse()], mid = (i: number) => { const q = all[i % all.length], r = all[(i + 1) % all.length]; return [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2]; };
  let d = `M${p(mid(0)[0], mid(0)[1])}`; for (let i = 1; i <= all.length; i++) { const q = all[i % all.length], m = mid(i); d += `Q${p(q[0], q[1])} ${p(m[0], m[1])}`; }
  return fill(d + 'Z', color);
}

/** A scroll: a stroke that winds round a point from one angle to another while it draws in and thins, and ends in a drop. `at` gives the place and the heading on it, 0 to 1, for leaves. */
function scroll(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number, w0: number, w1: number, color: string) {
  const at = (t: number) => { const a = (a0 + (a1 - a0) * t) * Math.PI / 180, r = r0 + (r1 - r0) * t ** 0.85; return [cx + r * Math.cos(a), cy + r * Math.sin(a), a * 180 / Math.PI, r]; }, N = 36, out: string[] = [], back: string[] = [];
  for (let i = 0; i <= N; i++) { const t = i / N, [x, y, a] = at(t), h = (w0 + (w1 - w0) * t) / 2, q = a * Math.PI / 180; out.push(p(x + h * Math.cos(q), y + h * Math.sin(q))); back.unshift(p(x - h * Math.cos(q), y - h * Math.sin(q))); }
  const [x, y] = at(1); return { at, body: fill('M' + [...out, ...back].join('L') + 'Z', color) + dot(x, y, w1 * 1.05, color) };
}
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
const leaf = (L: number, W: number, color: string, dark: string, vein?: string) => fill(petal('point', L, W), color) + fill(half(L, W), dark) + (vein ? brush([0, 0, 0, -L * 0.3, 0, -L * 0.6, 0, -L * 0.84], vein, Math.max(1, W * 0.09), 0.9, 0.7) : '');
/** A leaf that bends to one side, as a brush leaves it. */
const bent = (L: number, W: number, color: string, side = 1) => { const s = side * W; return fill(`M0 0C${p(-s * 0.7, -L * 0.3)} ${p(-s * 0.45, -L * 0.8)} ${p(s * 0.45, -L)}C${p(s * 0.55, -L * 0.62)} ${p(s * 0.5, -L * 0.22)} 0 0Z`, color); };
/** A painted petal: outline, body, a second tone laid in from the foot and a light stroke on one side. */
const painted = (kind: Kind, L: number, W: number, body: string, tone: string, light: string, edge: string, w = 1.6) =>
  edged(petal(kind, L, W), body, edge, w) + fill(petal('point', L * 0.66, W * 0.52), tone) + brush([-W * 0.27, -L * 0.5, -W * 0.36, -L * 0.62, -W * 0.33, -L * 0.74, -W * 0.18, -L * 0.83], light, W * 0.13, 0.5, 0.4);
/** A cut leaf of the old scroll work, with so many lobes on each side. */
function lobed(L: number, W: number, k: number, color: string): string {
  let out = ''; for (let i = 0; i < k; i++) { const t = i / (k - 1 || 1), l = W * (0.5 + 0.2 * Math.sin(Math.PI * Math.min(1, t + 0.25))) * (1 - t * 0.18), a = 66 - t * 34; for (const s of [1, -1]) out += put(0, -L * (0.14 + 0.5 * t), s * a, bent(l, l * 0.56, color, -s)); }
  return out + fill(petal('point', L * 0.98, W * 0.62), color);
}
/** A petal with a toothed rim, as of a carnation. */
function frill(L: number, W: number, k: number): string {
  let d = `M0 0C${p(-W * 0.12, -L * 0.3)} ${p(-W * 0.42, -L * 0.5)} ${p(-W / 2, -L * 0.8)}`;
  const rim = (t: number) => [W * (t - 0.5), -L * (0.8 + 0.12 * Math.sin(Math.PI * t))];
  for (let i = 0; i < k; i++) { const a = rim((i + 0.5) / k), b = rim((i + 1) / k); d += `L${p(a[0], a[1] - L * 0.09)}L${p(b[0], b[1])}`; }
  return d + `C${p(W * 0.42, -L * 0.5)} ${p(W * 0.12, -L * 0.3)} 0 0Z`;
}
const star = (k: number, R: number, r: number, from = 0) => 'M' + Array.from({ length: k * 2 }, (_, i) => { const a = (from + i * 180 / k) * Math.PI / 180, q = i % 2 ? r : R; return p(q * Math.sin(a), -q * Math.cos(a)); }).join('L') + 'Z';
/** A ring of half round scales on a circle. */
const scales = (k: number, R: number, r: number, color: string, from = 0) => round(k, dot(0, -R, r, color), from);
/** A tulip in three petals. */
const tulip = (L: number, W: number, body: string, tone: string, light: string, edge: string) => {
  const w = W / 2, side = (s: number) => `M0 0C${p(s * w * 0.9, -L * 0.02)} ${p(s * w * 1.25, -L * 0.42)} ${p(s * w * 0.95, -L)}C${p(s * w * 0.55, -L * 0.8)} ${p(s * w * 0.15, -L * 0.6)} 0 0Z`;
  return edged(petal('point', L * 0.94, W * 0.62), tone, edge, 1.4) + edged(side(1), body, edge, 1.4) + edged(side(-1), body, edge, 1.4) + brush([-w * 0.62, -L * 0.28, -w * 0.82, -L * 0.45, -w * 0.88, -L * 0.6, -w * 0.84, -L * 0.8], light, W * 0.09, 0.5, 0.3);
};

const ALL: { info: TilePattern; draw: Draw }[] = [];
const QUARTER: TilePattern['turns'] = [[2, 3], [1, 0]], SAME: TilePattern['turns'] = [[0]];
const color = (text: string): PatternColor[] => text.split('|').map(t => { const [key, name, hex] = t.split(':'); return { key, name, hex }; });
/** `ways` of colors as "id:Name:hex,hex", in the order of the colors. */
function add(id: string, name: string, manner: TilePattern['manner'], about: string, ways: number, colors: string, sets: string[], turns: TilePattern['turns'], draw: Draw, border?: string) {
  const cs = color(colors), colorWays = sets.map(s => { const [i, nm, hex] = s.split(':'), h = hex.split(','); return { id: i, name: nm, colors: Object.fromEntries(cs.map((c, k) => [c.key, h[k]])) }; });
  ALL.push({ info: { id, name, manner, about, ways, colors: cs, colorWays, turns, ...(border ? { border: { id: border, corner: border + '-corner' } } : {}) }, draw });
}

// --- Four tiles turned round a corner ---
add('sunflower-court', 'Sunflower court', 'majolica', 'Kitchen backsplash or stair risers; four tiles make one flower, so plan the field in even numbers.', 4,
  'ground:Tin white:#f4ecd9|blue:Cobalt:#21417f|pale:Pale blue:#7f9fc6|petal:Straw yellow:#e3ab35|tone:Burnt orange:#bd5f2a|leaf:Copper green:#50784f', ['indigo:Blue and white:#f1efe6,#1f3a75,#a9bfd9,#6388bd,#2f5597,#7f9fc6', 'clay:Clay and olive:#f2e6cf,#4a3a33,#b9a582,#c8703f,#8d3f27,#74794a'], QUARTER, (c, w) => {
    const k = [12, 16, 8, 12][w], kind: Kind = (['ogee', 'point', 'heart', 'round'] as Kind[])[w], W = [27, 21, 38, 26][w];
    return ground(c.ground) + atA(round(k, painted('point', 73, W * 0.8, c.leaf, c.blue, c.pale, c.blue, 1.4), 180 / k) + round(k, painted(kind, 63, W, c.petal, c.tone, c.ground, c.blue)) + dot(0, 0, 24, c.blue) + round(16, dot(0, -20, 1.9, c.ground)) + dot(0, 0, 16, c.petal) + round(8, fill(petal('round', 14, 5), c.tone), 22.5) + dot(0, 0, 4, c.blue))
      + atC(round(8, painted('point', 45, 19, c.pale, c.blue, c.ground, c.blue), 0) + dot(0, 0, 15, c.blue) + round(8, fill(petal('round', 12, 6.4), c.ground)) + dot(0, 0, 3.6, c.petal))
      + sides(round(4, painted('round', 22, 14, c.blue, c.pale, c.ground, c.blue, 1), 45) + round(4, dot(0, -17, 2, c.tone)) + dot(0, 0, 4.6, c.petal));
  }, 'garland-border');

add('tulip-rounds', 'Tulip rounds', 'majolica', 'Behind a range or round a window; reads as circles from afar and as tulips from near by.', 3,
  'ground:Tin white:#f5eedd|blue:Cobalt:#24468a|pale:Pale blue:#8fabcd|gold:Honey yellow:#dfa437|red:Terracotta:#b4502e|green:Leaf green:#5c8354', ['blue:Blue and white:#f3f0e6,#203f80,#a5bcd8,#7d9dc9,#355c9e,#5b81b8', 'sage:Sage and plum:#f1ebdc,#4b3350,#b6a2b3,#cda85c,#8a4560,#7d8f69'], QUARTER, (c, w) => {
    const rim = [42, 46, 38][w];
    return ground(c.ground) + atA(scales(20, rim + 9, 4.4, c.blue, 9) + dot(0, 0, rim + 8, c.blue) + dot(0, 0, rim + 5.8, c.gold) + round(24, dot(0, -rim - 1, 2.1, c.red), 7.5) + dot(0, 0, rim - 4, c.blue) + round(w === 1 ? 12 : 8, painted(w === 2 ? 'heart' : 'ogee', rim - 7, w === 1 ? 15 : 22, c.ground, c.pale, c.ground, c.pale, 0.9)) + dot(0, 0, 13, c.gold) + round(8, dot(0, -9.6, 1.4, c.red), 22.5) + dot(0, 0, 6, c.red))
      + turned(put(39, 61, 45, brush([0, 6, 0, -4, 0, -14, 0, -26], c.green, 3.2, 1, 0.9) + bent(26, 13, c.green, 1) + bent(26, 13, c.green, -1) + put(0, -1, 64, bent(27, 11, c.pale, 1)) + put(0, -1, -64, bent(27, 11, c.pale, -1)) + put(0, -23, 0, tulip(31, 25, c.red, c.gold, c.ground, c.blue))))
      + atC(round(4, brush([0, 0, 0, -8, 0, -14, 0, -26], c.blue, 5, 0.6, 0.3) + dot(0, -26, 2.8, c.gold)) + dot(0, 0, 5, c.gold))
      + sides(round(4, fill(petal('point', 25, 11), c.pale) + brush([0, -4, 0, -9, 0, -14, 0, -20], c.blue, 2.6), 0) + round(4, fill(petal('round', 11, 6.4), c.red), 45) + dot(0, 0, 5, c.blue) + dot(0, 0, 2, c.gold));
  }, 'garland-border');

add('canal-carnation', 'Canal carnation', 'blue-white', 'Fireplace surround or kitchen wall in blue on white; the scrolls wind on from tile to tile.', 3,
  'ground:Milk white:#eff1ec|deep:Deep blue:#1d3a78|mid:Mid blue:#4a70ae|wash:Blue wash:#a9bfda', ['manganese:Manganese purple:#f2eee9,#4a2f4c,#7e5b7f,#c5afc3', 'green:Copper green:#f1f1e6,#23503f,#4f7f66,#aeccb9'], QUARTER, (c, w) => {
    const k = [8, 8, 12][w];
    const curl = brush([24, 88, 60, 98, 86, 72, 66, 50], c.deep, 4, 0.4, 1) + brush([66, 50, 52, 36, 34, 52, 45, 63], c.deep, 4, 1, 0.4) + dot(66, 50, 2, c.deep) + dot(47, 62, 3.6, c.deep)
      + put(50, 92, 118, bent(23, 13, c.mid, 1)) + put(62, 84, 20, bent(20, 11, c.mid, -1)) + put(73, 70, 82, bent(25, 14, c.mid, -1)) + put(72, 60, 28, bent(24, 13, c.mid, 1)) + put(57, 48, -20, bent(23, 12, c.mid, -1)) + put(48, 52, -72, bent(19, 10, c.wash, 1)) + brush([74, 71, 82, 72, 88, 74, 92, 76], c.deep, 1.8) + brush([72, 60, 78, 52, 82, 46, 84, 40], c.deep, 1.8);
    return ground(c.ground) + turned(curl) + atA(round(k, edged(frill(37, k === 12 ? 20 : 29, 5), c.wash, c.deep, 1.3) + brush([0, -8, 0, -16, 0, -22, 0, -31], c.mid, 3.4) + brush([-3, -10, -5, -17, -7, -22, -8, -28], c.mid, 2.2) + brush([3, -10, 5, -17, 7, -22, 8, -28], c.mid, 2.2)) + dot(0, 0, 12, c.deep) + round(8, dot(0, -8, 1.7, c.ground)) + dot(0, 0, 4, c.wash))
      + atC(round(8, w === 1 ? painted('ogee', 27, 15, c.mid, c.deep, c.ground, c.deep, 1.1) : painted('round', 25, 15, c.wash, c.mid, c.ground, c.deep, 1.2)) + dot(0, 0, 7, c.deep) + dot(0, 0, 3, c.ground))
      + sides(round(4, fill(petal('point', 19, 9), c.mid) + dot(0, -23, 1.8, c.deep)) + dot(0, 0, 4, c.deep));
  }, 'canal-border');

add('porch-star', 'Porch star', 'encaustic', 'Porch, entry or powder room floor; matte, with a plain tile round the edge.', 4,
  'ground:Bone:#e9e1cf|dark:Charcoal:#3b4147|mid:Smoke blue:#7f939c|warm:Brick:#a4583f', ['olive:Olive and ink:#e8e2cd,#2f3b38,#8d9472,#b98a45', 'rose:Rose and slate:#efe6dc,#4a5058,#b9a59a,#a8646a'], QUARTER, (c, w) => {
    const lozenge = (L: number, W: number, a: string, b: string) => fill(`M0 0L${p(W / 2, -L * 0.45)}L${p(0, -L)}Z`, a) + fill(`M0 0L${p(-W / 2, -L * 0.45)}L${p(0, -L)}Z`, b), R = 70;
    const inner = [lozenge(63, 23.5, c.dark, c.ground), lozenge(63, 23.5, c.warm, c.dark), lozenge(63, 23.5, c.dark, c.ground), lozenge(63, 23.5, c.dark, c.mid)][w];
    return ground(c.ground) + atA((w === 2 ? '' : dot(0, 0, 79, c.dark) + dot(0, 0, 74, c.ground)) + dot(0, 0, R, [c.mid, c.ground, c.warm, c.ground][w]) + round(8, inner, 22.5) + round(8, fill(petal('ogee', 60, 11), [c.ground, c.mid, c.ground, c.warm][w])) + dot(0, 0, 9, c.warm) + dot(0, 0, 4, c.ground))
      + atC(fill(star(8, 44, 30), c.dark) + fill(star(8, 36, 24.6), c.ground) + round(8, fill('M0 0L5 -13L0 -29L-5 -13Z', c.warm), 22.5) + dot(0, 0, 4, c.warm))
      + sides(round(4, fill('M0 0L7 -7L0 -17L-7 -7Z', c.warm)) + fill('M0 -6L6 0L0 6L-6 0Z', c.ground));
  }, 'chain-border');

add('cloister-scroll', 'Cloister scroll', 'encaustic', 'Hall or bathroom floor in the look of old cement tile; the leaves close into a wreath.', 3,
  'ground:Chalk:#e7dfcd|dark:Graphite blue:#34424f|mid:Dove:#8ba592|warm:Ochre:#bf8a3f', ['clay:Clay and cream:#eadfc9,#7a3d2c,#cfae8c,#46544f', 'green:Green and cream:#e9e4d2,#2f4d42,#a3b39c,#b0653f'], QUARTER, (c, w) => {
    const g = w === 1 ? c.dark : c.ground, f = w === 1 ? c.ground : c.dark;
    // An acanthus leaf up the diagonal; from its foot a scroll goes out on each side, with leaves that grow off its back and get smaller as it winds in.
    const acanthus = (L: number, W: number, a: string, v: string) => lobed(L, W, 5, a) + brush([0, -5, 0, -L * 0.3, 0, -L * 0.6, 0, -L * 0.9], v, 2.8, 1, 0.3);
    const s = scroll(28, 31, 38, 7, 82, -330, 11, 2.8, f), on = (t: number, turn: number, L: number, k: string, side: number) => { const [x, y, a] = s.at(t); return put(x, y, a + 90 + turn, bent(L, L * 0.52, k, side)); };
    const wing = on(0.17, -40, 25, f, 1) + on(0.29, -34, 22, f, 1) + on(0.27, -152, 21, c.warm, -1) + on(0.42, -32, 19, f, 1) + on(0.45, -152, 17, c.warm, -1) + on(0.56, -30, 15, f, 1) + on(0.66, -152, 12, c.warm, -1) + s.body;
    return ground(g) + turned(wing + mirrored(wing)) + atA(round(4, acanthus(74, 40, c.mid, g), 45) + round(4, fill(petal('ogee', 30, 13), c.warm) + fill(petal('point', 20, 5), g)) + dot(0, 0, 12, f) + round(8, fill(petal('round', 10.4, 5.6), g)) + dot(0, 0, 2.8, c.warm))
      + atC(round(w === 2 ? 8 : 4, w === 2 ? fill(petal('ogee', 30, 14), f) + fill(petal('point', 19, 6), g) : acanthus(34, 24, c.mid, g), 45) + round(4, fill(petal('point', 25, 10), c.warm)) + dot(0, 0, 7, f) + dot(0, 0, 3.4, g));
  }, 'chain-border');

add('veranda-rings', 'Veranda rings', 'encaustic', 'Porch or sunroom floor; big circles that lie well under a table or a rug-size field.', 3,
  'ground:Oat:#e6ddc8|dark:Ink green:#2f463f|mid:Celadon:#9db09b|warm:Rust:#ad5f3c', ['blue:Harbor blue:#e9e6dc,#2f4a66,#9fb4c1,#c09a55', 'black:Black and bone:#ebe5d8,#33322f,#b5ac9b,#8c6a48'], QUARTER, (c, w) => {
    const big = 88, small = 141.42 - big;
    return ground(c.warm) + sides(round(4, fill(petal('point', 26, 9), c.ground), 0) + dot(0, 0, 4, c.dark)) + atA(dot(0, 0, big, c.dark) + dot(0, 0, big - 6, c.ground) + (w === 1 ? scales(28, big - 12, 3.6, c.warm) : round(36, fill(`M-3.6 ${15 - big}L3.6 ${15 - big}L0 ${7.5 - big}Z`, c.warm)))
      + hoop(0, 0, big - 17, c.dark, 2.2) + round(8, fill(petal(w === 2 ? 'round' : 'ogee', 66, 34), c.mid) + fill(petal(w === 2 ? 'round' : 'ogee', 52, 21), c.ground) + fill(petal('point', 40, 10), c.dark), 0) + round(8, fill(petal('point', 66, 12), c.dark) + dot(0, -62, 3, c.warm), 22.5) + dot(0, 0, 18, c.dark) + fill(star(8, 15, 7.5), c.ground) + dot(0, 0, 3.4, c.warm))
      + atC(dot(0, 0, small, c.dark) + dot(0, 0, small - 5, c.mid) + round(4, fill(petal('heart', small - 9, 31), c.ground) + fill(petal('point', small - 24, 11), c.warm), 0) + round(4, fill(petal('point', small - 8, 11), c.dark), 45) + dot(0, 0, 7, c.dark) + dot(0, 0, 3, c.ground));
  }, 'chain-border');

/** The chords that make a star of the zellige kind, as straps, and the cells between them. */
const chords = (R: number, step: number) => { const at = (i: number) => { const a = i * Math.PI / 4; return p(R * Math.sin(a), -R * Math.cos(a)); }; return Array.from({ length: 8 }, (_, i) => `M${at(i)}L${at(i + step)}`).join(''); };
add('medina-star', 'Medina star', 'moorish', 'Fountain wall, entry or shower niche; eight-point stars with straps between them.', 3,
  'strap:Ivory strap:#f1e9d6|green:Bottle green:#1f5a4c|blue:Lapis:#264a86|gold:Honey:#d3963a|dark:Aubergine:#33283a', ['sea:Sea blues:#eef0e8,#2d7580,#1f4775,#89b4b4,#20304a', 'clay:Clay and sand:#efe3cc,#8a4a32,#5b3a33,#d2a05c,#3c302c'], QUARTER, (c, w) => {
    // Where the chords of an eight-point star cross, from the outside in: 0.541 and 0.414 of its radius.
    const R = 100, r3 = R * 0.5412, r4 = R * 0.4142, s = 3.4;
    return ground([c.blue, c.green, c.dark][w]) + atC(fill(star(8, 41.42, 31), c.gold) + line(star(8, 41.42, 31), c.strap, s) + fill(star(8, 28, 19), c.dark) + line(star(8, 28, 19), c.strap, 2.2) + round(8, fill(petal('point', 15, 6.4), c.gold)))
      + atA(fill(star(4, R, R), c.dark) + fill(star(8, R, r3), [c.green, c.blue, c.green][w]) + fill(star(8, r3, r4, 22.5), [c.gold, c.gold, c.blue][w]) + line(chords(R, 3), c.strap, s) + line(star(4, R, R), c.strap, s)
      + fill(star(8, 34, 24, 22.5), c.dark) + line(star(8, 34, 24, 22.5), c.strap, 2.4) + round(8, fill(petal('ogee', 27, 9.5), c.gold), 22.5) + dot(0, 0, 6, c.dark) + dot(0, 0, 3.4, c.strap));
  }, 'chain-border');

add('mission-tulip', 'Mission tulip', 'arts-crafts', 'Fireplace, bungalow kitchen or mudroom; matte glazes and a square, quiet drawing.', 3,
  'ground:Moss:#75805d|dark:Umber:#3e3a2c|light:Parchment:#d9cda5|flower:Old rose:#b0604a|leaf:Bottle green:#48593f', ['blue:Slate and wheat:#6f8791,#2f3a42,#ddd2b0,#c98f4a,#43596a', 'wheat:Wheat and green:#cdb884,#4a3c28,#efe5c4,#a5522f,#66734a'], QUARTER, (c, w) => {
    const d = c.dark, head = w === 1 ? edged(petal('ogee', 38, 34), c.flower, d, 2) + edged(petal('point', 28, 15), c.light, d, 1.6) : [1, -1].map(s => edged(`M0 0C${p(s * 13, 0)} ${p(s * 20, -14)} ${p(s * 17, -35)}C${p(s * 9, -30)} ${p(s * 4, -22)} 0 -10Z`, c.flower, d, 2)).join('') + edged(petal('point', 33, 17), c.light, d, 2);
    const leaves = [1, -1].map(s => edged(`M0 2C${p(s * 10, -4)} ${p(s * 30, -8)} ${p(s * 34, -38)}C${p(s * 26, -33)} ${p(s * 12, -26)} 0 -8Z`, c.leaf, d, 2) + brush([s * 3, -5, s * 14, -11, s * 24, -19, s * 29, -29], c.ground, 2, 0.8, 0.5)).join('');
    const bar = w === 2 ? '' : line('M50 101L50 86Q50 78 42 78L30 78M-1 50L14 50Q22 50 22 58L22 70', d, 8) + line('M50 101L50 86Q50 78 42 78L30 78M-1 50L14 50Q22 50 22 58L22 70', c.light, 4.4);
    return ground(c.ground) + bar + put(0, 100, 45, brush([0, 0, 0, -22, 0, -50, 0, -90], d, 7.4, 1, 1) + brush([0, 0, 0, -22, 0, -50, 0, -90], c.leaf, 4, 1, 1)) + put(26, 74, 45, leaves) + put(58, 42, 45, head)
      + atA(edged('M-20 -20H20V20H-20Z', c.light, d, 2.6) + round(4, edged(petal('heart', 17, 15), c.flower, d, 1.4)) + dot(0, 0, 3.4, d))
      + atC(edged('M0 -21L21 0L0 21L-21 0Z', c.leaf, d, 2.4) + edged('M-8 -8H8V8H-8Z', c.light, d, 1.8)) + sides(edged('M-13 -13H13V13H-13Z', c.leaf, d, 2.4) + edged('M0 -9L9 0L0 9L-9 0Z', c.flower, d, 1.6));
  });

add('lemon-grove', 'Lemon grove', 'botanical', 'Kitchen backsplash or outdoor counter wall; lemons ring a blossom on every four tiles.', 3,
  'ground:Warm white:#f5f0e1|lemon:Lemon:#e8bd3a|shade:Amber:#c98a27|leaf:Leaf green:#5f8a56|dark:Deep green:#2f5a45|blue:Cobalt:#2f5596', ['orange:Oranges:#f5efe0,#dd8a3a,#b45a26,#66895a,#34563f,#31547f', 'blue:All blue:#f2f2ec,#9bb5d8,#5c82bb,#6f93c6,#25477f,#25477f'], QUARTER, (c, w) => {
    const fruit = edged('M0 24C-4 24 -6 21 -9 19C-20 12 -20 -10 -9 -17C-5.5 -19.5 -5 -25 0 -25.5C5 -25 5.5 -19.5 9 -17C20 -10 20 12 9 19C6 21 4 24 0 24Z', c.lemon, c.dark, 1.5) + fill('M9 -17C20 -10 20 12 9 19C6 21 4 23 0 23.2C10 14 14 -4 9 -17Z', c.shade) + brush([4, 17, 9, 8, 8, -6, 3, -14], c.shade, 3.4, 0.3, 0.2) + brush([-3, 14, 0, 6, 0, -2, -2, -9], c.shade, 1.8, 0.4, 0.2) + brush([-11, 8, -14, 1, -13, -6, -9, -12], c.shade, 1.6, 0.4, 0.3);
    const big = (L: number, W: number) => leaf(L, W, c.leaf, c.dark, c.ground), blossom = (k: number, L: number) => round(k, edged(petal('round', L, L * 0.62), c.ground, c.blue, 1.5) + brush([0, -L * 0.25, 0, -L * 0.4, 0, -L * 0.5, 0, -L * 0.66], c.blue, 1.8)) + dot(0, 0, L * 0.27, c.lemon) + round(8, dot(0, -L * 0.27, 1, c.shade));
    return ground(c.ground) + turned(brush([4, 96, 14, 72, 24, 66, 34, 66], c.dark, 3, 0.9, 0.8) + put(12, 74, 6, big(38, 17)) + put(27, 86, 74, big(46, 19)) + put(34, 63, -34, big(33, 15)) + put(52, 48, w === 1 ? 225 : 45, fruit) + put(69, 36, 78, big(24, 12)) + put(64, 31, 8, big(24, 12)))
      + atA(round(8, fill(petal('point', 30, 11), c.leaf), 22.5) + blossom(8, 21)) + atC(round(4, big(24, 12), 45) + (w === 2 ? blossom(4, 17) : blossom(8, 15)))
      + sides(round(2, put(0, -4, 0, fill(petal('point', 20, 9), c.leaf) + brush([0, -3, 0, -7, 0, -11, 0, -16], c.dark, 2.2))) + round(2, dot(0, -9, 3, c.blue), 90) + dot(0, 0, 2.6, c.blue));
  }, 'garland-border');

add('half-moon', 'Half moon', 'modern', 'Powder room floor or a bar front; bows and split moons wander over sixteen tiles, and the turns may be changed freely.', 4,
  'ground:Shell:#ece4d6|one:Clay pink:#c98d74|two:Deep teal:#2f5a5e|three:Mustard:#cf9d42', ['mono:Ink and stone:#e9e5dc,#a8a59c,#33373b,#6f7475', 'green:Greens:#e8e6d6,#8fa583,#2f4d3f,#c3b26b'], [[0, 1, 1, 0], [3, 2, 2, 3], [3, 2, 0, 1], [0, 1, 3, 2]], (c, w) => {
    // Every edge is crossed by the same wide band, 20 to 80, so any turn fits any other: a bow round A, and a half moon on each of the two edges it leaves.
    const [band, bow, one, other] = [[c.two, c.three, c.one, c.ground], [c.one, c.two, c.ground, c.three], [c.two, c.ground, c.three, c.one], [c.three, c.ground, c.two, c.one]][w];
    const half = (k: string) => dot(0, 0, 30, band) + fill('M-22 5H22A22 22 0 0 1 -22 5Z', k), crescent = 'M49.8 95.6A33 33 0 0 0 4.4 50.2A90 90 0 0 1 49.8 95.6Z';
    return ground(c.ground) + put(0, 100, 0, dot(0, 0, 80, band) + dot(0, 0, 20, c.ground)) + fill(crescent, bow) + put(50, 0, 0, half(one)) + put(100, 50, 90, half(other));
  });

// --- Whole on each tile ---
add('canal-posy', 'Canal posy', 'blue-white', 'Fireplace or kitchen wall; use it on every tile, or scatter it among plain white.', 3,
  'ground:Milk white:#eef1ed|deep:Deep blue:#1e3b79|mid:Mid blue:#4c73b0|wash:Blue wash:#abc0db', ['manganese:Manganese purple:#f2eee9,#4a2f4c,#7e5b7f,#c5afc3', 'sepia:Sepia:#f3ecdc,#4d3524,#8a6544,#cfb591'], SAME, (c, w) => {
    const bloom = (k: number, L: number, W: number) => round(k, painted('round', L, W, c.wash, c.mid, c.ground, c.deep, 1.1)) + dot(0, 0, L * 0.26, c.deep) + dot(0, 0, L * 0.1, c.ground), lf = (x: number, y: number, a: number, L: number, s: number, t = c.mid) => put(x, y, a, bent(L, L * 0.48, t, s));
    const spray = brush([50, 77, 49, 66, 50, 58, 50, 50], c.deep, 2.6, 0.9, 0.7) + brush([50, 72, 42, 66, 36, 60, 34, 50], c.deep, 2, 0.8, 0.5) + brush([50, 72, 58, 66, 64, 60, 66, 50], c.deep, 2, 0.8, 0.5) + lf(48, 71, -62, 17, 1) + lf(52, 71, 62, 17, -1) + lf(41, 64, -88, 13, 1, c.wash) + lf(59, 64, 88, 13, -1, c.wash) + lf(49, 62, -24, 13, -1) + lf(51, 62, 24, 13, 1) + brush([44, 79, 48, 76, 52, 76, 56, 79], c.deep, 2.2)
      + [put(33, 48, -28, tulip(15, 13, c.wash, c.mid, c.ground, c.deep)) + put(67, 48, 28, tulip(15, 13, c.wash, c.mid, c.ground, c.deep)) + put(50, 41, 0, bloom(8, 15, 10)), put(33, 47, 0, bloom(6, 9.5, 8)) + put(67, 47, 0, bloom(6, 9.5, 8)) + put(50, 49, 0, tulip(25, 20, c.wash, c.mid, c.ground, c.deep)), put(33, 49, -30, edged(frill(16, 15, 5), c.wash, c.deep, 1.1)) + put(67, 49, 30, edged(frill(16, 15, 5), c.wash, c.deep, 1.1)) + put(50, 40, 0, round(8, edged(frill(15, 11, 3), c.wash, c.deep, 1.1)) + dot(0, 0, 4.4, c.deep))][w];
    return ground(c.ground) + hoop(50, 50, 40, c.deep, 1.6) + hoop(50, 50, 43.5, c.mid, 1) + spray + middles(fill('M0 -5L5 0L0 5L-5 0Z', c.deep))
      + corners(dot(0, 0, 11, c.deep) + round(4, dot(0, -7, 2, c.ground), 45) + dot(0, 0, 2.4, c.ground) + round(4, fill(petal('ogee', 28, 11), c.mid) + brush([4, -13, 11, -14, 14, -20, 9, -23], c.deep, 2.6, 0.7, 0.8) + brush([-4, -13, -11, -14, -14, -20, -9, -23], c.deep, 2.6, 0.7, 0.8), 45) + round(4, dot(0, -16, 1.9, c.deep) + brush([0, -20, 0, -24, 0, -28, 0, -34], c.mid, 2.4)));
  }, 'canal-border');

add('patio-rosette', 'Patio rosette', 'majolica', 'Stair risers, sink splash or a table top; whole on each tile, so any number of tiles works out.', 4,
  'ground:Tin white:#f4ecda|blue:Cobalt:#23448a|pale:Pale blue:#89a7cb|gold:Honey yellow:#e0a637|red:Terracotta:#b5502d|green:Leaf green:#5a8152', ['blue:Blue and white:#f2efe5,#203f80,#a9bfda,#88a6cf,#3c63a4,#5d83b9', 'garden:Green and gold:#f3ecd8,#2f5a45,#a5bd98,#dcab43,#b9743a,#6c8f5c'], SAME, (c, w) => {
    const k = [8, 8, 6, 8][w], kind = (['round', 'ogee', 'heart', 'heart'] as Kind[])[w], W = [22, 22, 32, 26][w];
    return ground(w === 3 ? c.pale : c.ground) + put(50, 50, 0, round(4, brush([0, -20, 4, -40, 22, -40, 20, -30], c.green, 3, 0.9, 0.5) + brush([0, -20, -4, -40, -22, -40, -20, -30], c.green, 3, 0.9, 0.5) + put(10, -36, 50, bent(13, 7, c.green, 1)) + put(-10, -36, -50, bent(13, 7, c.green, -1))))
      + corners(round(8, painted('ogee', 33, 17, c.gold, c.red, c.ground, c.blue, 1.4)) + dot(0, 0, 12, c.blue) + round(8, dot(0, -8, 1.8, c.ground)) + dot(0, 0, 4, c.gold))
      + middles(round(2, fill(petal('point', 17, 11), c.blue) + fill(petal('point', 11, 4.6), c.pale)) + round(2, dot(0, -7, 2.4, c.red), 90))
      + put(50, 50, 0, round(k, painted('point', 36, 15, c.green, c.blue, c.pale, c.blue, 1), 180 / k) + round(k, painted(kind, 34, W, w === 3 ? c.ground : c.blue, w === 3 ? c.red : c.pale, c.ground, c.blue, 1.4)) + dot(0, 0, 11, c.gold) + round(8, dot(0, -11, 2, c.blue)) + dot(0, 0, 5.4, c.red) + dot(-1.4, -1.6, 1.4, c.ground));
  }, 'garland-border');

add('chapel-cross', 'Chapel cross', 'encaustic', 'Entry, laundry or bathroom floor; whole on each tile, easy to start from a doorway.', 3,
  'ground:Limestone:#e5dcc8|dark:Iron:#3d4245|mid:Sage:#96a38d|warm:Tile red:#a14f38', ['blue:Blue and sand:#eae2cf,#2f4d6b,#93a9b5,#c08c45', 'plum:Plum and grey:#ebe5dc,#4d3a45,#aea6a4,#9b5a55'], SAME, (c, w) => {
    const arm = fill('M0 0C3.6 -5 4 -11 3.4 -17C8.6 -21 11 -27 9.6 -35C6.6 -33 4.4 -34 2.8 -38C3.6 -43 2.4 -47 0 -50C-2.4 -47 -3.6 -43 -2.8 -38C-4.4 -34 -6.6 -33 -9.6 -35C-11 -27 -8.6 -21 -3.4 -17C-4 -11 -3.6 -5 0 0Z', c.dark) + fill(petal('point', 17, 4.6), c.ground).replace('<path', '<path transform="translate(0 -18)"');
    return ground(w === 1 ? c.mid : c.ground) + put(50, 50, 0, round(4, fill(petal('ogee', 57, 30), w === 1 ? c.ground : c.mid) + fill(petal('ogee', 48, 23), c.warm) + fill(petal('point', 32, 6), c.ground), 45) + round(4, arm) + dot(0, 0, 11, c.warm) + dot(0, 0, 8, c.ground) + (w === 2 ? fill(star(8, 7, 3.4), c.dark) : round(4, fill(petal('heart', 7.4, 6.4), c.dark))))
      + corners(fill('M0 -25C5 -14 14 -5 25 0C14 5 5 14 0 25C-5 14 -14 5 -25 0C-14 -5 -5 -14 0 -25Z', c.dark) + fill('M0 -17C3.5 -9.5 9.5 -3.5 17 0C9.5 3.5 3.5 9.5 0 17C-3.5 9.5 -9.5 3.5 -17 0C-9.5 -3.5 -3.5 -9.5 0 -17Z', c.ground) + dot(0, 0, 4.4, c.warm));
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
    const palm = (a: string, b: string, e: string) => round(4, fill(petal('ogee', 36, 15), a) + fill(petal('point', 25, 6), b) + brush([4, -14, 13, -15, 18, -22, 12, -25], e, 3.2, 0.7, 0.8) + brush([-4, -14, -13, -15, -18, -22, -12, -25], e, 3.2, 0.7, 0.8)) + (w === 2 ? round(4, fill(petal('point', 19, 9), a), 45) : round(4, dot(0, -11, 2.6, e), 45)) + dot(0, 0, 6.4, e) + dot(0, 0, 2.8, b);
    return ground(c.light) + fill(s, c.deep) + corners(w === 1 ? palm(c.gold, c.light, c.deep) : palm(c.deep, c.light, c.gold)) + put(50, 50, 0, palm(w === 1 ? c.light : c.gold, c.deep, w === 1 ? c.gold : c.green)) + beside([line(s, c.dark, 4.4), line(s, w === 1 ? c.gold : c.green, 1.8)]);
  });

add('olive-trail', 'Olive trail', 'botanical', 'Kitchen or bath wall; an olive branch climbs slantwise from tile to tile; good for a whole wall.', 3,
  'ground:Plaster:#eeeadd|leaf:Olive leaf:#7f8e63|dark:Deep olive:#4c5c42|fruit:Ripe olive:#574559|stem:Bark:#75654c', ['blue:Blue on white:#eff1ec,#7f9fc8,#2f5596,#1f3b75,#4a70ae', 'night:Night garden:#2b3a3b,#8fa58a,#5d7a68,#d9b36a,#b8a27c'], SAME, (c, w) => {
    // One branch climbs slantwise over the tile and comes back a tile higher. Leaves in pairs all along it, olives in clusters on their own stalk.
    const lv = (x: number, y: number, a: number, L: number) => put(x, y, a, leaf(L, L * 0.27, c.leaf, c.dark, c.ground)), stem = line('M40 112C58 95 56 74 80 60C104 46 122 29 140 12', c.stem, 3.2);
    const one = (x: number, y: number, a: number) => put(x, y, a, fill('M0 0C7.6 0 8 -15 0 -15.4C-8 -15 -7.6 0 0 0Z', c.fruit) + brush([-2.8, -4.4, -4, -7.4, -3.6, -10, -1.8, -12.2], c.stem, 1.7, 0.6, 0.4));
    const bunch = (x: number, y: number, a: number, more: boolean) => put(x, y, a, brush([0, 0, 1, -4, 0, -8, 0, -13], c.stem, 2, 1, 0.9) + one(-4, -7, -44) + one(4.4, -8, 40) + (more ? one(0, -11, -2) : ''));
    const parts = [stem, ...([[50, 101, -22, 34], [54, 95, 88, 36], [60, 80, -40, 38], [66, 71, 98, 38], [77, 62, -14, 38], [91, 53, 108, 36], [97, 49.6, -30, 36], [111, 39, 88, 34], [115, 35.6, -14, 34], [128, 23.6, 100, 34]]).map(([x, y, a, L]) => lv(x, y, a, L)), bunch(79, 60.6, 166, true), ...(w ? [bunch(105, 44, 20, true)] : []), bunch(121, 30, 160, w !== 1), ...(w === 2 ? [bunch(57, 88, -62, true)] : [])];
    return ground(c.ground) + beside(parts);
  });

add('fern-lattice', 'Fern lattice', 'botanical', 'Garden room, bath wall or powder room; a diagonal trellis that makes a small room look taller.', 3,
  'ground:Cream:#f0ebda|leaf:Fern:#6d9068|dark:Forest:#35563f|flower:Coral:#c9694f|heart:Straw:#e2b553', ['blue:Blue and white:#eff1ec,#6e92c4,#27488a,#9db6d8,#27488a', 'dusk:Dusk:#e9e0d4,#9a8f7a,#5a5348,#a4596a,#d9b06a'], SAME, (c, w) => {
    const frond = Array.from({ length: 7 }, (_, i) => { const y = -17 - i * 5.6, L = 17 * Math.sin(Math.PI * (0.32 + i * 0.09)); return put(0, y, 52, leaf(L, 5.4, c.leaf, c.dark)) + put(0, y, -52, leaf(L, 5.4, c.leaf, c.dark)); }).join('') + brush([0, -8, 0, -25, 0, -42, 0, -64], c.dark, 2.6, 0.9, 0.5);
    const bloom = (L: number, k: number) => round(k, painted(w === 1 ? 'heart' : 'round', L, L * (k === 5 ? 0.86 : 0.62), c.flower, c.heart, c.ground, c.dark, 1.2)) + dot(0, 0, L * 0.24, c.dark) + round(6, dot(0, -L * 0.3, 1, c.heart));
    return ground(c.ground) + corners(round(4, frond, 45)) + put(50, 50, 0, round(8, fill(petal('point', 24, 9), c.leaf), 22.5) + bloom(19, w === 2 ? 5 : 8)) + corners(bloom(15, 8)) + middles(round(4, fill(petal('point', 10, 5.4), c.dark)) + dot(0, 0, 2, c.heart));
  });

add('ginkgo-fall', 'Ginkgo fall', 'arts-crafts', 'Bath wall, fireplace or tub surround; leaves drift over the joints in matte gold on dark.', 3,
  'ground:Dark teal:#2d4a4a|leaf:Old gold:#c9a04c|tone:Bronze:#a07632|line:Night:#1c3031|light:Pale gold:#e6cd8c', ['sage:Sage and cream:#e8e2ca,#8fa07a,#6f8462,#4a5a45,#b9c4a0', 'rust:Rust and sand:#e6d6b8,#b8683a,#8f4a2a,#4e2f22,#dd9f68'], SAME, (c, w) => {
    const fan = (s: number) => { const q = (x: number, y: number) => p(x * s, y * s), d = `M0 0C${q(3, -10)} ${q(12, -13)} ${q(26, -15)}C${q(29, -18)} ${q(27, -22)} ${q(25, -24)}C${q(24, -29)} ${q(20, -31)} ${q(17, -32)}C${q(14, -36)} ${q(8, -37)} ${q(4, -36)}C${q(3, -32)} ${q(1.4, -27)} ${q(0, -20)}C${q(-1.4, -27)} ${q(-3, -32)} ${q(-4, -36)}C${q(-8, -37)} ${q(-14, -36)} ${q(-17, -32)}C${q(-20, -31)} ${q(-24, -29)} ${q(-25, -24)}C${q(-27, -22)} ${q(-29, -18)} ${q(-26, -15)}C${q(-12, -13)} ${q(-3, -10)} 0 0Z`;
      const vein = (a: number, from: number, to: number, k: string, wide: number) => put(0, 0, a, brush([0, -from * s, 0, -(from + 5) * s, 0, -(to - 5) * s, 0, -to * s], k, wide, 0.5, 0.4));
      return brush([0, -2, 0, 9 * s, 3 * s, 17 * s, 12 * s, 24 * s], c.light, 3, 0.8, 0.9) + edged(d, c.leaf, c.line, 1.5) + [-1, 1].map(k => vein(k * 14, 12, 33, c.light, 2) + vein(k * 25, 13, 32, c.tone, 2.4) + vein(k * 37, 13, 30, c.light, 2)).join(''); };
    // Middle of the leaf, its turn and its size. The third set is moved a little, so that no stem runs along a joint.
    const set = [[[22, 20, 24, 0.8], [74, 36, -62, 0.76], [28, 72, 158, 0.76], [79, 86, 62, 0.8]], [[25, 24, -20, 0.84], [76, 30, 200, 0.84], [22, 76, 118, 0.7], [72, 80, -52, 0.84]], [[20, 24, 8, 0.72], [70, 24, 34, 0.72], [44, 74, -22, 0.92], [92, 70, 186, 0.7]]][w];
    return ground(c.ground) + beside(set.map(([x, y, a, s]) => put(x + [0, 0, -2][w], y, a, `<g transform="translate(0 ${n(16 * s)})">${fan(s)}</g>`)));
  });

add('leaf-lens', 'Leaf lens', 'modern', 'Backsplash or shower wall; circles of leaves in two tones, crisp and easy to line up.', 4,
  'ground:Soft white:#f0ede4|leaf:Eucalyptus:#7c9a8b|dark:Pine:#31564e|dot:Brass:#c79a4b', ['blue:Blues:#eef0ee,#7f9fbe,#2c4a6e,#c97f5a', 'clay:Clay:#f1e8db,#d09a7c,#8f4a35,#3f5551'], SAME, (c, w) => {
    const lens = fill(petal('point', 70.71, 24), c.leaf) + fill(half(70.71, 24), c.dark), two = w === 1 ? lens + brush([0, -14, 0, -28, 0, -44, 0, -57], c.ground, 2.6, 0.6, 0.6) : lens;
    return ground(w === 3 ? c.dark : c.ground) + (w === 3 ? corners(round(4, fill(petal('point', 70.71, 24), c.ground) + fill(half(70.71, 24), c.leaf), 45)) : corners(round(4, two, 45))) + (w === 2 ? corners(round(4, fill(petal('point', 50, 14), c.leaf))) + put(50, 50, 0, round(4, fill(petal('point', 50, 14), c.leaf))) : middles(dot(0, 0, 7, c.dot) + (w === 1 ? dot(0, 0, 3, c.ground) : ''))) + (w === 2 ? corners(dot(0, 0, 6, c.dot)) + put(50, 50, 0, dot(0, 0, 6, c.dot)) : '');
  });

// --- Free turns: sixteen tiles make the figure. Only the middle of each edge is crossed, or all four edges are alike. ---
/** Twelve tiles make one loop with four lobes, and small circles stand between. */
const LOOPS: TilePattern['turns'] = [[0, 1, 0, 1], [3, 1, 0, 2], [0, 2, 3, 1], [3, 2, 3, 2]];

add('garden-walk', 'Garden walk', 'botanical', 'Kitchen or sunroom wall; a rose on every tile and one waving vine through them all, so a tile may lie any way round.', 3,
  'ground:Cream:#f2ecdb|stem:Vine:#5d7a52|leaf:Leaf green:#7b9a68|dark:Deep green:#3d5f46|flower:Dusty rose:#c7776a|heart:Straw:#e4b85a', ['blue:Blue and white:#eff1ec,#355c9e,#8fabd0,#27488a,#5f86be,#dfe6ea', 'gold:Night and gold:#28383c,#8a9a74,#9fb08a,#5f7a66,#d9a24a,#f0e2bd'], LOOPS, (c, w) => {
    // The stems cross every joint at the same slant, so a wave runs on through the wall whichever way a tile lies; two buds and two pairs of leaves tell the turns apart.
    const lf = (x: number, y: number, a: number, L: number) => put(x, y, a, leaf(L, L * 0.46, c.leaf, c.dark, c.ground));
    const flower = (k: number, L: number) => round(k, painted('heart', L, L * (k === 5 ? 1.04 : 0.84), c.flower, c.heart, c.ground, c.dark, 1.2)) + dot(0, 0, L * 0.24, c.heart) + round(5, dot(0, -L * 0.32, 1.1, c.dark));
    const stem = line('M-3 -53L0 -50', c.stem, 2.6) + brush([0, -50, 11, -39, 17, -25, 0, -8], c.stem, 4.6, 0.56, 1);
    const bud = brush([10, -34, 15, -34, 19, -32, 24, -33], c.stem, 2.6, 1, 0.8) + put(23, -32.4, 42, bent(13, 7, c.leaf, 1) + bent(13, 7, c.leaf, -1) + edged(petal('ogee', 17, 13), c.flower, c.dark, 1.2));
    const arm = (i: number) => put(0, 0, i * 90, stem + (i % 2 === (w === 1 ? 2 : 0) ? bud + lf(11, -28, 98, 25) : lf(9, -36, 72, 27) + lf(11, -27, 112, 20)) + lf(8, -36, -94, 25));
    return ground(c.ground) + put(50, 50, 0, [0, 1, 2, 3].map(arm).join('') + round(w === 2 ? 5 : 4, leaf(29, 14, c.leaf, c.dark), 45) + flower([5, 6, 5][w], [21, 20, 23][w]));
  });

add('ribbon-run', 'Ribbon run', 'modern', 'Feature wall or floor; ribbons make loops over sixteen tiles, and the turns may be changed freely.', 3,
  'ground:Warm white:#efe9dc|ribbon:Marine:#2f4f6f|edge:Apricot:#d99a6c|dot:Clay:#b5583c', ['green:Moss:#ebe7d6,#4a5f45,#b7b27a,#a8632f', 'grey:Greys:#ecebe6,#55595c,#b1b0aa,#2c2f32'], LOOPS, (c, w) => {
    const band = (cx: number, cy: number) => hoop(cx, cy, 50, c.ribbon, 30) + (w === 1 ? hoop(cx, cy, 50, c.ground, 16) + hoop(cx, cy, 50, c.edge, 8) : w === 2 ? hoop(cx, cy, 56, c.ground, 3) + hoop(cx, cy, 50, c.edge, 3) + hoop(cx, cy, 44, c.ground, 3) : hoop(cx, cy, 50, c.edge, 9));
    return ground(c.ground) + band(0, 100) + band(100, 0) + put(20, 20, -45, fill(petal('point', 24, 13), c.dot)).replace('<path', '<path transform="translate(0 9)"') + put(80, 80, 135, fill(petal('point', 24, 13), c.dot)).replace('<path', '<path transform="translate(0 9)"');
  });

add('palace-strap', 'Palace strapwork', 'moorish', 'Entry floor or a tall wall; woven octagons with a star in each, and every tile may lie any way round.', 3,
  'ground:Lapis:#27497f|strap:Ivory:#efe6d1|edge:Night:#1d2740|gold:Honey:#cf953c|green:Jade:#4b8a78', ['clay:Clay:#a35637,#f0e4cd,#43261d,#dcae62,#6f7a5b', 'ivory:Ivory and grey:#e9e1d0,#6a7479,#3a4247,#b98d4f,#a9b0a8'], LOOPS, (c, w) => {
    // An octagon stands on every corner of the tile and reaches 60 out of it, so four of them cross in each tile, over and under by turns. Any turn fits.
    const strap = (d: string) => `<path d="${d}" fill="none" stroke="${c.edge}" stroke-width="9.6" stroke-linejoin="miter"/><path d="${d}" fill="none" stroke="${c.strap}" stroke-width="6.6" stroke-linejoin="miter"/>` + (w === 1 ? `<path d="${d}" fill="none" stroke="${c.gold}" stroke-width="1.8" stroke-linejoin="miter"/>` : '');
    const four = (d: string) => [0, 90, 180, 270].map(a => put(50, 50, a, strap(d))).join(''), cell = 'M-52 -10H-25L-15 0L-25 10H-52Z';
    const cells = round(4, fill(cell, c.green) + (w === 2 ? '' : fill('M-50 -4.6L-28 0L-50 4.6Z', c.strap)));
    const rose = fill(star(8, 34, 24.5), c.edge) + fill(star(8, 31, 22.4), [c.gold, c.strap, c.gold][w]) + fill(star(8, 23.5, 16.6, 22.5), c.edge) + (w === 2 ? round(8, fill(petal('ogee', 21, 9), c.strap)) + round(8, fill(petal('point', 14, 4), c.gold)) : round(8, fill(petal('point', 20.5, 8.4), w ? c.gold : c.strap), 22.5) + round(8, fill(petal('point', 13, 5), c.green)));
    return ground(c.ground) + corners(rose + dot(0, 0, 4.4, c.edge) + dot(0, 0, 2.4, c.gold)) + put(50, 50, 0, cells + fill('M0 -15L15 0L0 15L-15 0Z', c.edge) + fill(star(4, 9, 3.4, 45), c.gold)) + four('M-54 -10H-25.15L10 25.15V54') + four('M-21 -5.85L-9.3 5.85');
  });

add('fan-court', 'Fan court', 'encaustic', 'Hall or porch floor; overlapping fans turn four ways, so sixteen tiles pass before it repeats.', 3,
  'ground:Bone:#e8dfcc|dark:Slate blue:#3f5566|mid:Mist:#9db4b8|warm:Terracotta:#c06f4a', ['green:Green:#e9e4d2,#365245,#a7b598,#c39a4f', 'black:Black and cream:#ece4d2,#35322e,#b7a88e,#8f4a35'], [[0, 1, 1, 0], [3, 2, 2, 3], [3, 2, 0, 1], [0, 1, 3, 2]], (c, w) => {
    // Every edge meets the rings at the same steps from either end, so any turn fits any other.
    const fan = (x: number, y: number) => put(x, y, 0, dot(0, 0, 80, c.dark) + dot(0, 0, 74, c.ground) + dot(0, 0, 26, c.dark) + dot(0, 0, 20, w === 1 ? c.mid : c.warm));
    const out = (from: number, d: string, k: string) => fill(d, k).replace('<path', `<path transform="translate(0 -${from})"`), ribs = w === 2 ? [11.25, 33.75, 56.25, 78.75] : [9, 27, 45, 63, 81];
    const flutes = (x: number, y: number, a: number) => put(x, y, a, ribs.map((t, i) => put(0, 0, t, out(29, petal(w === 1 ? 'point' : 'round', 42, w === 2 ? 18.5 : 14.6), i % 2 ? c.dark : c.mid) + out(35, petal('point', 27, 6.4), c.ground))).join(''));
    return ground(w === 1 ? c.mid : c.warm) + fan(100, 0) + flutes(100, 0, 180) + fan(0, 100) + flutes(0, 100, 0);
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
    const frame = rails([[0, 8, c.deep], [10.5, 1.8, c.mid], [86, 1.8, c.mid], [90, 10, c.deep]], corner), flower = round(8, w ? edged(frill(15, 11, 3), c.wash, c.deep, 1.1) : painted('round', 14, 9, c.wash, c.mid, c.ground, c.deep, 1.1)) + dot(0, 0, 4, c.deep) + dot(0, 0, 1.6, c.ground), lf = (x: number, y: number, a: number, L: number, s: number, k = c.mid) => put(x, y, a, bent(L, L * 0.5, k, s));
    if (corner) return ground(c.ground) + frame + line('M44 7C47 3.4 48 2 50 0C40 11 31 23 31 40C31 57 42 68 56 68C74 68 72 41 86 41C92 41 96 46.4 100 50C103 52.6 106 55.5 110 58.6', c.deep, 2.8) + brush([66, 64, 68, 56, 64, 54, 58, 46], c.deep, 2.2, 0.9, 0.6) + lf(38, 17, -62, 14, 1) + lf(34, 24, 62, 15, -1) + lf(32, 47, -52, 13, 1, c.wash) + lf(38, 60, 214, 15, 1) + lf(50, 67, 128, 14, -1) + lf(72, 55, 112, 17, 1) + lf(80, 43, -28, 15, -1) + lf(88, 41, 12, 12, 1, c.wash) + put(55, 41, 0, flower);
    return ground(c.ground) + frame + line('M-10 41.4C-6 44.5 -3 47.4 0 50C10 58.8 16 68 25 68C40 68 60 32 75 32C84 32 90 41.2 100 50C103 52.6 106 55.5 110 58.6', c.deep, 2.8) + brush([38, 58, 34, 46, 28, 44, 25, 42], c.deep, 2.2, 0.9, 0.6) + brush([62, 42, 66, 54, 72, 56, 75, 58], c.deep, 2.2, 0.9, 0.6) + put(25, 38, 0, flower) + put(75, 62, 0, flower)
      + lf(16, 65, -130, 14, 1) + lf(33, 66, 140, 14, -1) + lf(46, 53, 112, 17, 1) + lf(54, 47, -68, 17, 1) + lf(84, 35, 50, 14, 1) + lf(67, 34, -40, 14, -1) + lf(8, 57, 38, 13, 1, c.wash) + lf(92, 43, 218, 13, 1, c.wash);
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

/** One square tile as SVG text. A way past the last one starts again at the first. Colors that are not given, or are no #rrggbb, stay as they are in the library. */
export function patternSvg(id: string, way = 0, colors: Record<string, string> = {}): string {
  const found = ALL.find(a => a.info.id === id); if (!found) throw new Error(`There is no tile pattern "${id}".`);
  const { info, draw } = found, c = Object.fromEntries(info.colors.map(k => { const own = colors[k.key]; return [k.key, own && /^#[0-9a-f]{6}$/i.test(own) ? own.toLowerCase() : k.hex]; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">${draw(c, ((Math.trunc(way) % info.ways) + info.ways) % info.ways)}</svg>`;
}
