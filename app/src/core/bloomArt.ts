// Blooms from edge to edge: big flowers that overlap, run into each other and are cut off by the edges, with no ground at all. They are drawn as lines are:
// petal over petal from the back to the front, and every region between two lines is one piece. The stone carries the picture, so all of a design is one quiet
// family of marbles and neighbors differ only a little. The flowers are ours, put together by rule; another `way` is another garden of the same flower.
import { design, type P, type Piece } from './geoArt.ts';
import { art, type PictureArt } from './pictureArt.ts';
import { leaf, lotus, magnolia, O, pad, petal, RAD, rose, type Flower, type Luck, type Petal, type Role } from './bloomForms.ts';
import { calla } from './bloomCalla.ts';
import { iris, stand, swords } from './bloomIris.ts';
import { wheels, type Seat } from './bloomMagnolia.ts';
import { greatPeony, panelOf, peony } from './bloomPeony.ts';
import { clamp, hash, lerp, Sheet } from './pictureArtSheet.ts';
import { cutEach } from './tight.ts';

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
  /** Lays the flowers out by itself, in place of the usual rule: how large a flower is here, and where each stands. The turn of one is its own, and so may be its kind. */ place?: (w: number, h: number, seed: number) => { size: number; spots: { x: number; y: number; s: number; turn: number; kind?: number; /** Which of the `moods` it keeps to. */ mood?: number }[] /* the first lies on those after it */ };
  flower: Flower; /** Height of a flower in inches on a surface of about 60 x 60 in. */ size: number; /** The middle of the flower above its foot. */ heart: number;
  /** Where its small heart is, above the foot: no other flower is laid over that. */ eye?: number; /** How close they stand, in flowers. */ apart: number; /** The way they lean: degrees at a place, both from -1 to 1. */ lean: (x: number, y: number) => number; loose: number; /** Sizes of the flowers: the least, the most, and the share of large ones. */ sizes?: [number, number, number];
  /** What fills the space between: petals of the flower behind, leaves with them, round pads, or a plain ground with `leaves` on it (`blades`). */ between: 'petals' | 'both' | 'pads' | 'blades'; /** Whole leaves with one rib where there is room for them: how long and how wide in flowers, and how pointed. */ leaves?: [number, number, number]; /** The least share of a leaf that has to show: a leaf that peeps out in several places is only a dark scrap. */ seen?: number;  /** The ground under them is in fewer, larger pieces. */ whole?: boolean; /** Under all of it lies one plain ground, so that no joint runs through what the leaves leave open. */ ground?: boolean; /** The least part of it that stays, in squares of a flower's height. */ bare?: number; /** The leaves stand upright and curve: this many degrees to either side at most. */ rise?: number; /** Each flower stands on a stem of this width, which runs on until it goes behind another flower or off the edge. */ stem?: number; ruffled: number; /** The least part of a leaf or a loose petal, and of any other, that stays a piece, in squares of a flower's height. */ scrap?: number; crumb?: number; /** How much larger the flowers of a large surface may be. */ grow?: number; /** Stones that a flower keeps to, one of these sets for each. */ moods?: string[][];
  /** Lays the leaves behind the flowers by itself, from the back to the front, for flowers of this size that take these places. */ bed?: (w: number, h: number, size: number, seed: number, flowers: P[][], seats: Seat[]) => Petal[];
  /** Stones for each role, and how much each is wanted. */ stones: Partial<Record<Role, Record<string, number>>> & { front: Record<string, number> };
};
/** What petals leave between them is often a crumb. Each goes whole to the neighbor it touches most, and rather to what lies behind than to a petal in front, which would lose its line. */
function settle(sheet: Sheet, roles: Role[], loose: number, least: number, /** The least part of a plain ground that stays; less than that goes to the leaves. */ ground = 0, /** Told of each piece that is parted from another. */ parted?: (piece: number, from: number) => void): void {
  const { nx, ny } = sheet, cell = sheet.cx * sheet.cy, stack = new Int32Array(nx * ny), green = (r: Role) => r === 'leaf' || r === 'shade', behind = (r: Role) => r === 'skirt' || green(r);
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
      if (own >= 0 && cells.length * cell >= (role === 'skirt' && ground ? ground : behind(role) ? loose : role === 'bud' ? 0 : least)) continue;
      const best = [...to].map(([b, n]) => [b, n * (role === 'stem' && roles[b] !== 'stem' ? roles[b] === 'skirt' ? 0.3 : green(roles[b]) ? 1 : 3 /* the foot of its flower */ : roles[b] === 'skirt' ? 3 : roles[b] === 'stem' && role !== 'stem' ? 0.15 : green(roles[b]) ? green(role) ? roles[b] === role ? 5 : 3 : 1 : ground && role === 'skirt' ? 0.15 : roles[b] === 'back' ? 1.6 : roles[b] === 'bud' ? 0.01 : behind(role) ? 0.4 : 1)]).sort((a, b) => b[1] - a[1])[0];
      // What is large enough to be cut stays by itself before it spoils the outline of a petal.
      if (best && behind(role) && cells.length * cell >= 1.5 * least && !behind(roles[best[0]])) continue;
      if (best) { for (const p of cells) lab[p] = best[0]; moved = true; }
    }
    if (!moved) break;
  }
  // A part of a petal that shows on the other side of what lies on it is a piece of its own, with a stone of its own.
  const { lab } = sheet, seen = new Uint8Array(lab.length), first = new Set<number>();
  for (let p0 = 0; p0 < lab.length; p0++) {
    const l = lab[p0]; if (seen[p0] || l < 0) continue;
    let n = l; if (first.has(l)) { n = sheet.add('snow'); roles[n] = roles[l]; parted?.(n, l); } first.add(l);
    const cells: number[] = []; let top = 0; stack[top++] = p0; seen[p0] = 1;
    while (top) { const p = stack[--top], i = p % nx; cells.push(p); for (const q of [i ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, p - nx, p + nx < lab.length ? p + nx : -1]) if (q >= 0 && lab[q] === l && !seen[q]) { seen[q] = 1; stack[top++] = q; } }
    if (n !== l) for (const p of cells) lab[p] = -2 - n;
  }
  for (let p = 0; p < lab.length; p++) if (lab[p] < -1) lab[p] = -2 - lab[p];
}
/** A piece longer than a shop can handle would be sawn straight through. It is parted here along a curve instead, as a petal
 *  folds over, and tells which two belong together: they get the same stone. */
const HANDLED = 21.5;
function part(sheet: Sheet, roles: Role[], bow: number, /** What lies under everything is parted aslant, so that its seam runs on from the lines about it. */ aslant = 0): Map<number, number> {
  const twins = new Map<number, number>();
  const { lab, nx, stones } = sheet, cells: number[][] = stones.map(() => []); lab.forEach((l, p) => { if (l >= 0) cells[l].push(p); });
  const halve = (all: number[], l: number) => {
    const at = (p: number): P => [sheet.x(p % nx), sheet.y(Math.floor(p / nx))]; let x = 0, y = 0; for (const p of all) { const [a, b] = at(p); x += a / all.length; y += b / all.length; }
    let xx = 0, yy = 0, xy = 0; for (const p of all) { const [a, b] = at(p); xx += (a - x) ** 2; yy += (b - y) ** 2; xy += (a - x) * (b - y); }
    const turn = Math.atan2(2 * xy, xx - yy) / 2, c = Math.cos(turn), s = Math.sin(turn), along = (p: number): P => { const [a, b] = at(p); return [(a - x) * c + (b - y) * s, (b - y) * c - (a - x) * s]; };
    let low = Infinity, high = -Infinity; for (const p of all) { const u = along(p)[0]; low = Math.min(low, u); high = Math.max(high, u); }
    if (high - low <= HANDLED) return;
    const n = sheet.add('snow'); roles[n] = roles[l]; twins.set(n, l).set(l, n); const under = aslant && roles[l] === 'skirt', here: number[] = [], there: number[] = []; for (const p of all) { const [u, v] = along(p); if (u + bow * v * v + (under ? aslant * v : 0) > (low + high) / 2 + 1) { lab[p] = n; there.push(p); } else here.push(p); }
    // The ground can wind through half the picture: its halves are parted again until each can be handled.
    if (under && here.length && there.length) { halve(here, l); halve(there, n); }
  };
  cells.forEach(halve);
  return twins;
}
function garden(w: number, h: number, way: number, g: Garden, id: number): Piece[] {
  const [little, large, often] = g.sizes ?? [0.86, 1.18, 0.4], sizeOf = (n: number) => { const a = hash(seed, n, 13), b = hash(seed, n, 19); return b < often || !n ? lerp((little + large) / 2, large, a) : lerp(little, (little + large) / 2, a); };
  const sheet = new Sheet(w, h), seed = id * 1000 + way, placed = g.place?.(w, h, seed), S = placed?.size ?? g.size * clamp((Math.sqrt(w * h) / 60) ** 0.35, 0.78, g.eye === undefined ? 1.28 : g.grow ?? 1.08 /* a petal in one piece */), over = 0.42 * S;
  // Each stands as near to the others as its size lets it, somewhere: close, but in no rows.
  const spots: { x: number; y: number; s: number }[] = [], tries = Math.ceil(500 + 60 * w * h / S / S), first = { x: (hash(seed, 1) - 0.5) * w * 0.7, y: (hash(seed, 2) - 0.5) * h * 0.7 };
  const any = Array.from({ length: tries }, (_, i) => ({ x: (hash(seed, i, 11) - 0.5) * (w + 2 * over), y: (hash(seed, i, 12) - 0.5) * (h + 2 * over), s: 1 }));
  for (let next: { x: number; y: number } | null = placed ? null : first; next;) {
    spots.push({ ...next, s: sizeOf(spots.length) });
    const s = sizeOf(spots.length); let best = Infinity; next = null;
    for (const c of any) { let near = Infinity, sum = 0, ok = true; for (const o of spots) { const d = Math.hypot(c.x - o.x, c.y - o.y) / ((s + o.s) / 2 * g.apart * S); if (d < 1) { ok = false; break; } near = Math.min(near, d); sum += Math.max(0, 1.7 - d); } if (ok && near - 0.12 * sum < best) { best = near - 0.12 * sum; next = c; } }
  }
  if (placed) spots.push(...placed.spots);
  const roles: Role[] = [], mood: (string[] | undefined)[] = [], paint = (list: Petal[], at: P, turn: number, size: number, flip: boolean, keep?: string[]) => { const c = Math.cos(turn * RAD), s = Math.sin(turn * RAD); for (const { r: made, p } of list) { const r = made === 'shade' && !g.stones.shade ? 'leaf' : made; mood[sheet.stones.length] = keep; roles[sheet.stones.length] = r; sheet.piece('snow', p.map(([x, y]): P => { const X = (flip ? -x : x) * size, Y = -(y - g.heart) * size; return [at[0] + X * c - Y * s, at[1] + X * s + Y * c]; })); } };
  const luck = (n: number): Luck => ({ rnd: k => hash(seed, n, 100 + k), off: (k, most) => (2 * hash(seed, n, 100 + k) - 1) * most });
  const blooms = spots.map((o, n) => ({ ...o, n, turn: placed ? placed.spots[n].turn : g.lean(o.x / w * 2, o.y / h * 2) + (hash(seed, n, 14) * 2 - 1) * g.loose, flip: hash(seed, n, 15) < 0.5 }));
  // What is between comes first and so lies behind: each flower has a last row of broad loose petals, whole ones over those of the flower behind it.
  const heart: P = [0, g.heart], reach = 0.5 * g.apart + 0.34, order = [...blooms].sort((a, b) => hash(seed, a.n, 18) - hash(seed, b.n, 18));
  const deal = hash(seed, 77), flowers = new Map(blooms.map(o => [o.n, g.flower(luck(o.n), o.s, placed?.spots[o.n].kind ?? (deal + o.n * 0.61803) % 1)]));
  // Leaves and pads that are to be seen whole are laid where the flowers leave most room: of many places and ways to lie, the one that shows most of it.
  const laid = (list: Petal[], o: typeof blooms[number]): P[][] => { const c = Math.cos(o.turn * RAD), s = Math.sin(o.turn * RAD), k = S * o.s; return list.map(({ p }) => p.map(([x, y]): P => { const X = (o.flip ? -x : x) * k, Y = -(y - g.heart) * k; return [o.x + X * c - Y * s, o.y + X * s + Y * c]; })); };
  const whole = (taken: P[][], make: (x: number, y: number, k: number) => { ring: P[]; lay: () => void; /** What has to lie in the open: the end of a leaf, by which one knows it. */ show?: P[] }, least: number, most: number) => {
    const d = S / 16, nx = Math.ceil(w / d) + 1, ny = Math.ceil(h / d) + 1, cells = new Uint8Array(nx * ny);
    const over = (ring: P[], each: (i: number) => void) => { // the places of a coarse grid inside a ring; -1 for what lies outside the picture
      let y0 = Infinity, y1 = -Infinity; for (const [, y] of ring) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      for (let j = Math.ceil((y0 + h / 2) / d); j <= (y1 + h / 2) / d; j++) { const y = j * d - h / 2, xs: number[] = []; ring.forEach(([ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length]; if (ay > y !== by > y) xs.push(ax + (y - ay) / (by - ay) * (bx - ax)); }); xs.sort((a, b) => a - b);
        for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.ceil((xs[q] + w / 2) / d); i <= (xs[q + 1] + w / 2) / d; i++) each(i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i); }
    };
    for (const r of taken) over(r, i => { if (i >= 0) cells[i] = stalks.includes(r) ? 2 : 1; });
    for (let n = 0; n < 200; n++) {
      const free: number[] = []; cells.forEach((c, i) => { if (!c) free.push(i); }); if (!free.length) return;
      let best: ReturnType<typeof make> | null = null, top = 0;
      for (let k = 0; k < (g.ground ? 480 : 260); k++) {
        const at = free[Math.floor(hash(seed, n * 1000 + k, 61) * free.length)], one = make(at % nx * d - w / 2, Math.floor(at / nx) * d - h / 2, n * 1000 + k); let open = 0, all = 0, twice = 0;
        if (one.show?.some(([x, y]) => cells[Math.round((y + h / 2) / d) * nx + Math.round((x + w / 2) / d)] && Math.abs(x) < w / 2 && Math.abs(y) < h / 2)) continue;
        over(one.ring, i => { all++; if (i >= 0) { if (!cells[i]) open++; else if (cells[i] === 2) twice++; } });
        const score = open - 1.3 * twice - 0.35 * (all - open); if (open / all > least && score > top) { top = score; best = one; }
      }
      if (!best || top * d * d < most * S * S) return;
      best.lay(); over(best.ring, i => { if (i >= 0) cells[i] = 2; });
    }
  };
  const put = (list: Petal[]) => { for (const { r, p } of list) { roles[sheet.stones.length] = r; sheet.piece('snow', p); } }, all = () => blooms.flatMap(o => laid(flowers.get(o.n)!, o)), stalks: P[][] = [];
  // On a pond these are broad round pads, which all lie level.
  if (g.between === 'pads') {
    // Water, in long level pieces that swell and narrow, and the pads on it.
    const at = sheet.stones.length; sheet.rows((x, y) => { const row = y / (0.52 * S) + 0.35 * Math.sin(x / S * 2.1 + seed) + 0.16 * Math.sin(x / S * 4.3 + y / S); return { row, along: x / (0.85 * S) }; }, () => 'snow', undefined, 1, 0.5); for (let k = at; k < sheet.stones.length; k++) roles[k] = 'shade';
  }
  // Under the long leaves lie more of them, broad ones, so that nothing between the flowers is left without a shape.
  else if (g.ground) { roles[sheet.stones.length] = 'skirt'; sheet.piece('snow', [[-w, -h], [w, -h], [w, h], [-w, h]]); }
  else if (g.between === 'blades') for (const o of order) { const l = luck(o.n + 500); const m = g.whole ? 2 : 4; for (let i = 0; i < m; i++) paint([{ r: 'skirt', p: petal(heart, 360 / m * (i + l.rnd(0) + l.off(i + 1, 0.2)), reach * (1.15 + 0.25 * l.rnd(i + 10)), 0.8, { belly: 0.45, tip: 1, bend: (l.rnd(i + 20) < 0.5 ? 1 : -1) * 0.12 }) }], [o.x, o.y], o.turn, S * o.s, o.flip); }
  else for (const o of order) { const m = 5, l = luck(o.n + 500); for (let i = 0; i < m; i++) paint([{ r: 'skirt', p: petal(heart, 360 / m * (i + l.rnd(0) + l.off(i + 1, 0.2)), reach * (0.95 + 0.25 * l.rnd(i + 10)), 0.74, { belly: 0.7, tip: 0.5, bend: 0.1, ruffled: g.ruffled, every: 0.24, seed: seed + o.n * 9 + i }) }], [o.x, o.y], o.turn, S * o.s, o.flip); }
  if (g.bed) put(g.bed(w, h, S, seed, all(), blooms.map(o => ({ x: o.x, y: o.y, s: o.s, foot: laid([{ r: 'deep', p: [O] }], o)[0][0] }))));
  // Of a few ways a stem could bend, it takes the one that brings it well behind another flower first, or off the edge.
  const others = g.stem ? blooms.map(o => laid(flowers.get(o.n)!, o)) : [], inside = (ring: P[], x: number, y: number) => { let odd = false; ring.forEach(([ax, ay], i) => { const [bx, by] = ring[(i + 1) % ring.length]; if (ay > y !== by > y && x < ax + (y - ay) / (by - ay) * (bx - ax)) odd = !odd; }); return odd; }, stems: (() => void)[] = [];
  if (g.stem) for (const o of order) {
    const t = o.turn * RAD, at = ([x, y]: P): P => { const X = (o.flip ? -x : x) * S * o.s, Y = -(y - g.heart) * S * o.s; return [o.x + X * Math.cos(t) - Y * Math.sin(t), o.y + X * Math.sin(t) + Y * Math.cos(t)]; };
    let best: P[] = [], least = Infinity;
    for (let k = 0; k < 13; k++) {
      const bow = (k - 6) / 6 * 0.55, mid: P[] = []; let cost = Infinity, under = 0;
      for (let i = 0; i <= 90; i++) { const y = 0.1 - i * 0.035, q: P = [bow * (0.1 - y) ** 2, y], [x, z] = at(q); mid.push(q); if (i < 12) continue; if (Math.abs(x) > w / 2 + 1 || Math.abs(z) > h / 2 + 1 || (under = blooms.some((b, n) => b !== o && Math.hypot(b.x - x, b.y - z) < 0.9 * S * b.s && others[n].some(q => inside(q, x, z))) ? under + 1 : 0) > 3) { cost = i + 5 * Math.abs(bow); break; } }
      if (cost < least) { least = cost; best = mid; }
    }
    if (!best.length) continue;
    const half = g.stem / S / o.s / 2, side = (d: number) => best.map(([x, y], i): P => { const a = best[Math.max(0, i - 1)], b = best[Math.min(best.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x - (b[1] - a[1]) / l * d, y + (b[0] - a[0]) / l * d]; });
    const stalk: Petal[] = [{ r: 'stem', p: [...side(half), ...side(-half).reverse()] }]; stalks.push(...laid(stalk, o)); stems.push(() => paint(stalk, [o.x, o.y], o.turn, S * o.s, o.flip));
  }
  // Where most is left between the flowers a leaf or a pointed petal grows from under one of them, and its tip ends in the open.
  const open: { x: number; y: number; d: number }[] = [], fine = S / 14;
  for (let y = -h / 2; y <= h / 2; y += fine) for (let x = -w / 2; x <= w / 2; x += fine) open.push({ x, y, d: Math.min(...spots.map(o => (Math.hypot(x - o.x, y - o.y) - 0.47 * S * o.s) / S)) });
  const gaps: typeof open = []; for (const c of open.sort((a, b) => b.d - a.d)) if (c.d > 0.1 && gaps.every(o => Math.hypot(o.x - c.x, o.y - c.y) > (g.between === 'pads' ? 0.84 : 0.55) * S)) gaps.push(c);
  const before: (() => void)[] = []; // leaves that lie before the blooms
  if (g.between === 'pads') whole(all(), (x, y, k) => { const ring = pad([x, y], Math.min(10.5, lerp(0.34, 0.46, hash(seed, k, 62)) * S), lerp(-150, -30, hash(seed, k, 63)), 0.56); return { ring, lay: () => put([{ r: 'skirt', p: ring }]) }; }, 0.5, 0.06);
  else if (g.leaves) { const [long, wide, tip] = g.leaves; whole([...all(), ...stalks], (x, y, k) => { const deg = g.rise ? 90 + (2 * hash(seed, k, 62) - 1) * g.rise : 360 * hash(seed, k, 62), l = Math.min(21, S * long * lerp(0.75, 1.1, hash(seed, k, 63))), b = (hash(seed, k, 64) < 0.5 ? -1 : 1) * lerp(0.07, 0.15, hash(seed, k, 65)) * (g.rise ? 1.35 : 1), a: P = [x - Math.cos(deg * RAD) * l / 2, y - Math.sin(deg * RAD) * l / 2], list = leaf(a, deg, l, S * wide * lerp(0.85, 1.1, hash(seed, k, 66)), b, tip), q = list[0].p, rib = (i: number): P => [(q[i][0] + q[68 - i][0]) / 2, (q[i][1] + q[68 - i][1]) / 2]; return { ring: q, lay: () => put(list), show: g.ground ? [q[34], q[27], q[41], rib(27), rib(21), rib(16)] : undefined }; }, g.seen ?? 0.45, g.seen ? 0.03 : 0.045); }
  else if (g.between !== 'blades') gaps.reverse().forEach((c, n) => {
    const from = [...blooms].sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[Math.floor(hash(seed, n, 41) * 2.99) % blooms.length], dx = c.x - from.x, dy = c.y - from.y, l = Math.hypot(dx, dy) || 1, start = (g.between === 'both' ? 0.42 : 0.3) * S * from.s, long = l - start + (c.d + 0.06) * S, wide = Math.min(0.5 * long, ((g.between === 'both' ? 0.3 : 0.24) + 1.1 * c.d) * S), bend = (hash(seed, n, 42) < 0.5 ? -1 : 1) * lerp(0.08, 0.15, hash(seed, n, 43)), deg = -Math.atan2(dy, dx) / RAD;
    if (long < 0.3 * S || long > (g.between === 'both' ? 0.85 : 1.2) * S) return;
    const at: P = [from.x + dx / l * start, from.y + dy / l * start], up = (list: Petal[]) => { for (const { r, p } of list) { roles[sheet.stones.length] = r === 'shade' && !g.stones.shade ? 'leaf' : r; sheet.piece('snow', p.map(([x, y]): P => [at[0] + x, at[1] - y])); } };
    if (g.between === 'petals') up([{ r: 'skirt', p: petal(O, deg, long, wide, { belly: 0.56, tip: 0.85, bend }) }]); else before.push(() => up(leaf(O, deg, long, wide, bend)));
  });
  for (const lay of stems) lay();
  // Which flower lies on which: the next one down is always the one whose heart those still to come would cover least.
  if (placed) order.sort((a, b) => b.n - a.n);
  else if (g.eye !== undefined) {
    const left = [...order], eye = new Map(order.map(o => { const t = o.turn * RAD, d = (g.eye! - g.heart) * S * o.s; return [o, { x: o.x + d * Math.sin(t), y: o.y - d * Math.cos(t) }]; }));
    const hidden = (o: typeof order[number]) => { const e = eye.get(o)!; return left.reduce((n, q) => q === o ? n : n + Math.max(0, 1.12 - Math.hypot(e.x - q.x, e.y - q.y) / S / q.s), 0); };
    order.length = 0; while (left.length) { let k = 0, least = Infinity; left.forEach((o, i) => { const n = hidden(o); if (n < least - 1e-9) { least = n; k = i; } }); order.push(...left.splice(k, 1)); }
  }
  for (const o of order) paint(flowers.get(o.n)!, [o.x, o.y], o.turn, S * o.s, o.flip, g.moods?.[placed?.spots[o.n].mood ?? Math.floor(((hash(seed, 45) + o.n * 0.61803) % 1) * g.moods.length)]);
  for (const lay of before) lay();

  settle(sheet, roles, (g.scrap ?? (g.eye === undefined ? 0.026 : 0.045)) * S * S, (g.crumb ?? 0.0115) * S * S, g.ground ? (g.bare ?? (g.stem ? 0.1 : 0.03)) * S * S : 0, (n, l) => { mood[n] = mood[l]; }); const twins = part(sheet, roles, g.eye === undefined ? 0.035 : 0.085, g.ground ? 0.7 : 0);
  // The stones: the largest pieces choose first, each what suits its role and no neighbor has, and what there is too little of so far.
  const { lab, nx, ny } = sheet, size = new Float64Array(sheet.stones.length), beside = sheet.stones.map(() => new Map<number, number>());
  for (let p = 0; p < lab.length; p++) { const a = lab[p]; if (a < 0) continue; size[a]++; for (const q of [p % nx < nx - 1 ? p + 1 : p, p + nx < nx * ny ? p + nx : p]) { const b = lab[q]; if (b >= 0 && b !== a) { beside[a].set(b, (beside[a].get(b) ?? 0) + 1); beside[b].set(a, (beside[b].get(a) ?? 0) + 1); } } }
  const has = new Map<Role, Map<string, number>>(), got: (string | null)[] = sheet.stones.map(() => null);
  for (const n of [...size.keys()].sort((a, b) => size[b] - size[a])) {
    const role = roles[n], wish = g.stones[role] ?? g.stones.front, mine = has.get(role) ?? new Map<string, number>(), all = [...mine.values()].reduce((a, b) => a + b, 0) + size[n], total = Object.values(wish).reduce((a, b) => a + b, 0), rim = [...beside[n].values()].reduce((a, b) => a + b, 0) || 1;
    const twin = twins.get(n), touch = [...beside[n], ...twin === undefined ? [] : beside[twin]];
    let best = twin === undefined ? '' : got[twin] ?? '', least = best ? -Infinity : Infinity;
    Object.entries(wish).forEach(([stone, much], k) => { let same = 0; for (const [b, l] of touch) if (got[b] === stone) same += l; const cost = 2.2 * same / rim + ((mine.get(stone) ?? 0) + size[n]) / all / (much / total) * 0.55 + 0.5 * hash(seed, n, 30 + k) + (mood[n] && role !== 'bud' && role !== 'deep' && !mood[n]!.includes(stone) ? 6 : 0); if (cost < least) { least = cost; best = stone; } });
    got[n] = best; mine.set(best, (mine.get(best) ?? 0) + size[n]); has.set(role, mine);
  }
  sheet.stones = got.map(s => s!);
  // Now and then two lines run together so close that a small hole would be left to the grout, or a point too thin to cut. Then the lines are drawn again a little tighter or looser.
  const cells = sheet.lab.slice(), stones = [...sheet.stones]; let plain: Piece[] | null = null;
  for (const [least, soft] of [[0.52, 0.6], [0.52, 0.45], [0.52, 0.8], [0.6, 0.6], [0.6, 0.45], [0.46, 0.7]]) {
    sheet.lab = cells.slice(); sheet.stones = [...stones];
    const drawn = silk(tails(sheet.cut(least, Math.max(1.1, 0.0062 * S * S)), w, h), w, h, soft).filter(x => x.p.length > 2 /* what the lines closed over is gone */); plain ??= drawn;
    const made = cutEach(design('b', w, h, '', drawn), 1000, 1 / 8, 1 / 4, 24); if (made && !made.fixes.spots && !made.fixes.dropped && !made.pieces.some(p => p.fragile)) return drawn;
  }
  return plain!;
}

// ---------------------------------------------------------------- the list
const WAYS = 24;
let made = 0;
const bloom = (id: string, name: string, words: string, g: Garden, /** The number of its best drawing, as critics judged them: that one is shown first. */ best = 1, shelf: PictureArt['shelf'] = 'flowers'): PictureArt => { const n = ++made; return art(id, name, shelf, ['wall', 'panel', 'floor'], [30, 30], words, (w, h, way) => garden(w, h, way === 1 ? best : way === best ? 1 : way, g, n), { line: 'dark', ways: WAYS }); };
export const BLOOM_ART: PictureArt[] = [
  bloom('garden-rose', 'Garden roses', 'Round roses wound petal over petal about a small heart, some full on and some turned aside, in white and blush marble with leaves in taupe and gray-brown marble between them, for a bedroom wall or a tub surround.', {
    flower: rose, size: 23, heart: 0.5, eye: 0.5, apart: 1.2, sizes: [0.86, 1.14, 0.4], lean: (x, y) => 16 * x + 10 * y, loose: 38, between: 'blades', leaves: [0.72, 0.3, 1.2], seen: 0.7, whole: true, ruffled: 0.02, scrap: 0.05, crumb: 0.016, grow: 1,
    stones: { front: { alba: 5, paonazzo: 4, blushveined: 1 }, inner: { alba: 3, blushveined: 3, ivory: 1 }, back: { alba: 3, paonazzo: 3, blushveined: 2.5 }, deep: { blushveined: 3, silver: 2 }, bud: { silver: 2, blushveined: 2 }, skirt: { silver: 2, dove: 2, smoke: 1 }, leaf: { smoke: 1 }, shade: { taupe: 1 } } }, 3),
  bloom('water-lily', 'Water lilies', 'Lilies with rings of pointed petals about a golden heart, some wide open and some like a cup, in white and pale gray marble among round warm gray pads on taupe water, for a shower or a pool wall.', {
    flower: lotus, size: 23, grow: 1, heart: 0.42, eye: 0.42, apart: 1.42, sizes: [0.7, 1.1, 0.5], lean: (x, y) => 9 * Math.sin(3 * x + y), loose: 22, between: 'pads', ruffled: 0, scrap: 0.045, crumb: 0.009, 
    stones: { front: { alba: 6, paonazzo: 2 }, inner: { alba: 3, paonazzo: 4 }, back: { paonazzo: 3, silver: 3 }, bud: { honeyveined: 1 }, skirt: { smoke: 1, taupe: 1.6 }, shade: { umber: 1 } } }, 3),
  bloom('peony-wall', 'Peony wall', 'Peonies from edge to edge, some full on and some from the side, their ruffled petals about a heart wound in rings, in white, pale gray and blush marble before large leaves in taupe and gray-brown, for a shower wall or behind a tub.', {
    flower: peony, size: 29, grow: 1, heart: 0.5, eye: 0.62, apart: 1.13, sizes: [0.72, 1.12, 0.45], lean: (x, y) => 14 * Math.sin(2 * x + y), loose: 26, between: 'blades', leaves: [0.7, 0.3, 1.2], seen: 0.6, whole: true, ruffled: 0, scrap: 0.042, crumb: 0.0075,
    moods: [['alba', 'paonazzo'], ['blushveined', 'rosato', 'petal'], ['dove', 'greige', 'paonazzo']],
    stones: { front: { alba: 4, paonazzo: 5, blushveined: 3, rosato: 1.5, petal: 1.5, dove: 2, greige: 1 }, skirt: { umber: 1, taupe: 1 }, back: { paonazzo: 4, alba: 2, blushveined: 3, dove: 2, greige: 1 }, inner: { blushveined: 3, alba: 2, dove: 1 }, bud: { rosato: 1, shell: 1 }, deep: { blush: 1, shell: 1 }, leaf: { taupe: 1 }, shade: { umber: 1 } } }, 9),
  bloom('magnolia', 'Magnolias', 'Magnolias with a few petals as broad as spoons about a small cone, in white marble with bold veins before whole leaves in taupe and gray-brown marble that grow from under them, for a powder room or behind a bed.', {
    flower: magnolia, size: 24, grow: 1, heart: 0.42, eye: 0.42, apart: 1.42, sizes: [0.84, 1.06, 0.5], lean: (x, y) => 34 * Math.sin(1.7 * x - y), loose: 46, between: 'blades', bed: wheels, ground: true, bare: 0.12, ruffled: 0, scrap: 0.05, crumb: 0.014, 
    stones: { front: { alba: 6, paonazzo: 3 }, inner: { alba: 4, paonazzo: 2, arabesco: 1 }, back: { dove: 2, arabesco: 3, paonazzo: 3 }, deep: { silver: 1 }, bud: { honeyveined: 1 }, skirt: { umber: 1 }, leaf: { taupe: 1 }, shade: { umber: 1 } } }, 2),
  bloom('night-calla', 'Night callas', 'White calla lilies, some open to you, some from the side, turned away or still furled, each one leaf wrapped about itself with a lip rolled outward, over long split leaves in blue-gray on dark gray stone, for a wall that is seen by lamplight.', {
    flower: calla, size: 19.5, grow: 1, heart: 0.55, eye: 0.75, apart: 1.2, sizes: [0.8, 1, 0.5], lean: (x, y) => -26 * Math.sin(1.5 * x + 0.8 * y), loose: 24, between: 'blades', leaves: [1.05, 0.36, 1.1], ground: true, rise: 62, stem: 1.5, ruffled: 0, scrap: 0.05, crumb: 0.013,
    stones: { front: { alba: 1 }, inner: { paonazzo: 1 }, back: { paonazzo: 3, alba: 2 }, deep: { silver: 1 }, bud: { honeyveined: 1 }, stem: { silver: 1 }, skirt: { graphite: 1 }, leaf: { bluestone: 1 }, shade: { slate: 1 } } }, 4),
  bloom('peony-one', 'Great peony', 'One great peony, its heart wound in rings in a bowl of cupped petals with broad guard petals fallen open round it, in white and blush marble before large leaves in taupe and gray-brown, for a range wall, a niche wall or an entry.', {
    flower: greatPeony, place: panelOf, size: 40, heart: 0.5, eye: 0.6, apart: 1, lean: () => 0, loose: 0, between: 'blades', leaves: [0.6, 0.24, 1.2], seen: 0.6, whole: true, ruffled: 0, scrap: 0.02, crumb: 0.0043,
    moods: [['alba', 'paonazzo', 'blushveined'], ['dove', 'greige', 'silver']],
    stones: { front: { alba: 2, paonazzo: 5, dove: 2, greige: 2 }, skirt: { umber: 1 }, back: { blushveined: 2, paonazzo: 1, dove: 1, silver: 1 }, inner: { blushveined: 2, alba: 1, dove: 1 }, bud: { rosato: 1, blushveined: 1 }, deep: { blush: 1, rosato: 1 }, leaf: { taupe: 1 }, shade: { umber: 1 } } }, 4),
  bloom('iris-bed', 'Bearded irises', 'Tall irises, some full on, some from the side, some half open and some in bud, in two sizes, three petals standing and three hanging with ruffled rims about a golden beard, in white and warm gray marble before split sword leaves in gray-green and dark gray that sweep up a gray-brown wall, for a shower or an entry.', {
    flower: iris, place: stand, bed: swords, size: 26, grow: 1, heart: 0.5, eye: 0.55, apart: 1.12, sizes: [0.86, 1.08, 0.5], lean: (x, y) => 12 * Math.sin(1.7 * x + y), loose: 12, between: 'blades', ground: true, ruffled: 0, scrap: 0.045, crumb: 0.009,
    moods: [['alba', 'paonazzo', 'dove'], ['alba', 'paonazzo', 'greige']],
    stones: { front: { dove: 3, greige: 2 }, inner: { alba: 3, paonazzo: 1 }, back: { paonazzo: 1 }, deep: { silver: 1 }, bud: { honeyveined: 1 }, stem: { mist: 1 }, skirt: { umber: 1 }, leaf: { mist: 1 }, shade: { graphite: 1 } } }, 2),
];
