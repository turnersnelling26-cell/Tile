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
const outside = (m: Material): string => m.exterior === 'yes' ? 'Outdoors: yes' : m.exterior === 'no' ? 'NOT outdoors' : 'Outdoors: its maker does not say';
const thick = (m: Material): string => m.thickness ? `${formatLength(m.thickness, 'in')} thick` : 'thickness not stated';
/** Words that go last when some have to be left out: sizes, because a tile of another size is another tile, and then the name of a series. */
const weight = (c: Catalog, w: string): number => /\d/.test(w) ? 5 : c.products.some(p => (p.kind === 'tile' || p.kind === 'mosaic') && fold(p.name.split(',')[0]).startsWith(fold(w))) ? 3 : 1;
const plainWord = /^(a|an|and|or|the|with|for|in|of|tiles?|colou?rs?|tones?|series)$/;
type Asked = { suits?: ('wet' | 'floors' | 'exterior')[]; dcof?: number };
/** The id of a product stands for its name: its series in that shape, size and finish. */
export function tonesText(c: Catalog, words: string, maker?: string, asked: Asked = {}): string {
  const named = c.products.find(p => p.id === words.trim()), text = named?.name ?? asWritten(c, words), of = named?.maker ?? maker, all = setsOf(c, text, of, asked), only = [asked.suits?.length ? `suited to ${asked.suits.map(s => ({ wet: 'wet areas', floors: 'floors', exterior: 'outdoors' })[s]).join(' and ')} by its maker` : '', asked.dcof ? `with a DCOF of ${asked.dcof} or more` : ''].filter(Boolean).join(' and '), say = (sets: Tone[][]) => (only ? `Only tile ${only}.\n\n` : '') + told(sets);
  if (all.length) return say(all);
  // Not every word fits: as few as possible are left out, and which is said first.
  const each = [...new Set(text.toLowerCase().replace(/(\d)\s*["”]/g, '$1').replace(/(\d)\s*(?:x|×|by)\s*(?=\d)/g, '$1x').split(/[\s,;]+/).filter(w => w && !plainWord.test(w)))].slice(0, 7), cost = new Map(each.map(w => [w, weight(c, w)])), ways = Array.from({ length: Math.max(0, 2 ** each.length - 1) }, (_, i) => each.filter((_, k) => i >> k & 1)).sort((a, b) => a.reduce((n, w) => n + cost.get(w)!, 0) - b.reduce((n, w) => n + cost.get(w)!, 0));
  for (const out of ways) {
    if (each.length && !each.some(w => w.length > 2 && !out.includes(w))) continue; // “it” or “x” alone fits by chance and says nothing
    const sets = setsOf(c, each.filter(w => !out.includes(w)).join(' '), of, asked); if (!sets.length) continue; if (!out.length) return say(sets);
    const none = out.filter(w => !findProducts(c, { text: w, shelf: 'tile' }).length); return `NOT ALL WORDS FIT: ${out.map(w => `“${w}”`).join(' and ')} left out${none.length ? `; no tile in the catalog has ${none.map(w => `“${w}”`).join(' or ')} in it` : ', because no series of three or more colors in one size has all of them'}. For “${each.filter(w => !out.includes(w)).join(' ')}”:\n\n${say(sets)}`;
  }
  if (only && setsOf(c, text, of, {}).length) return `There are series that fit “${words}”, but none ${only}. What is not stated counts as no. Look at other series with find_products and the same “suits”.`;
  return `No series with three or more plain colors in one size fits “${words}”${only ? ` ${only}` : ''}. Say less, such as the name of the series and one size.`;
}
/** The soft trowel marks of tile that looks like concrete are no pattern: from across a room it is one color. Veins of marble, wood and travertine are. */
const quiet = (m: Material): boolean => !m.motif && m.marks === 'trowel' && m.veins.amount <= 40;
/** The series of three and more plain colors that these words find, the largest first. */
function setsOf(c: Catalog, text: string, maker: string | undefined, { suits, dcof }: Asked): Tone[][] {
  const found = findProducts(c, { text, maker, suits }).filter(f => (f.product.kind === 'tile' || f.product.kind === 'mosaic') && (!dcof || f.product.dcof !== null && f.product.dcof >= dcof - 1e-9)), sets: Tone[][] = [];
  for (const { product: p } of found.slice(0, 60)) for (const i of p.items) {
    if (!materialType(p, i)) continue; const m = asMaterial(c, p, i, `${p.id}/${i.sku ?? i.name}`); if (hasFace(m) && !quiet(m)) continue; // a pattern is no tone
    const own = sets.find(s => sameFace(s[0].m, m) && s[0].m.laidAs?.pattern === m.laidAs?.pattern), tone = { m, product: p.id, item: i.name }; if (own) own.push(tone); else sets.push([tone]);
  }
  return sets.filter(s => s.length > 2).sort((a, b) => b.length - a.length);
}
function told(fits: Tone[][]): string {
  return [...fits.slice(0, 4).map(all => {
    // The same color is often sold on two kinds of sheet: the product with most colors of the set stands for it.
    const many = (t: Tone) => all.filter(x => x.product === t.product).length, s = all.toSorted((a, b) => many(b) - many(a)).filter((t, i, list) => list.findIndex(x => x.m.color === t.m.color) === i);
    s.sort((a, b) => lab(a.m.color)[0] - lab(b.m.color)[0]); const [w, h] = s[0].m.size.map(v => Math.round(v / 25.4 * 100) / 100);
    // What most colors have is said once at the head; a color that differs says so itself.
    const most = (f: (m: Material) => string) => [...Map.groupBy(s, t => f(t.m))].sort((a, b) => b[1].length - a[1].length)[0][0], use = most(uses), deep = most(thick), open = most(outside), apart = (m: Material) => [outside(m) !== open && outside(m), uses(m) !== use && uses(m), thick(m) !== deep && thick(m)].filter(Boolean).join('; ');
    return [`${s[0].m.shape}, ${w} x ${h} in as measured${s[0].m.laidAs ? `, sheet laid as ${s[0].m.laidAs.pattern}` : ''}: ${s.length} colors, dark to light. For ${use}; ${deep}`, `  ${open}.`, ...s.map((t, k) => `  ${t.m.color} light ${Math.round(lab(t.m.color)[0])}  {"product": "${t.product}", "item": "${t.item}"}${apart(t.m) && ` (${apart(t.m)})`}${s[k + 1] && colorGap(t.m.color, s[k + 1].m.color) > WIDE ? '\n    -- wide step --' : ''}`)].join('\n');
  }), ...fits.length > 4 ? [`and ${fits.length - 4} more sizes or shapes: name the size.`] : [], 'For a fade take neighbors of one hue; colors of one lightness stand side by side here though their hues differ. Finish may differ between products.'].join('\n\n');
}
