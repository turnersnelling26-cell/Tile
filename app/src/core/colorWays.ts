// Ready color ways of the designs drawn by rule: the same pieces in other stones, so that a client chooses from pictures and not from a list of stones.
import { ArtError, MADE_ART, lineOf } from './artShelf.ts';
import { MAT } from './inlay-engine.js';
import type { BorderDesign } from './borderDesign.ts';
import type { InlayDesign } from './inlayDesign.ts';
import { area } from './geometry.ts';
import type { Job } from './job.ts';
import { lab } from './wear.ts';

export type ColorWay = { id: string; name: string; /** What it is cut from, in a few words. */ words: string };
/** A vine is three stones: ground, flowers with leaves (more than one where petals differ), and the vine itself. */
type VineWay = ColorWay & { ground: string; flowers: string[]; vine: string };
/** Stones from light to dark. The lightest of a drawing becomes the lightest here, so what stood out still does. */
type LadderWay = ColorWay & { ladder: string[] };
/** A stone for each part of the plant, always in the same order, so that a beard stays gold and a leaf darker than the flower. */
type PartWay = ColorWay & { parts: string[] };

const VINES: VineWay[] = [
  { id: 'blue', name: 'Blue-gray', words: 'pearl flowers, tan vine, blue-gray ground', ground: 'bluestone', flowers: ['shell', 'petal', 'rosato'], vine: 'almond' },
  { id: 'green', name: 'Gray-green', words: 'blush flowers, rose vine, gray-green ground', ground: 'mist', flowers: ['rosato', 'petal', 'shell'], vine: 'dustyrose' },
  { id: 'night', name: 'Night', words: 'white flowers, tan vine, dark gray ground', ground: 'graphite', flowers: ['petal', 'shell', 'rosato'], vine: 'almond' },
  { id: 'cream', name: 'Cream', words: 'rose flowers, taupe vine, cream ground', ground: 'ivory', flowers: ['dustyrose', 'blush', 'almond'], vine: 'taupe' },
  { id: 'white', name: 'White', words: 'blue-gray flowers, tan vine, white ground', ground: 'snow', flowers: ['bluestone', 'mist', 'bardiglio'], vine: 'almond' },
  { id: 'taupe', name: 'Taupe', words: 'white flowers, dark brown vine, taupe ground', ground: 'taupe', flowers: ['petal', 'rosato', 'ivory'], vine: 'emperador' },
  { id: 'forest', name: 'Forest', words: 'cream flowers, tan vine, deep green ground', ground: 'verde', flowers: ['ivory', 'petal', 'shell'], vine: 'almond' },
  { id: 'black', name: 'Black and white', words: 'white flowers, warm gray vine, black ground', ground: 'nero', flowers: ['petal', 'snow', 'paonazzo'], vine: 'silver' },
];
const BLOOMS: LadderWay[] = [
  { id: 'blush', name: 'Blush', words: 'white to rose marble', ladder: ['petal', 'rosato', 'ivory', 'shell', 'blush', 'almond', 'dustyrose'] },
  { id: 'cool', name: 'Cool gray', words: 'white to blue-gray marble', ladder: ['snow', 'paonazzo', 'carrara', 'silver', 'bardiglio', 'mist', 'bluestone'] },
  { id: 'sand', name: 'Sand', words: 'cream to tan marble', ladder: ['ivory', 'crema', 'petal', 'silver', 'almond', 'taupe', 'travertine'] },
  { id: 'white', name: 'Nearly white', words: 'white and cream marble, told apart by its veins', ladder: ['snow', 'paonazzo', 'ivory', 'petal', 'rosato', 'shell', 'silver'] },
  { id: 'storm', name: 'Storm', words: 'pale gray to dark gray marble', ladder: ['carrara', 'silver', 'taupe', 'mist', 'bluestone', 'graphite', 'charcoal'] },
];
/** Irises: two for the standards, two for the falls, the inside of the flower, the beard, the two halves of a leaf, the ground. */
const IRIS = ['alba', 'paonazzo', 'dove', 'greige', 'silver', 'honeyveined', 'mist', 'graphite', 'umber'];
const IRISES: PartWay[] = [
  { id: 'taupe', name: 'Taupe', words: 'white and warm gray irises, taupe leaves, dark gray ground', parts: ['alba', 'paonazzo', 'dove', 'greige', 'silver', 'honeyveined', 'taupe', 'umber', 'graphite'] },
  { id: 'blue', name: 'Blue-gray', words: 'white and blue-gray irises, taupe leaves, dark gray ground', parts: ['alba', 'paonazzo', 'bluestone', 'bardiglio', 'silver', 'honeyveined', 'taupe', 'umber', 'graphite'] },
  { id: 'blush', name: 'Blush', words: 'white and blush irises, gray-green leaves, gray-brown ground', parts: ['alba', 'paonazzo', 'blushveined', 'rosato', 'shell', 'honeyveined', 'mist', 'graphite', 'umber'] },
];
const SHAPES: LadderWay[] = [
  { id: 'black', name: 'Black and white', words: 'white, grays and black', ladder: ['snow', 'carrara', 'bardiglio', 'bluestone', 'graphite', 'charcoal', 'nero'] },
  { id: 'hill', name: 'Limestone and iron', words: 'cream, tan, rust and dark brown', ladder: ['crema', 'ivory', 'almond', 'travertine', 'terracotta', 'emperador', 'nero'] },
  { id: 'sea', name: 'Sea', words: 'white, sand, blue and deep blue-green', ladder: ['snow', 'ivory', 'bardiglio', 'macaubas', 'bluestone', 'ocean', 'graphite'] },
  { id: 'garden', name: 'Garden', words: 'cream, sage and deep green', ladder: ['ivory', 'jade', 'silver', 'mist', 'travertine', 'verde', 'nero'] },
  { id: 'rose', name: 'Rose', words: 'white, blush, rose and wine red', ladder: ['snow', 'rosato', 'blush', 'dustyrose', 'terracotta', 'rosso', 'emperador'] },
];
/** Ground and stems of the designs as they are drawn. A drawing made by rule does not always name its own ground: only what its edges end in. */
const DRAWN: Record<string, [ground: string, vine: string]> = { 'vine-blue-court': ['bluestone', 'almond'], 'vine-rose-mist': ['mist', 'dustyrose'], 'vine-ivory-garden': ['ivory', 'taupe'], 'vine-clematis-night': ['graphite', 'almond'], 'vine-graphite-scroll': ['snow', 'almond'], 'vine-meadow-floor': ['taupe', 'dustyrose'],
  'lock-blue-court': ['bluestone', 'almond'], 'lock-night': ['graphite', 'almond'], 'lock-rose-mist': ['mist', 'dustyrose'], 'lock-ivory': ['ivory', 'taupe'] };

export class ColorWayError extends ArtError {}
const light = (stone: string): number => { const c = MAT[stone]?.c ?? '#808080', [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return 0.3 * r + 0.59 * g + 0.11 * b; };
const usesOf = (d: InlayDesign): string[] => {
  const n = new Map<string, number>(); for (const p of d.parts) if ('s' in p && typeof p.s === 'string') { const s = d.stones[p.s]; if (s) n.set(s, (n.get(s) ?? 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([s]) => s);
};
/** The color ways a design has besides its own. None for pictures: water is blue for a reason. */
export function colorWaysOf(id: string): ColorWay[] {
  const made = MADE_ART.find(g => g.id === id); if (!made) return [];
  return id === 'iris-bed' ? IRISES : id in DRAWN ? VINES : made.family !== 'picture' ? id === 'eclipse' ? [] /* ten stones: two would become one */ : SHAPES : lineOf(made) ? BLOOMS : [];
}
/** One repeat of a border as a drawing with the color ways of the vine it is drawn after. */
export const borderWay = (b: BorderDesign): InlayDesign => ({ ...b.repeat, id: { 'vine-ivory': 'vine-ivory-garden', 'vine-night': 'vine-clematis-night' }[b.id] ?? b.id });
/** The tile a design lies among: its colors, and how much of each there is. */
export type Among = { color: string; name: string; area: number }[];
export const tileAmong = (job: Job): Among => {
  const by = new Map<string, Among[number]>(); for (const l of job.layers) if (l.type === 'field') { const m = job.materials.find(m => m.id === l.material), s = job.surfaces.find(s => s.id === l.surface); if (m && s && 'color' in m) { const had = by.get(m.id) ?? { color: m.color as string, name: m.name, area: 0 }; had.area += l.region ? Math.abs(area([{ outer: l.region, holes: [] }])) : area([{ outer: s.outline, holes: [] }]); by.set(m.id, had); } }
  return [...by.values()].filter(t => /^#[0-9a-f]{6}$/i.test(t.color) && t.area > 0).sort((a, b) => b.area - a.area);
};
export const WITH_TILE = 'tile';
/** Marbles that a drawing may be given by itself. Onyx and blue stones are chosen by a person, never by rule. */
const QUIET = ['snow', 'alba', 'calacatta', 'paonazzo', 'arabesco', 'ivory', 'petal', 'crema', 'carrara', 'dove', 'rosato', 'blushveined', 'greige', 'shell', 'silver', 'blush', 'smoke', 'almond', 'honeyveined', 'taupe', 'bardiglio', 'dustyrose', 'travertine', 'umber', 'mist', 'bluestone', 'slate', 'graphite', 'charcoal', 'emperador', 'terracotta', 'verde', 'nero'];
/** The tint, without its lightness, that the tile of a job has at some lightness: that of the pieces nearest to it, and more of what there is much of. */
function tintAt(l: number, among: Among): [number, number] { let a = 0, b = 0, n = 0; for (const t of among) { const [tl, ta, tb] = lab(t.color), w = Math.sqrt(t.area) * (0.03 + Math.exp(-(((l - tl) / 24) ** 2))); a += w * ta; b += w * tb; n += w; } return n ? [a / n, b / n] : [0, 0]; }
/** A color way worked out from the tile of the job; null where the parts of a drawing mean something (vines, irises) and one of the ready ways is named instead (`bestWay`), or where there is no tile. */
export function wayWithTile(id: string, among: Among): ColorWay | null {
  const ready = colorWaysOf(id)[0] as LadderWay | VineWay | PartWay | undefined; if (!ready || !('ladder' in ready) || !among.length) return null;
  // Blooms are pale and told apart by a little; shapes go from white to nearly black.
  const [top, end, more] = BLOOMS.includes(ready as LadderWay) ? [95, 66, 1.2] : [95, 20, 2.2] /* a pale tile has little color, and dark stones of the same family much more */, left = new Set(QUIET), ladder: string[] = [];
  for (let i = 0; i < 7; i++) {
    const l = top + (end - top) * i / 6, [a, b] = tintAt(l, among).map(v => v * more), far = (s: string) => { const [sl, sa, sb] = lab(MAT[s]!.c); return Math.hypot(1.3 * (sl - l), sa - a, sb - b); };
    const next = [...left].reduce((x, y) => far(y) < far(x) ? y : x); ladder.push(next); left.delete(next);
  }
  ladder.sort((x, y) => light(y) - light(x)); const [first, second] = among;
  return { id: WITH_TILE, name: 'With your tile', words: `worked out from the colors of ${second ? `${first.name} and ${second.name}` : first.name}`, ladder } as LadderWay;
}
/** Which of the ready ways is nearest to the tints of the tile; null without tile or ways. */
export function bestWay(id: string, among: Among): string | null {
  const far = (w: VineWay | LadderWay | PartWay) => { const all = 'ladder' in w ? w.ladder : 'parts' in w ? w.parts : [w.ground, w.ground, w.vine, ...w.flowers]; return all.reduce((n, s) => { const [l, a, b] = lab(MAT[s]!.c), [ta, tb] = tintAt(l, among); return n + Math.hypot(a - ta, b - tb); }, 0) / all.length; };
  const ways = colorWaysOf(id) as (VineWay | LadderWay | PartWay)[]; return ways.length && among.length ? ways.reduce((x, y) => far(y) < far(x) ? y : x).id : null;
}
/** Which stone becomes which, by the stones the design has now. `among`: the tile of the job, for the way “tile”. */
export function waySwaps(d: InlayDesign, way: string, among: Among = []): Record<string, string> {
  if (way === WITH_TILE && !wayWithTile(d.id, among)) { const best = bestWay(d.id, among); if (best) return waySwaps(d, best); if (colorWaysOf(d.id).length) throw new ColorWayError('No tile is laid in this job yet that the stones could go with. Lay the tile first, or name another color way.'); }
  const made = wayWithTile(d.id, among), ways = [...colorWaysOf(d.id), ...made ? [made] : []], to = ways.find(w => w.id === way) as VineWay | LadderWay | PartWay | undefined, used = usesOf(d), ground = d.stones[d.ground];
  if (!to) throw new ColorWayError(ways.length ? `“${d.id}” has no color way “${way}”. It has ${ways.map(w => `${w.id} (${w.words})`).join('; ')}.` : `“${d.id}” has no ready color ways. Give other stones by name with “stones”.`);
  const out: Record<string, string> = {};
  if ('ladder' in to) {
    const all = [...new Set([...used, ground])].sort((a, b) => light(b) - light(a) || (a < b ? -1 : 1)), n = all.length, k = to.ladder.length;
    all.forEach((s, i) => { out[s] = to.ladder[n < 2 ? 0 : Math.round(i * (k - 1) / (n - 1))]; });
  } else if ('parts' in to) {
    const now = [IRIS, ...IRISES.map(w => w.parts)].find(all => used.every(s => all.includes(s)));
    if (!now) throw new ColorWayError(`The stones of this ${d.id} were changed by hand, so its leaves cannot be told from its petals. Give the new ones by name with “stones”, or place the design again.`);
    now.forEach((s, i) => { if (used.includes(s) || s === ground) out[s] = to.parts[i]; });
  } else {
    // One that has been given another way already is known by its three stones.
    const [g, stem] = [...VINES.filter(v => used.every(s => s === v.ground || s === v.vine || v.flowers.includes(s))).map(v => [v.ground, v.vine]), DRAWN[d.id], ...d.id === 'vine-ivory-garden' ? [['ivory', 'dustyrose']] : [] /* its stems were taupe at first, under rose flowers, and still are in older jobs and in its border */].find(([g, v]) => used.includes(g) && used.includes(v)) ?? [];
    if (!g || !stem) throw new ColorWayError(`The stones of this ${d.id} were changed by hand, so its stems cannot be told from its flowers. Give the new ones by name with “stones”, or place the design again.`);
    out[g] = to.ground; out[stem] = to.vine;
    used.filter(s => s !== g && s !== stem).forEach((s, i) => { out[s] = to.flowers[Math.min(i, to.flowers.length - 1)]; });
  }
  return out;
}
/** The same drawing in the stones of a color way. */
export function inWay(d: InlayDesign, way: string, among: Among = []): InlayDesign {
  const to = waySwaps(d, way, among); return { ...d, stones: Object.fromEntries(Object.entries(d.stones).map(([c, s]) => [c, to[s] ?? s])) };
}
/** A border with its corner and its turn in the stones of a color way. */
export function borderIn(b: BorderDesign, way: string, among: Among = []): BorderDesign {
  const to = waySwaps(borderWay(b), way, among), put = <D extends InlayDesign | null>(d: D): D => d && { ...d, stones: Object.fromEntries(Object.entries(d.stones).map(([c, s]) => [c, to[s] ?? s])) }; return { ...b, repeat: put(b.repeat), corner: put(b.corner), turn: put(b.turn) };
}
/** Ways that would change something: a design drawn in blue-gray is not offered in the same blue-gray. */
export function otherWays(d: InlayDesign, among: Among = []): (ColorWay & { design: InlayDesign; /** Of the ready ways the one nearest to the tile. */ best?: boolean })[] {
  const made = wayWithTile(d.id, among), best = made ? null : bestWay(d.id, among);
  return [...made ? [made] : [], ...colorWaysOf(d.id).map(w => w.id === best ? { ...w, best: true } : w)].flatMap(w => { const design = inWay(d, w.id, among); return Object.keys(d.stones).every(c => design.stones[c] === d.stones[c]) ? [] : [{ ...w, design }]; });
}
