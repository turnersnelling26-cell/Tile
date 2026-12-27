// Finding a grout the way it is asked for at the counter: "warm gray, epoxy", "MAPEI, dark", "sanded for a 1/4 joint", across the lines of all makers; and the
// caulk or silicone its maker sells in the same color. Colors are those on screen, so every find is to be compared with a real sample.
import { lengthMm, type Item, type Product } from './catalog.ts';
import type { FieldLayer, Job, Material } from './job.ts';
import { asMaterial, useProduct, type Catalog } from './products.ts';
import { colorGap, lab } from './wear.ts';

export type Grout = { p: Product; i: Item & { color: string }; /** The word for a color that no grout has: this one comes nearest to it. */ near?: string };
export const isGroutLine = (p: Product): boolean => (p.kind === 'grout' || p.kind === 'epoxy-grout') && p.items.some(i => i.color);

type Look = { l: number; c: number; h: number };
const look = (hex: string): Look => { const [l, a, b] = lab(hex); return { l, c: Math.hypot(a, b), h: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360 }; };
const hue = (from: number, to: number, least = 8) => ({ c, h }: Look) => c >= least && (from <= to ? h >= from && h < to : h >= from || h < to);
/** Where the maker's own name says one of these, that settles it: a “Natural Gray” is not offered as a brown, however it measures. */
const PLAIN = ['white', 'black', 'gray', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'purple'];
/** Names of browns that do not say so. "Espresso" is no charcoal and "Dark Walnut" no dark gray, though a screen shows them close. */
const BROWNS = ['espresso', 'walnut', 'mocha', 'java', 'chocolate', 'coffee', 'truffle', 'chestnut', 'tobacco', 'saddle', 'sable', 'butter'];
/** Whether the maker's name says another color than this word. */
const saysOther = (named: string[], w: string): boolean => w === 'charcoal' ? named.some(n => BROWNS.includes(n) || PLAIN.includes(n) && n !== 'gray' && n !== 'black') : PLAIN.includes(w) && named.some(n => PLAIN.includes(n) || w !== 'brown' && BROWNS.includes(n));
/** What people call a color, in terms of how light, how strong and which way it leans. The borders are our own. A maker's name for a color counts as well ("Bone", "Pewter"). */
const LOOKS: Record<string, (x: Look) => boolean> = {
  white: x => x.l > 86 && x.c < 11, black: x => x.l < 30 && x.c < 10, gray: x => x.l >= 28 && x.l <= 88 && x.c < 11,
  cream: x => x.l > 80 && hue(50, 110, 7)(x) && x.c < 32, beige: x => x.l > 62 && x.l <= 90 && hue(45, 110, 7)(x) && x.c < 32, tan: x => x.l > 52 && x.l <= 80 && hue(45, 105, 10)(x) && x.c < 42, brown: x => x.l <= 60 && hue(25, 105, 9)(x), charcoal: x => x.l > 20 && x.l <= 42 && x.c < 9,
  red: hue(345, 48, 22), orange: hue(48, 72, 36), yellow: x => x.l > 60 && hue(72, 108, 32)(x), green: hue(108, 200), blue: hue(200, 295), purple: hue(295, 345),
  light: x => x.l > 74, medium: x => x.l > 48 && x.l <= 74, dark: x => x.l <= 48, warm: x => hue(20, 112, 2.5)(x), cool: x => x.c < 2.5 || hue(112, 330, 0)(x), neutral: x => x.c < 4,
};
const SAME: Record<string, string> = { grey: 'gray', greys: 'gray', grays: 'gray', whites: 'white', ivory: 'cream', taupe: 'warm gray', pale: 'light', deep: 'dark', cozy: 'warm', cosy: 'warm', earthy: 'warm', fresh: 'cool', cold: 'cool', muted: 'neutral', quiet: 'neutral', calm: 'neutral', bright: 'light', colour: '', color: '', grout: '', grouts: '', tile: '', joint: '', a: '', in: '', the: '', for: '', and: '', with: '',
  mid: 'medium', middle: 'medium', midtone: 'medium', offwhite: 'off-white',
  creamy: 'cream', whitish: 'white', greyish: 'gray', grayish: 'gray', reddish: 'red', pinkish: 'pink', brownish: 'brown', greenish: 'green', bluish: 'blue', blueish: 'blue', yellowish: 'yellow', silvery: 'silver',
  premixed: 'ready-mixed', 'pre-mixed': 'ready-mixed', 'ready-to-use': 'ready-mixed', 'ready': 'ready-mixed', mixed: 'ready-mixed', cementitious: 'cement', 'non-sanded': 'unsanded', nonsanded: 'unsanded' };
/** Colors people ask for that makers of grout have no name for, as they are usually meant. Our own values; the real grouts nearest to one are its answer. */
const MEANT: Record<string, string> = {
  sage: '#9fae96', olive: '#7d7a55', moss: '#76805f', eucalyptus: '#93a59a', mint: '#c9dccd', seafoam: '#bcd3c6', aqua: '#a3c4c1', teal: '#4f7d80', turquoise: '#6fb0ae', navy: '#2f4263', indigo: '#3d4a6b', denim: '#5d7389', sky: '#a9c2d6',
  terracotta: '#a2644a', rust: '#96553a', clay: '#a87860', blush: '#dcbfb1', pink: '#dcb0a8', rose: '#cf9f95', peach: '#e6c3a4', coral: '#d08a72', burgundy: '#6e3a3c', plum: '#66475a', aubergine: '#43303f', eggplant: '#43303f', wine: '#5e2c36', oxblood: '#592a2a', emerald: '#1f6b4f', petrol: '#1f4a55', lavender: '#b9b0c2', lilac: '#c3b8cb',
  'off-white': '#ece6da', linen: '#e3d9c8', sand: '#c9b08f', sandy: '#c9b08f', putty: '#c6b295', greige: '#b9ada0', mushroom: '#b7a795', stone: '#aaa195', concrete: '#9c9a95', graphite: '#45474a', slate: '#6f7a80', ink: '#2c3038', oat: '#d6cab4', honey: '#c8a063', forest: '#2f4f3f', hunter: '#2f4f3f', bottle: '#24463a', brick: '#8d4b3a', smoky: '#8b8784', straw: '#d9c48f', wheat: '#d5bd92', apricot: '#e0b080', gold: '#b8924f', golden: '#b8924f', amber: '#b9853f', copper: '#a86b4a', bronze: '#7d6246', ochre: '#bd8d46', mustard: '#bf9a45', caramel: '#a9794f',
};
/** The middle of what the plain color words mean, to mix two of them. Our own values. */
const PLAINLY: Record<string, string> = { white: '#efeeea', black: '#28282a', gray: '#8f9092', brown: '#75573f', red: '#9a4438', orange: '#c0703a', yellow: '#d3b259', green: '#6f8a68', blue: '#567a9c', purple: '#76608c', cream: '#eee3c9', beige: '#d3c2a4', tan: '#bb9c74', charcoal: '#48494b' };
/** Words that only soften another color: “dusty pink”, “soft cream”. They count when a maker uses them, and are left out where that finds no such color. */
const SOFT = new Set(['dusty', 'soft', 'gentle', 'faded', 'rich', 'pure', 'clean', 'true', 'very', 'slightly', 'natural', 'antique', 'smoky', 'hint', 'of', 'to', 'close', 'near', 'like', 'same', 'as', 'color', 'shade']);
/** Words for a tone, which name no color by themselves. */
const TONE = new Set(['light', 'medium', 'dark', 'warm', 'cool', 'neutral']);
const wordsOf = (text = ''): string[] => text.toLowerCase().replace(/terra[ -]cotta/g, 'terracotta').replace(/\boff[ -]white\b/g, 'off-white').replace(/\bmid(dle|[ -]?tone|[ -]?range)?[ -](?=[a-z])/g, 'medium ').replace(/\b(light|medium|dark|warm|cool)-(?=[a-z])/g, '$1 ').split(/[\s,;/]+/).flatMap(w => w.includes('-') && w.split('-').every(x => PLAINLY[x] || Object.hasOwn(MEANT, x) || TONE.has(x) || SAME[x]) ? w.split('-') : [w]).flatMap(w => (SAME[w] ?? w).split(' ')).filter(Boolean);

/** Cement powder, ready-mixed or epoxy: the first thing that is decided, because it decides price and work. */
export type GroutMake = 'cement' | 'ready-mixed' | 'epoxy';
export const GROUT_MAKES: readonly (readonly [GroutMake, string])[] = [['cement', 'Cement'], ['ready-mixed', 'Ready mixed'], ['epoxy', 'Epoxy']];
export const groutMake = (p: Product): GroutMake => p.kind === 'epoxy-grout' && !/pre-?mixed|ready[- ](mixed|to[- ]use)/i.test(p.name) ? 'epoxy' : /pre-?mixed|ready[- ](mixed|to[- ]use)|single[- ]component/i.test(`${p.name} ${p.about}`) ? 'ready-mixed' : p.kind === 'epoxy-grout' ? 'epoxy' : 'cement';
/** Whether its maker allows a joint this wide (mm). A line that does not say is not held against it. */
export const takesJoint = (p: Product, joint: number): boolean => !p.joint || joint >= lengthMm(p.joint[0]) - 0.1 && joint <= lengthMm(p.joint[1]) + 0.1;

const flat = (s: string) => ` ${s.toLowerCase().replace(/[®™©]/g, '').replace(/non-?sanded/g, 'unsanded').replace(/grey/g, 'gray').replace(/[^a-z0-9-]+/g, ' ')} `;
/** Color name without its number and pack: "#09 Natural Gray, 25 lb bag" is "natural gray". */
const said = (i: Item) => { const m = /^#?\s*0*(\d+)?\s*(.*)$/.exec(i.name.split(', ')[0])!; return { number: m[1] ?? '', name: flat(m[2]).trim() }; };

/** “a little darker than the tile”: a grout said by what it lies beside. */
export const BESIDE_TILE = /\b(?:(a (?:little|bit|touch|shade)|slightly|somewhat|just)\s+|(much|a lot|clearly|far)\s+)?(darker|lighter|paler)\b(?:\s+than\s+(?:the\s+|its\s+|this\s+|that\s+)?(?:tiles?|field|stone|it)\b)?/i;
/** The same words with the color they mean in place of that phrase: the tint of the tile, 8, 16 or 30 steps of lightness from it (our own steps). */
export const besideTile = (text: string, tile: string): string => text.replace(BESIDE_TILE, (_, little, much, way) => {
  const l = lab(tile)[0], to = Math.min(97, Math.max(8, l + (way.toLowerCase() === 'darker' ? -1 : 1) * (little ? 8 : much ? 30 : 16))), lit = (v: number) => v > 8 ? ((v + 16) / 116) ** 3 : v * 27 / 24389, more = lit(to) / Math.max(1e-4, lit(l));
  return '#' + [1, 3, 5].map(i => { const v = parseInt(tile.slice(i, i + 2), 16) / 255, x = Math.min(1, (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92) * more); return Math.round(255 * (x > 0.0031308 ? 1.055 * x ** (1 / 2.4) - 0.055 : 12.92 * x)).toString(16).padStart(2, '0'); }).join('');
});
export type GroutQuery = { text?: string; maker?: string; make?: GroutMake; /** Id of one line. */ line?: string; /** Only lines whose maker allows this joint, in mm. */ joint?: number };
const lineOf = (p: Product) => flat(`${p.maker} ${p.name} ${groutMake(p)} ${p.kind === 'epoxy-grout' ? 'epoxy' : ''}`);
/** A word of a line may be begun only (“flex”), but “sand” is a color and not “Sanded”. */
const inLine = (line: string, w: string): boolean => line.includes(w === 'sand' ? ' sand ' : ` ${w}`);
/** Whether words for a grout say a color, and not only its kind, its maker or a tone: "epoxy" and "warm" leave the color to the tile. */
export const saysColor = (c: Catalog, text: string): boolean => { const lines = c.products.filter(isGroutLine).map(lineOf); return wordsOf(text).some(w => !TONE.has(w) && !lines.some(l => inLine(l, w))); };
/** Those of these grouts nearest to one color, the nearest first. */
const nearestTo = (hex: string, from: Grout[], within: number): Grout[] => { const all = from.map(x => ({ x, off: colorGap(hex, x.i.color) })), least = Math.min(...all.map(r => r.off)); return all.filter(r => r.off < least + within).sort((a, b) => a.off - b.off).map(r => r.x); };
/** Every color that fits, once for each line, whatever packs it comes in. Words that name a look ("warm", "dark gray") go by the name and by the color itself. A color that no grout has is answered
 *  with those nearest to it, which say so. */
export function findGrouts(c: Catalog, q: GroutQuery): Grout[] {
  // A color as a number, the way a design program gives it: the real grouts nearest to it, whatever they are called.
  const hex = /#[0-9a-f]{6}\b/i.exec(q.text ?? '')?.[0]; if (hex) { const rest = findGrouts(c, { ...q, text: q.text!.replace(hex, ' ') }).filter(x => !/translucent/i.test(x.i.name)); return nearestTo(hex, rest, 1.5).map(x => ({ ...x, near: hex })); }
  const words = wordsOf(q.text), some = c.products.filter(p => isGroutLine(p) && (!q.line || p.id === q.line) && (!q.maker || p.maker === q.maker) && (!q.make || groutMake(p) === q.make) && (q.joint === undefined || takesJoint(p, q.joint)));
  // Warm or cool alone is a feeling: a soft, light gray or beige, and not every brown and orange that leans that way.
  const mild = words.some(w => w === 'warm' || w === 'cool') && !words.some(w => LOOKS[w] && !TONE.has(w)), light = words.some(w => w === 'light' || w === 'medium' || w === 'dark');
  const all = (words: string[]) => some.flatMap(p => {
    const line = lineOf(p), seen = new Set<string>();
    return p.items.flatMap((i): Grout[] => {
      const { number, name } = said(i), key = i.name.split(', ')[0], own = `${flat(i.name)}${number} ${(i.sku ?? '').toLowerCase()} `;
      if (!i.color || seen.has(key)) return [];
      const x = look(i.color), named = name.split(' '), called = (w: string) => named.includes(w) || !saysOther(named, w) && LOOKS[w](x);
      const fits = words.every(w => { const n = w.replace(/^#0*/, ''); return LOOKS[w] ? called(w) && !(mild && TONE.has(w) && (x.c > 16 || !light && x.l < 55)) : own.includes(` ${n}`) || inLine(line, w); });
      if (!fits) return [];
      seen.add(key); return [{ p, i: i as Grout['i'] }];
    });
  });
  const found = all(words); if (found.length) return found;
  // “Dusty pink”, “creamy soft white”: the color without the words that only soften it. “Dusty” alone would find a Dusty Grey.
  const colors = words.filter(w => LOOKS[w] && !TONE.has(w) || Object.hasOwn(MEANT, w)), plain = words.filter(w => !SOFT.has(w) || Object.hasOwn(MEANT, w) && colors.length === 1);
  if (colors.length && plain.length < words.length) return findGrouts(c, { ...q, text: plain.join(' ') });
  const asked = words.filter(w => Object.hasOwn(MEANT, w));
  // Two colors in one (“light blue gray”, “clay, red brown”), or a tone of one that no grout has: what they are together, mixed, and the real grouts nearest to that.
  const parts = words.filter(w => PLAINLY[w] || Object.hasOwn(MEANT, w)), tones: string[] = words.filter(w => w === 'light' || w === 'medium' || w === 'dark');
  if (!words.some(w => w === 'warm' || w === 'cool' || w === 'neutral') && (parts.length > 1 || !asked.length && parts.length && tones.length)) {
    const labs = parts.map(w => lab(PLAINLY[w] ?? MEANT[w])), mid = [0, 1, 2].map(k => labs.reduce((n, v) => n + v[k], 0) / labs.length), l = tones.includes('light') ? Math.max(mid[0], 76) : tones.includes('dark') ? Math.min(mid[0], 34) : mid[0];
    const near = all(words.filter(w => !parts.includes(w) && !TONE.has(w))).map(x => { const [p, a, b] = lab(x.i.color); return { x, off: Math.hypot(p - l, a - mid[1], b - mid[2]) }; }), low = Math.min(...near.map(r => r.off));
    if (near.length) return near.filter(r => r.off < low + 3).sort((a, b) => a.off - b.off).map(r => ({ ...r.x, near: words.filter(w => parts.includes(w) || tones.includes(w)).join(' ') }));
  }
  if (!asked.length) return found;
  const want = MEANT[asked[0]], rest = all(words.filter(w => !asked.includes(w))).map(x => ({ x, off: colorGap(want, x.i.color) })), least = Math.min(...rest.map(r => r.off));
  return rest.filter(r => r.off < least + 3).sort((a, b) => a.off - b.off).map(r => ({ ...r.x, near: asked[0] }));
}
/** Those that come nearest to what the words mean, where they name a color: a middle gray is neither greenish nor nearly white, whatever stands beside it. All of them for other words.
 *  The lightness meant by each word is our own. */
export function truest<T extends Grout>(text: string, from: T[]): T[] {
  const words = wordsOf(text), has = (w: string) => words.includes(w); if (!from.length) return from;
  // One other plain color, “cream” or “dark green”: a cream is no pinkish tan and a green no brown, though their makers' names or a wide border let them in. What was found as the nearest already is left as it is.
  const only = words.filter(w => PLAINLY[w]);
  if (only.length === 1 && !['white', 'gray', 'charcoal', 'black'].includes(only[0]) && !from[0].near) {
    const [l, a, b] = lab(PLAINLY[only[0]]), want = has('light') ? Math.max(l, 76) : has('dark') ? Math.min(l, 34) : l, off = (x: T) => { const [p, q, r] = lab(x.i.color); return Math.hypot((p - want) * 0.7, q - a, r - b); }, all = from.map(x => ({ x, off: off(x) })), least = Math.min(...all.map(r => r.off));
    return all.filter(r => r.off <= least + 7).sort((p, q) => p.off - q.off).map(r => r.x);
  }
  if (!['white', 'gray', 'charcoal', 'black'].some(has)) return from;
  const l0 = has('charcoal') ? has('light') ? 40 : has('dark') ? 27 : 32 : has('black') ? 18 : has('white') ? 95 : has('light') ? 79 : has('medium') ? 61 : has('dark') ? 42 : null, tinted = has('warm') || has('cool');
  const all = from.map(x => { const { l, c } = look(x.i.color); return { x, off: (l0 === null ? 0 : Math.abs(l - l0)) + (tinted ? Math.max(0, c - 8) : 1.5 * c) - (has('charcoal') && said(x.i).name.split(' ').includes('charcoal') ? 8 : 0) }; }), least = Math.min(...all.map(a => a.off));
  return all.filter(a => a.off <= least + 6).sort((a, b) => a.off - b.off).map(a => a.x);
}
/** Those of these colors that go with a tile by their tint, for when nobody named a color: as warm or cool as the tile, or a quiet gray. By the difference in lightness alone, orange would do beside white. */
export function tintedLike<T extends { color: string | null }>(tile: string, from: T[]): T[] {
  const [, a, b] = lab(tile), able = from.filter(x => x.color), off = (x: T) => { const [, p, q] = lab(x.color!); return Math.hypot(a - p, b - q); }, least = Math.min(...able.map(off)), near = able.filter(x => off(x) < Math.max(6, least + 2) || Math.hypot(...lab(x.color!).slice(1)) < 5);
  return near.length ? near : from;
}

/** Whether the customer of this job wants no gray: “please no gray”, “not too gray”, “hates grey”. */
export const refusesGray = (job: Pick<Job, 'wishes'>): boolean => /\b(?:no|not|without|never|don['’]t (?:like|want)|do not (?:like|want)|hates?|avoid)\s+(?:(?:too|very|any|much|more|so|a|the)\s+)*(?:[a-z]+\s+(?:or|and)\s+)?gr[ae]ys?\b/i.test([job.wishes?.words ?? '', ...job.wishes?.likes ?? []].join('. '));
/** A grout that is gray by its maker's name, or to the eye: hardly any color, and neither white nor black. */
export const isGray = (i: Item): boolean => { if (/gr[ae]y|charcoal|pewter|silver/i.test(i.name)) return true; if (!i.color) return false; const { l, c } = look(i.color); return l >= 28 && l < 86 && c < 6.5; };

/** The caulk or silicone the same maker sells in this color, by the name or number of the color; silicone before caulk where there are both, because it lasts in wet corners. Null when there is none. */
export function matchingSealants(c: Catalog, p: Product, i: Item): { p: Product; i: Item }[] {
  const { number, name } = said(i), kind = (x: Product) => Number(!/silicone|100%|latasil|mapesil/i.test(`${x.name} ${x.about}`));
  return c.products.filter(x => x.kind === 'sealant' && x.maker === p.maker).flatMap(x => { const at = x.items.find(y => said(y).name === name && name) ?? x.items.find(y => number !== '' && said(y).number === number); return at ? [{ p: x, i: at }] : []; }).sort((a, b) => kind(a.p) - kind(b.p));
}

/** Changes the sealant beside grout that was changed, so that corners and movement joints keep the color of the joints: on the surfaces of these layers, where a real
 *  sealant or a stand-in is drawn already. Leaves the job alone when the maker of the grout has none in that color. */
export function sealantToMatch(job: Job, c: Catalog, layers: string[]): { job: Job; sealant: Material | null } {
  const on = job.layers.filter((l): l is FieldLayer => layers.includes(l.id) && l.type === 'field'), grout = job.materials.find(m => m.id === on[0]?.grout), none = { job, sealant: null };
  const p = grout?.product ? c.products.find(p => p.id === grout.product) : undefined, i = p?.items.find(i => i.sku ? i.sku === grout!.sku : asMaterial(c, p, i, 'x').name === grout!.name);
  const best = p && i ? matchingSealants(c, p, i)[0] : undefined, places = new Set(on.map(l => l.surface));
  if (!best || !job.surfaces.some(s => places.has(s.id) && (s.edges.some(e => e.sealant) || s.movementJoints.some(j => j.sealant)))) return none;
  const used = useProduct(job, c, best.p, best.i), next = { ...used.job, surfaces: used.job.surfaces.map(s => !places.has(s.id) ? s : { ...s, edges: s.edges.map(e => e.sealant ? { ...e, sealant: used.id } : e), movementJoints: s.movementJoints.map(j => j.sealant ? { ...j, sealant: used.id } : j) }) };
  return JSON.stringify(next.surfaces) === JSON.stringify(job.surfaces) ? none : { job: next, sealant: next.materials.find(m => m.id === used.id)! };
}

/** Sealant that does not go with the grout beside it, for these layers: a corner that stands out as a line of its own. Empty where all is near. How far is too far is our own. */
export function sealantsOff(job: Job, layers: string[]): string[] {
  // Where a wall meets the floor, the corner has the sealant of the one or the other: near to any grout of the job is near enough.
  const out = new Map<string, string>(), all = job.layers.flatMap(l => l.type === 'field' ? job.materials.filter(m => m.id === l.grout) : []);
  for (const l of job.layers) if (l.type === 'field' && layers.includes(l.id)) {
    const grout = job.materials.find(m => m.id === l.grout), s = job.surfaces.find(s => s.id === l.surface); if (!grout || !s) continue;
    for (const id of new Set([...s.edges.map(e => e.sealant), ...s.movementJoints.map(j => j.sealant)])) {
      const m = id ? job.materials.find(m => m.id === id) : undefined;
      if (m?.product && !/clear|translucent/i.test(m.name) && all.every(g => colorGap(m.color, g.color) > 18)) out.set(`${m.id}/${grout.id}`, `The sealant in corners, ${m.maker} ${m.name}, is clearly ${lab(m.color)[0] < lab(grout.color)[0] - 8 ? 'darker than' : lab(m.color)[0] > lab(grout.color)[0] + 8 ? 'lighter than' : 'another color than'} the grout ${grout.name}, and will show as a line. Look for a nearer one with find_products (kind sealant) and give it with set_behind_and_edges, or take a grout whose maker sells a sealant of the same name.`);
    }
  }
  return [...out.values()];
}

/** Said when the grouts of one job come from more than two makers: each has to be ordered, mixed and cured its own way. Empty otherwise. */
export function manyGrouts(job: Job): string {
  const used = [...new Set(job.layers.flatMap(l => l.type === 'field' || l.type === 'border' ? [l.grout] : []))].flatMap(id => job.materials.filter(m => m.id === id && m.product)), makers = [...new Set(used.map(m => m.maker))];
  return makers.length < 3 ? '' : `The job now has ${used.length} grouts from ${makers.length} makers (${used.map(m => `${m.maker} ${m.name}`).join('; ')}). Each is mixed and cures in its own way; “line” takes a color from one that is used already.`;
}

/** The line of grout to take a color from when nobody names one: that of the grout in use, then a maker the job has products of already, then the line that has most colors in one place. */
export function groutLineFor(job: Job, c: Catalog, joint: number, now?: string): Product | undefined {
  const all = c.products.filter(isGroutLine), some = all.filter(p => takesJoint(p, joint));
  return all.find(p => p.id === now) ?? some.find(p => job.materials.some(m => m.product && m.maker === p.maker && m.type !== 'tile')) ?? some.find(p => p.id === 'custom-prism') ?? some[0];
}
