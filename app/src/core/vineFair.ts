// The lines of a scrolling vine drawn fair: what is painted on cells comes out with small waves and flats, and a vine or a petal shows each of them.
// Every line that two pieces share is smoothed once for both, so they still meet. Points stay points: the tips of petals and leaves are kept.
import type { P, Piece } from './geoArt.ts';

/** Inches between two points while a line is smoothed. */
const STEP = 0.06;
const far = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** The same pieces with fair outlines, and only the points these need to be true to `off` inches. `much` is over what length (in) waves are taken out. */
export function fair(pieces: Piece[], off: number, much = 0.17): Piece[] {
  const key = ([x, y]: P) => `${x},${y}`, users = new Map<string, number[]>();
  pieces.forEach(({ p }, k) => { for (const q of p) { const u = users.get(key(q)); if (!u) users.set(key(q), [k]); else if (u.at(-1) !== k) u.push(k); } });
  // A line goes from corner to corner, one being where other pieces begin to share it or where a joint meets the rim.
  const corner = new Set<string>();
  for (const { p } of pieces) { const n = p.length, who = p.map(q => users.get(key(q))!); p.forEach((q, i) => { for (const o of [who[(i + 1) % n], who[(i + n - 1) % n]]) if (who[i].length >= o.length && who[i].join() !== o.join()) corner.add(key(q)); }); }
  // All points of all lines, each with the two it is pulled towards; one that is pulled nowhere stays.
  const X: number[] = [], Y: number[] = [], A: number[] = [], B: number[] = [], point = ([x, y]: P): number => { X.push(x); Y.push(y); A.push(-1); B.push(-1); return X.length - 1; };
  const ends = new Map<string, { i: number; next: number; to: P; rim: boolean }[]>(), at = new Map<string, number>(), lines = new Map<string, number[]>();
  const node = (q: P): number => { let i = at.get(key(q)); if (i === undefined) at.set(key(q), i = point(q)); return i; };
  const trace = (line: P[]): number[] => {
    const first = node(line[0]), last = node(line.at(-1)!), rim = line.length === 2 ? [line[0], line[1]].every(q => users.get(key(q))!.length < 3) && !shared(line[0], line[1]) : users.get(key(line[1]))!.length < 2;
    if (rim) { const out = [first, ...line.slice(1, -1).map(point), last]; for (const [i, q] of [[first, out[1]], [last, out.at(-2)!]]) note(i, { i, next: q, to: [X[q], Y[q]], rim }); return out; }
    const long = [0]; for (let i = 1; i < line.length; i++) long.push(long[i - 1] + far(line[i - 1], line[i]));
    const all = long.at(-1)!, n = Math.max(2, Math.round(all / STEP)), out = [first]; let j = 1;
    for (let i = 1; i < n; i++) { const d = all * i / n; while (long[j] < d) j++; const t = (d - long[j - 1]) / (long[j] - long[j - 1] || 1); out.push(point([line[j - 1][0] + (line[j][0] - line[j - 1][0]) * t, line[j - 1][1] + (line[j][1] - line[j - 1][1]) * t])); }
    out.push(last);
    // How sharply it turns within a third of an inch to either side: a tip is where that is most.
    const w = Math.max(2, Math.round(0.3 / STEP)), turn = out.map((p, i) => { if (i < 2 || i > n - 2) return 0; const a = out[Math.max(0, i - w)], b = out[Math.min(n, i + w)]; return Math.abs(Math.atan2((X[p] - X[a]) * (Y[b] - Y[p]) - (Y[p] - Y[a]) * (X[b] - X[p]), (X[p] - X[a]) * (X[b] - X[p]) + (Y[p] - Y[a]) * (Y[b] - Y[p]))); });
    for (let i = 1; i < n; i++) if (!(turn[i] > 1.05 && turn.slice(Math.max(0, i - w), i + w + 1).every((t, k) => t < turn[i] || t === turn[i] && k + Math.max(0, i - w) >= i))) { A[out[i]] = out[i - 1]; B[out[i]] = out[i + 1]; }
    const m = Math.min(n, 6); note(first, { i: first, next: out[1], to: [X[out[m]], Y[out[m]]], rim }); note(last, { i: last, next: out[n - 1], to: [X[out[n - m]], Y[out[n - m]]], rim }); return out;
  };
  const note = (i: number, e: { i: number; next: number; to: P; rim: boolean }) => { const k = String(i); ends.set(k, [...ends.get(k) ?? [], e]); };
  const near = new Map<string, number>(); for (const { p } of pieces) p.forEach((q, i) => { const a = key(q), b = key(p[(i + 1) % p.length]), k = a < b ? `${a} ${b}` : `${b} ${a}`; near.set(k, (near.get(k) ?? 0) + 1); });
  const shared = (q: P, o: P) => { const a = key(q), b = key(o); return near.get(a < b ? `${a} ${b}` : `${b} ${a}`)! > 1; };
  const rings = pieces.map(({ p }) => {
    const n = p.length, first = p.findIndex(q => corner.has(key(q))), start = first < 0 ? p.reduce((b, q, i) => key(q) < key(p[b]) ? i : b, 0) : first, ring: { id: string; back: boolean }[] = []; let line: P[] = [p[start]];
    for (let k = 1; k <= n; k++) {
      const q = p[(start + k) % n]; line.push(q); if (!corner.has(key(q)) && k < n) continue;
      const one = line.map(key), a = one.join(' '), b = [...one].reverse().join(' '), back = b < a, id = back ? b : a; if (!lines.has(id)) lines.set(id, trace(back ? [...line].reverse() : line)); ring.push({ id, back }); line = [q];
    }
    return ring;
  });
  // Where a line ends against another, only that other one goes on, and it stays one line.
  for (const e of ends.values()) if (e.length === 3 && !e.some(o => o.rim)) {
    const { i } = e[0]; let best = -0.8;
    for (const [a, b] of [[e[0], e[1]], [e[0], e[2]], [e[1], e[2]]]) { const u = a.to[0] - X[i], v = a.to[1] - Y[i], s = b.to[0] - X[i], t = b.to[1] - Y[i], c = (u * s + v * t) / (Math.hypot(u, v) * Math.hypot(s, t) || 1); if (c < best) { best = c; A[i] = a.next; B[i] = b.next; } }
  }
  // Smoothed, and what that took away smoothed and put back once: the waves go and round things keep their size.
  const soft = (v: Float64Array): Float64Array => { let a: Float64Array = v, b: Float64Array = v.slice(); for (let k = Math.round(2 * much * much / STEP / STEP); k > 0; k--) { for (let i = 0; i < a.length; i++) if (A[i] >= 0) b[i] = a[i] / 2 + (a[A[i]] + a[B[i]]) / 4; [a, b] = [b, a]; } return a; };
  const [x, y] = [X, Y].map(V => { const v: Float64Array = Float64Array.from(V), s = soft(v.slice()), rest = soft(v.map((q, i) => q - s[i])); return s.map((q, i) => q + rest[i]); });
  const thin = (line: number[]): P[] => {
    const keep = new Uint8Array(line.length), go: [number, number][] = [[0, line.length - 1]]; keep[0] = keep[line.length - 1] = 1;
    while (go.length) { const [a, b] = go.pop()!, ax = x[line[a]], ay = y[line[a]], bx = x[line[b]], by = y[line[b]], l = Math.hypot(bx - ax, by - ay); let most = off, m = -1; for (let i = a + 1; i < b; i++) { const u = x[line[i]] - ax, v = y[line[i]] - ay, d = l < 1e-6 ? Math.hypot(u, v) : Math.abs((bx - ax) * v - (by - ay) * u) / l; if (d > most) { most = d; m = i; } } if (m > 0) { keep[m] = 1; go.push([a, m], [m, b]); } }
    return line.filter((_, i) => keep[i]).map((i): P => [x[i], y[i]]);
  };
  const done = new Map([...lines].map(([k, v]) => [k, thin(v)]));
  return pieces.map(({ s }, k) => ({ s, p: rings[k].flatMap(({ id, back }) => { const l = done.get(id)!; return back ? [...l].reverse().slice(0, -1) : l.slice(0, -1); }) }));
}
