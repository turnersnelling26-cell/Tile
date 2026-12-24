// Field tile patterns. Each tile comes with its "cell": the tile plus its share of the joints around it. The cells of a
// pattern fill the plane with no gaps or overlaps, whatever the tile size, which is what the area tests check.
import type { Pattern } from './job.ts';
import { rect, type Box, type Ring } from './geometry.ts';

export type Tile = { key: string; ring: Ring; cell: Ring };
export type PatternTiles = { tiles: Tile[]; note: string | null };

/** All tiles touching `box`, in the pattern's own coordinates: a tile's lower-left corner is at (0, 0), except for
 *  hexagons, which have a tile centred there. */
export function patternTiles(pattern: Pattern, size: [number, number], joint: number, box: Box): PatternTiles {
  const [w, h] = size, W = w + joint, H = h + joint, half = joint / 2, tiles: Tile[] = [];
  // A tile whose cell is the rectangle X, Y, CW x CH, sitting in the middle of it.
  const add = (key: string, X: number, Y: number, cw: number, ch: number, tw: number, th: number) => {
    const x = X - half, y = Y - half;
    if (x > box.x1 || y > box.y1 || x + cw < box.x0 || y + ch < box.y0) return;
    tiles.push({ key, cell: rect(x, y, cw, ch), ring: rect(x + (cw - tw) / 2, y + (ch - th) / 2, tw, th) });
  };
  const span = (from: number, to: number, step: number) => [Math.floor(from / step) - 1, Math.ceil(to / step) + 1];

  switch (pattern.type) {
    case 'grid':
    case 'running-bond': {
      const offset = pattern.type === 'grid' ? 0 : pattern.offset;
      const [r0, r1] = span(box.y0, box.y1, H);
      for (let r = r0; r <= r1; r++) {
        const shift = (((r * offset) % 1) + 1) % 1 * W;
        const [c0, c1] = span(box.x0 - shift, box.x1 - shift, W);
        for (let c = c0; c <= c1; c++) add(`${r}:${c}`, c * W + shift, r * H, W, H, w, h);
      }
      return { tiles, note: null };
    }
    case 'herringbone': {
      // A staircase of flat tiles with an upright tile standing on each step. It repeats every (L, -L), for any L and S.
      const long = Math.max(w, h), short = Math.min(w, h), L = long + joint, S = short + joint;
      const [m0, m1] = span((box.x0 - box.y1) / 2, (box.x1 - box.y0) / 2, L);
      for (let m = m0; m <= m1; m++) {
        const [k0, k1] = span(Math.max(box.x0 - m * L, box.y0 + m * L) - 2 * L, Math.min(box.x1 - m * L, box.y1 + m * L) + 2 * L, S);
        for (let k = k0; k <= k1; k++) {
          add(`${m}:${k}:flat`, k * S + m * L, k * S - m * L, L, S, long, short);
          add(`${m}:${k}:up`, (k - 1) * S + m * L, k * S - m * L, S, L, short, long);
        }
      }
      return { tiles, note: null };
    }
    case 'basketweave': {
      const long = Math.max(w, h), short = Math.min(w, h), L = long + joint, S = short + joint;
      const n = Math.max(1, Math.round(L / S)), side = Math.max(L, n * S), cell = side / n;
      const [r0, r1] = span(box.y0, box.y1, side), [c0, c1] = span(box.x0, box.x1, side);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) for (let i = 0; i < n; i++) {
        if ((r + c) % 2 === 0) add(`${r}:${c}:${i}`, c * side, r * side + i * cell, side, cell, long, short);
        else add(`${r}:${c}:${i}`, c * side + i * cell, r * side, cell, side, short, long);
      }
      // Real tiles rarely fit a square block exactly with even joints. Say so instead of hiding it.
      const ends = side - long, sides = cell - short;
      const note = Math.abs(ends - sides) < 0.05 ? null
        : `${n} of these tiles side by side do not match one tile's length, so the joints are uneven: ${sides.toFixed(1)} mm between long sides and ${ends.toFixed(1)} mm at tile ends.`;
      return { tiles, note };
    }
    case 'hexagon': {
      // Points up, flats left and right. Across-flats W; rows are W * sqrt(3) / 2 apart.
      const row = W * Math.sqrt(3) / 2;
      const hex = (cx: number, cy: number, flats: number): Ring => {
        const R = flats / Math.sqrt(3);
        return [[cx + flats / 2, cy - R / 2], [cx + flats / 2, cy + R / 2], [cx, cy + R], [cx - flats / 2, cy + R / 2], [cx - flats / 2, cy - R / 2], [cx, cy - R]];
      };
      const [r0, r1] = span(box.y0, box.y1, row);
      for (let r = r0; r <= r1; r++) {
        const shift = r % 2 === 0 ? 0 : W / 2, [c0, c1] = span(box.x0 - shift, box.x1 - shift, W);
        for (let c = c0; c <= c1; c++) tiles.push({ key: `${r}:${c}`, ring: hex(c * W + shift, r * row, w), cell: hex(c * W + shift, r * row, W) });
      }
      return { tiles, note: null };
    }
  }
}
