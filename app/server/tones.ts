// The colors of one series in an order that a composition can use: what lies together, from dark to light, with the steps that are too wide to fade over.
import { findProducts } from '../src/core/products.ts';
import { hasFace } from '../src/core/motifs.ts';
import { sameFace } from '../src/core/mix.ts';
import type { Material } from '../src/core/job.ts';
import { asMaterial, materialType, type Catalog } from '../src/core/products.ts';
import { colorGap, lab } from '../src/core/wear.ts';

/** A step this wide (CIE 1976) shows as an edge and not as a fade. Our own judgment. */
const WIDE = 26;
type Tone = { m: Material; product: string; item: string };

export function tonesText(c: Catalog, words: string, maker?: string): string {
  const found = findProducts(c, { text: words, maker }).filter(f => f.product.kind === 'tile' || f.product.kind === 'mosaic'), sets: Tone[][] = [];
  for (const { product: p } of found.slice(0, 60)) for (const i of p.items) {
    if (!materialType(p, i)) continue; const m = asMaterial(c, p, i, `${p.id}/${i.sku ?? i.name}`); if (hasFace(m)) continue; // a pattern is no tone
    const own = sets.find(s => sameFace(s[0].m, m) && s[0].m.laidAs?.pattern === m.laidAs?.pattern), tone = { m, product: p.id, item: i.name }; if (own) own.push(tone); else sets.push([tone]);
  }
  const fits = sets.filter(s => s.length > 2).sort((a, b) => b.length - a.length); if (!fits.length) return `No series with three or more plain colors in one size fits “${words}”. Say less, such as the name of the series and one size.`;
  return [...fits.slice(0, 4).map(all => {
    // The same color is often sold on two kinds of sheet: the product with most colors of the set stands for it.
    const many = (t: Tone) => all.filter(x => x.product === t.product).length, s = all.toSorted((a, b) => many(b) - many(a)).filter((t, i, list) => list.findIndex(x => x.m.color === t.m.color) === i);
    s.sort((a, b) => lab(a.m.color)[0] - lab(b.m.color)[0]); const [w, h] = s[0].m.size.map(v => Math.round(v / 25.4 * 100) / 100);
    return [`${s[0].m.shape}, ${w} x ${h} in as measured${s[0].m.laidAs ? `, sheet laid as ${s[0].m.laidAs.pattern}` : ''}: ${s.length} colors, dark to light`, ...s.map((t, k) => `  ${t.m.color} light ${Math.round(lab(t.m.color)[0])}  {"product": "${t.product}", "item": "${t.item}"}${s[k + 1] && colorGap(t.m.color, s[k + 1].m.color) > WIDE ? '\n    -- wide step --' : ''}`)].join('\n');
  }), ...fits.length > 4 ? [`and ${fits.length - 4} more sizes or shapes: name the size.`] : [], 'For a fade take neighbors of one hue; colors of one lightness stand side by side here though their hues differ. Finish may differ between products.'].join('\n\n');
}
