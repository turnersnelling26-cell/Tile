// The bearded iris of bloomArt.ts and the bed it grows in: ours, from how the plant is made. Three petals stand up and lean together over the heart (standards), three hang down (falls), and
// on the neck of each fall lies a golden beard. The leaves are swords, and carry the eye from the floor to the top of the wall.
import type { P } from './geoArt.ts';
import { drawn, petal, RAD, ruffle, type Flower, type Petal } from './bloomForms.ts';
import { clamp, hash, lerp } from './pictureArtSheet.ts';

type Off = (n: number, most: number) => number;
/** Some look at us, some are turned aside, some are seen from the side or half open, a few from behind their shoulder, and a few are buds. */
export const iris: Flower = ({ rnd, off }, _, kind) => {
  const slim = lerp(0.94, 1.08, rnd(21)), bow = off(22, 0.14), nod = off(23, 0.09);
  // Each fall and standard leans a little its own way: what is far from the heart moves most.
  const to = ([x, y]: P): P => [x * slim + bow * (y - 0.5) * Math.abs(y - 0.5) * 1.6, y + nod * x * (y < 0.5 ? 1.4 : 0.5)];
  const pose = kind < 0.3 ? front : kind < 0.54 ? aside : kind < 0.72 ? side : kind < 0.78 ? half : kind < 0.82 ? away : buds;
  return pose(off).map(({ r, p }) => ({ r, p: p.map(to) }));
};
/** The rim of a petal goes in lobes, broad outward and short inward, no two alike, and is smooth near the heart. */
const wavy = (ring: P[], deep: number, seed: number, long = 0.2): P[] => ruffle(ring, deep, long, Math.floor(1000 + 997 * seed), (x, y) => clamp((Math.hypot(x, y - 0.5) - 0.3) / 0.16));
/** A fall, and the part of its rim that turns up and catches the light: from one share of the outline to another, and this deep towards `into`. */
const fall = (ring: P[], from: number, to: number, deep: number, into: P, seed: number): Petal[] => {
  const p = wavy(ring, 0.023, seed, 0.18), n = p.length, i0 = Math.round(from * n), i1 = Math.round(to * n), rim = p.slice(i0, i1 + 1), m = rim.length - 1;
  // Inside, the fold runs in a long calm line of its own, not beside each lobe.
  const calm = rim.map((_, i): P => { const t = i / m, f = (j: 0 | 1) => { let s = 0, w = 0; for (let k = -9; k <= 9; k++) { const q = Math.max(0, Math.min(m, i + k)), g = 10 - Math.abs(k); s += rim[q][j] * g; w += g; } return s / w; }, c: P = [f(0), f(1)], k = deep * Math.sin(Math.PI * t) ** 0.62, e = Math.min(1, 6 * t, 6 * (1 - t)); return [lerp(rim[i][0], c[0], e) + (into[0] - c[0]) * k, lerp(rim[i][1], c[1], e) + (into[1] - c[1]) * k]; });
  return [{ r: 'front', p }, { r: 'deep', p: [...rim, ...calm.slice(1, -1).reverse()] }];
};
/** Full on: two standards like cupped hands that close over the third, a fall to each side and one towards us. */
const front = (off: Off): Petal[] => {
  const a = off(1, 0.06), b = off(2, 0.06), c = off(3, 0.05), o = 0.8 + off(8, 0.4) /* how far they stand open */, m = off(9, 1);
  const L = drawn([[0, 0.55], [-0.2, 0.59], [-0.42, 0.56], [-0.6, 0.43 + a], [-0.67, 0.24 + a], [-0.6, 0.07 + a], [-0.46, 0.03 + a], [-0.35, 0.14], [-0.25, 0.3], [0, 0.42]]);
  const R = drawn([[0, 0.55], [0.2, 0.58], [0.44, 0.54], [0.61, 0.39 + b], [0.64, 0.19 + b], [0.55, 0.04 + b], [0.42, 0.02 + b], [0.33, 0.17], [0.23, 0.32], [0, 0.42]]);
  const M = drawn([[-0.075, 0.53], [-0.115, 0.38], [-0.21, 0.25], [-0.28, 0.09], [-0.23, -0.07 + c], [-0.1, -0.13 + c], [0.02, -0.16 + c], [0.13, -0.12 + c], [0.24, -0.06 + c], [0.28, 0.09], [0.21, 0.25], [0.115, 0.38], [0.075, 0.53]]);
  return [
    { r: 'deep', p: drawn([[0, 0.5], [-0.2, 0.66], [-0.2, 0.86], [0, 0.98], [0.2, 0.86], [0.2, 0.66], [0, 0.5]]) },
    { r: 'inner', p: wavy(drawn([[-0.02, 0.5], [0.2, 0.55], [0.38, 0.66], [0.43, 0.82 + c], [0.34, 0.97 + c], [0.17, 1.03], [0, 1.08]], [[0, 1.08], [0.05, 0.92], [0.14 * o, 0.78], [0.1 * o, 0.62], [-0.02, 0.5]]), 0.017, a) },
    { r: 'inner', p: wavy(drawn([[0.02, 0.5], [-0.2, 0.55], [-0.39, 0.69], [-0.42, 0.86 + b], [-0.28, 1 + b], [-0.1, 1.06], [0.06, 1.14]], [[0.06, 1.14], [0.03, 0.97], [-0.09 * o, 0.87], [-0.14 * o, 0.75], [-0.09 * o, 0.62], [0.02, 0.5]]), 0.017, b) },
/* Without its turned rim a side fall of the largest flowers is longer than a shop can handle, and would be parted. */ ...fall(L, 0.2, 0.72, 0.32, [-0.36, 0.38], a + 1), ...fall(R, 0.26, 0.74, 0.32, [0.36, 0.38], b + 2),
    ...fall(M, ...(m < 0 ? [0.44, 0.82] : [0.18, 0.56]) as [number, number], 0.33, [0, 0.16], c + 3),
    { r: 'bud', p: petal([0, 0.54], -90 + off(5, 6), 0.33, 0.12, { belly: 0.38, tip: 0.9 }) },
  ];
};
/** Turned aside: the standards close to a dome with a rolled margin, one fall runs out before us and hangs like a tongue, one is seen broad and the third only looks out behind. */
const aside = (off: Off): Petal[] => {
  const a = off(1, 0.05), b = off(2, 0.05);
  const L = drawn([[0.02, 0.55], [-0.2, 0.6], [-0.44, 0.57], [-0.63, 0.42 + b], [-0.69, 0.21 + b], [-0.62, 0.04 + b], [-0.49, 0], [-0.38, 0.13], [-0.26, 0.3], [0, 0.4]]);
  const M = drawn([[-0.075, 0.53], [-0.1, 0.36], [-0.17, 0.22], [-0.21, 0.06], [-0.13, -0.08 + a], [0.02, -0.13 + a], [0.16, -0.17 + a], [0.27, -0.09], [0.37, 0.02], [0.38, 0.17], [0.27, 0.31], [0.145, 0.41], [0.08, 0.53]]);
  return [
    { r: 'back', p: wavy(drawn([[0.02, 0.5], [0.22, 0.54], [0.39, 0.68], [0.41, 0.86], [0.29, 0.99], [0.1, 1.07]], [[0.1, 1.07], [0, 0.8], [0.02, 0.5]]), 0.017, a) },
    { r: 'front', p: wavy(drawn([[0, 0.53], [0.2, 0.55], [0.41, 0.49], [0.54, 0.34], [0.53, 0.17], [0.42, 0.1], [0.3, 0.22], [0, 0.42]]), 0.015, b) },
    { r: 'inner', p: wavy(drawn([[0, 0.48], [-0.2, 0.56], [-0.34, 0.7], [-0.35, 0.87], [-0.23, 1 + a], [-0.05, 1.07 + a], [0.08, 1.16 + a]], [[0.08, 1.16 + a], [0.13, 1], [0.24, 0.86], [0.23, 0.68], [0.12, 0.56], [0, 0.48]]), 0.017, a + 4) },
    { r: 'deep', p: drawn([[0.08, 1.16 + a], [0.13, 1], [0.24, 0.86], [0.23, 0.68], [0.12, 0.56], [0, 0.48]], [[0, 0.48], [0.06, 0.66], [0.1, 0.82], [0.03, 0.98], [0.08, 1.16 + a]]) },
    ...fall(L, 0.2, 0.72, 0.32, [-0.36, 0.38], b + 5),
    { r: 'front', p: wavy(M, 0.023, a + 6, 0.18) },
    { r: 'bud', p: petal([0.005, 0.54], -80 + off(5, 5), 0.33, 0.12, { belly: 0.38, tip: 0.9 }) },
  ];
};
/** The stem runs on until it goes behind a flower or off the edge. */
const stalk = (bow: number, from = 0.3): Petal => { const at = Array.from({ length: 25 }, (_, i) => from - i * 0.12), x = (y: number) => bow * (from - y) ** 2; return { r: 'stem', p: [...at.map((y): P => [x(y) - 0.037, y]), ...at.reverse().map((y): P => [x(y) + 0.037, y])] }; };
/** From the side: a tall closed dome, one fall that arches out and drops like a tongue, a shorter one behind it, and a narrow one towards us. */
const side = (off: Off): Petal[] => {
  const a = off(1, 0.05), b = off(2, 0.05);
  const L = drawn([[0.06, 0.54], [-0.12, 0.62], [-0.32, 0.61], [-0.51, 0.5], [-0.62, 0.32], [-0.66, 0.12 + a], [-0.6, -0.06 + a], [-0.47, -0.13 + a], [-0.34, -0.04 + a], [-0.29, 0.12], [-0.24, 0.27], [-0.13, 0.38], [0.04, 0.42]]);
  const R = drawn([[-0.02, 0.52], [0.16, 0.57], [0.33, 0.52], [0.46, 0.38 + b], [0.5, 0.2 + b], [0.42, 0.07 + b], [0.3, 0.1 + b], [0.22, 0.24], [0.13, 0.36], [0, 0.42]]);
  return [
    ...fall(R, 0.24, 0.72, 0.32, [0.26, 0.36], b + 7),
    { r: 'back', p: wavy(drawn([[0, 0.5], [0.16, 0.58], [0.28, 0.72], [0.31, 0.9], [0.22, 1.04], [0.06, 1.13]], [[0.06, 1.13], [-0.02, 0.8], [0, 0.5]]), 0.012, b) },
    { r: 'inner', p: wavy(drawn([[0.02, 0.48], [-0.17, 0.6], [-0.29, 0.76], [-0.29, 0.94], [-0.17, 1.07 + a], [0.02, 1.17 + a]], [[0.02, 1.17 + a], [0.11, 1.0], [0.12, 0.8], [0.09, 0.62], [0.02, 0.48]]), 0.017, a + 8) },
    ...fall(L, 0.3, 0.72, 0.32, [-0.4, 0.34], a + 9),
    { r: 'front', p: wavy(drawn([[-0.07, 0.52], [-0.12, 0.38], [-0.18, 0.22], [-0.17, 0.05], [-0.06, -0.06 + b], [0.08, -0.08 + b], [0.18, 0.03], [0.2, 0.2], [0.13, 0.37], [0.07, 0.52]]), 0.02, b + 13, 0.18) },
    { r: 'bud', p: petal([-0.01, 0.53], -96 + off(5, 6), 0.29, 0.11, { belly: 0.4, tip: 0.9 }) },
  ];
};
/** Half open: the standards are still wound to a spindle, one fall has come down and the other is about to. */
const half = (off: Off): Petal[] => {
  const a = off(1, 0.05), b = off(2, 0.04);
  const L = drawn([[0.02, 0.42], [-0.12, 0.56], [-0.29, 0.6], [-0.45, 0.5], [-0.52, 0.32 + a], [-0.48, 0.14 + a], [-0.36, 0.08 + a], [-0.26, 0.18], [-0.17, 0.28], [0, 0.32]]);
  return [
    stalk(off(7, 0.05), 0.2),
    { r: 'inner', p: wavy(drawn([[0, 0.36], [-0.17, 0.56], [-0.23, 0.76], [-0.15, 0.96], [0.05, 1.14 + b]], [[0.05, 1.14 + b], [0.1, 0.92], [0.07, 0.7], [0, 0.36]]), 0.01, a) },
    { r: 'deep', p: drawn([[0.05, 1.14 + b], [0.0, 0.96], [0.03, 0.78], [0, 0.36]], [[0, 0.36], [0.17, 0.54], [0.22, 0.76], [0.17, 0.96], [0.05, 1.14 + b]]) },
    { r: 'front', p: wavy(drawn([[0, 0.34], [0.05, 0.56], [0.15, 0.74], [0.31, 0.86 + b]], [[0.31, 0.86 + b], [0.39, 0.7 + b], [0.34, 0.52], [0.2, 0.38], [0, 0.34]]), 0.017, b) },
    ...fall(L, 0.28, 0.74, 0.25, [-0.28, 0.4], a + 10),
    { r: 'bud', p: drawn([[0, 0.4], [-0.1, 0.5], [-0.22, 0.53], [-0.36, 0.44]], [[-0.36, 0.44], [-0.24, 0.42], [-0.12, 0.39], [0, 0.4]]) },
    { r: 'stem', p: drawn([[-0.03, -0.04], [-0.11, 0.1], [-0.12, 0.26], [-0.04, 0.42]], [[-0.04, 0.42], [0.04, 0.34], [0.13, 0.4]], [[0.13, 0.4], [0.13, 0.22], [0.09, 0.06], [0.03, -0.04], [-0.03, -0.04]]) },
  ];
};
/** Seen from behind: the third standard stands before the other two, creased down its middle, and two falls hang to the sides from the sheath below. */
const away = (off: Off): Petal[] => {
  const a = off(1, 0.03), b = off(2, 0.04), c = off(3, 0.04);
  const L = drawn([[0, 0.56], [-0.2, 0.56], [-0.43, 0.48], [-0.58, 0.32 + b], [-0.61, 0.11 + b], [-0.5, -0.05 + b], [-0.35, -0.04 + b], [-0.25, 0.1], [-0.16, 0.26], [0, 0.4]]), R = drawn([[0, 0.56], [0.2, 0.57], [0.45, 0.5], [0.61, 0.34 + c], [0.65, 0.14 + c], [0.55, -0.02 + c], [0.4, -0.03 + c], [0.28, 0.12], [0.17, 0.27], [0, 0.4]]);
  return [
    stalk(off(7, 0.05)),
    { r: 'back', p: wavy(drawn([[0, 0.5], [-0.24, 0.58], [-0.4, 0.74], [-0.38, 0.92 + b], [-0.22, 1.02 + b], [-0.02, 0.98], [0, 0.5]]), 0.017, a) },
    { r: 'back', p: wavy(drawn([[0, 0.5], [0.24, 0.56], [0.41, 0.7], [0.42, 0.88 + c], [0.28, 1 + c], [0.06, 1], [0, 0.5]]), 0.017, b) },
    ...fall(L, 0.22, 0.7, 0.23, [-0.34, 0.34], b + 11), ...fall(R, 0.24, 0.7, 0.23, [0.35, 0.34], c + 12),
    { r: 'inner', p: drawn([[0, 0.42], [-0.14, 0.56], [-0.27, 0.72], [-0.25, 0.92], [-0.1, 1.04 + a], [0.05, 1.13 + a]], [[0.05, 1.13 + a], [0.15, 1.03], [0.27, 0.92], [0.27, 0.72], [0.13, 0.56], [0, 0.42]]) },
    { r: 'deep', p: drawn([[0.05, 1.13 + a], [0.15, 1.03], [0.27, 0.92], [0.27, 0.72], [0.13, 0.56], [0, 0.42]], [[0, 0.42], [0.05, 0.6], [0.09, 0.78], [0.03, 0.96], [0.05, 1.13 + a]]) },
    { r: 'stem', p: drawn([[-0.03, 0.1], [-0.1, 0.24], [-0.11, 0.4], [-0.05, 0.54]], [[-0.05, 0.54], [0.03, 0.47], [0.1, 0.5]], [[0.1, 0.5], [0.11, 0.36], [0.08, 0.2], [0.03, 0.1], [-0.03, 0.1]]) },
  ];
};
/** Not yet open: petals wound to a spindle in two green sheaths, on a stem that goes down behind the flower below it. */
const buds = (off: Off): Petal[] => {
  const a = off(1, 0.04);
  return [
    stalk(off(7, 0.05)),
    { r: 'front', p: drawn([[0.02, 0.36], [-0.14, 0.54], [-0.17, 0.74], [-0.09, 0.93], [0.05, 1.08 + a]], [[0.05, 1.08 + a], [0.16, 0.9], [0.18, 0.7], [0.13, 0.5], [0.02, 0.36]]) },
    { r: 'inner', p: drawn([[0.05, 1.08 + a], [0.16, 0.9], [0.18, 0.7], [0.13, 0.5], [0.02, 0.36]], [[0.02, 0.36], [0.05, 0.56], [-0.01, 0.76], [-0.01, 0.94], [0.05, 1.08 + a]]) },
    { r: 'stem', p: drawn([[-0.03, 0.06], [-0.13, 0.26], [-0.19, 0.46], [-0.17, 0.66]], [[-0.17, 0.66], [-0.05, 0.52], [0.04, 0.34], [0.03, 0.06], [-0.03, 0.06]]) },
    { r: 'stem', p: drawn([[0.03, 0.06], [0.02, 0.28], [0.08, 0.46], [0.19, 0.62]], [[0.19, 0.62], [0.2, 0.42], [0.14, 0.22], [0.03, 0.06]]) },
  ];
};

/** Where they stand: each open flower as near to the others as leaves its standards in sight, and in no rows. Then buds, where there is room and a flower below for their stem to go behind. The first lies on those after it. */
export function stand(w: number, h: number, seed: number) {
  const S = 26 * clamp((Math.sqrt(w * h) / 60) ** 0.35, 0.78, 1), at = (n: number, k: number) => hash(seed, n, k), N = Math.ceil(700 + 80 * w * h / S / S);
  type Spot = { x: number; y: number; s: number; turn: number; kind: number };
  const spots: Spot[] = [], turned = at(1, 5), /* Two sizes: three great flowers to two small ones, dealt out in turn. */ size = (n: number) => (at(1, 7) + n * 0.61803) % 1 < 0.6 || !n ? lerp(1, 1.12, at(n, 6)) : lerp(0.7, 0.78, at(n, 6)), any = Array.from({ length: N }, (_, i): P => [(at(i, 11) - 0.5) * (w + 0.7 * S), (at(i, 12) - 0.5) * (h + 0.8 * S)]);
  const far = ([x, y]: P, o: Spot, s: number) => Math.hypot((x - o.x) / 1.24, (y - o.y) / 1.14) / S / ((s + o.s) / 2);
  for (let next: P | null = [(at(1, 1) - 0.5) * w * 0.5, (at(1, 2) - 0.5) * h * 0.5]; next;) {
    const n = spots.length, [x, y]: P = next; spots.push({ x, y, s: size(n), turn: 13 * Math.sin(1.7 * x / S + y / S * 0.8 + seed) + (at(n, 14) - 0.5) * 16, kind: (turned + n * 0.61803) % 1 * 0.82 });
    const s = size(n + 1); let best = Infinity; next = null;
    for (const c of any) { const d = spots.map(o => far(c, o, s)), near = Math.min(...d); if (near < 1) continue; const cost = near - 0.12 * d.reduce((a, b) => a + Math.max(0, 1.7 - b), 0); if (cost < best) { best = cost; next = c; } }
  }
  const open = [...spots], room = any.map((c): [P, number] => [c, Math.min(...open.map(o => Math.hypot((c[0] - o.x) / 0.66, (c[1] - o.y) / 0.96) / S / o.s))]).filter(([[x, y], d]) => d > 1 && Math.abs(x) < w / 2 - 0.12 * S && y > -h / 2 + 0.55 * S && (y + 1.2 * S > h / 2 || open.some(o => Math.abs(o.x - x) < 0.25 * S && o.y - y < 1.35 * S && o.y > y))).sort((a, b) => b[1] - a[1]);
  const budded: Spot[] = []; for (const [[x, y]] of room) if (budded.every(o => Math.hypot(o.x - x, o.y - y) > 2.2 * S)) budded.push({ x, y, s: 0.86, turn: 0, kind: 0.9 });
  return { size: S, spots: [...spots.sort((a, b) => b.y - a.y), ...budded] };
}

/** The bed: long sword leaves, each split along its rib, that rise from the foot of the wall and all sweep one way. They run behind the flowers and come out again. Of many places a leaf takes the one
 *  that shows most of it and has its point in the open, and what was laid before lies in front. */
export function swords(w: number, h: number, S: number, seed: number, flowers: P[][]): Petal[] {
  const d = S / 16, nx = Math.ceil(w / d) + 1, ny = Math.ceil(h / d) + 1, cells = new Uint8Array(nx * ny), side = hash(seed, 91) < 0.5 ? -1 : 1, out: Petal[][] = [];
  const over = (ring: P[], each: (i: number) => void) => { // the places of a coarse grid inside a ring that lie in the picture
    let y0 = Infinity, y1 = -Infinity; for (const [, y] of ring) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let j = Math.max(0, Math.ceil((y0 + h / 2) / d)); j <= Math.min(ny - 1, (y1 + h / 2) / d); j++) { const y = j * d - h / 2, xs: number[] = []; ring.forEach(([ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length]; if (ay > y !== by > y) xs.push(ax + (y - ay) / (by - ay) * (bx - ax)); }); xs.sort((a, b) => a - b);
      for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil((xs[q] + w / 2) / d)); i <= Math.min(nx - 1, (xs[q + 1] + w / 2) / d); i++) each(j * nx + i); }
  };
  for (const f of flowers) over(f, i => { cells[i] = 1; });
  const at = ([x, y]: P) => { const i = Math.round((x + w / 2) / d), j = Math.round((y + h / 2) / d); return i < 0 || j < 0 || i >= nx || j >= ny ? 3 : cells[j * nx + i]; };
  for (let n = 0; n < 90; n++) {
    const free: number[] = []; cells.forEach((c, i) => { if (!c) free.push(i); }); let best: { ring: P[]; half: P[]; } | null = null, top = 0.065 * S * S / d / d;
    for (let k = 0; k < 600 && free.length; k++) {
      const v = (q: number) => hash(seed, n * 1009 + k, q), c = free[Math.floor(v(61) * free.length)], tip: P = [c % nx * d - w / 2, Math.floor(c / nx) * d - h / 2 - (v(60) < 0.2 ? 0.4 * S : 0)], long = S * lerp(1.1, 2.5, v(62)), lean = (side * 13 + (v(63) * 2 - 1) * 13) * RAD, bend = side * lerp(0.2, 0.46, v(64)), wide = S * lerp(0.23, 0.31, v(65)), N = 44;
      // From the tip down: upright below, and bending over more and more towards its point.
      const mid = Array.from({ length: N + 1 }, (_, i): P => { const t = i / N; return [tip[0] - long * (t * Math.sin(lean) + bend * (1 - (1 - t) ** 2) * 1.2), tip[1] + long * t]; }), half = (t: number) => wide / 2 * Math.min(1, t / 0.34) ** 0.72 * (1 - 0.25 * clamp((t - 0.6) / 0.4));
      if ([1, 4, 8, 12].some(i => at(mid[i]) === 1 || at(mid[i]) === 2)) continue;
      const edge = (s: number) => mid.map(([x, y], i): P => { const a = mid[Math.max(0, i - 1)], b = mid[Math.min(N, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x + (b[1] - a[1]) / l * half(i / N) * s, y - (b[0] - a[0]) / l * half(i / N) * s]; }), ring = [...edge(1), ...edge(-1).reverse()];
      // Where its foot would stand in the open it does not grow.
      if (at(mid[N]) === 0) continue;
      let open = 0, twice = 0; over(ring, i => { if (!cells[i]) open++; else if (cells[i] === 2) twice++; });
      if (open - 1.7 * twice > top) { top = open - 1.7 * twice; best = { ring, half: [...edge(side), ...[...mid].reverse()] }; }
    }
    if (!best) break;
    over(best.ring, i => { if (!cells[i]) cells[i] = 2; }); out.push([{ r: 'leaf', p: best.ring }, { r: 'shade', p: best.half }]);
  }
  return out.reverse().flat();
}
