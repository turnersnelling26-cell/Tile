// The bough the magnolias of bloomArt.ts sit on: ours, from how the tree grows. Each flower opens in a wheel of large leathery leaves that all come from under it, every leaf in two halves along its
// rib, and what is left between the wheels is one darker stone.
import type { P } from './geoArt.ts';
import { petal, RAD, type Petal } from './bloomForms.ts';
import { hash, lerp } from './pictureArtSheet.ts';

/** Where a flower stands: its heart, its foot, and how large it is. */
export type Seat = { x: number; y: number; foot: P; s: number };
/** Of many ways a leaf could grow from under a flower it takes the one that shows most of it and has its point in the open. What was laid before lies in front. */
export function wheels(w: number, h: number, S: number, seed: number, flowers: P[][], seats: Seat[]): Petal[] {
  const d = S / 18, nx = Math.ceil(w / d) + 1, ny = Math.ceil(h / d) + 1, cells = new Uint8Array(nx * ny), out: Petal[][] = [];
  const over = (ring: P[], each: (i: number) => void) => { // the places of a coarse grid inside a ring that lie in the picture
    let y0 = Infinity, y1 = -Infinity; for (const [, y] of ring) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let j = Math.max(0, Math.ceil((y0 + h / 2) / d)); j <= Math.min(ny - 1, (y1 + h / 2) / d); j++) { const y = j * d - h / 2, xs: number[] = []; ring.forEach(([ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length]; if (ay > y !== by > y) xs.push(ax + (y - ay) / (by - ay) * (bx - ax)); }); xs.sort((a, b) => a - b);
      for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil((xs[q] + w / 2) / d)); i <= Math.min(nx - 1, (xs[q + 1] + w / 2) / d); i++) each(j * nx + i); }
  };
  for (const f of flowers) over(f, i => { cells[i] = 1; });
  const at = ([x, y]: P) => { const i = Math.round((x + w / 2) / d), j = Math.round((y + h / 2) / d); return i < 0 || j < 0 || i >= nx || j >= ny ? 3 : cells[j * nx + i]; };
  for (let n = 0; n < 120; n++) {
    const free: number[] = []; cells.forEach((c, i) => { if (!c) free.push(i); }); let best: { ring: P[]; rib: P[] } | null = null, top = 0.05 * S * S / d / d;
    for (let k = 0; k < 1300 && free.length; k++) {
      const v = (q: number) => hash(seed, n * 1009 + k, q), c = free[Math.floor(v(61) * free.length)], tip: P = [c % nx * d - w / 2, Math.floor(c / nx) * d - h / 2];
      const from = [...seats].sort((a, b) => Math.hypot(a.foot[0] - tip[0], a.foot[1] - tip[1]) - Math.hypot(b.foot[0] - tip[0], b.foot[1] - tip[1]))[Math.floor(v(62) * 3)] ?? seats[0], m = lerp(0, 0.5, v(68)), root: P = [lerp(from.foot[0], from.x, m), lerp(from.foot[1], from.y, m)];
      const far = Math.hypot(tip[0] - root[0], tip[1] - root[1]), long = Math.min(21.3, S * lerp(0.62, 0.92, v(63))); if (far < 0.3 * S || far > long + 0.42 * S) continue;
      // It points away from where it grows, a little to one side, and bends.
      const deg = Math.atan2(tip[1] - root[1], tip[0] - root[0]) / RAD + (v(66) * 2 - 1) * 16, foot: P = [tip[0] - Math.cos(deg * RAD) * long, tip[1] - Math.sin(deg * RAD) * long], bend = (v(64) < 0.5 ? -1 : 1) * lerp(0.03, 0.12, v(65)), wide = S * lerp(0.27, 0.33, v(67));
      const ring = petal(foot, deg, long, wide, { belly: 0.52, tip: 1.2, bend }), rib = Array.from({ length: 35 }, (_, i): P => [(ring[i][0] + ring[(68 - i) % 68][0]) / 2, (ring[i][1] + ring[(68 - i) % 68][1]) / 2]);
      if ([34, 30, 26, 22, 18].some(i => at(rib[i]) === 1 || at(rib[i]) === 2) || at(rib[2]) === 0) continue;
      let open = 0, twice = 0; over(ring, i => { if (!cells[i]) open++; else if (cells[i] === 2) twice++; });
      if (open - 0.8 * twice > top) { top = open - 0.8 * twice; best = { ring, rib }; }
    }
    if (!best) break;
    const { ring, rib } = best; over(ring, i => { if (!cells[i]) cells[i] = 2; });
    out.push([{ r: 'leaf', p: ring }, { r: 'shade', p: [...ring.slice(0, 35), ...rib.slice(1, -1).reverse()] }]);
  }
  return out.reverse().flat();
}
