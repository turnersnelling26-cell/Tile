// One line of a maker's list as a row, and many rows as catalog products: what the readers of Happy Floors and Emser share. Rows with the same series, finish, look and shape are one product with an item for each color and size.
import type { CatalogFile, Item, Product, Source } from '../../src/core/catalog.ts';

export type Answers = Pick<Product, 'wet' | 'floors' | 'exterior'> & { showerFloor?: 'yes' | 'no' };
export type Row = {
  series: string; kind: 'tile' | 'mosaic' | 'tile-trim'; body: Product['body']; /** Finish in the maker's word, and how it is drawn. */ finish: string; face: Product['face'];
  /** Look and shape in words the app knows ("wood look", "hexagon mosaic"). */ look: string; what: string; shape: Product['shape']; /** Sentences of our own that go with the look. */ about: string;
  sku: string | null; seen: string; color: string; size: Item['size']; label: string; thickness: string | null; pack: Item['pack'];
  /** What the maker answers for this item; null where its line says nothing. */ rated: Answers | null; dcof: number | null; facts: [string, string][]; source: string; /** The line, word for word. */ says: string;
};
export const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const MADE: Record<Product['body'], string> = { '': 'Tile', porcelain: 'Porcelain', ceramic: 'Ceramic', stone: 'Natural stone', glass: 'Glass', cement: 'Cement', metal: 'Metal' };

/** Facts that hold for all rows once, others with the items they are for. More than four different answers say nothing at a glance and stay with the maker. */
function told(rows: Row[]): Product['facts'] {
  const out: Product['facts'] = [];
  for (const l of new Set(rows.flatMap(r => r.facts.map(([l]) => l)))) {
    const by = [...Map.groupBy(rows, r => r.facts.find(([x]) => x === l)?.[1] ?? '')].filter(([v]) => v); if (l === 'Main color' && by.length > 1) { out.push({ label: l, value: by.map(([v, some]) => `${[...new Set(some.map(r => r.color))].join(', ')}: ${v}`).join('; ') }); continue; } if (by.length > 4) continue;
    const all = by.length === 1 && by[0][1].length === rows.length, names = (some: Row[], get: (r: Row) => string) => [...new Set(some.map(get))].filter(Boolean);
    // Sizes tell the answers apart, or else colors.
    const get = [(r: Row) => r.label, (r: Row) => r.color].find(get => by.every(([, some], i) => by.every(([, other], j) => i === j || !names(some, get).some(n => names(other, get).includes(n)))));
    if (all || by.length === 1 && l !== 'Sheet') out.push({ label: l, value: by[0][0] }); else if (get && by.every(([, some]) => names(some, get).length && names(some, get).length <= 6)) out.push({ label: l, value: by.map(([v, some]) => `${names(some, get).join(', ')}: ${v}`).join('; ') });
  }
  return out;
}
/** The answer all rows give that say anything; "unknown" where they differ or some say nothing. */
const agreed = (rows: Row[], k: 'wet' | 'floors' | 'exterior'): Product['wet'] => { const all = new Set(rows.map(r => r.rated?.[k] ?? 'unknown')); return all.size === 1 ? [...all][0] : 'unknown'; };

export function productsOf(maker: string, prefix: string, rows: Row[], sources: Source[], left: string[]): CatalogFile {
  const taken = new Map<string, Row>(), kept: Row[] = [];
  for (const r of rows) { const had = r.sku && taken.get(r.sku); if (had) { left.push(`${r.sku}: listed twice, as “${had.says}” and “${r.says}”`); continue; } if (r.sku) taken.set(r.sku, r); kept.push(r); }
  const products: Product[] = [], ids = new Set<string>(), nameOf = (r: Row) => r.kind === 'tile-trim' ? `${r.series}, trim` : [r.series, r.finish, r.look, r.what].filter(Boolean).join(', ');
  // What tells products of the same name apart is said in the name: the body, then what its maker allows.
  const uses = (r: Row) => r.rated ? r.rated.floors === 'yes' ? 'for floors' : r.rated.floors === 'no' ? 'for walls' : '' : '', outside = (r: Row) => r.rated?.exterior === 'yes' ? 'for outdoors' : '';
  for (const same of Map.groupBy(kept, nameOf).values()) {
    const trim = same[0].kind === 'tile-trim', bodies = trim ? 1 : new Set(same.map(r => r.body)).size, split = (r: Row) => trim ? '' : `${bodies > 1 ? r.body : ''}|${uses(r)}|${outside(r)}`, groups = [...Map.groupBy(same, split).values()];
    const differ = (get: (r: Row) => string) => groups.length > 1 && new Set(groups.map(g => get(g[0]))).size > 1;
    for (const list of groups) {
      const r = list[0], extra = trim ? [] : [bodies > 1 ? r.body : '', differ(uses) ? uses(r) : '', differ(outside) ? outside(r) : ''].filter(Boolean), name = [nameOf(r), ...extra].join(', '); let id = `${prefix}-${slug(name)}`; if (id.length > 80) id = `${id.slice(0, 72).replace(/-$/, '')}-${ids.size}`; if (ids.has(id)) throw new Error(`two products are called ${name}`); ids.add(id);
      const wet = trim ? 'unknown' : agreed(list, 'wet'), floors = trim ? 'unknown' : agreed(list, 'floors'), exterior = trim ? 'unknown' : agreed(list, 'exterior'), pan = new Set(list.map(x => x.rated?.showerFloor)), values = new Set(list.map(x => x.dcof)), dcof = !trim && values.size === 1 ? r.dcof : null, showerFloor = !trim && pan.size === 1 ? r.rated?.showerFloor : undefined;
      const facts = trim ? [] : told(list), items: Item[] = list.map(x => ({ sku: x.sku, seen: x.seen, name: [x.color, trim ? x.what : '', x.label, trim ? x.finish : ''].filter(Boolean).join(', '), color: null, size: x.size, thickness: x.thickness, pack: x.pack }));
      const made = r.kind === 'mosaic' ? `${MADE[r.body]} mosaic on sheets` : r.body === '' ? 'Tile' : `${MADE[r.body]} tile`, about = trim ? 'Bullnose and other edge pieces of this collection.' : [`${made}${floors === 'yes' ? ' for floors and walls' : floors === 'no' ? ' for walls' : ''}.`, r.about].filter(Boolean).join(' ');
      // One line of the list for each source, and one more for an answer that the first line does not hold.
      const proof: Product['proof'] = [...Map.groupBy(list, x => x.source).values()].map((some, n) => { const x = (dcof !== null ? some.find(y => y.sku && y.says.includes(String(dcof))) : undefined) ?? some.find(y => y.sku && y.pack.area && y.thickness) ?? some.find(y => y.sku) ?? some[0], has = (t: (y: Row) => unknown) => some.some(y => t(y)); return { source: x.source, page: '', says: x.says, for: [...has(y => y.sku) ? ['sku' as const] : [], ...has(y => y.size) ? ['size' as const] : [], ...has(y => y.thickness) ? ['thickness' as const] : [], ...has(y => y.pack.area || (y.pack.pieces ?? 1) > 1) ? ['pack' as const] : [], ...n ? [] : [...wet !== 'unknown' ? ['wet' as const] : [], ...floors !== 'unknown' ? ['floors' as const] : [], ...exterior !== 'unknown' ? ['exterior' as const] : [], ...dcof !== null ? ['dcof' as const] : [], ...facts.length || showerFloor ? ['facts' as const] : []]] }; });
      for (const x of proof) if (!x.for.length) x.for.push('facts');
      products.push({ id, maker, name, kind: r.kind, about, body: trim ? '' : r.body, shape: trim ? '' : r.shape, face: trim ? '' : r.face, wet, floors, exterior, dcof, joint: null, coverage: [], facts, goesWith: [], proof, items, ...showerFloor ? { showerFloor } : {} });
    }
  }
  const used = new Set(products.flatMap(p => p.proof.map(x => x.source)));
  return { kind: 'tile-catalog', sources: sources.filter(s => used.has(s.id)), products };
}
