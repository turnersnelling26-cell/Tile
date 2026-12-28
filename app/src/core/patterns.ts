// Field tile patterns. Each tile comes with its "cell": the tile plus its share of the joints around it. The cells of a
// pattern fill the plane with no gaps or overlaps, whatever the tile size, which is what the area tests check.
import type { Pattern } from './job.ts';
import { bounds, rect, type Box, type Point, type Ring } from './geometry.ts';
import { pebbleAt } from './pebble.ts';
import { cubeSide, laid, triangle } from './tileShape.ts';

/** From one block of a basketweave to the next (mm). */
export const basketSide = ([w, h]: [number, number], joint: number): number => { const L = Math.max(w, h) + joint, S = Math.min(w, h) + joint; return Math.max(L, Math.max(1, Math.round(L / S)) * S); };
export type Tile = {
  key: string; ring: Ring; cell: Ring;
  /** Which tile of the pattern it is: 0 for its main one, 1 for the first of `others`, and so on. */ role: number;
  /** Its place among the tiles or blocks of the pattern. */ row: number; col: number;
  /** One of the two halves of the pattern that can differ in color: every other tile, or for hexagons and pickets every third, so that no two touch. In rows of diamonds, scales and lanterns every other row, and of triangles the ones that point down. */ alt: boolean;
};
export type PatternTiles = { tiles: Tile[]; /** Something wrong with the sizes. */ note: string | null; /** What to know when buying and cutting its tile. */ about?: string };

/** Four sizes in one repeat of 6 x 6 modules: role, then x, y, width and height in modules. Found by our own search for a repeat with two of the
 *  largest, four squares, two halves and four small squares, in which no four corners meet and no joint runs straight past 4 modules. */
const FOUR_SIZES = [[0, 0, 0, 3, 2], [0, -2, 3, 3, 2], [1, 3, -1, 2, 2], [1, 4, 1, 2, 2], [1, 2, 2, 2, 2], [1, 1, 4, 2, 2],
  [2, 5, -1, 1, 2], [2, 1, 2, 1, 2], [3, 3, 1, 1, 1], [3, 0, 2, 1, 1], [3, 3, 4, 1, 1], [3, 0, 5, 1, 1]] as const;
/** The module of four sizes: the least that leaves every one of them its joint. */
export const moduleOf = (sizes: [number, number][], joint: number): number =>
  Math.max(...[[3, 2], [2, 2], [2, 1], [1, 1]].flatMap(([a, b], i) => sizes[i] ? [(Math.max(...sizes[i]) + joint) / a, (Math.min(...sizes[i]) + joint) / b] : []));
/** A chevron tile cut from a plank: its width along the wall, how far it rises, and the space it takes up and down. */
export function chevronOf([w, h]: [number, number], angleDeg: number, joint: number): { wide: number; rise: number; pitch: number; side: number } {
  const slope = angleDeg * Math.PI / 180, long = Math.max(w, h), short = Math.min(w, h), side = long - short * Math.tan(slope);
  if (side < short / 2) throw new Error('This tile is too short for a chevron at this angle. Choose a longer tile, or a smaller angle.');
  return { wide: side * Math.cos(slope), rise: Math.tan(slope), pitch: (short + joint) / Math.cos(slope), side };
}
/** How much is clipped off each corner of the large tile, along its sides, so that a square tile stood on its corner fits between four of them. */
export const clipOf = (dot: number, joint: number): number => Math.SQRT2 * (dot / 2 + joint) - joint;

/** An even number from 0 up to 1 for a name, always the same for the same name and seed. */
export function chance(name: string, seed: number): number {
  let h = Math.imul(seed + 1, 0x9e3779b1);
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ h >>> 16, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35);
  return ((h ^ h >>> 16) >>> 0) / 2 ** 32;
}
/** How far apart two rows are, as a part of a tile and the shorter way round. */
export const apart = (a: number, b: number): number => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };
/** How far each row has moved, as a part of a tile, worked out from row 0 up and down, so that a taller wall does not change the rows it had. Of eight
 *  chances it takes the first that also keeps the ends clear of those two rows back, or else the one that keeps them clearest. */
function unevenRows({ least, most, seed }: Extract<Pattern, { type: 'random-bond' }>, r0: number, r1: number): (r: number) => number {
  const at = new Map([[0, 0]]), clear = least / 2;
  for (const way of [1, -1]) for (let r = way; way > 0 ? r <= r1 : r >= r0; r += way) {
    const last = at.get(r - way)!, before = at.get(r - 2 * way) ?? null;
    let best = 0, far = -1;
    for (let k = 0; k < 8 && far < clear; k++) {
      const n = chance(`${r}/${k}`, seed) * 2 - 1, next = last + Math.sign(n || 1) * (least + Math.abs(n) * (most - least)), off = before === null ? 1 : apart(next, before);
      if (off > far) { best = next; far = off; }
    }
    at.set(r, best);
  }
  return r => at.get(r) ?? 0;
}

/** All tiles touching `box`, in the pattern's own coordinates: a tile's lower-left corner is at (0, 0), except for
 *  hexagons and the other shapes but triangles, which have a tile centred there. `others` are the sizes of the pattern's other tiles, `len` writes a length for a
 *  note, and `point` is how tall the points of a picket are. */
/** A third typed as 33% or 0.333 is a third: otherwise the rows creep a little further each time, and leave slivers at a joint they all should meet. */
export const evenOffset = (offset: number): number => { const n = Math.round(offset * 3); return n % 3 && Math.abs(offset * 3 - n) < 0.0151 ? n / 3 : offset; };
export function patternTiles(pattern: Pattern, size: [number, number], joint: number, box: Box, others: [number, number][] = [], len = (mm: number) => `${mm.toFixed(1)} mm`, point = 0): PatternTiles {
  const [w, h] = size, W = w + joint, H = h + joint, half = joint / 2, tiles: Tile[] = [];
  const near = ({ x0, y0, x1, y1 }: Box) => x0 <= box.x1 && y0 <= box.y1 && x1 >= box.x0 && y1 >= box.y0;
  // A tile whose cell is the rectangle X, Y, CW x CH, sitting in the middle of it.
  const add = (key: string, X: number, Y: number, cw: number, ch: number, tw: number, th: number, row: number, col: number, alt = Math.abs(row + col) % 2 === 1, role = 0) => {
    const x = X - half, y = Y - half;
    if (near({ x0: x, y0: y, x1: x + cw, y1: y + ch })) tiles.push({ key, cell: rect(x, y, cw, ch), ring: rect(x + (cw - tw) / 2, y + (ch - th) / 2, tw, th), role, row, col, alt });
  };
  const corners: [number, number][] = [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]];
  const span = (from: number, to: number, step: number) => [Math.floor(from / step) - 1, Math.ceil(to / step) + 1];

  switch (pattern.type) {
    case 'grid':
    case 'running-bond':
    case 'random-bond': {
      const [r0, r1] = span(box.y0, box.y1, H), moved = pattern.type === 'random-bond' ? unevenRows(pattern, r0, r1) : (r: number) => pattern.type === 'grid' ? 0 : r * evenOffset(pattern.offset);
      for (let r = r0; r <= r1; r++) {
        const shift = ((moved(r) % 1) + 1) % 1 * W;
        const [c0, c1] = span(box.x0 - shift, box.x1 - shift, W);
        for (let c = c0; c <= c1; c++) add(`${r}:${c}`, c * W + shift, r * H, W, H, w, h, r, c);
      }
      return { tiles, note: null };
    }
    case 'herringbone':
    case 'double-herringbone': {
      // A staircase of flat tiles with an upright tile standing on each step. It repeats every (L, -L), for any L and S. In the double one each is a pair.
      const long = Math.max(w, h), short = Math.min(w, h), n = pattern.type === 'herringbone' ? 1 : 2, L = long + joint, one = short + joint, S = n * one;
      const [m0, m1] = span((box.x0 - box.y1) / 2, (box.x1 - box.y0) / 2, L);
      for (let m = m0; m <= m1; m++) {
        const [k0, k1] = span(Math.max(box.x0 - m * L, box.y0 + m * L) - 2 * L, Math.min(box.x1 - m * L, box.y1 + m * L) + 2 * L, S);
        for (let k = k0; k <= k1; k++) {
          for (let i = 0; i < n; i++) {
            const more = n > 1 ? `:${i}` : '';
            add(`${m}:${k}:flat${more}`, k * S + m * L, k * S - m * L + i * one, L, one, long, short, k, m, false);
            add(`${m}:${k}:up${more}`, (k - 1) * S + m * L + i * one, k * S - m * L, one, L, short, long, k, m, true);
          }
        }
      }
      return { tiles, note: null };
    }
    case 'basketweave': {
      const long = Math.max(w, h), short = Math.min(w, h), L = long + joint, S = short + joint;
      const n = Math.max(1, Math.round(L / S)), side = basketSide([w, h], joint), cell = side / n;
      const [r0, r1] = span(box.y0, box.y1, side), [c0, c1] = span(box.x0, box.x1, side);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) for (let i = 0; i < n; i++) {
        if ((r + c) % 2 === 0) add(`${r}:${c}:${i}`, c * side, r * side + i * cell, side, cell, long, short, r, c);
        else add(`${r}:${c}:${i}`, c * side + i * cell, r * side, cell, side, short, long, r, c);
      }
      // Real tiles rarely fit a square block exactly with even joints. Say so instead of hiding it.
      const ends = side - long, sides = cell - short;
      const fits = n > 1 ? (long - n * short) / (n - 1) : 0; // with this joint a block is a square
      const note = Math.abs(ends - sides) < 0.05 ? null
        : `${n} of these tiles side by side do not match one tile's length, so the joints are uneven: ${len(sides)} between long sides and ${len(ends)} at tile ends.${fits >= 1 && fits <= 10 ? ` A joint of ${len(fits)} fits.` : ''}`;
      return { tiles, note };
    }
    case 'basketweave-dot': {
      // Pairs sit on a grid of half their length and width together, level and upright in turn. That leaves a square where four of them meet. Tiles too short for pairs weave one by one, as most marble sheets do (1 by 2 with 3/8 dots).
      const long = Math.max(w, h), short = Math.min(w, h), L = long + joint, S = short + joint, dot = others[0][0], pair = (L - 2 * S) / 2, n = pair - dot < -0.01 && pair - joint < short / 4 ? 1 : 2, step = (L + n * S) / 2, gap = (L - n * S) / 2, room = gap - dot;
      if (room < -0.01) throw new Error(gap - joint < 1 ? `This tile is too short for this pattern: it has to be longer than it is wide, by twice the small tile and two joints.` : `The small tile is too large: the long ones leave a square of ${len(gap - joint)} for it.`);
      const [r0, r1] = span(box.y0, box.y1, step), [c0, c1] = span(box.x0, box.x1, step);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const x = c * step, y = r * step, up = Math.abs(r + c) % 2 === 1; // the pair with its lower left at (0, 0) lies level
        for (let i = 0; i < n; i++) if (up) add(`${r}:${c}:${i}`, x + gap + i * S, y - gap, S, L, short, long, r, c, true); else add(`${r}:${c}:${i}`, x, y + i * S, L, S, long, short, r, c, false);
        // The square to the upper right of the middle of each pair.
        add(`${r}:${c}:dot`, x + L - gap, y + n * S, gap, gap, dot, dot, r, c, undefined, 1);
      }
      return { tiles, note: Math.abs(room - joint) < 0.5 ? null : `The joint round the small tile is ${len((joint + room) / 2)} instead of ${len(joint)}. A tile of ${len(gap - joint)} would fit evenly.` };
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
        for (let c = c0; c <= c1; c++) tiles.push({ key: `${r}:${c}`, ring: hex(c * W + shift, r * row, w), cell: hex(c * W + shift, r * row, W), role: 0, row: r, col: c, alt: ((c - Math.floor(r / 2) - r) % 3 + 3) % 3 === 1 });
      }
      return { tiles, note: null };
    }
    case 'picket':
    case 'diamond':
    case 'fish-scale':
    case 'lantern':
    case 'round': {
      const one = laid(pattern.type, size, point, joint), [across, up] = one.step, reach = bounds([one.cell]), put = (r: Ring, x: number, y: number): Ring => r.map(([a, b]): Point => [a + x, b + y]);
      const [r0, r1] = [Math.floor((box.y0 - reach.y1) / up), Math.ceil((box.y1 - reach.y0) / up)];
      for (let r = r0; r <= r1; r++) {
        const shift = r % 2 === 0 ? 0 : across / 2, [c0, c1] = span(box.x0 - shift, box.x1 - shift, across);
        for (let c = c0; c <= c1; c++) { const x = c * across + shift, y = r * up; tiles.push({ key: `${r}:${c}`, ring: put(one.ring, x, y), cell: put(one.cell, x, y), role: 0, row: r, col: c, alt: pattern.type === 'picket' || pattern.type === 'round' ? ((c - Math.floor(r / 2) - r) % 3 + 3) % 3 === 1 : r % 2 !== 0 }); }
      }
      return { tiles, note: null, ...pattern.type === 'fish-scale' ? { about: `The scales are drawn as a half round ${len(w)} wide, with hollows that leave the same joint all round. Real ones differ in height and in how far their point runs out, so lay a few of the real ones out dry and compare them before relying on the cuts.` }
        : pattern.type === 'lantern' ? { about: `The lanterns are drawn with sides that swing in and out evenly, ${len(w)} wide and ${len(h)} from point to point. Real ones differ in how round their shoulders and how blunt their points are, so lay a few of the real ones out dry and compare them before relying on the cuts.` } : {} };
    }
    case 'pebble': {
      const up = W * Math.sqrt(3) / 2, [r0, r1] = span(box.y0, box.y1, up);
      for (let r = r0 - 1; r <= r1 + 1; r++) {
        const shift = r % 2 === 0 ? 0 : W / 2, [c0, c1] = span(box.x0 - shift, box.x1 - shift, W);
        for (let c = c0 - 1; c <= c1 + 1; c++) { const one = pebbleAt(r, c, w, joint); if (near(bounds([one.cell]))) tiles.push({ key: `${r}:${c}`, ...one, role: 0, row: r, col: c, alt: r % 2 !== 0 }); }
      }
      return { tiles, note: null, about: `Pebbles are drawn by a rule of our own, about ${len(w)} across: no drawing shows where the real stones lie. Along the edges leave out or turn single stones, and move some where two sheets meet, so that no line shows.` };
    }
    case 'triangle': {
      // Rows of triangles that point up and down in turn. Every second row is moved by half a base, so that six points meet.
      const { ring, cell, step: [across, up] } = triangle(size, joint), [r0, r1] = span(box.y0, box.y1, up), top = ring[2], low = cell[0][1];
      for (let r = r0; r <= r1; r++) {
        const shift = r % 2 === 0 ? 0 : across / 2, [c0, c1] = span(box.x0 - shift, box.x1 - shift, across);
        for (let c = c0; c <= c1; c++) {
          const x = c * across + shift, y = r * up, put = ([a, b]: Point): Point => [a + x, b + y], over = ([a, b]: Point): Point => [2 * top[0] + across / 2 - a + x, 2 * low + up - b + y]; // turned half round, into the gap to the right
          tiles.push({ key: `${r}:${c}`, ring: ring.map(put), cell: cell.map(put), role: 0, row: r, col: c, alt: false }, { key: `${r}:${c}:down`, ring: ring.map(over), cell: cell.map(over), role: 0, row: r, col: c, alt: true });
        }
      }
      return { tiles, note: null };
    }
    case 'star-cross': {
      const one = laid('star', size, 0, joint), two = laid('cross', size, 0, joint), [across] = one.step, put = (r: Ring, x: number, y: number): Ring => r.map(([a, b]): Point => [a + x, b + y]), [r0, r1] = span(box.y0, box.y1, across), [c0, c1] = span(box.x0, box.x1, across);
      // The cross to the upper right of each star.
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) for (const [role, s, off] of [[0, one, 0], [1, two, 0.5]] as const) { const x = (c + off) * across, y = (r + off) * across; tiles.push({ key: `${r}:${c}${role ? ':cross' : ''}`, ring: put(s.ring, x, y), cell: put(s.cell, x, y), role, row: r, col: c, alt: Math.abs(r + c) % 2 === 1 }); }
      return { tiles, note: null, about: `Stars and crosses are drawn ${len(w)} from point to point, with straight sides and the same joint all round. The arms of real crosses can be wider or slimmer, so lay a few of the real ones out dry and compare them before relying on the cuts.` };
    }
    case 'cubes': {
      // Each cube is a hexagon with its points up, as wide as the diamonds are long. Its three diamonds meet in its middle.
      const p = cubeSide(size), S = p + 2 * joint / Math.sqrt(3), across = S * Math.sqrt(3), up = 1.5 * S, k = p / S, [r0, r1] = span(box.y0, box.y1, up), off = Math.max(w, h) - Math.min(w, h) * Math.sqrt(3);
      const sides = [90, 210, 330].map((a, role) => {
        const at = (deg: number): Point => [S * Math.cos(deg * Math.PI / 180), S * Math.sin(deg * Math.PI / 180)], cell: Ring = [at(a - 60), at(a), at(a + 60), [0, 0]], [x, y] = at(a).map(n => n / 2);
        return { role, cell, ring: cell.map(([u, v]): Point => [x + (u - x) * k, y + (v - y) * k]) };
      });
      for (let r = r0; r <= r1; r++) {
        const shift = r % 2 === 0 ? 0 : across / 2, [c0, c1] = span(box.x0 - shift, box.x1 - shift, across);
        for (let c = c0; c <= c1; c++) for (const s of sides) { const put = ([a, b]: Point): Point => [a + c * across + shift, b + r * up]; tiles.push({ key: `${r}:${c}:${s.role}`, ring: s.ring.map(put), cell: s.cell.map(put), role: s.role, row: r, col: c, alt: r % 2 !== 0 }); }
      }
      return { tiles, note: null, ...Math.abs(off) > 1 ? { about: `These diamonds are ${len(Math.abs(off))} ${off > 0 ? 'longer' : 'shorter'} than ones that fit six round a point exactly, so the joints will not be quite even. They are drawn true to shape.` } : {} };
    }
    case 'courses': {
      // Rows of different tile, one above the other, in the order given and then again from the first.
      const rows = [size, ...others], tall = rows.reduce((t, r) => t + r[1] + joint, 0), [n0, n1] = span(box.y0, box.y1, tall);
      for (let n = n0; n <= n1; n++) {
        let y = n * tall;
        rows.forEach(([rw, rh], role) => {
          const r = n * rows.length + role, step = rw + joint, shift = (((r * pattern.offset) % 1) + 1) % 1 * step, [c0, c1] = span(box.x0 - shift, box.x1 - shift, step);
          for (let c = c0; c <= c1; c++) add(`${r}:${c}`, c * step + shift, y, step, rh + joint, rw, rh, r, c, undefined, role);
          y += rh + joint;
        });
      }
      return { tiles, note: null };
    }
    case 'chevron': {
      const { wide, rise, pitch, side } = chevronOf(size, pattern.angleDeg, joint), step = wide + joint, gap = half * pitch / (Math.min(w, h) + joint); // half a joint, measured straight up
      const [c0, c1] = span(box.x0, box.x1, step), [r0, r1] = span(box.y0 - rise * step, box.y1, pitch);
      // Columns lean up to the right and up to the left in turn. The points of each row are level with one another.
      for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) {
        const left = c * step - half, right = left + step, y = r * pitch - half, up = c % 2 === 0, at = (x: number) => y + rise * (up ? x - left : right - x);
        const band = (a: number, b: number, off: number): Ring => [[a, at(a) + off], [b, at(b) + off], [b, at(b) + pitch - off], [a, at(a) + pitch - off]];
        if (near({ x0: left, x1: right, y0: y, y1: y + rise * step + pitch })) tiles.push({ key: `${r}:${c}`, cell: band(left, right, 0), ring: band(left + half, right - half, gap), role: 0, row: r, col: c, alt: !up });
      }
      return { tiles, note: null, about: `Every tile has both ends cut at ${+pattern.angleDeg.toFixed(1)}°, which leaves long sides of ${len(side)}. Buy it cut like that, or cut the ends of each tile; whole ones are not in the cut list.` };
    }
    case 'octagon-dot': {
      const dot = others[0][0], clip = clipOf(dot, joint);
      if (clip <= 0 || clip > w / 2 - 1) throw new Error(`The ${clip <= 0 ? 'small' : 'large'} tile is too small for this pattern. The small squares have to fit between four corners of the large ones.`);
      const leg = Math.SQRT2 * (dot + joint) / 2, reach = leg; // of the cells, along the sides, and of a small tile's cell from its middle
      const eight = (x: number, y: number, a: number, c: number): Ring => [[x + c, y], [x + a - c, y], [x + a, y + c], [x + a, y + a - c], [x + a - c, y + a], [x + c, y + a], [x, y + a - c], [x, y + c]];
      const four = (x: number, y: number, a: number): Ring => [[x, y - a], [x + a, y], [x, y + a], [x - a, y]];
      const [r0, r1] = span(box.y0, box.y1, W), [c0, c1] = span(box.x0, box.x1, W);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const x = c * W, y = r * W, place = { row: r, col: c, alt: Math.abs(r + c) % 2 === 1 }, X = x - half, Y = y - half;
        if (near({ x0: X, y0: Y, x1: X + W, y1: Y + W })) tiles.push({ key: `${r}:${c}`, ring: eight(x, y, w, clip), cell: eight(X, Y, W, leg), role: 0, ...place });
        if (near({ x0: X - reach, y0: Y - reach, x1: X + reach, y1: Y + reach })) tiles.push({ key: `${r}:${c}:dot`, ring: four(X, Y, dot * Math.SQRT1_2), cell: four(X, Y, reach), role: 1, ...place });
      }
      return { tiles, note: null, about: `Each large tile has ${len(clip)} clipped off its corners, measured along the sides. Buy octagons that match the small squares, or clip square tile; whole ones are not in the cut list.` };
    }
    case 'pinwheel': {
      // Each small square sits at the lower right of a large one. The pattern repeats every (A, B) and (-B, A), whatever the two sizes.
      const small = others[0][0], A = W, B = small + joint, turn = A * A + B * B;
      const is = corners.map(([x, y]) => (x * A + y * B) / turn), js = corners.map(([x, y]) => (y * A - x * B) / turn);
      for (let i = Math.floor(Math.min(...is)) - 2; i <= Math.max(...is) + 2; i++) for (let j = Math.floor(Math.min(...js)) - 2; j <= Math.max(...js) + 2; j++) {
        const x = i * A - j * B, y = i * B + j * A;
        add(`${j}:${i}`, x, y, A, A, w, w, j, i);
        add(`${j}:${i}:small`, x + A, y, B, B, small, small, j, i, undefined, 1);
      }
      return { tiles, note: null };
    }
    case 'windmill': {
      const long = Math.max(w, h), short = Math.min(w, h), L = long + joint, S = short + joint, side = L + S, middle = others[0][0], room = L - S - middle;
      if (room < -0.01) throw new Error(`The small tile is too large: the four long ones leave a square of ${len(Math.max(0, L - S - joint))} for it.`);
      const [r0, r1] = span(box.y0, box.y1, side), [c0, c1] = span(box.x0, box.x1, side);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const x = c * side, y = r * side, key = `${r}:${c}`;
        add(`${key}:0`, x, y, L, S, long, short, r, c, false); add(`${key}:1`, x + L, y, S, L, short, long, r, c, true);
        add(`${key}:2`, x + S, y + L, L, S, long, short, r, c, false); add(`${key}:3`, x, y + S, S, L, short, long, r, c, true);
        add(`${key}:middle`, x + S, y + S, L - S, L - S, middle, middle, r, c, undefined, 1);
      }
      return { tiles, note: Math.abs(room - joint) < 0.5 ? null : `The joint round the small tile is ${len((joint + room) / 2)} instead of ${len(joint)}. A tile of ${len(L - S - joint)} would fit evenly.` };
    }
    case 'four-sizes': {
      const sizes = [size, ...others], M = moduleOf(sizes, joint), side = 6 * M, [r0, r1] = span(box.y0, box.y1, side), [c0, c1] = span(box.x0, box.x1, side);
      const widest = Math.max(...FOUR_SIZES.flatMap(([role, , , a, b]) => [Math.max(a, b) * M - Math.max(...sizes[role]), Math.min(a, b) * M - Math.min(...sizes[role])]));
      if (widest > M / 3) throw new Error(`These four sizes do not fit together. For a module of ${len(M)} they have to be ${[[3, 2], [2, 2], [2, 1], [1, 1]].map(([a, b]) => `${len(a * M - joint)} × ${len(b * M - joint)}`).join(', ')}.`);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) FOUR_SIZES.forEach(([role, x, y, a, b], i) => {
        const [p, q] = sizes[role], long = Math.max(p, q), short = Math.min(p, q);
        add(`${r}:${c}:${i}`, (c * 6 + x) * M, (r * 6 + y) * M, a * M, b * M, a >= b ? long : short, a >= b ? short : long, r, c, i % 2 === 1, role);
      });
      return { tiles, note: widest - joint < 0.5 ? null : `The four sizes do not come to the same module, so joints are up to ${len(widest)} wide instead of ${len(joint)}.` };
    }
  }
}
