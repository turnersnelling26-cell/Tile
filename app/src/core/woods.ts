// The woods that cabinets, shelves and the like are drawn in. A thing keeps only a color; what is wood is told by its name or, for cabinets, by a color that only wood has.
import type { Thing } from './job.ts';

/** How the wood is drawn: `lines` from 0 (nearly even) to 1 (bold), `flame` from 0 (straight, as rift-sawn) to 1 (tall arches, as plain-sawn), `pores` from 0 (closed) to 1 (open, as oak). By eye. */
export type Wood = { color: string; lines: number; flame: number; pores: number };
/** The longer names first: “white oak” is no “oak”. Colors are of clear-finished wood, by eye. */
const WOODS: [RegExp, Wood][] = [
  [/white ?oak|rift[- ]?(sawn|cut)? ?oak|bleached oak/, { color: '#c9b08b', lines: 0.45, flame: 0.35, pores: 0.8 }], [/(smoked|fumed|dark) oak/, { color: '#6a4f39', lines: 0.55, flame: 0.4, pores: 0.8 }],
  [/oak/, { color: '#b98f60', lines: 0.6, flame: 0.7, pores: 1 }], [/walnut/, { color: '#6b4e3b', lines: 0.65, flame: 0.75, pores: 0.45 }], [/ash/, { color: '#d3bb95', lines: 0.6, flame: 0.8, pores: 0.7 }],
  [/maple|birch|beech/, { color: '#d6b98f', lines: 0.2, flame: 0.5, pores: 0.1 }], [/cherry/, { color: '#985c3c', lines: 0.35, flame: 0.6, pores: 0.15 }], [/teak|iroko/, { color: '#a2713f', lines: 0.55, flame: 0.5, pores: 0.5 }],
  [/hickory|pecan/, { color: '#b58a5c', lines: 0.8, flame: 0.7, pores: 0.7 }], [/mahogany|sapele/, { color: '#7a4129', lines: 0.35, flame: 0.3, pores: 0.5 }], [/pine|cedar|fir|cypress/, { color: '#c99a63', lines: 0.7, flame: 0.8, pores: 0 }],
  [/wood(en)?|timber/, { color: '#a37d58', lines: 0.5, flame: 0.6, pores: 0.5 }],
];
const find = (words: string): Wood | null => /\b(paint(ed)?|lacquer(ed)?|enamel(led|ed)?)\b/i.test(words) ? null : WOODS.find(([r]) => new RegExp(`\\b(${r.source})\\b`, 'i').test(words))?.[1] ?? null;
/** The color of a wood called by its name alone, such as “white oak” or “natural oak”; null for any other word. */
export const woodColor = (words: string): string | null => /^[a-z][a-z -]{2,30}$/i.test(words.trim()) ? find(words)?.color ?? null : null;

/** Lightness 0 to 1, how much color there is, and which one in degrees (OKLCh). */
function shade(hex: string): [light: number, strong: number, hue: number] {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0815 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  const x = 1.978 * l - 2.4286 * m + 0.4506 * s, y = 0.0259 * l + 0.7828 * m - 0.8087 * s;
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, Math.hypot(x, y), (Math.atan2(y, x) * 180 / Math.PI + 360) % 360];
}
/** Browns and tans that paint is hardly ever mixed to: neither cream and greige, nor mustard and terracotta. */
const isBrown = (hex: string): boolean => { const [l, c, h] = shade(hex); return l > 0.2 && l < 0.87 && h > (l > 0.55 ? 55 : 40) && h < 88 && c > 0.045 * Math.min(1, l / 0.5) && c < 0.115; };
/** Whether a wood could have that color, stained or washed gray: not blue, green or red. */
const could = (hex: string): boolean => { const [, c, h] = shade(hex); return c < 0.03 || h > 35 && h < 100 && c < 0.14; };

const CABINETS = new Set<Thing['kind']>(['wall-cabinets', 'base-cabinets', 'vanity']), BY_NAME = new Set<Thing['kind']>(['box', 'hood', 'door']);
/** Always drawn as wood, whatever its color. */
const ALWAYS = new Set<Thing['kind']>(['mantel', 'bench', 'bar-stool', 'patio-table', 'mud-bench']);
/** Colors a cabinet has when nobody chose one: its name then says which. */
const UNCHOSEN = new Set(['#e8e6e0', '#a37d58', '#c9c5bc', '#b9bcbe', '#f2f0ea', '#6f4c31']);
/** The wood a thing is made of, in the color it is drawn in; null for paint and everything else. */
export function woodOf({ kind, name, color }: Pick<Thing, 'kind' | 'name' | 'color'>): Wood | null {
  const cabinet = CABINETS.has(kind), always = ALWAYS.has(kind); if (!cabinet && !always && !BY_NAME.has(kind)) return null;
  const said = find(name); if (said && UNCHOSEN.has(color)) return said;
  if (said && could(color)) return { ...said, color };
  if (!always && !(cabinet && isBrown(color) && !/\bpaint(ed)?\b/i.test(name))) return null;
  // The named wood nearest in color lends its grain.
  const [l, c] = shade(color), near = WOODS.slice(0, 5).map(([, w]) => { const [m, d] = shade(w.color); return { w, off: Math.hypot(l - m, 2 * (c - d)) }; }).reduce((a, b) => b.off < a.off ? b : a).w;
  return { ...near, color };
}
