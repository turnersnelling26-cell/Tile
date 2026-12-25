// The square code a phone camera reads, for a short address. Written after the public description of the code (ISO/IEC 18004): text as bytes, sizes 1 to 6,
// correction level M (15% of it may be dirty or covered). OpenCV's reader checks it in tests/phone.test.ts.

/** For each size: correction bytes in a block, and blocks. */
const SIZES = [[10, 1], [16, 1], [26, 1], [18, 2], [24, 2], [16, 4]] as const;
/** Bytes in a code of each size, data and correction together. */
const TOTAL = [26, 44, 70, 100, 134, 172];

// Arithmetic in the field of 256 numbers that the correction works in.
const EXP: number[] = [], LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
const times = (a: number, b: number) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
function correction(data: number[], n: number): number[] {
  let g = [1];
  for (let i = 0; i < n; i++) { const next = [...g, 0]; g.forEach((c, k) => { next[k + 1] ^= times(c, EXP[i]); }); g = next; }
  const rest = [...data, ...Array<number>(n).fill(0)];
  data.forEach((_, i) => { const lead = rest[i]; g.forEach((c, k) => { rest[i + k] ^= times(c, lead); }); });
  return rest.slice(data.length);
}

const MASKS: ((r: number, c: number) => boolean)[] = [(r, c) => (r + c) % 2 === 0, r => r % 2 === 0, (_, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => r * c % 2 + r * c % 3 === 0, (r, c) => (r * c % 2 + r * c % 3) % 2 === 0, (r, c) => ((r + c) % 2 + r * c % 3) % 2 === 0];

/** How hard a pattern is to read, by the four rules of the description; the lowest is used. */
function cost(m: boolean[][]): number {
  const n = m.length, lines = [...m, ...m.map((_, c) => m.map(row => row[c]))];
  let sum = 0, dark = 0;
  for (const line of lines) {
    for (let i = 0, run = 1; i < n; i++) if (i + 1 < n && line[i + 1] === line[i]) run++; else { if (run >= 5) sum += run - 2; run = 1; }
    const s = line.map(Number).join('');
    for (const like of ['10111010000', '00001011101']) for (let i = s.indexOf(like); i >= 0; i = s.indexOf(like, i + 1)) sum += 40;
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { if (m[r][c]) dark++; if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) sum += 3; }
  return sum + Math.floor(Math.abs(dark / n / n * 20 - 10)) * 10;
}

/** The code as rows of dark (true) and light, without the light edge of four that has to stay round it. */
export function qr(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)], size = TOTAL.findIndex((t, i) => t - SIZES[i][0] * SIZES[i][1] >= bytes.length + 2);
  if (size < 0) throw new Error('Too long for this code.');
  const [per, blocks] = SIZES[size], room = TOTAL[size] - per * blocks, n = 21 + size * 4;
  const bits = [0b0100, ...[bytes.length >> 4, bytes.length & 15], ...bytes.flatMap(b => [b >> 4, b & 15]), 0], data = Array.from({ length: bits.length / 2 }, (_, i) => bits[2 * i] << 4 | bits[2 * i + 1]);
  while (data.length < room) data.push((data.length - bytes.length) % 2 ? 0x11 : 0xec);
  const each = room / blocks, parts = Array.from({ length: blocks }, (_, i) => data.slice(i * each, (i + 1) * each)), fixes = parts.map(p => correction(p, per));
  const all = [...Array.from({ length: each }, (_, i) => parts.map(p => p[i])), ...Array.from({ length: per }, (_, i) => fixes.map(p => p[i]))].flat();

  const m: (boolean | null)[][] = Array.from({ length: n }, () => Array(n).fill(null)), set = (r: number, c: number, on: boolean) => { if (r >= 0 && c >= 0 && r < n && c < n) m[r][c] = on; };
  for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]]) for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) { const d = Math.max(Math.abs(r - 3), Math.abs(c - 3)); set(r0 + r, c0 + c, d !== 2 && d !== 4); }
  if (size) for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) set(n - 7 + r, n - 7 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  // Which pattern is laid over it, written twice beside the corners.
  const format = (mask: number) => {
    let rest = mask << 10; // level M is 00
    for (let i = 14; i >= 10; i--) if (rest >> i & 1) rest ^= 0x537 << i - 10;
    const f = (mask << 10 | rest) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const on = (f >> i & 1) === 1;
      if (i < 6) set(i, 8, on); else if (i < 8) set(i + 1, 8, on); else if (i === 8) set(8, 7, on); else set(8, 14 - i, on);
      if (i < 8) set(8, n - 1 - i, on); else set(n - 15 + i, 8, on);
    }
    set(n - 8, 8, true);
  };
  format(0);
  const free: [number, number][] = [];
  for (let c = n - 1, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c--; for (let i = 0; i < n; i++) for (const k of [c, c - 1]) { const r = up ? n - 1 - i : i; if (m[r][k] === null) free.push([r, k]); } }
  let best: boolean[][] = [], least = Infinity;
  MASKS.forEach((over, i) => {
    format(i);
    free.forEach(([r, c], k) => { m[r][c] = ((all[k >> 3] ?? 0) >> 7 - k % 8 & 1) === 1 !== over(r, c); });
    const now = cost(m as boolean[][]); if (now < least) { least = now; best = m.map(row => row.map(Boolean)); }
  });
  return best;
}
/** As one path of squares of 1, for an SVG. */
export const qrPath = (m: boolean[][]): string => m.flatMap((row, r) => row.map((on, c) => on ? `M${c} ${r}h1v1h-1z` : '')).join('');
