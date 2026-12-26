// One tile drawn by hand: the strokes as they were made, and from them the drawing of the tile (SVG, 100 x 100, y down) with the turns that make its lines meet on the wall.
// Every stroke is a filled outline or a circle in a plain color, so the drawing can go to paint, print or a cutter like any other. No browser code here.
import { n, p, press, soft, stroke, type Spot } from './tileBrush.ts';

export type SketchTool = 'brush' | 'line' | 'shape' | 'dot';
export type Symmetry = 'none' | 'mirror' | 'four' | 'eight';
export type Lay = 'alike' | 'quarter' | 'mixed';
export type SketchItem = { tool: SketchTool; /** Which of the colors, from 0. */ color: number; /** Of a tile that is 100 wide. */ width: number; /** Of a dot: its middle and a point on its rim. */ points: Spot[]; symmetry: Symmetry; /** What leaves one side comes in where the next tile needs it. */ over: boolean };
export type Sketch = { ground: string; colors: string[]; lay: Lay; items: SketchItem[]; /** A pattern of the library to draw on: what is inside its SVG, and its own turns. */ base?: { name: string; body: string; turns: Turns } };
type Turns = (0 | 1 | 2 | 3)[][];

export const LAYS: Record<Lay, { name: string; hint: string; turns: Turns }> = {
  alike: { name: 'All alike', hint: 'Every tile lies the same way.', turns: [[0]] },
  quarter: { name: 'Four make one', hint: 'Each tile is turned a quarter against the next, so four tiles make one figure.', turns: [[2, 3], [1, 0]] },
  mixed: { name: 'Mixed', hint: 'The turns look random but are fixed, over 16 tiles.', turns: [[0, 1, 3, 2], [2, 3, 0, 1], [1, 0, 2, 3], [3, 2, 1, 0]] },
};
export const newSketch = (): Sketch => ({ ground: '#f4efe2', colors: ['#24468a', '#7f9fc6', '#c0693f', '#e0a637', '#5a8152', '#2f3b40'], lay: 'alike', items: [] });
export const turnsOf = (s: Sketch): Turns => s.base && !LAYS[s.lay].turns.every((r, i) => r.join() === s.base!.turns[i]?.join()) && s.lay === layOf(s.base.turns) ? s.base.turns : LAYS[s.lay].turns;
/** The kind of turns a pattern of the library has. */
export const layOf = (turns: number[][]): Lay => turns.length === 1 ? 'alike' : turns.length === 2 ? 'quarter' : 'mixed';

// --- One stroke ---
/** A hand trembles and a mouse steps: points that lie close together are dropped, the rest drawn a little toward their neighbors and set at even distances. */
export function tidy(points: Spot[], step = 2.6): Spot[] {
  const far: Spot[] = []; for (const q of points) if (!far.length || Math.hypot(q[0] - far.at(-1)![0], q[1] - far.at(-1)![1]) >= 0.8) far.push(q); const last = points.at(-1); if (last && far.length > 1) far[far.length - 1] = last; if (far.length < 3) return far;
  let at = far; for (let k = 0; k < 2; k++) at = at.map((q, i) => i === 0 || i === at.length - 1 ? q : [(at[i - 1][0] + 2 * q[0] + at[i + 1][0]) / 4, (at[i - 1][1] + 2 * q[1] + at[i + 1][1]) / 4]);
  const long = at.slice(1).reduce((t, q, i) => t + Math.hypot(q[0] - at[i][0], q[1] - at[i][1]), 0), count = Math.min(70, Math.max(3, Math.round(long / step))), out: Spot[] = [at[0]]; let i = 0, done = 0, len = Math.hypot(at[1][0] - at[0][0], at[1][1] - at[0][1]);
  for (let k = 1; k < count; k++) { const goal = long * k / count; while (done + len < goal && i < at.length - 2) { done += len; i++; len = Math.hypot(at[i + 1][0] - at[i][0], at[i + 1][1] - at[i][1]); } const t = len ? (goal - done) / len : 0; out.push([at[i][0] + (at[i + 1][0] - at[i][0]) * t, at[i][1] + (at[i + 1][1] - at[i][1]) * t]); }
  return [...out, at.at(-1)!];
}
/** One stroke as it was made, without its copies; empty when there is nothing to see. */
function drawn(it: SketchItem, color: string): string {
  const [a] = it.points, b = it.points.at(-1); if (!a || !b) return ''; const w = Math.max(0.8, it.width), circle = (r: number) => `<circle cx="${n(a[0])}" cy="${n(a[1])}" r="${n(r)}" fill="${color}"/>`, long = it.points.reduce((t, q) => Math.max(t, Math.hypot(q[0] - a[0], q[1] - a[1])), 0);
  if (it.tool === 'dot') return circle(Math.max(w / 2, Math.hypot(b[0] - a[0], b[1] - a[1])));
  if (long < 1) return circle(w / 2);
  if (it.tool === 'line') return `<path d="M${p(...a)}L${p(...b)}" fill="none" stroke="${color}" stroke-width="${n(w)}" stroke-linecap="round"/>`;
  const at = tidy(it.points); if (it.tool === 'shape') return at.length < 3 ? '' : `<path d="${soft(at)}" fill="${color}"/>`;
  return `<path d="${stroke(at.length < 3 ? [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b] : at, press(w, 0.3, 0.12))}" fill="${color}"/>`;
}

// --- Its copies ---
/** As SVG has it: x' = a x + c y + e, y' = b x + d y + f. */
type Move = [number, number, number, number, number, number];
const SAME: Move = [1, 0, 0, 1, 0, 0], after = (m: Move, k: Move): Move => [m[0] * k[0] + m[2] * k[1], m[1] * k[0] + m[3] * k[1], m[0] * k[2] + m[2] * k[3], m[1] * k[2] + m[3] * k[3], m[0] * k[4] + m[2] * k[5] + m[4], m[1] * k[4] + m[3] * k[5] + m[5]].map(v => v + 0) as Move;
/** So many quarter turns clockwise round a point. */
const turn = (q: number, x: number, y: number): Move => { const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][(q % 4 + 4) % 4]; return [c, s, -s, c, x - c * x + s * y, y - s * x - c * y]; };
const FLIP: Move = [-1, 0, 0, 1, 100, 0], FOUR = [0, 1, 2, 3].map(q => turn(q, 50, 50));
const WAYS: Record<Symmetry, Move[]> = { none: [SAME], mirror: [SAME, FLIP], four: FOUR, eight: [...FOUR, ...FOUR.map(m => after(m, FLIP))] };
/** Where the tiles round it have the same stroke, seen from this tile. With mixed turns there is no answer: any side can lie against any other. */
const OVER: Record<Lay, Move[]> = {
  alike: [-100, 0, 100].flatMap(x => [-100, 0, 100].map((y): Move => [1, 0, 0, 1, x, y])),
  quarter: [turn(1, 0, 100), turn(3, 0, 100), turn(2, 0, 100), turn(1, 100, 0), turn(3, 100, 0), turn(2, 100, 0), turn(2, 0, 0), turn(2, 100, 100), SAME],
  mixed: [SAME],
};
const copies = (it: SketchItem, lay: Lay): Move[] => {
  const all = (it.over ? OVER[lay] : [SAME]).flatMap(o => WAYS[it.symmetry].map(w => after(o, w))), dot = it.tool === 'dot' && it.points.length > 1 ? Math.hypot(it.points.at(-1)![0] - it.points[0][0], it.points.at(-1)![1] - it.points[0][1]) : 0, r = Math.max(it.width / 2, dot) + 0.5, points = it.tool === 'dot' ? it.points.slice(0, 1) : it.points, seen = new Set<string>();
  // Only those that touch this tile, and none twice.
  return all.filter(m => { const x = points.map(q => m[0] * q[0] + m[2] * q[1] + m[4]), y = points.map(q => m[1] * q[0] + m[3] * q[1] + m[5]); if (Math.min(...x) - r > 100 || Math.max(...x) + r < 0 || Math.min(...y) - r > 100 || Math.max(...y) + r < 0) return false; const k = m.join(); return !seen.has(k) && !!seen.add(k); });
};
/** One stroke with all its copies, as it shows on the tile. */
export function itemSvg(s: Sketch, it: SketchItem): string {
  const one = drawn(it, s.colors[it.color] ?? s.colors[0]); return one && copies(it, s.lay).map(m => m.join() === SAME.join() ? one : `<g transform="matrix(${m.map(n).join(' ')})">${one}</g>`).join('');
}
const HEAD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">';
export const sketchBody = (s: Sketch): string => (s.base?.body ?? `<rect x="-1" y="-1" width="102" height="102" fill="${s.ground}"/>`) + s.items.map(it => itemSvg(s, it)).join('');
/** What a hand can hit: a tenth of the hundred a tile is wide. Kept no finer, so a tile that is opened again is drawn just as it was. */
const settled = (s: Sketch): Sketch => ({ ...s, items: s.items.filter(it => it.points.length).map(it => ({ ...it, width: tenth(it.width), points: it.points.map(([x, y]): Spot => [tenth(x), tenth(y)]) })) });
const tenth = (v: number) => Math.round(v * 10) / 10 + 0;
const TOOLS: SketchTool[] = ['brush', 'line', 'shape', 'dot'], SYMMETRIES: Symmetry[] = ['none', 'mirror', 'four', 'eight'];
/** The tile as it is made. The strokes go along in its <metadata>, which nothing draws or prints, so that it can be changed later. */
export function sketchSvg(sketch: Sketch): string {
  const s = settled(sketch), kept = { v: 1, ground: s.ground, colors: s.colors, lay: s.lay, items: s.items.map(it => [TOOLS.indexOf(it.tool), it.color, it.width, SYMMETRIES.indexOf(it.symmetry), +it.over, it.points.flat()]), ...s.base ? { base: { name: s.base.name, turns: s.base.turns, long: s.base.body.length } } : {} };
  return `${HEAD}${sketchBody(s)}<metadata>${KEPT}${JSON.stringify(kept).replace(/[<>&]/g, c => `\\u00${c.charCodeAt(0).toString(16)}`)}</metadata></svg>`;
}
const KEPT = 'tile-sketch ', hexOf = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v), whole = (v: unknown, most: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < most;
/** Whether it holds nothing but the plain parts our own patterns are made of. A job can come from anywhere, and this is put on the screen as it is. */
const plain = (body: string) => !/[<>]/.test(body.replace(/<(?:g|path|circle|rect)(?: (?:transform|d|fill|x|y|width|height|cx|cy|r|stroke(?:-width|-linecap|-linejoin)?)="[\w #.,()+-]*")*\/?>|<\/g>/g, '')) && !/[^\s]/.test(body.replace(/<[^>]*>/g, ''));
/** The strokes of a tile that was drawn here, from its SVG; null for any other drawing. */
export function sketchOf(svg: string): Sketch | null {
  const at = svg.lastIndexOf(`<metadata>${KEPT}`), end = svg.indexOf('</metadata>', at); if (at < 0 || end < 0) return null;
  let k: any; try { k = JSON.parse(svg.slice(at + 10 + KEPT.length, end)); } catch { return null; }
  if (k?.v !== 1 || !hexOf(k.ground) || !Array.isArray(k.colors) || !k.colors.length || !k.colors.every(hexOf) || !Object.hasOwn(LAYS, k.lay) || !Array.isArray(k.items)) return null;
  const items: SketchItem[] = []; for (const it of k.items) { if (!Array.isArray(it)) return null; const [tool, color, width, symmetry, over, flat] = it; if (!whole(tool, 4) || !whole(color, k.colors.length) || !(width > 0 && width <= 200) || !whole(symmetry, 4) || !Array.isArray(flat) || flat.length % 2 || !flat.every(v => Number.isFinite(v) && Math.abs(v) < 1000)) return null; items.push({ tool: TOOLS[tool], color, width, symmetry: SYMMETRIES[symmetry], over: !!over, points: Array.from({ length: flat.length / 2 }, (_, i): Spot => [flat[2 * i], flat[2 * i + 1]]) }); }
  let base: Sketch['base']; if (k.base) { const { name, turns, long } = k.base, from = svg.indexOf('>') + 1, body = svg.slice(from, from + long); if (typeof name !== 'string' || !whole(long, at + 1) || from + long > at || !plain(body) || !Array.isArray(turns) || !turns.length || !turns.every((r: unknown) => Array.isArray(r) && r.length && r.every(v => whole(v, 4)))) return null; base = { name, body, turns }; }
  return { ground: k.ground, colors: k.colors, lay: k.lay, items, ...base ? { base } : {} };
}
/** So many tiles of it by so many, with their joints. */
export function sketchWall(s: Sketch, count = 6): string {
  const turns = turnsOf(s), size = count * 101 - 1, cells = Array.from({ length: count * count }, (_, i) => { const r = Math.floor(i / count), c = i % count, row = turns[r % turns.length]; return `<use href="#t" transform="translate(${c * 101} ${(count - 1 - r) * 101}) rotate(${-90 * row[c % row.length]} 50 50)"/>`; });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="600" height="600"><defs><clipPath id="k"><rect width="100" height="100"/></clipPath><g id="t" clip-path="url(#k)">${sketchBody(s)}</g></defs><rect width="${size}" height="${size}" fill="#cfcabd"/>${cells.join('')}</svg>`;
}
/** Whether a stroke runs over a side of the tile where the next tile may not go on with it. */
export const cutAtJoint = (s: Sketch): boolean => s.items.some(it => (s.lay === 'mixed' || !it.over) && it.points.some(([x, y]) => { const r = it.tool === 'dot' ? Math.hypot(it.points.at(-1)![0] - it.points[0][0], it.points.at(-1)![1] - it.points[0][1]) : it.width / 2; return x < r || y < r || x > 100 - r || y > 100 - r; }));

// --- For a program ---
export type StrokeAsk = { tool?: SketchTool; color: string; width?: number; points: Spot[]; symmetry?: Symmetry; over?: boolean };
/** A tile from a short list of strokes: the drawing and the turns, as a picture on each tile takes them. */
export function tileFromStrokes(strokes: StrokeAsk[], ask: { ground?: string; lay?: Lay } = {}): { svg: string; turns: Turns } {
  const hex = (v: string) => { if (!/^#[0-9a-f]{6}$/i.test(v)) throw new Error(`“${v}” is not a color. Give it as #rrggbb.`); return v.toLowerCase(); }, colors = [...new Set(strokes.map(s => hex(s.color)))];
  const items = strokes.map((s, i): SketchItem => { if (!s.points.length || !s.points.flat().every(Number.isFinite)) throw new Error(`Stroke ${i + 1} needs its points, as [x, y] from 0 to 100, with y down.`); return { tool: s.tool ?? 'brush', color: colors.indexOf(hex(s.color)), width: Math.min(60, Math.max(0.8, s.width ?? 6)), points: s.points, symmetry: s.symmetry ?? 'none', over: s.over ?? true }; });
  const s: Sketch = { ground: hex(ask.ground ?? newSketch().ground), colors, lay: ask.lay ?? 'alike', items }; return { svg: sketchSvg(s), turns: turnsOf(s) };
}
