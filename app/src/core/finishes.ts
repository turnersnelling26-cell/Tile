// What a finish is made of: how a face throws light back, for each kind of surface a tile maker names. The four words a job has always had (gloss, satin, matte, textured) stay
// as the short answer; a surface says more, such as whether a gloss is polished stone or glaze over a body. It is found from the maker's own words and never guessed: words the
// app does not know are listed, and the tile is then drawn by its short finish. For pictures only. Needs no browser and no 3D code.
import type { Product } from './catalog.ts';
import type { Material } from './job.ts';

export type Surface = NonNullable<Material['surface']>;
export type Build = {
  name: string; /** For a person choosing one. */ about: string;
  /** The short finish it goes with. */ finish: Material['finish'];
  /** Gloss at 60 degrees (gloss units, ASTM D523) it should come out at, and where that range is from. */ gloss: [number, number]; basis: string;
  /** How rough the face is, 0 a mirror and 1 chalk, and how much that changes across a face (share). */ rough: number; vary: number;
  /** A clear layer over the body, such as glaze: how rough it is. Null for none. */ coat: number | null;
  /** Reflects in its own color, like metal. */ metal: number;
  /** Relief it has even where none is entered (mm). */ relief: Material['relief'] | null;
  /** Fine texture: the slight waves of a fired glaze, or grit. */ micro: 'peel' | 'grit' | null;
  /** Darker toward the edges, where glaze gathers or glass is seen edge on: how much (share), and how wide (mm). */ rim: { dark: number; wide: number } | null;
};
const MARBLE = 'Trade figures for stone: polished marble 80 to 90, honed 20 to 40 (sr-manual.com, as quoted by a search on 2026-12-24)', PORCELAIN = 'A maker’s data sheet for polished tile asks for more than 90 (media.hornbach.cz, as.55610477, as quoted by a search on 2026-12-24)', OURS = 'Our own judgment by eye: no published figure found';
export const SURFACES: Record<Surface, Build> = {
  polished: { name: 'Polished', about: 'Ground flat to a mirror: polished porcelain and stone', finish: 'gloss', gloss: [80, 100], basis: `${PORCELAIN}. ${MARBLE}`, rough: 0.08, vary: 0.3, coat: null, metal: 0, relief: null, micro: null, rim: null },
  glazed: { name: 'Glossy glaze', about: 'A clear, slightly wavy glaze over the body: most wall tile', finish: 'gloss', gloss: [75, 100], basis: OURS, rough: 0.6, vary: 0.25, coat: 0.07, metal: 0, relief: null, micro: 'peel', rim: null },
  handmade: { name: 'Handmade glaze', about: 'Uneven face and edges, glaze darker where it gathers', finish: 'gloss', gloss: [60, 100], basis: OURS, rough: 0.6, vary: 0.4, coat: 0.13, metal: 0, relief: { height: 0.9, spacing: 55 }, micro: null, rim: { dark: 0.45, wide: 7 } },
  satin: { name: 'Satin', about: 'A soft sheen without a clear mirror image', finish: 'satin', gloss: [10, 35], basis: OURS, rough: 0.31, vary: 0.15, coat: null, metal: 0, relief: null, micro: null, rim: null },
  honed: { name: 'Honed', about: 'Ground smooth but not to a mirror, also “semi-polished”', finish: 'satin', gloss: [20, 40], basis: MARBLE, rough: 0.23, vary: 0.25, coat: null, metal: 0, relief: null, micro: null, rim: null },
  matte: { name: 'Matte', about: 'No shine to speak of', finish: 'matte', gloss: [0, 10], basis: OURS, rough: 0.68, vary: 0.12, coat: null, metal: 0, relief: null, micro: null, rim: null },
  structured: { name: 'Structured', about: 'A matte face with a relief you can feel', finish: 'textured', gloss: [0, 6], basis: OURS, rough: 0.78, vary: 0.2, coat: null, metal: 0, relief: { height: 1.5, spacing: 11 }, micro: null, rim: null },
  grip: { name: 'Grip', about: 'Fine hard grains in the face, for wet floors and outdoors', finish: 'textured', gloss: [0, 6], basis: OURS, rough: 0.75, vary: 0.2, coat: null, metal: 0, relief: null, micro: 'grit', rim: null },
  metallic: { name: 'Metallic', about: 'Metal, or a glaze that shines like it', finish: 'satin', gloss: [10, 800], basis: OURS, rough: 0.33, vary: 0.35, coat: null, metal: 0.9, relief: null, micro: null, rim: null },
  glass: { name: 'Glass', about: 'Clear glass over a colored back: you see into it', finish: 'gloss', gloss: [80, 100], basis: OURS, rough: 0.5, vary: 0.05, coat: 0.05, metal: 0, relief: null, micro: null, rim: { dark: 0.35, wide: 3 } },
  natural: { name: 'Natural stone face', about: 'Split, tumbled or sawn stone, not smoothed', finish: 'textured', gloss: [0, 6], basis: OURS, rough: 0.82, vary: 0.25, coat: null, metal: 0, relief: { height: 3, spacing: 45 }, micro: null, rim: null },
};
export const SURFACE_IDS = Object.keys(SURFACES) as [Surface, ...Surface[]];

/** The surface of a material: the one it has, or else the usual one for its short finish and what it is made of. */
export function surfaceOf(m: Pick<Material, 'finish' | 'type' | 'surface'>): Surface {
  if (m.surface) return m.surface;
  const stone = m.type === 'stone', glass = m.type === 'glass';
  return m.finish === 'gloss' ? stone ? 'polished' : glass ? 'glass' : 'glazed' : m.finish === 'satin' ? stone ? 'honed' : 'satin' : m.finish === 'matte' ? 'matte' : stone ? 'natural' : 'structured';
}

/** The words of makers, and what each is. The first that fits counts, so "satin polished" and "unpolished" come before "polished". */
const WORDS: [RegExp, Surface | ((body: Product['body'], text: string) => Surface)][] = [
  [/\babrasive\b|\bgrip\b|\banti-?slip\b|\bslip[- ]resistant\b/, 'grip'], [/\bcleft\b|\bsplit[- ]?face\b|\btumbled\b|\bflamed\b|\bbush[- ]?hammered\b|\bsaw[- ]cut\b/, 'natural'], [/\bmetallic\b|\bmirror(?:ed)?\b/, 'metallic'],
  [/\b(?:satin|light|semi|soft)[- ]polished\b|\blappato\b|\bhoned\b/, 'honed'], [/\bunpolished\b|\bunglazed\b|\bmatte?\b/, 'matte'],
  [/\bundulated\b|\bhand-?(?:crafted|made)\b|\bzellige\b/, 'handmade'], [/\btextured\b|\bstructured\b/, 'structured'],
  // Polishing is grinding: it is done to stone and porcelain. "Polished" ceramic wall tile is glossy glaze, and glass is glass.
  [/\bpolished\b/, b => b === 'glass' ? 'glass' : b === 'ceramic' ? 'glazed' : 'polished'], [/\bsemi-?gloss\b|\bhigh[- ]gloss\b|\bglossy?\b/, b => b === 'glass' ? 'glass' : b === 'stone' ? 'polished' : 'glazed'], [/\bsatin\b|\beggshell\b|\bsilk\b/, 'satin'],
];
/** Words in the place of a finish that say none: a mix of several, or how the tile is laid out. */
const UNCLEAR = /\bmix(?:ed)?\b/;
/** Reads the finish out of a product's name. `words` are the maker's own; `surface` is null when they say none that is known, and `unread` then holds what stood there. */
export function finishSaid(p: Pick<Product, 'name' | 'body'>): { surface: Surface | null; words: string; unread: string } {
  const parts = p.name.toLowerCase().split(', '), text = parts.length > 1 ? parts.slice(1).join(', ') : parts[0];
  for (const [r, s] of WORDS) { const hit = r.exec(text); if (hit) return { surface: typeof s === 'function' ? s(p.body, text) : s, words: hit[0], unread: '' }; }
  if (p.body === 'glass' && /\bglass\b/.test(p.name.toLowerCase()) && !UNCLEAR.test(text)) return { surface: 'glass', words: 'glass', unread: '' };
  if (p.body === 'metal') return { surface: 'metallic', words: 'metal', unread: '' };
  const odd = UNCLEAR.exec(text); return { surface: null, words: '', unread: odd ? parts.length > 1 ? parts[1] : odd[0] : '' };
}
/** Tile whose finish is said in words the app does not know, with those words: to be read by a person, not guessed. */
export const unreadFinishes = (c: { products: Product[] }): { product: Product; words: string }[] => c.products.filter(p => p.kind === 'tile' || p.kind === 'mosaic').flatMap(product => { const { unread: words } = finishSaid(product); return words ? [{ product, words }] : []; });

/** How the sides of a tile are made, by the maker's word. Ground to size after firing, they are sharp; as pressed, they are rounded and vary. */
export const EDGES = { rectified: { name: 'Rectified: ground to size, sharp', ease: 0.35 }, pressed: { name: 'Pressed: slightly rounded', ease: 1.15 } } as const;
export const edgeSaid = (p: Pick<Product, 'facts'>): keyof typeof EDGES | null => { const v = p.facts.find(f => f.label === 'Edge')?.value.toLowerCase(); return !v ? null : v === 'rectified' ? 'rectified' : v === 'non rectified' || v === 'lugged' ? 'pressed' : null; };
/** How far the front edges are rounded when drawn (mm). */
export const easeOf = (m: Pick<Material, 'finish' | 'type' | 'surface' | 'edge'>): number => surfaceOf(m) === 'handmade' ? 1.6 : m.edge ? EDGES[m.edge].ease : 0.8;

/** Sanded grout has grains that show. Its name says which it is; where it does not, the trade's usual change-over at 1/8 in decides, by the joint. */
export const isSanded = (m: Pick<Material, 'name' | 'type'>, joint: number): boolean => m.type !== 'sealant' && !/\b(?:un|non-?)sanded\b/i.test(m.name) && (/\bsanded\b/i.test(m.name) || joint > 3.175 - 0.01);

/** What a gloss meter at 60 degrees would read on a face this rough (GGX, as both our renderers draw it): the light that falls in its window (4.4 by 11.7 degrees, ASTM D523)
 *  as a share of what polished black glass of index 1.567 sends there, times 100. Leaves out the light a pale body scatters, a few units at most. */
export function glossUnits(rough: number, index = 1.5, metal = 0): number {
  const a2 = Math.max(1e-6, rough ** 4), rad = Math.PI / 180, si = Math.sin(60 * rad), ci = 0.5, n = 160, wide = 11.7 * rad, high = 4.4 * rad;
  const schlick = (c: number, f0: number) => f0 + (1 - f0) * (1 - c) ** 5, exact = (c: number, k: number) => { const t = Math.sqrt(1 - (1 - c * c) / k / k); return (((c - k * t) / (c + k * t)) ** 2 + ((t - k * c) / (t + k * c)) ** 2) / 2; };
  let sum = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const t = 60 * rad + ((i + 0.5) / n - 0.5) * high, p = ((j + 0.5) / n - 0.5) * wide, o = [Math.sin(t) * Math.cos(p), Math.cos(t) * Math.cos(p), Math.sin(p)], h = [o[0] - si, o[1] + ci, o[2]], l = Math.hypot(...h), nh = h[1] / l, vh = (-si * h[0] + ci * h[1]) / l;
    const d = a2 / (Math.PI * (nh * nh * (a2 - 1) + 1) ** 2), g1 = (c: number) => 2 * c / (c + Math.sqrt(a2 + (1 - a2) * c * c)), f = metal ? schlick(vh, metal) : exact(vh, index);
    sum += d * g1(ci) * g1(o[1]) * f / (4 * ci * o[1]) * o[1] * Math.cos(p) * high * wide / n / n;
  }
  return 100 * sum / exact(0.5, 1.567);
}
