// Blooms from edge to edge: big flowers that overlap, run into each other and are cut off by the edges, with no ground at all. They are drawn as lines are:
// petal over petal from the back to the front, and every region between two lines is one piece. The stone carries the picture, so all of a design is one quiet
// family of marbles and neighbors differ only a little. The flowers are ours, put together by rule; another `way` is another garden of the same flower.
import type { P, Piece } from './geoArt.ts';
import { art, type PictureArt } from './pictureArt.ts';
import { calla, leaf, lotus, O, pad, peony, petal, RAD, rose, tulip, type Flower, type Luck, type Petal, type Role } from './bloomForms.ts';
import { clamp, hash, lerp, ribbon, Sheet } from './pictureArtSheet.ts';

// ---------------------------------------------------------------- the lines
/** Draws every joint again as one long easy line. The grid leaves small steps in lines that lie nearly level or upright, and they show in a flower this large. Pieces on
 *  both sides of a line share its points, so each line is smoothed once for the two of them; where three meet, and at the rim, nothing moves. */
function silk(pieces: Piece[], w: number, h: number, soft = 0.6): Piece[] {
  const name = ([x, y]: P) => `${x.toFixed(6)},${y.toFixed(6)}`, near = new Map<string, Set<string>>(), step = soft / 3, tie = (a: string, b: string) => near.set(a, (near.get(a) ?? new Set()).add(b));
  for (const { p } of pieces) p.forEach((a, i) => { const m = name(a), n = name(p[(i + 1) % p.length]); tie(m, n); tie(n, m); });
  const rim = ([x, y]: P) => Math.abs(Math.abs(x) - w / 2) < 1e-6 || Math.abs(Math.abs(y) - h / 2) < 1e-6, node = (a: P) => rim(a) || near.get(name(a))!.size !== 2, done = new Map<string, P[]>();
  const weights = Array.from({ length: 19 }, (_, k) => Math.exp(-(((k - 9) * step / soft) ** 2) / 2)), sum = weights.reduce((a, b) => a + b, 0);
  const smoothed = (line: P[], closed: boolean): P[] => {
    let long = 0; const at = [0]; for (let i = 1; i < line.length; i++) at.push(long += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const n = Math.max(2, Math.round(long / step)); if (n < 4) return line;
    let k = 0; const even = Array.from({ length: n + 1 }, (_, i): P => { const d = long * i / n; while (k < line.length - 2 && at[k + 1] < d) k++; const t = clamp((d - at[k]) / (at[k + 1] - at[k] || 1)); return [lerp(line[k][0], line[k + 1][0], t), lerp(line[k][1], line[k + 1][1], t)]; });
    // Past its ends a line goes on turned about them, so that it still ends where it did.
    const get = (l: P[], i: number, j: 0 | 1): number => closed ? l[(i % n + n) % n][j] : i < 0 ? 2 * l[0][j] - l[Math.min(n, -i)][j] : i > n ? 2 * l[n][j] - l[Math.max(0, 2 * n - i)][j] : l[i][j];
    const once = (l: P[]) => l.map((_, i): P => [0, 1].map(j => weights.reduce((a, v, q) => a + v * get(l, i + q - 9, j as 0 | 1), 0) / sum) as P), a = once(even), b = once(a), out = a.map((p, i): P => [2 * p[0] - b[i][0], 2 * p[1] - b[i][1]]);
    if (!closed) { out[0] = line[0]; out[n] = line.at(-1)!; }
    const keep = new Uint8Array(n + 1), go: [number, number][] = closed ? [[0, n >> 1], [n >> 1, n]] : [[0, n]]; keep[0] = keep[n] = 1; if (closed) keep[n >> 1] = 1;
    while (go.length) { const [i, j] = go.pop()!, [ax, ay] = out[i], [bx, by] = out[j], l = Math.hypot(bx - ax, by - ay) || 1; let far = 0.006, m = -1; for (let q = i + 1; q < j; q++) { const d = Math.abs((bx - ax) * (out[q][1] - ay) - (by - ay) * (out[q][0] - ax)) / l; if (d > far) { far = d; m = q; } } if (m > 0) { keep[m] = 1; go.push([i, m], [m, j]); } }
    return out.filter((_, i) => keep[i]);
  };
  return pieces.map(({ s, p }) => {
    const from = p.findIndex(node), n = p.length;
    if (from < 0) return { s, p: smoothed([...p, p[0]], true).slice(0, -1) };
    const ring: P[] = []; let line: P[] = [p[from]];
    for (let i = 1; i <= n; i++) {
      const q = p[(from + i) % n]; line.push(q); if (!node(q)) continue;
      const back = name(line[0]) > name(q) || name(line[0]) === name(q) && name(line[1]) > name(line.at(-2)!), way = back ? [...line].reverse() : line, key = way.length > 2 ? name(way[0]) + name(way[1]) + name(way.at(-1)!) : '';
      let ready = done.get(key); if (!ready) { ready = line.every(rim) ? way : smoothed(way, false); if (key) done.set(key, ready); }
      ring.push(...(back ? [...ready].reverse() : ready).slice(0, -1)); line = [q];
    }
    return { s, p: ring };
  });
}

/** Where a piece runs out to the rim in a tail too narrow to cut, its two sides are led together, so that it ends in a point there and what lies beside it takes the rest. */
function tails(pieces: Piece[], w: number, h: number, least = 0.38, reach = 1.6): Piece[] {
  const on = ([x, y]: P) => Math.abs(Math.abs(x) - w / 2) < 1e-6 ? 1 : Math.abs(Math.abs(y) - h / 2) < 1e-6 ? 0 : -1, pairs: { a: P; b: P; m: P }[] = [];
  for (const { p } of pieces) if (p.length > 5) p.forEach((a, i) => { const b = p[(i + 1) % p.length], k = on(a), j = k === 1 ? 1 : 0, o = k === 1 ? 0 : 1; if (k >= 0 && on(b) === k && a[o] === b[o] && Math.hypot(a[0] - b[0], a[1] - b[1]) < least && [a, b].every(q => Math.abs(Math.abs(q[j]) - (j ? h : w) / 2) > 1)) pairs.push({ a, b, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }); });
  if (!pairs.length) return pieces;
  const moved = (q: P): P => { let [x, y] = q; for (const { a, b, m } of pairs) { const u = Math.hypot(q[0] - a[0], q[1] - a[1]), v = Math.hypot(q[0] - b[0], q[1] - b[1]), n = u < v ? a : b, d = Math.min(u, v); if (d < 1e-9) return m; if (d >= reach || on(q) >= 0) continue; const k = (1 - d / reach) ** 2; x += (m[0] - n[0]) * k; y += (m[1] - n[1]) * k; } return [x, y]; };
  return pieces.map(({ s, p }) => ({ s, p: p.map(moved).filter((q, i, all) => { const o = all[(i + all.length - 1) % all.length]; return q[0] !== o[0] || q[1] !== o[1]; }) }));
}

// ---------------------------------------------------------------- the garden
type Garden = {
  flower: Flower; /** Height of a flower in inches on a surface of about 60 x 60 in. */ size: number; /** The middle of the flower above its foot. */ heart: number;
  /** Where its small heart is, above the foot: no other flower is laid over that. */ eye?: number; /** How close they stand, in flowers. */ apart: number; /** The way they lean: degrees at a place, both from -1 to 1. */ lean: (x: number, y: number) => number; loose: number; /** Sizes of the flowers: the least, the most, and the share of large ones. */ sizes?: [number, number, number];
  /** What fills the space between: petals of the flower behind, leaves with them, round pads, or long leaves (`blades` of them from under each flower). */ between: 'petals' | 'both' | 'pads' | 'blades'; blades?: number; /** What lies behind stands upright in rows, as in a bed. */ bed?: boolean; /** These leaves are one piece each, not split along their rib. */ whole?: boolean; ruffled: number; /** The least part of a leaf or a loose petal, and of any other, that stays a piece, in squares of a flower's height. */ scrap?: number; crumb?: number; /** How much larger the flowers of a large surface may be. */ grow?: number; /** Stones that a flower keeps to, one of these sets for each. */ moods?: string[][];
  /** Stones for each role, and how much each is wanted. */ stones: Partial<Record<Role, Record<string, number>>> & { front: Record<string, number> };
};
/** What petals leave between them is often a crumb. Each goes whole to the neighbor it touches most, and rather to what lies behind than to a petal in front, which would lose its line. */
function settle(sheet: Sheet, roles: Role[], loose: number, least: number): void {
  const { nx, ny } = sheet, cell = sheet.cx * sheet.cy, stack = new Int32Array(nx * ny), green = (r: Role) => r === 'leaf' || r === 'shade' || r === 'stem', behind = (r: Role) => r === 'skirt' || green(r);
  for (let round = 0; round < 4; round++) {
    const { lab } = sheet, seen = new Uint8Array(lab.length), found: { cells: number[]; role: Role; own: number; to: Map<number, number> }[] = [], most = new Map<number, number>();
    for (let p0 = 0; p0 < lab.length; p0++) {
      if (seen[p0]) continue;
      const l = lab[p0], cells: number[] = [], to = new Map<number, number>(); let top = 0; stack[top++] = p0; seen[p0] = 1;
      while (top) { const p = stack[--top], i = p % nx; cells.push(p); for (const q of [i ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, p - nx, p + nx < lab.length ? p + nx : -1]) { if (q < 0) continue; const b = lab[q]; if (b === l) { if (!seen[q]) { seen[q] = 1; stack[top++] = q; } } else if (b >= 0) to.set(b, (to.get(b) ?? 0) + 1); } }
      most.set(l, Math.max(most.get(l) ?? 0, cells.length)); found.push({ cells, role: l < 0 ? 'skirt' : roles[l], own: l, to });
    }
    let moved = false;
    for (const { cells, role, own, to } of found.sort((a, b) => a.cells.length - b.cells.length)) {
      if (own >= 0 && cells.length * cell >= (role === 'stem' ? Math.max(3, least / 2.5) : behind(role) ? loose : role === 'bud' ? 0 : least)) continue;
      const best = [...to].map(([b, n]) => [b, n * (roles[b] === 'skirt' ? 3 : green(roles[b]) ? green(role) ? roles[b] === 'stem' ? 0.2 : roles[b] === role ? 5 : 3 : roles[b] === 'stem' ? 0.05 : 1 : roles[b] === 'back' ? 1.6 : roles[b] === 'bud' ? 0.01 : behind(role) ? 0.4 : 1)]).sort((a, b) => b[1] - a[1])[0];
      // What is large enough to be cut stays by itself before it spoils the outline of a petal or a stem.
      if (best && behind(role) && role !== 'stem' && cells.length * cell >= 1.5 * least && (!behind(roles[best[0]]) || roles[best[0]] === 'stem')) continue;
      if (best) { for (const p of cells) lab[p] = best[0]; moved = true; }
    }
    if (!moved) break;
  }
  // A part of a petal that shows on the other side of what lies on it is a piece of its own, with a stone of its own.
  const { lab } = sheet, seen = new Uint8Array(lab.length), first = new Set<number>();
  for (let p0 = 0; p0 < lab.length; p0++) {
    const l = lab[p0]; if (seen[p0] || l < 0) continue;
    let n = l; if (first.has(l)) { n = sheet.add('snow'); roles[n] = roles[l]; } first.add(l);
    const cells: number[] = []; let top = 0; stack[top++] = p0; seen[p0] = 1;
    while (top) { const p = stack[--top], i = p % nx; cells.push(p); for (const q of [i ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, p - nx, p + nx < lab.length ? p + nx : -1]) if (q >= 0 && lab[q] === l && !seen[q]) { seen[q] = 1; stack[top++] = q; } }
    if (n !== l) for (const p of cells) lab[p] = -2 - n;
  }
  for (let p = 0; p < lab.length; p++) if (lab[p] < -1) lab[p] = -2 - lab[p];
}
/** A piece longer than a shop can handle would be sawn straight through. It is parted here along a curve instead, as a petal
 *  folds over, and tells which two belong together: they get the same stone. */
const HANDLED = 21.5;
function part(sheet: Sheet, roles: Role[], bow: number): Map<number, number> {
  const twins = new Map<number, number>();
  const { lab, nx, stones } = sheet, cells: number[][] = stones.map(() => []); lab.forEach((l, p) => { if (l >= 0) cells[l].push(p); });
  cells.forEach((all, l) => {
    const at = (p: number): P => [sheet.x(p % nx), sheet.y(Math.floor(p / nx))]; let x = 0, y = 0; for (const p of all) { const [a, b] = at(p); x += a / all.length; y += b / all.length; }
    let xx = 0, yy = 0, xy = 0; for (const p of all) { const [a, b] = at(p); xx += (a - x) ** 2; yy += (b - y) ** 2; xy += (a - x) * (b - y); }
    const turn = Math.atan2(2 * xy, xx - yy) / 2, c = Math.cos(turn), s = Math.sin(turn), along = (p: number): P => { const [a, b] = at(p); return [(a - x) * c + (b - y) * s, (b - y) * c - (a - x) * s]; };
    let low = Infinity, high = -Infinity; for (const p of all) { const u = along(p)[0]; low = Math.min(low, u); high = Math.max(high, u); }
    if (high - low <= HANDLED) return;
    const n = sheet.add('snow'); roles[n] = roles[l]; twins.set(n, l).set(l, n); for (const p of all) { const [u, v] = along(p); if (u + bow * v * v > (low + high) / 2 + 1) lab[p] = n; }
  });
  return twins;
}
function garden(w: number, h: number, way: number, g: Garden, id: number): Piece[] {
  const [little, large, often] = g.sizes ?? [0.86, 1.18, 0.4], sizeOf = (n: number) => { const a = hash(seed, n, 13), b = hash(seed, n, 19); return b < often || !n ? lerp((little + large) / 2, large, a) : lerp(little, (little + large) / 2, a); };
  const sheet = new Sheet(w, h), seed = id * 1000 + way, S = g.size * clamp((Math.sqrt(w * h) / 60) ** 0.35, 0.78, g.eye === undefined ? 1.28 : g.grow ?? 1.08 /* a petal in one piece */), over = 0.42 * S;
  // Each stands as near to the others as its size lets it, somewhere: close, but in no rows.
  const spots: { x: number; y: number; s: number }[] = [], tries = Math.ceil(500 + 60 * w * h / S / S), first = { x: (hash(seed, 1) - 0.5) * w * 0.7, y: (hash(seed, 2) - 0.5) * h * 0.7 };
  const any = Array.from({ length: tries }, (_, i) => ({ x: (hash(seed, i, 11) - 0.5) * (w + 2 * over), y: (hash(seed, i, 12) - 0.5) * (h + 2 * over), s: 1 }));
  for (let next: { x: number; y: number } | null = first; next;) {
    spots.push({ ...next, s: sizeOf(spots.length) });
    const s = sizeOf(spots.length); let best = Infinity; next = null;
    for (const c of any) { let near = Infinity, sum = 0, ok = true; for (const o of spots) { const d = Math.hypot(c.x - o.x, c.y - o.y) / ((s + o.s) / 2 * g.apart * S); if (d < 1) { ok = false; break; } near = Math.min(near, d); sum += Math.max(0, 1.7 - d); } if (ok && near - 0.12 * sum < best) { best = near - 0.12 * sum; next = c; } }
  }
  const roles: Role[] = [], mood: (string[] | undefined)[] = [], paint = (list: Petal[], at: P, turn: number, size: number, flip: boolean, keep?: string[]) => { const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD); for (const { r: made, p } of list) { const r = made === 'shade' && !g.stones.shade ? 'leaf' : made; mood[sheet.stones.length] = keep; roles[sheet.stones.length] = r; sheet.piece('snow', p.map(([x, y]): P => { const X = (flip ? -x : x) * size, Y = -(y - g.heart) * size; return [at[0] + X * c - Y * s, at[1] + X * s + Y * c]; })); } };
  const luck = (n: number): Luck => ({ rnd: k => hash(seed, n, 100 + k), off: (k, most) => (2 * hash(seed, n, 100 + k) - 1) * most });
  const blooms = spots.map((o, n) => ({ ...o, n, turn: g.lean(o.x / w * 2, o.y / h * 2) + (hash(seed, n, 14) * 2 - 1) * g.loose, flip: hash(seed, n, 15) < 0.5 }));
  // What is between comes first and so lies behind: each flower has a last row of broad loose petals, whole ones over those of the flower behind it.
  const heart: P = [0, g.heart], reach = 0.5 * g.apart + 0.34, order = [...blooms].sort((a, b) => hash(seed, a.n, 18) - hash(seed, b.n, 18));
  // On a pond these are broad round pads, which all lie level.
  if (g.between === 'pads') {
    // Water, in long level pieces that swell and narrow, and the pads on it.
    const at = sheet.stones.length; sheet.rows((x, y) => { const row = y / (0.52 * S) + 0.35 * Math.sin(x / S * 2.1 + seed) + 0.16 * Math.sin(x / S * 4.3 + y / S); return { row, along: x / (0.85 * S) }; }, () => 'snow', undefined, 1, 0.5); for (let k = at; k < sheet.stones.length; k++) roles[k] = 'shade';
  }
  // In a bed long calm blades stand up behind the flowers, side by side, each with its tip before the next one above.
  else if (g.bed) { const at = sheet.stones.length; sheet.rows((x, y) => { const row = x / (0.58 * S) + 0.4 * Math.sin(y / S * 1.15 + seed) + 0.1 * Math.sin(y / S * 2.6 + x / S), u = Math.abs(2 * (row - Math.floor(row)) - 1); return { row, along: y / (1.05 * S) - 0.25 * u - 0.2 * u ** 3 }; }, () => 'snow'); for (let k = at; k < sheet.stones.length; k++) roles[k] = 'skirt'; }
  // Under the long leaves lie more of them, broad ones, so that nothing between the flowers is left without a shape.
  else if (g.between === 'blades') for (const o of order) { const l = luck(o.n + 500); const m = g.whole ? 2 : 4; for (let i = 0; i < m; i++) paint([{ r: 'skirt', p: petal(heart, 360 / m * (i + l.rnd(0) + l.off(i + 1, 0.2)), reach * (1.15 + 0.25 * l.rnd(i + 10)), 0.8, { belly: 0.45, tip: 1, bend: (l.rnd(i + 20) < 0.5 ? 1 : -1) * 0.12 }) }], [o.x, o.y], o.turn, S * o.s, o.flip); }
  else for (const o of order) { const m = 5, l = luck(o.n + 500); for (let i = 0; i < m; i++) paint([{ r: 'skirt', p: petal(heart, 360 / m * (i + l.rnd(0) + l.off(i + 1, 0.2)), reach * (0.95 + 0.25 * l.rnd(i + 10)), 0.74, { belly: 0.7, tip: 0.5, bend: 0.1, ruffled: g.ruffled, every: 0.24, seed: seed + o.n * 9 + i }) }], [o.x, o.y], o.turn, S * o.s, o.flip); }
  // Long leaves in two halves sweep out from under each flower.
  if (g.blades) for (const o of order) { const l = luck(o.n + 900), m = g.blades; for (let i = 0; i < m; i++) paint(leaf([0, g.heart - 0.4], 360 / m * (i + 0.5 + l.off(i, 0.16)), 1.05 + l.off(i + 10, 0.14), 0.46, (i % 2 ? 1 : -1) * 0.13).slice(0, g.whole ? 1 : 2), [o.x, o.y], o.turn, S * Math.min(1, o.s), o.flip); }
  // Where most is left between the flowers a leaf or a pointed petal grows from under one of them, and its tip ends in the open.
  const open: { x: number; y: number; d: number }[] = [], fine = S / 14;
  for (let y = -h / 2; y <= h / 2; y += fine) for (let x = -w / 2; x <= w / 2; x += fine) open.push({ x, y, d: Math.min(...spots.map(o => (Math.hypot(x - o.x, y - o.y) - 0.47 * S * o.s) / S)) });
  const gaps: typeof open = []; for (const c of open.sort((a, b) => b.d - a.d)) if (c.d > 0.1 && gaps.every(o => Math.hypot(o.x - c.x, o.y - c.y) > (g.between === 'pads' ? 0.84 : 0.55) * S)) gaps.push(c);
  const before: (() => void)[] = []; // leaves that lie before the blooms
  if (g.between === 'pads') gaps.forEach((c, n) => { const l = luck(n + 500), o = [...blooms].sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0], notch = Math.atan2(c.y - o.y, c.x - o.x) / RAD + l.off(2, 40); /* on its open side */ roles[sheet.stones.length] = 'skirt'; sheet.piece('snow', pad([c.x, c.y], Math.min(10.4, clamp(c.d + 0.2, 0.3, 0.45) * S), notch)); });
  else if (g.between !== 'blades') gaps.reverse().forEach((c, n) => {
    const from = [...blooms].sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[Math.floor(hash(seed, n, 41) * 2.99) % blooms.length], dx = c.x - from.x, dy = c.y - from.y, l = Math.hypot(dx, dy) || 1, start = (g.between === 'both' ? 0.42 : 0.3) * S * from.s, long = l - start + (c.d + 0.06) * S, wide = Math.min(0.5 * long, ((g.between === 'both' ? 0.3 : 0.24) + 1.1 * c.d) * S), bend = (hash(seed, n, 42) < 0.5 ? -1 : 1) * lerp(0.08, 0.15, hash(seed, n, 43)), deg = -Math.atan2(dy, dx) / RAD;
    if (long < 0.3 * S || long > (g.between === 'both' ? 0.85 : 1.2) * S) return;
    const at: P = [from.x + dx / l * start, from.y + dy / l * start], up = (list: Petal[]) => { for (const { r, p } of list) { roles[sheet.stones.length] = r === 'shade' && !g.stones.shade ? 'leaf' : r; sheet.piece('snow', p.map(([x, y]): P => [at[0] + x, at[1] - y])); } };
    if (g.between === 'petals') up([{ r: 'skirt', p: petal(O, deg, long, wide, { belly: 0.56, tip: 0.85, bend }) }]); else before.push(() => up(leaf(O, deg, long, wide, bend)));
  });
  // Which flower lies on which: the next one down is always the one whose heart those still to come would cover least.
  if (g.eye !== undefined) {
    const left = [...order], eye = new Map(order.map(o => { const t = o.turn * RAD, d = (g.eye! - g.heart) * S * o.s; return [o, { x: o.x + d * Math.sin(t), y: o.y - d * Math.cos(t) }]; }));
    const hidden = (o: typeof order[number]) => { const e = eye.get(o)!; return left.reduce((n, q) => q === o ? n : n + Math.max(0, 0.85 - Math.hypot(e.x - q.x, e.y - q.y) / S / q.s), 0); };
    order.length = 0; while (left.length) { let k = 0, least = Infinity; left.forEach((o, i) => { const n = hidden(o); if (n < least - 1e-9) { least = n; k = i; } }); order.push(...left.splice(k, 1)); }
  }
  // No leaf of one lies on the bloom of another.
  const flowers = order.map(o => ({ o, all: g.flower(luck(o.n), o.s) }));
  // A stem never ends in the open: it runs on in one long bend until it is behind the next flower below, or off the edge. Leaves clasp it on its way.
  for (const { o, all } of flowers) {
    const old = all.find(q => q.r === 'stem'); if (!old) continue;
    const k = S * o.s, c = Math.cos(o.turn * RAD), s = Math.sin(o.turn * RAD), foot: P = [o.x - g.heart * k * s, o.y + g.heart * k * c], down = h / 2 - foot[1];
    let far = down, to: P = [foot[0] - s * down * 0.4, h / 2 + 1]; for (const q of blooms) { const dx = q.x - foot[0], dy = q.y - foot[1], d = Math.hypot(1.7 * dx, dy); if (q !== o && dy > 0.4 * S && Math.abs(dx) < dy && d < far) { far = d; to = [q.x, q.y]; } }
    const long = Math.hypot(to[0] - foot[0], to[1] - foot[1]), a: P = [foot[0] - s * long * 0.4, foot[1] + c * long * 0.4], b: P = [to[0], to[1] - long * 0.3], line = Array.from({ length: 41 }, (_, i): P => { const t = i / 40, u = 1 - t; return [0, 1].map(j => u ** 3 * foot[j] + 3 * u * u * t * a[j] + 3 * u * t * t * b[j] + t ** 3 * to[j]) as P; });
    const clasp = line[Math.min(40, Math.round(0.85 * k / long * 40))], put = (r: Role, p: P[]) => { roles[sheet.stones.length] = r; sheet.piece('snow', p); };
    // Where little of the stem shows there is no room for a leaf.
    if (long > 1.12 * S || far === down && down > 0.3 * S) for (const { r, p } of all) if (r === 'leaf' || r === 'shade') put(r, p.map(([x, y]): P => { const X = (o.flip ? -1 : 1) * (x - all[0].p[0][0]) * k, Y = -(y - all[0].p[0][1]) * k; return [clasp[0] + X * c - Y * s, clasp[1] + X * s + Y * c]; }));
    if (down > 0) put('stem', ribbon(line, () => 0.085 * k));
  }
  for (const green of [true, false]) for (const { o, all } of flowers) if (!green || all.every(q => q.r !== 'stem')) paint(all.filter(q => (q.r === 'leaf' || q.r === 'shade' || q.r === 'stem') === green), [o.x, o.y], o.turn, S * o.s, o.flip, g.moods?.[Math.floor(hash(seed, o.n, 44) * g.moods.length)]);
  for (const lay of before) lay();

  settle(sheet, roles, (g.scrap ?? (g.eye === undefined ? 0.026 : 0.045)) * S * S, (g.crumb ?? 0.0115) * S * S); const twins = part(sheet, roles, g.eye === undefined ? 0.035 : 0.085);
  // The stones: the largest pieces choose first, each what suits its role and no neighbor has, and what there is too little of so far.
  const { lab, nx, ny } = sheet, size = new Float64Array(sheet.stones.length), beside = sheet.stones.map(() => new Map<number, number>());
  for (let p = 0; p < lab.length; p++) { const a = lab[p]; if (a < 0) continue; size[a]++; for (const q of [p % nx < nx - 1 ? p + 1 : p, p + nx < nx * ny ? p + nx : p]) { const b = lab[q]; if (b >= 0 && b !== a) { beside[a].set(b, (beside[a].get(b) ?? 0) + 1); beside[b].set(a, (beside[b].get(a) ?? 0) + 1); } } }
  const has = new Map<Role, Map<string, number>>(), got: (string | null)[] = sheet.stones.map(() => null);
  for (const n of [...size.keys()].sort((a, b) => size[b] - size[a])) {
    const role = roles[n], wish = g.stones[role] ?? g.stones.front, mine = has.get(role) ?? new Map<string, number>(), all = [...mine.values()].reduce((a, b) => a + b, 0) + size[n], total = Object.values(wish).reduce((a, b) => a + b, 0), rim = [...beside[n].values()].reduce((a, b) => a + b, 0) || 1;
    const twin = twins.get(n), touch = [...beside[n], ...twin === undefined ? [] : beside[twin]];
    let best = twin === undefined ? '' : got[twin] ?? '', least = best ? -Infinity : Infinity;
    Object.entries(wish).forEach(([stone, much], k) => { let same = 0; for (const [b, l] of touch) if (got[b] === stone) same += l; const cost = 2.2 * same / rim + ((mine.get(stone) ?? 0) + size[n]) / all / (much / total) * 0.55 + 0.5 * hash(seed, n, 30 + k) + (mood[n] && role !== 'bud' && role !== 'deep' && role !== 'flame' && !mood[n]!.includes(stone) ? 1.6 : 0); if (cost < least) { least = cost; best = stone; } });
    got[n] = best; mine.set(best, (mine.get(best) ?? 0) + size[n]); has.set(role, mine);
  }
  sheet.stones = got.map(s => s!);
  return silk(tails(sheet.cut(0.52, Math.max(1.1, (g.bed ? 0.009 : 0.0062) * S * S)), w, h), w, h).filter(x => x.p.length > 2 /* what the lines closed over is gone */);
}

// ---------------------------------------------------------------- the list
const WAYS = 24;
let made = 0;
const bloom = (id: string, name: string, words: string, g: Garden, shelf: PictureArt['shelf'] = 'flowers'): PictureArt => { const n = ++made; return art(id, name, shelf, ['wall', 'panel', 'floor'], [30, 30], words, (w, h, way) => garden(w, h, way, g, n), { line: 'dark', ways: WAYS }); };
export const BLOOM_ART: PictureArt[] = [
  bloom('garden-rose', 'Garden roses', 'Round roses wound petal over petal about a small heart, some full on and some turned aside, in cream, blush and white marble with gray-green leaves, for a bedroom wall or a tub surround.', {
    flower: rose, size: 19, heart: 0.5, apart: 0.97, sizes: [0.8, 1.45, 0.3], lean: (x, y) => 16 * x + 10 * y, loose: 38, between: 'blades', blades: 3, whole: true, scrap: 0.12, crumb: 0.0135, ruffled: 0.014,
    stones: { front: { ivory: 4, snow: 4, petal: 2.5 }, inner: { snow: 3, rosato: 1.6, ivory: 3 }, back: { paonazzo: 4, ivory: 3, snow: 2 }, deep: { rosato: 2, silver: 2, petal: 2 }, bud: { silver: 2, taupe: 1, ivory: 1.5, rosato: 1.5 }, skirt: { silver: 1 }, leaf: { mist: 1 }, shade: { mist: 1 } } }),
  bloom('water-lily', 'Water lilies', 'Lilies with rings of pointed petals about a golden heart, some wide open and some like a cup, in white, cream and blush marble among round gray-green pads on dark gray water, for a shower or a pool wall.', {
    flower: lotus, size: 23, grow: 1, heart: 0.36, eye: 0.36, apart: 1.42, sizes: [0.76, 1.06, 0.45], lean: (x, y) => 10 * Math.sin(3 * x + y), loose: 26, between: 'pads', ruffled: 0, scrap: 0.03, crumb: 0.009, moods: [['snow', 'paonazzo'], ['petal', 'ivory'], ['snow', 'ivory']],
    stones: { front: { snow: 6, petal: 2, ivory: 2 }, inner: { snow: 4, petal: 3, ivory: 1.5 }, back: { paonazzo: 3, petal: 3, snow: 2, ivory: 2 }, deep: { rosato: 3, ivory: 2 }, bud: { almond: 1 }, skirt: { mist: 1 }, shade: { graphite: 1 } } }),
  bloom('peony-wall', 'Peony wall', 'Big ruffled peonies in white, cream and warm gray marble that overlap from edge to edge, for a shower wall or behind a tub.', {
    flower: peony, size: 23, grow: 1, heart: 0.5, eye: 0.77, apart: 1.16, sizes: [0.9, 1.01, 0.5], lean: (x, y) => 24 * Math.sin(2 * x + 1.3 * y), loose: 42, between: 'petals', ruffled: 0.022, moods: [['snow', 'paonazzo'], ['snow', 'paonazzo', 'ivory'], ['snow', 'paonazzo', 'silver']],
    stones: { front: { snow: 5, paonazzo: 5, silver: 1, ivory: 1 }, inner: { snow: 4, silver: 1.5, ivory: 2.5, paonazzo: 2 }, back: { paonazzo: 5, ivory: 1.5, silver: 1.5, snow: 3 }, deep: { silver: 4, taupe: 1.5, ivory: 1.5 }, bud: { silver: 3, ivory: 2 }, skirt: { paonazzo: 5, ivory: 1.5, snow: 2, silver: 2 } } }),
  bloom('parrot-tulip', 'Parrot tulips', 'Tulips with wavy rims and one margin in blush, in cream and white marble on slim gray-green stems before long leaves in gray and taupe, for a powder room or a kitchen wall.', {
    flower: tulip, size: 18.4, grow: 1, heart: 0.42, eye: 0.5, apart: 1.36, sizes: [0.86, 1.03, 0.5], lean: (x, y) => 18 * Math.sin(1.7 * x - y), loose: 24, between: 'blades', bed: true, ruffled: 0, scrap: 0.1, crumb: 0.018, moods: [['snow', 'paonazzo'], ['ivory', 'petal'], ['snow', 'ivory']],
    stones: { front: { snow: 4, ivory: 2, petal: 2, paonazzo: 2 }, inner: { petal: 2, ivory: 2.5, snow: 2 }, back: { paonazzo: 3, ivory: 2.5, snow: 1 }, flame: { rosato: 2, blush: 3 }, deep: { taupe: 1 }, bud: { almond: 1 }, skirt: { silver: 2.2, taupe: 1 }, leaf: { mist: 1 }, shade: { mist: 1 }, stem: { mist: 1 } } }),
  bloom('night-calla', 'Night callas', 'White calla lilies that flare from a slim stem to a wide lip drawn out into a point, over long split leaves in gray-green and dark gray stone, for a wall that is seen by lamplight.', {
    flower: calla, size: 22, grow: 1.02, heart: 0.55, eye: 0.75, apart: 1.1, sizes: [0.82, 1, 0.5], lean: (x, y) => -26 * Math.sin(1.5 * x + 0.8 * y), loose: 24, between: 'blades', blades: 3, ruffled: 0, scrap: 0.05, crumb: 0.008,
    stones: { front: { snow: 1 }, inner: { ivory: 2, petal: 1 }, back: { paonazzo: 3, snow: 2 }, deep: { silver: 2, taupe: 1 }, bud: { almond: 1 }, skirt: { graphite: 1 }, leaf: { mist: 1 }, shade: { mist: 1 }, stem: { silver: 1 } } }),
];
