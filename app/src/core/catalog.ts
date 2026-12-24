// The catalog of real products: what a maker calls it, its item number, sizes and limits, each with the page it was read on.
//
// It is data to choose from, not advice. A value nobody read is left out (null, "unknown"), and `faults` refuses a file that states an item number,
// coverage, limit or rating without saying where it was read. Lengths and areas are written the way the source prints them ("98 1/2 in", "2.5 m",
// "54 sqft"), so they can be compared with it; they are turned into millimetres here.
import { bool, FormatError, list, nullable, num, obj, oneOf, pair, str, triple, type Infer } from './schema.ts';
import { parseLength } from './units.ts';

export const KINDS = ['tile', 'mosaic', 'tile-trim', 'mortar', 'epoxy-mortar', 'grout', 'epoxy-grout', 'sealant', 'sealer', 'cleaner', 'primer', 'leveler',
  'waterproof-sheet', 'waterproof-liquid', 'uncoupling', 'board', 'band', 'corner', 'seal', 'tray', 'curb', 'drain', 'grate', 'niche', 'bench', 'kit', 'heat', 'heat-control',
  'edge-profile', 'transition-profile', 'movement-profile', 'cove-profile', 'stair-profile', 'profile-part', 'fastener', 'spacer', 'leveling', 'trowel', 'blade', 'bit', 'tool',
  'valve', 'valve-trim', 'shower-set', 'shower-head', 'shower-arm', 'hand-shower', 'hand-shower-part', 'tub-spout', 'shower-door', 'tub', 'toilet', 'basin', 'faucet', 'sink', 'kitchen-faucet', 'bath-accessory'] as const;
/** Plumbing fixtures, glass and fittings: what is seen when the tile is done, and the valve behind it. */
export const FIXTURES = KINDS.slice(KINDS.indexOf('valve')) as readonly Kind[];
export type Kind = typeof KINDS[number];
/** What a proof can stand for. */
const CLAIMS = ['sku', 'size', 'thickness', 'pack', 'coverage', 'joint', 'wet', 'floors', 'exterior', 'dcof', 'facts', 'goesWith', 'fit'] as const;

const slug = str(/^[a-z0-9][a-z0-9-]{0,79}$/), text = str(/\S/), answer = oneOf('yes', 'no', 'unknown');
const day = str(/^\d{4}-\d\d-\d\d$/);
/** A length or area as printed, checked by turning it into millimetres. */
const length = (v: unknown, path: string): string => { const s = text(v, path); lengthMm(s, path); return s; };
const areaText = (v: unknown, path: string): string => { const s = text(v, path); areaMm2(s, path); return s; };

const size = (v: unknown, path: string): [string, string | null] => { const [long, wide] = pair(nullable(length))(v, path); if (long === null) throw new FormatError(`${path}[0]: is missing`); return [long, wide]; };

const source = obj({
  id: slug, title: text, /** A page, or “file:” with the name of a list the user brought (brand.ts). */ url: str(/^(?:https:\/\/|file:)\S+$/), by: oneOf('maker', 'seller', 'own'),
  /** Date or edition printed on it; empty when it has none. */ dated: str(), /** The day it was read. */ read: day,
});
const proof = obj({
  source: slug, /** Page of a document; empty for a web page. */ page: str(),
  /** A short piece of what it says, word for word. */ says: text, for: list(oneOf(...CLAIMS), 1),
});
const pack = obj({
  kind: oneOf('box', 'sheet', 'bag', 'pail', 'tube', 'roll', 'piece'),
  /** Pieces in it; null where the source does not say. */ pieces: nullable(num(1, 1e6)), area: nullable(areaText), litres: nullable(num(0.001, 1e5)), kg: nullable(num(0.001, 1e5)),
});
const item = obj({
  /** Item number as the maker or seller prints it. Null when it was not found: never guessed. */ sku: nullable(text),
  /** The same, copied as it stands there. Where a list prints "A 45 + color*" with codes beside it, both parts. Empty without a sku. */ seen: str(),
  /** What sets it apart from the others of the product: finish, color or model. */ name: str(),
  /** A hex color close to the real one, for drawings and pictures. Null when it does not matter. Judged by eye or from its name, so never a claim. */ color: nullable(str(/^#[0-9a-f]{6}$/)),
  /** Length and width of one piece; null when it has none or it was not read. The width alone is null for a profile whose list gives none. */ size: nullable(size),
  /** Thickness, or for a profile the height that is chosen to match the tile. */ thickness: nullable(length),
  pack,
});
const product = obj({
  id: slug, maker: text, /** Product name, without the maker. */ name: text, kind: oneOf(...KINDS),
  /** What it is for, in one plain sentence of our own. */ about: text,
  /** Tile only. */ body: oneOf('', 'porcelain', 'ceramic', 'stone', 'glass', 'cement', 'metal'), shape: oneOf('', 'rectangle', 'hexagon', 'other'), face: oneOf('', 'gloss', 'satin', 'matte', 'textured'),
  wet: answer, floors: answer, exterior: answer, dcof: nullable(num(0, 2)),
  /** Narrowest and widest joint: of a grout or sealant what it may fill. */ joint: nullable(pair(length)),
  /** What one pack does, for each trowel, tile or thickness the source lists. Where it gives a range, `least` is the low end. */
  coverage: list(obj({ how: text, least: areaText, most: areaText })),
  /** Cure times, slope, load and the like: a label and the value as printed. */ facts: list(obj({ label: text, value: text })),
  /** Other products or kinds it needs or is made for. `must` when the maker requires it. */ goesWith: list(obj({ what: text, must: bool, why: str() })),
  proof: list(proof, 1), items: list(item, 1),
}, {
  /** Tile only: whether its maker lists it for shower floors. Good for floors and for wet walls is not the same. Left out when the source does not name them. */
  showerFloor: oneOf('yes', 'no'),
  /** Fixtures only: what the tile and the framing have to allow for. */
  fit: obj({
    /** Smallest and largest hole in the finished wall, counter or floor. */ hole: nullable(pair(length)),
    /** How wide the plate is that covers it (the narrower way). */ plate: nullable(length),
    /** How deep it is set, from the finished wall to where its sheet measures: least and most. A fact labelled "Depth is measured" says where that is. */ depth: nullable(pair(length)),
    /** Overall width, depth out from the wall, and height, for drawings. */ body: triple(nullable(length)),
    /** Glass doors: narrowest and widest finished opening. */ opening: nullable(pair(length)),
    /** Largest flow in gallons a minute. */ gpm: nullable(num(0.1, 100)),
    /** Faucets: how many holes the counter needs. */ holes: nullable(num(1, 5)),
  }),
  /** Fixtures only: ids of catalog products of which one has to be bought with it, such as the valve behind a trim. */ needs: list(slug, 1),
  /** A shower set: what is in the box. */ has: list(oneOf('valve-trim', 'shower-head', 'shower-arm', 'hand-shower', 'tub-spout'), 1),
});
const file = obj({ kind: oneOf('tile-catalog'), sources: list(source, 1), products: list(product, 1) });

export type CatalogFile = Infer<typeof file>;
export type Product = Infer<typeof product>;
export type Item = Product['items'][number];
export type Source = CatalogFile['sources'][number];

/** "98 1/2 in", "8' 2-1/2\"" or "2.5 m" in millimetres. */
export function lengthMm(s: string, path = 'length'): number {
  const m = /^\s*([\d.]+)\s*(m|cm|mil|ft)\s*$/i.exec(s);
  const mm = m ? +m[1] * ({ m: 1000, cm: 10, mil: 0.0254, ft: 304.8 } as Record<string, number>)[m[2].toLowerCase()] : /["'”’]|in\b|mm\b/.test(s) ? parseLength(s.replace(/(\d)-(\d+\/\d+)/g, '$1 $2'), 'in') : null;
  if (mm === null || !Number.isFinite(mm)) throw new FormatError(`${path}: “${s}” is not a length with its unit, like 98 1/2 in, 2.5 m or 10 mm`);
  return mm;
}
/** "54 sqft" or "5 m2" in mm². */
export function areaMm2(s: string, path = 'area'): number {
  const m = /^\s*([\d,.]+)\s*(sqft|m2)\s*$/.exec(s);
  if (!m || !Number.isFinite(+m[1].replaceAll(',', ''))) throw new FormatError(`${path}: “${s}” is not an area like 54 sqft or 5 m2`);
  return +m[1].replaceAll(',', '') * (m[2] === 'm2' ? 1e6 : 304.8 ** 2);
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
/** The parts of an item number, which have to stand in what was copied from the source. */
const parts = (sku: string) => sku.toLowerCase().split(/[^a-z0-9.]+/).filter(Boolean);

/** Reads one file of products. Throws when it is not in this form. */
export const readCatalog = (data: unknown): CatalogFile => file(data, '');

/** What a file states without showing where it was read, and other slips, in words. Empty when it can be used. */
export function faults(f: CatalogFile): string[] {
  const out: string[] = [], sources = new Set(f.sources.map(s => s.id)), ids = new Set<string>(), skus = new Map<string, string>();
  if (sources.size !== f.sources.length) out.push('two sources have the same id');
  for (const s of f.sources) if ((s.by === 'own') !== s.url.startsWith('file:')) out.push(`source ${s.id}: only a list the user brought is a file`);
  for (const p of f.products) {
    const say = (s: string) => out.push(`${p.id}: ${s}`), shown = new Set(p.proof.flatMap(x => x.for)), need = (c: typeof CLAIMS[number], states: boolean) => { if (states && !shown.has(c)) say(`states ${c} but no proof is for "${c}"`); };
    if (ids.has(p.id)) say('its id is used twice');
    ids.add(p.id);
    for (const x of p.proof) if (!sources.has(x.source)) say(`proof names the unknown source "${x.source}"`);
    need('sku', p.items.some(i => i.sku !== null)); need('size', p.items.some(i => i.size)); need('thickness', p.items.some(i => i.thickness));
    need('pack', p.items.some(i => i.pack.area !== null || i.pack.litres !== null || i.pack.kg !== null || (i.pack.pieces ?? 1) > 1));
    need('coverage', p.coverage.length > 0); need('joint', p.joint !== null); need('dcof', p.dcof !== null);
    for (const k of ['wet', 'floors', 'exterior'] as const) need(k, p[k] !== 'unknown');
    const f = p.fit; need('fit', !!f && (f.hole ?? f.plate ?? f.depth ?? f.opening ?? f.gpm ?? f.holes ?? null) !== null || !!f?.body.some(x => x !== null)); need('goesWith', !!p.needs);
    if (!FIXTURES.includes(p.kind) && (f || p.needs || p.has)) say('only a fixture has fit, needs or has');
    if (p.kind === 'shower-set' && !p.has) say('a shower set has to say what is in the box ("has")');
    for (const [k, r] of [['hole', f?.hole], ['depth', f?.depth], ['opening', f?.opening]] as const) if (r && lengthMm(r[0]) > lengthMm(r[1])) say(`its ${k} runs from large to small`);
    need('facts', p.facts.length > 0 || p.showerFloor !== undefined); need('goesWith', p.goesWith.some(g => g.must));
    // A quoted rating or limit has to hold its number.
    if (p.dcof !== null && !p.proof.some(x => x.for.includes('dcof') && x.says.replace(/(^|\D)\./g, '$10.').includes(String(p.dcof)))) say(`the proof for its DCOF does not say ${p.dcof}`);
    for (const c of p.coverage) if (areaMm2(c.least) > areaMm2(c.most)) say(`coverage "${c.how}" has least above most`);
    if (p.joint && lengthMm(p.joint[0]) > lengthMm(p.joint[1])) say('its joints run from wide to narrow');
    if (['tile', 'mosaic'].includes(p.kind) && (!p.body || !p.shape || !p.face)) say('a tile needs body, shape and face');
    for (const i of p.items) {
      if (i.size && i.size[1] === null && !/profile/.test(p.kind)) say(`item ${i.sku ?? i.name}: only a profile may leave its width out`);
      if (i.sku === null) { if (i.seen) say(`"${i.name}" has no sku, so "seen" has to be empty`); continue; }
      if (!i.seen) say(`item ${i.sku}: "seen" is empty, so nobody can tell where the number was read`);
      else { const at = plain(i.seen); if (!parts(i.sku).every(x => at.includes(plain(x)))) say(`item ${i.sku}: its number is not in what was copied, "${i.seen}"`); }
      const key = `${plain(p.maker)}/${plain(i.sku)}`, other = skus.get(key);
      if (other) say(`item ${i.sku} is also listed under ${other}`); else skus.set(key, p.id);
    }
  }
  return out;
}
