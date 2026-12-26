// Ready color ways of the designs drawn by rule: the same pieces in other stones, so that a client chooses from pictures and not from a list of stones.
import { ArtError, MADE_ART, lineOf } from './artShelf.ts';
import { MAT } from './inlay-engine.js';
import type { BorderDesign } from './borderDesign.ts';
import type { InlayDesign } from './inlayDesign.ts';

export type ColorWay = { id: string; name: string; /** What it is cut from, in a few words. */ words: string };
/** A vine is three stones: ground, flowers with leaves (more than one where petals differ), and the vine itself. */
type VineWay = ColorWay & { ground: string; flowers: string[]; vine: string };
/** Stones from light to dark. The lightest of a drawing becomes the lightest here, so what stood out still does. */
type LadderWay = ColorWay & { ladder: string[] };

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
  return id in DRAWN ? VINES : made.family !== 'picture' ? id === 'eclipse' ? [] /* ten stones: two would become one */ : SHAPES : lineOf(made) ? BLOOMS : [];
}
/** One repeat of a border as a drawing with the color ways of the vine it is drawn after. */
export const borderWay = (b: BorderDesign): InlayDesign => ({ ...b.repeat, id: { 'vine-ivory': 'vine-ivory-garden', 'vine-night': 'vine-clematis-night' }[b.id] ?? b.id });
/** Which stone becomes which, by the stones the design has now. */
export function waySwaps(d: InlayDesign, way: string): Record<string, string> {
  const ways = colorWaysOf(d.id), to = ways.find(w => w.id === way) as VineWay | LadderWay | undefined, used = usesOf(d), ground = d.stones[d.ground];
  if (!to) throw new ColorWayError(ways.length ? `“${d.id}” has no color way “${way}”. It has ${ways.map(w => `${w.id} (${w.words})`).join('; ')}.` : `“${d.id}” has no ready color ways. Give other stones by name with “stones”.`);
  const out: Record<string, string> = {};
  if ('ladder' in to) {
    const all = [...new Set([...used, ground])].sort((a, b) => light(b) - light(a) || (a < b ? -1 : 1)), n = all.length, k = to.ladder.length;
    all.forEach((s, i) => { out[s] = to.ladder[n < 2 ? 0 : Math.round(i * (k - 1) / (n - 1))]; });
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
export function inWay(d: InlayDesign, way: string): InlayDesign {
  const to = waySwaps(d, way); return { ...d, stones: Object.fromEntries(Object.entries(d.stones).map(([c, s]) => [c, to[s] ?? s])) };
}
/** Ways that would change something: a design drawn in blue-gray is not offered in the same blue-gray. */
export function otherWays(d: InlayDesign): (ColorWay & { design: InlayDesign })[] {
  return colorWaysOf(d.id).flatMap(w => { const design = inWay(d, w.id); return Object.keys(d.stones).every(c => design.stones[c] === d.stones[c]) ? [] : [{ ...w, design }]; });
}
