// The colors of one series in an order that a composition can use: what lies together, from dark to light, with the steps that are too wide to fade over.
import { findProducts } from '../src/core/products.ts';
import { hasFace } from '../src/core/motifs.ts';
import { sameFace } from '../src/core/mix.ts';
import type { Material } from '../src/core/job.ts';
import { asMaterial, materialType, type Catalog } from '../src/core/products.ts';
import { formatLength } from '../src/core/units.ts';
import { colorGap, lab } from '../src/core/wear.ts';

/** A step this wide (CIE 1976) shows as an edge and not as a fade. Our own judgment. */
const WIDE = 26;
type Tone = { m: Material; product: string; item: string };

/** A word without what people leave out or type another way: hyphens, underscores, dots, accents, capitals. */
export const fold = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const written = new WeakMap<Catalog, Map<string, string>>();
/** Words of a search as the makers write them: “d-segni”, “dsegni” and “D’Segni” are all D_Segni, “hydroban” is HYDRO BAN. A word that finds something as it is stays, and so does one that nothing is like. */
export function asWritten(c: Catalog, words: string): string {
  let names = written.get(c);
  if (!names) { names = new Map(); for (const p of c.products) for (const text of [p.maker, p.name, ...p.items.map(i => i.name)]) { const all = text.replace(/[®™©,;()]/g, ' ').split(/\s+/).filter(Boolean); all.forEach((w, i) => { for (const as of [w, `${w} ${all[i + 1] ?? ''}`]) { const f = fold(as); if (f.length > 3 && !names!.has(f)) names!.set(f, as.trim()); } }); } written.set(c, names); }
  return words.split(/([\s,;]+)/).map(w => {
    if (fold(w).length < 4 || !/\p{L}/u.test(w) || findProducts(c, { text: w }).length) return w;
    const parts = w.normalize('NFD').replace(/\p{M}/gu, '').split(/[^A-Za-z0-9]+/).filter(Boolean); return names!.get(fold(w)) ?? (parts.length > 1 && !/\d/.test(w) /* an item number is one word */ ? parts.map(p => asWritten(c, p)).join(' ') : w);
  }).join('');
}

/** Where its maker allows a tile, short. Null is what nobody stated. */
const uses = (m: Material): string => {
  const wet = m.wetAreas === 'yes', say = [wet ? 'wet walls' : m.wetAreas === 'no' ? 'dry walls only' : 'walls (wet use not stated)', m.floors === 'yes' ? 'floors' : m.floors === 'no' ? 'NOT floors' : 'floors not stated', m.floors === 'no' ? null : wet && m.showerFloor === 'yes' ? 'shower floors' : m.showerFloor === 'no' || m.wetAreas === 'no' ? 'NOT shower floors' : m.floors === 'yes' ? 'shower floors not stated' : null];
  return say.filter(x => x).join(', ');
};
const thick = (m: Material): string => m.thickness ? `${formatLength(m.thickness, 'in')} thick` : 'thickness not stated';
export function tonesText(c: Catalog, words: string, maker?: string): string {
  // The id of a product stands for its name: its series in that shape, size and finish.
  const named = c.products.find(p => p.id === words.trim()), found = findProducts(c, { text: named?.name ?? asWritten(c, words), maker: named?.maker ?? maker }).filter(f => f.product.kind === 'tile' || f.product.kind === 'mosaic'), sets: Tone[][] = [];
  for (const { product: p } of found.slice(0, 60)) for (const i of p.items) {
    if (!materialType(p, i)) continue; const m = asMaterial(c, p, i, `${p.id}/${i.sku ?? i.name}`); if (hasFace(m)) continue; // a pattern is no tone
    const own = sets.find(s => sameFace(s[0].m, m) && s[0].m.laidAs?.pattern === m.laidAs?.pattern), tone = { m, product: p.id, item: i.name }; if (own) own.push(tone); else sets.push([tone]);
  }
  const fits = sets.filter(s => s.length > 2).sort((a, b) => b.length - a.length); if (!fits.length) return `No series with three or more plain colors in one size fits “${words}”. Say less, such as the name of the series and one size.`;
  return [...fits.slice(0, 4).map(all => {
    // The same color is often sold on two kinds of sheet: the product with most colors of the set stands for it.
    const many = (t: Tone) => all.filter(x => x.product === t.product).length, s = all.toSorted((a, b) => many(b) - many(a)).filter((t, i, list) => list.findIndex(x => x.m.color === t.m.color) === i);
    s.sort((a, b) => lab(a.m.color)[0] - lab(b.m.color)[0]); const [w, h] = s[0].m.size.map(v => Math.round(v / 25.4 * 100) / 100);
    // What most colors have is said once at the head; a color that differs says so itself.
    const most = (f: (m: Material) => string) => [...Map.groupBy(s, t => f(t.m))].sort((a, b) => b[1].length - a[1].length)[0][0], use = most(uses), deep = most(thick), apart = (m: Material) => [uses(m) !== use && uses(m), thick(m) !== deep && thick(m)].filter(Boolean).join('; ');
    return [`${s[0].m.shape}, ${w} x ${h} in as measured${s[0].m.laidAs ? `, sheet laid as ${s[0].m.laidAs.pattern}` : ''}: ${s.length} colors, dark to light. For ${use}; ${deep}`, ...s.map((t, k) => `  ${t.m.color} light ${Math.round(lab(t.m.color)[0])}  {"product": "${t.product}", "item": "${t.item}"}${apart(t.m) && ` (${apart(t.m)})`}${s[k + 1] && colorGap(t.m.color, s[k + 1].m.color) > WIDE ? '\n    -- wide step --' : ''}`)].join('\n');
  }), ...fits.length > 4 ? [`and ${fits.length - 4} more sizes or shapes: name the size.`] : [], 'For a fade take neighbors of one hue; colors of one lightness stand side by side here though their hues differ. Finish may differ between products.'].join('\n\n');
}
