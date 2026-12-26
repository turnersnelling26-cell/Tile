// One peony, seen a little from the side: ours, from how the flower grows. A tight ruffled heart lies in a bowl of cupped petals, and broad guard petals have fallen open round it.
// Every petal sweeps to one foot below the middle. Its sides are calm; only its lip is ruffled, in round lobes of uneven width with a sharp notch between two of them.
import { design, type P, type Piece } from './geoArt.ts';
import { leaf, RAD, type Petal, type Role } from './bloomForms.ts';
import { curve, hash, lerp, Sheet, smooth } from './pictureArtSheet.ts';
import { cutEach } from './tight.ts';

export type Shape = { /** Bends to its left by this share of its length. */ bend?: number; lobes?: number; /** How deep the notches of the lip are, in inches of a flower 30 across. */ deep?: number; /** Where the calm sides end: 0 at the foot, 1 at the tip. */ sides?: number; /** How slowly it widens from its root. */ slim?: number; /** Lifts one corner of the lip above the other. */ tilt?: number; /** Draws the middle of the lip in, as a rim does that is nearest to us. */ sag?: number };
export function ruffled([x0, y0]: P, deg: number, long: number, wide: number, seed: number, { bend = 0, lobes = 4, deep = 0.05, sides = 0.7, slim = 1, tilt = 0, sag = 0 }: Shape = {}): P[] {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD);
  // The middle line is a bow; what lies beside it is set off square to that.
  const put = (t: number, o: number): P => { const u = t * long, v = bend * long * t * t, d = Math.atan(2 * bend * t), a = u - o * Math.sin(d), b = v + o * Math.cos(d); return [x0 + a * c - b * s, y0 + a * s + b * c]; };
  const half = (t: number) => wide / 2 * Math.sin(Math.PI / 2 * t) ** slim, N = 24, side = (k: 1 | -1) => Array.from({ length: N }, (_, i): P => put(i / N * sides, k * half(i / N)));
  const at = [0]; for (let i = 0; i < lobes; i++) at.push(at[i] + lerp(0.45, 1.75, hash(seed, i, 1))); const all = at[lobes];
  const lip = Array.from({ length: 81 }, (_, i): P => {
    const q = i / 80, a = Math.PI * q; let k = 0; while (k < lobes - 1 && q * all > at[k + 1]) k++;
    const u = (q * all - at[k]) / (at[k + 1] - at[k]), lobe = Math.sin(Math.PI * u) ** 0.62, cut = lerp(hash(seed, k, 3), hash(seed, k + 1, 3), u), d = 1.3 * deep * ((lobe - 1) * lerp(0.2, 1.7, cut) + 0.5) * smooth(0, 0.1, q) * smooth(1, 0.9, q);
    const x = Math.cos(a), o = wide / 2 * Math.sign(x) * Math.abs(x) ** 0.86, t = sides + (1 - sides) * Math.sin(a) ** 0.72 * (1 - sag * Math.sin(a) ** 2) + tilt * x * Math.sin(a) ** 0.5;
    return put(t + d / long * (0.35 + 0.65 * Math.sin(a)), o + d * Math.cos(a));
  });
  return [...side(1), ...lip, ...side(-1).reverse().slice(0, -1)];
}

/** A petal that has fallen open towards us: a calm upper edge, and under it a lip in lobes. */
function saucer(edge: P[], under: P[], seed: number, lobes: number, deep = 0.06): P[] {
  const top = curve(edge), low = curve([edge.at(-1)!, ...under, edge[0]], false, 16), n = low.length - 1;
  return [...top.slice(0, -1), ...low.map(([x, y], i): P => { const q = i / n, k = Math.min(lobes - 1, Math.floor(q * lobes)), u = q * lobes - k, d = deep * ((Math.sin(Math.PI * u) ** 0.62 - 1) * lerp(0.3, 1.6, lerp(hash(seed, k, 3), hash(seed, k + 1, 3), u)) + 0.5) * smooth(0, 0.12, q) * smooth(1, 0.88, q), l = Math.hypot(x, y) || 1; return [x + x / l * d, y + y / l * d]; }).slice(0, -1)];
}

/** The flower from its last petal to its first, about 2 across, y up, 0, 0 in its middle. */
export const peonyOne = (way = 1): Petal[] => way > 1 ? flowerOf(way, 3, 0.03) : flowerOf(1, 0, 0);
/** The same with its petals turned by up to so many degrees and longer or shorter by up to such a share. */
export function flowerOf(way: number, turned: number, sized: number): Petal[] {
  const F: P = [0.04, -0.5], C: P = [0.02, -0.08], j = (k: number, most: number) => (2 * hash(way, k, 7) - 1) * most;
  let n = 0; const one = (r: Role, from: P, deg: number, long: number, wide: number, more: Shape = {}): Petal => { n++; return { r, p: ruffled(from, deg + j(n, turned), long * (1 + j(n + 40, sized)), wide * (1 + j(n + 80, sized)), way * 100 + n, more) }; };
  const G: P = [0.05, -0.16], h = (r: Role, deg: number, long: number, wide: number, more: Shape = {}): Petal => one(r, G, deg, long, wide, { deep: 0.045, ...more });
  return [
    // guards behind: one very broad, the others less, none like the next
    one('inner', F, 109, 1.56, 1.12, { bend: -0.03, lobes: 5, deep: 0.085 }), one('back', F, 44, 1.36, 0.8, { bend: 0.1, lobes: 4, deep: 0.08 }), one('back', F, 154, 1.2, 0.8, { bend: -0.16, lobes: 4, deep: 0.085 }),
    one('back', F, 16, 1.06, 0.7, { bend: 0.2, lobes: 4, deep: 0.075 }), one('back', C, 292, 1.06, 0.76, { bend: 0.1, lobes: 4, deep: 0.065 }), one('back', C, 194, 1.2, 0.74, { bend: -0.1, lobes: 3, deep: 0.06 }),
    one('inner', C, 334, 1.2, 0.8, { bend: 0.12, lobes: 4, deep: 0.07 }), one('inner', C, 240, 1.1, 0.84, { bend: -0.08, lobes: 5, deep: 0.075 }),
    // the far side of the bowl
    one('skirt', F, 72, 1.32, 0.78, { bend: 0.05, lobes: 4, deep: 0.075 }), one('skirt', F, 124, 1.24, 0.72, { bend: -0.1, lobes: 4, deep: 0.075 }),
    // the heart: three petals stand up behind it, two pairs close about its middle from both sides, four are furled there, and two small cups lie before them
    h('inner', 128, 0.88, 0.5, { lobes: 3 }), h('inner', 54, 0.86, 0.5, { lobes: 3 }), h('back', 94, 0.9, 0.52, { lobes: 4 }),
    h('inner', 142, 0.8, 0.4, { bend: -0.42, lobes: 3 }), h('inner', 36, 0.78, 0.42, { bend: 0.42, lobes: 3 }),
    h('inner', 131, 0.68, 0.38, { bend: -0.42, lobes: 3 }), h('inner', 49, 0.64, 0.36, { bend: 0.42, lobes: 3 }), h('bud', 116, 0.67, 0.32, { bend: -0.24, lobes: 3 }), h('bud', 62, 0.65, 0.32, { bend: 0.26, lobes: 3 }), h('deep', 101, 0.61, 0.32, { bend: 0.2, lobes: 3 }), h('inner', 82, 0.5, 0.3, { bend: 0.34, lobes: 2 }),
    { r: 'back', p: saucer([[-0.02, 0.15], [0.12, 0.18], [0.24, 0.28], [0.32, 0.4]], [[0.36, 0.2], [0.26, 0.04], [0.08, -0.06]], way * 100 + 3, 3, 0.035) },
    { r: 'inner', p: saucer([[-0.28, 0.38], [-0.2, 0.25], [-0.06, 0.17], [0.12, 0.17]], [[0.12, 0], [-0.08, -0.08], [-0.26, 0.08]], way * 100 + 2, 3, 0.035) },
    // the near side of the bowl
    one('skirt', F, 151, 1.1, 0.54, { bend: -0.33, lobes: 4, deep: 0.055, slim: 0.9 }), one('skirt', F, 33, 1.04, 0.48, { bend: 0.32, lobes: 3, deep: 0.055, slim: 0.9 }),
    one('back', F, 52, 0.56, 0.46, { bend: 0.24, lobes: 3 }), one('inner', F, 114, 0.54, 0.62, { bend: -0.14, lobes: 4, deep: 0.045, slim: 0.9 }),
    // two that have fallen towards us, one half over the other: they hold the bowl and hide the foot where all the others meet
    { r: 'front', p: saucer([[0.1, -0.56], [0.3, -0.42], [0.5, -0.27], [0.62, -0.1]], [[0.68, -0.3], [0.56, -0.52], [0.26, -0.7], [-0.02, -0.66]], way * 100 + 1, 4) },
    { r: 'front', p: saucer([[-0.68, -0.08], [-0.54, -0.26], [-0.24, -0.42], [0.12, -0.46], [0.36, -0.4]], [[0.3, -0.6], [0.04, -0.8], [-0.34, -0.74], [-0.66, -0.42]], way * 100, 4) },
  ];
}

// ---------------------------------------------------------------- the panel
/** Stones by what a petal is in the flower, like light falling into it: the cup that is nearest is white, what lies in it or behind it is blush, and the furled heart is rose. */
const STONES: Partial<Record<Role, string>> = { front: 'alba', inner: 'blushveined', back: 'blush', skirt: 'alba', bud: 'blush', deep: 'dustyrose', leaf: 'taupe', shade: 'mist' };
export const PETALS = ['alba', 'blushveined', 'blush', 'dustyrose'];
/** Half of what a flower may measure at most, so that no petal is longer than the 21 in or so a shop handles well; and how much larger it is painted. */
const MOST = 19, FINE = 1.4;
/** One great peony with its divided leaves on a calm ground; a long or very large surface gets more of them, each another drawing. */
export function peonyPanel(wide: number, high: number, way = 1, least = 0.5): Piece[] {
  // It is painted larger than it will be, on a finer grid, so that the small lobes of the heart keep their shape.
  const w = wide * FINE, h = high * FINE, sheet = new Sheet(w, h), R = Math.min(0.36 * Math.min(w, h), MOST * FINE), nx = Math.max(1, Math.round(w / (2.9 * R))), ny = Math.max(1, Math.round(h / (2.9 * R))), dx = w / nx, dy = h / ny;
  const spots = Array.from({ length: nx * ny }, (_, n) => { const i = n % nx, k = Math.floor(n / nx), many = nx * ny > 1 ? 1 : 0, o = (q: number) => 2 * hash(way, n, 50 + q) - 1; return { x: (i + 0.5) * dx - w / 2 + many * o(1) * 0.12 * dx, y: (k + 0.5) * dy - h / 2 + many * o(2) * Math.min(0.12 * dy, Math.max(0.5, dy / 2 - 1.18 * R)), turn: (way > 1 || n ? 10 * o(3) : 0) - 4, flip: hash(way, n, 54) < 0.5 && (way > 1 || n > 0), way: way + 31 * n }; });
  const laid = (s: typeof spots[number], p: P[]) => { const c = Math.cos(s.turn * RAD), d = Math.sin(s.turn * RAD); return p.map(([x, y]): P => { const X = (s.flip ? -x : x) * R, Y = -y * R; return [s.x + X * c - Y * d, s.y + X * d + Y * c]; }); };
  const lay = (s: typeof spots[number], list: Petal[]) => list.forEach(({ r, p }) => sheet.piece(STONES[r] ?? STONES.front!, laid(s, p)));
  // The ground: its few seams run on from the tips of the long leaves to the rim, each in an easy curve.
  // As far as a leaf reaches, its seam runs along its rib, out of sight.
  const large = Math.max(wide, high) > 44, around = spots.map(s => {
    const green = leaves(s.way), from = ([x, y]: P) => ({ a: Math.atan2(y - s.y, x - s.x), d: Math.hypot(x - s.x, y - s.y) }), rib = (k: number) => { const q = green[2 * k].p; return laid(s, Array.from({ length: TIP }, (_, i): P => { const u = q[TIP - i], v = q[(TIP + i) % q.length]; return [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]; })).map(from); };
    const seams = [...LONG.map(rib), ...laid(s, [...MEET, ...large ? MORE : []]).map(p => [from(p)])];
    return { s, green, seams: seams.filter((m, i) => seams.slice(0, i).every(o => Math.cos(o[0].a - m[0].a) < (large ? 0.97 : 0.93)) /* two side by side would leave a strip between them */) };
  }), ground = new Map<string, number>();
  for (let j = 0; j < sheet.ny; j++) for (let i = 0; i < sheet.nx; i++) {
    const x = sheet.x(i), y = sheet.y(j); let n = 0, d = Infinity; spots.forEach((s, k) => { const e = Math.hypot(x - s.x, y - s.y); if (e < d) { d = e; n = k; } });
    let near = 0, least = Infinity; const turn = 2 * Math.PI, at = Math.atan2(y - spots[n].y, x - spots[n].x);
    around[n].seams.forEach((m, k) => { const a = d >= m[0].d ? m[0].a + 0.22 * (d - m[0].d) / R : (m.find(o => o.d <= d) ?? m.at(-1)!).a, t = ((at - a) % turn + turn) % turn; if (t < least) { least = t; near = k; } });
    const key = `${n},${near}`; let l = ground.get(key); if (l === undefined) ground.set(key, l = sheet.add('dove')); sheet.lab[j * sheet.nx + i] = l;
  }
  for (const { s, green } of around) lay(s, green);
  for (const s of spots) lay(s, peonyOne(s.way));
  return sheet.cut(least * FINE, Math.max(0.9 * FINE ** 2, 0.0095 * R * R)).map(({ s, p }) => ({ s, p: p.map(([x, y]): P => [x / FINE, y / FINE]) }));
}
/** Leaves of a peony are divided: pointed leaflets from one stalk, the middle one the longest. They look out from under the flower where a corner is free. */
export function leaves(way: number): Petal[] {
  let n = 0; const one = (x: number, y: number, deg: number, long: number, wide: number, bend: number): Petal[] => { n++; const o = way > 1 ? 7 * (2 * hash(way, n, 71) - 1) : 0; return leaf([x, y], deg + o, long, wide, bend, 1.2); };
  return [
    one(-0.55, -0.66, 186, 0.8, 0.27, -0.18), one(-0.42, -0.5, 226, 1.12, 0.33, 0.16),
    one(0.36, 0.6, 76, 0.76, 0.27, -0.16), one(0.7, 0.44, 4, 0.7, 0.28, 0.18), one(0.6, 0.45, 42, 1.08, 0.32, 0.14),
    one(0.42, -0.5, -42, 1.12, 0.33, 0.16), one(-0.6, 0.4, 154, 0.78, 0.3, 0.16),
  ].flat();
}
/** Which of these end in a seam of the ground, and which point of its outline is the tip of a leaf. Other seams begin where two petals meet: at these places. */
const LONG = [1, 4, 5, 6], TIP = 34, MEET: P[] = [[0.06, 0.98], [1.0, 0.16], [0.12, -1.08], [-1.02, -0.36]], MORE: P[] = [[-0.62, 0.86], [0.1, 1.0], [-0.3, -1], [0.95, -0.5]];

/** Now and then two lines run together so close that a small hole would be left to the grout, or a point too thin to cut. Then it is drawn again a little tighter or looser, until it can be cut as it is. */
export function sound(w: number, h: number, draw: (least: number, soft: number) => Piece[]): Piece[] {
  let first: Piece[] | null = null;
  for (const [least, soft] of [[0.5, 0.36], [0.5, 0.5], [0.56, 0.36], [0.56, 0.5], [0.46, 0.4], [0.62, 0.45], [0.66, 0.36], [0.42, 0.5]]) {
    const drawn = draw(least, soft).filter(x => x.p.length > 2); first ??= drawn;
    const made = cutEach(design('b', w, h, '', drawn), 1000, 1 / 8, 1 / 4, 200 /* ground too long to handle is sawn when it is laid */); if (made && !made.fixes.spots && !made.fixes.dropped && !made.pieces.some(p => p.fragile)) return drawn;
  }
  return first!;
}
