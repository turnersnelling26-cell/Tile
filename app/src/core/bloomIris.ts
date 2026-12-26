// The bearded iris of bloomArt.ts and the bed it grows in: ours, from how the plant is made. Three petals stand up and lean together over the heart (standards), three hang down (falls), and
// on the neck of each fall lies a golden beard. The leaves are swords, and carry the eye from the floor to the top of the wall.
import type { P } from './geoArt.ts';
import { drawn, petal, RAD, type Flower, type Petal } from './bloomForms.ts';
import { clamp, hash, lerp } from './pictureArtSheet.ts';

type Off = (n: number, most: number) => number;
/** Some look at us, some are turned aside, a few are seen from behind their shoulder and a few are buds. */
export const iris: Flower = ({ rnd, off }, _, kind) => {
  const slim = lerp(0.94, 1.08, rnd(21)), bow = off(22, 0.12), nod = off(23, 0.07);
  // Each fall and standard leans a little its own way: what is far from the heart moves most.
  const to = ([x, y]: P): P => [x * slim + bow * (y - 0.5) * Math.abs(y - 0.5) * 1.6, y + nod * x * (y < 0.5 ? 1.4 : 0.5)];
  return (kind < 0.4 ? front(off) : kind < 0.66 ? aside(off) : kind < 0.82 ? away(off) : buds(off)).map(({ r, p }, i) => ({ r, p: (kind < 0.82 && (r === 'front' || r === 'inner') ? waved(p, 0.014, off(40 + i, 3)) : p).map(to) }));
};
/** The rim of a petal goes in soft waves, uneven ones, and more so the further it is from the heart. */
function waved(ring: P[], deep: number, start: number): P[] {
  const n = ring.length; let at = 0;
  return ring.map(([x, y], i): P => {
    const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; at += Math.hypot(x - a[0], y - a[1]);
    const d = deep * Math.sin(at * 23 + start + 1.2 * Math.sin(at * 5 + 2 * start)) * (0.75 + 0.45 * Math.sin(at * 7 + start)) * clamp((Math.hypot(x, y - 0.5) - 0.32) / 0.2) * clamp(l * 12);
    return [x + (b[1] - a[1]) / l * d, y - (b[0] - a[0]) / l * d];
  });
}
/** Full on: two standards like cupped hands that close over the third, a fall to each side and one towards us. */
const front = (off: Off): Petal[] => {
  const a = off(1, 0.05), b = off(2, 0.05), c = off(3, 0.04), o = 0.8 + off(8, 0.35) /* how far they stand open */;
  return [
    { r: 'deep', p: drawn([[0, 0.5], [-0.2, 0.66], [-0.2, 0.86], [0, 0.98], [0.2, 0.86], [0.2, 0.66], [0, 0.5]]) },
    { r: 'inner', p: drawn([[-0.02, 0.5], [0.2, 0.55], [0.37, 0.66], [0.42, 0.82 + c], [0.33, 0.97 + c], [0.16, 1.02], [0, 1.08]], [[0, 1.08], [0.05, 0.92], [0.14 * o, 0.78], [0.1 * o, 0.62], [-0.02, 0.5]]) },
    { r: 'inner', p: drawn([[0.02, 0.5], [-0.2, 0.55], [-0.38, 0.69], [-0.41, 0.86 + b], [-0.27, 1 + b], [-0.1, 1.05], [0.06, 1.14]], [[0.06, 1.14], [0.03, 0.97], [-0.09 * o, 0.87], [-0.14 * o, 0.75], [-0.09 * o, 0.62], [0.02, 0.5]]) },
    { r: 'front', p: drawn([[0, 0.55], [-0.2, 0.58], [-0.42, 0.54], [-0.58, 0.41 + a], [-0.65, 0.22 + a], [-0.59, 0.07 + a], [-0.47, 0.03 + a], [-0.37, 0.14], [-0.26, 0.3], [0, 0.42]]) },
    { r: 'front', p: drawn([[0, 0.55], [0.2, 0.57], [0.44, 0.52], [0.59, 0.37 + b], [0.62, 0.18 + b], [0.54, 0.04 + b], [0.42, 0.03 + b], [0.34, 0.17], [0.23, 0.32], [0, 0.42]]) },
    // Edge on, a beard is hardly seen: one flower in three shows one of them.
    ...off(6, 1) > 0.33 ? [{ r: 'bud', p: petal([0.03, 0.505], -5, 0.28, 0.085, { belly: 0.6, tip: 0.8, bend: -0.12 }) } satisfies Petal] : [],
    { r: 'front', p: drawn([[-0.075, 0.53], [-0.115, 0.38], [-0.21, 0.24], [-0.27, 0.08], [-0.22, -0.07 + c], [-0.09, -0.12 + c], [0.02, -0.17 + c]], [[0.02, -0.17 + c], [0.12, -0.1 + c], [0.23, -0.06 + c], [0.27, 0.08], [0.21, 0.24], [0.115, 0.38], [0.075, 0.53]]) },
    { r: 'bud', p: petal([0, 0.54], -90 + off(5, 5), 0.34, 0.12, { belly: 0.38, tip: 0.9 }) },
  ];
};
/** Turned aside: the standards close to a dome with a rolled margin, one fall runs out before us and hangs like a tongue, one is seen broad and the third only looks out behind. */
const aside = (off: Off): Petal[] => {
  const a = off(1, 0.04), b = off(2, 0.05);
  return [
    { r: 'back', p: drawn([[0.02, 0.5], [0.22, 0.54], [0.38, 0.68], [0.4, 0.86], [0.28, 0.99], [0.1, 1.07]], [[0.1, 1.07], [0, 0.8], [0.02, 0.5]]) },
    { r: 'front', p: drawn([[0, 0.53], [0.2, 0.55], [0.41, 0.49], [0.53, 0.34], [0.52, 0.17], [0.42, 0.1], [0.3, 0.22], [0, 0.42]]) },
    { r: 'inner', p: drawn([[0, 0.48], [-0.2, 0.56], [-0.33, 0.7], [-0.34, 0.87], [-0.22, 1 + a], [-0.05, 1.06 + a], [0.08, 1.16 + a]], [[0.08, 1.16 + a], [0.13, 1], [0.24, 0.86], [0.23, 0.68], [0.12, 0.56], [0, 0.48]]) },
    { r: 'deep', p: drawn([[0.08, 1.16 + a], [0.13, 1], [0.24, 0.86], [0.23, 0.68], [0.12, 0.56], [0, 0.48]], [[0, 0.48], [0.06, 0.66], [0.1, 0.82], [0.03, 0.98], [0.08, 1.16 + a]]) },
    { r: 'front', p: drawn([[0.02, 0.55], [-0.2, 0.59], [-0.44, 0.55], [-0.62, 0.4 + b], [-0.68, 0.2 + b], [-0.62, 0.04 + b], [-0.5, 0], [-0.4, 0.13], [-0.27, 0.3], [0, 0.4]]) },
    { r: 'bud', p: petal([-0.04, 0.505], 184, 0.32, 0.09, { belly: 0.5, tip: 0.8, bend: 0.12 }) },
    { r: 'front', p: drawn([[-0.075, 0.53], [-0.1, 0.36], [-0.16, 0.22], [-0.2, 0.06], [-0.12, -0.08 + a], [0.02, -0.12 + a], [0.16, -0.17 + a]], [[0.16, -0.17 + a], [0.24, -0.07], [0.35, 0.02], [0.37, 0.17], [0.27, 0.3], [0.145, 0.41], [0.08, 0.53]]) },
    { r: 'bud', p: petal([0.005, 0.54], -80 + off(5, 5), 0.34, 0.12, { belly: 0.38, tip: 0.9 }) },
  ];
};
/** The stem runs on until it goes behind a flower or off the edge. */
const stalk = (bow: number): Petal => { const at = Array.from({ length: 25 }, (_, i) => 0.3 - i * 0.12), x = (y: number) => bow * (0.3 - y) ** 2; return { r: 'stem', p: [...at.map((y): P => [x(y) - 0.037, y]), ...at.reverse().map((y): P => [x(y) + 0.037, y])] }; };
/** Seen from behind: the third standard stands before the other two, creased down its middle, and two falls hang to the sides from the sheath below. */
const away = (off: Off): Petal[] => {
  const a = off(1, 0.03), b = off(2, 0.04), c = off(3, 0.04);
  return [
    stalk(off(7, 0.05)),
    { r: 'back', p: drawn([[0, 0.5], [-0.24, 0.58], [-0.4, 0.74], [-0.38, 0.92 + b], [-0.22, 1.02 + b], [-0.02, 0.98], [0, 0.5]]) },
    { r: 'back', p: drawn([[0, 0.5], [0.24, 0.56], [0.41, 0.7], [0.42, 0.88 + c], [0.28, 1 + c], [0.06, 1], [0, 0.5]]) },
    { r: 'front', p: drawn([[0, 0.56], [-0.2, 0.55], [-0.42, 0.47], [-0.57, 0.31 + b], [-0.6, 0.11 + b], [-0.5, -0.04 + b], [-0.36, -0.04 + b], [-0.25, 0.1], [-0.16, 0.26], [0, 0.4]]) },
    { r: 'front', p: drawn([[0, 0.56], [0.2, 0.56], [0.44, 0.49], [0.6, 0.34 + c], [0.64, 0.14 + c], [0.55, -0.01 + c], [0.41, -0.03 + c], [0.28, 0.12], [0.17, 0.27], [0, 0.4]]) },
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
  const spots: Spot[] = [], turned = at(1, 5), size = (n: number) => lerp(0.86, 1, at(n, 6)), any = Array.from({ length: N }, (_, i): P => [(at(i, 11) - 0.5) * (w + 0.7 * S), (at(i, 12) - 0.5) * (h + 0.8 * S)]);
  const far = ([x, y]: P, o: Spot, s: number) => Math.hypot((x - o.x) / 1.3, (y - o.y) / 1.2) / S / ((s + o.s) / 2);
  for (let next: P | null = [(at(1, 1) - 0.5) * w * 0.5, (at(1, 2) - 0.5) * h * 0.5]; next;) {
    const n = spots.length, [x, y]: P = next; spots.push({ x, y, s: size(n), turn: 13 * Math.sin(1.7 * x / S + y / S * 0.8 + seed) + (at(n, 14) - 0.5) * 16, kind: (turned + n * 0.61803) % 1 * 0.82 });
    const s = size(n + 1); let best = Infinity; next = null;
    for (const c of any) { const d = spots.map(o => far(c, o, s)), near = Math.min(...d); if (near < 1) continue; const cost = near - 0.12 * d.reduce((a, b) => a + Math.max(0, 1.7 - b), 0); if (cost < best) { best = cost; next = c; } }
  }
  const open = [...spots], room = any.map((c): [P, number] => [c, Math.min(...open.map(o => Math.hypot((c[0] - o.x) / 0.66, (c[1] - o.y) / 0.96) / S / o.s))]).filter(([[x, y], d]) => d > 1 && Math.abs(x) < w / 2 - 0.12 * S && y > -h / 2 + 0.55 * S && (y + 1.2 * S > h / 2 || open.some(o => Math.abs(o.x - x) < 0.25 * S && o.y - y < 1.35 * S && o.y > y))).sort((a, b) => b[1] - a[1]);
  const budded: Spot[] = []; for (const [[x, y]] of room) if (budded.every(o => Math.hypot(o.x - x, o.y - y) > 1.6 * S)) budded.push({ x, y, s: 0.82, turn: 0, kind: 0.9 });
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
      const v = (q: number) => hash(seed, n * 1009 + k, q), c = free[Math.floor(v(61) * free.length)], tip: P = [c % nx * d - w / 2, Math.floor(c / nx) * d - h / 2 - (v(60) < 0.2 ? 0.4 * S : 0)], long = S * lerp(1.1, 2.5, v(62)), lean = (side * 13 + (v(63) * 2 - 1) * 13) * RAD, bend = side * lerp(0.1, 0.36, v(64)), wide = S * lerp(0.23, 0.31, v(65)), N = 44;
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
