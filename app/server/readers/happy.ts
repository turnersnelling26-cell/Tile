// Turns the product pages of happy-floors.com into catalog products: no LLM, no prices, nothing guessed. tools/read-happy.ts reads the pages; its facts are kept in known/happy.json, and the same facts always give the same file.
//
// Each page is a collection with one line for each number: "White / 4x12 Touch / Glossy". Sizes are the names the trade uses (a "12x24" measures a little less). The number of pieces in a box stands only in its brochures and is left open.
import type { CatalogFile, Product, Source } from '../../src/core/catalog.ts';
import { productsOf, slug, type Row } from './rows.ts';

export type HappyPage = { url: string; title: string; /** "PORCELAIN", as its head says. */ made: string; /** The lines under "Other Details". */ details: Record<string, string>; /** "2x2 Mosaic (12x12 Sheet)". */ sheets: string[]; /** Where a line has no finish, what stands there instead. */ third: string; variants: { sku: string; color: string; size: string; finish: string; picture: string }[] };
export type HappyFacts = { read: string; pages: HappyPage[] };

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>' };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITIES[e] ?? all);
const DETAILS = ['Thickness', 'Finish', 'Color Tones', 'Shade Range', 'Application', 'Material', 'Surface Type', 'Status', 'COF', 'PEI Rating', 'PEI', 'Sq Ft Per Carton'];
/** The facts of one page, from its text and from the list of its lines that the shop keeps beside it. */
export function happyFacts(url: string, html: string, list: string): HappyPage {
  const text = decode(html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '\n')).split('\n').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean), at = text.indexOf('Other Details :'), end = text.indexOf('See in my room', at), below = text.slice(at, end < 0 ? at + 200 : end), details: HappyPage['details'] = {};
  if (at >= 0) for (const d of DETAILS) { const i = below.indexOf(`${d}:`), v = below[i + 1]; if (i >= 0 && v && !v.endsWith(':')) details[d] = v; }
  const p = JSON.parse(list) as { title: string; options: { name: string }[]; variants: { sku: string | null; option1: string; option2: string | null; option3: string | null; featured_image?: { src?: string } | null }[] }, price = text.indexOf('Regular price');
  return { url, title: p.title.replace(/ Tile$/, ''), made: price > 0 ? text[price - 1] : '', details, sheets: [...new Set(below.filter(s => /\([\d .\/]+x[\d .\/]+ Sheet\)/i.test(s)))], third: p.options[2]?.name ?? '',
    variants: p.variants.map(v => ({ sku: v.sku ?? '', color: v.option1, size: v.option2 ?? '', finish: v.option3 ?? '', picture: v.featured_image?.src?.replace(/^\/\//, 'https://').split('?')[0] ?? '' })) };
}

/** Finish in the maker's word, and how the app shows it. "Natural" porcelain is as it comes from the kiln: matte. "Brillo" is Spanish for gloss. */
const FINISH: Record<string, [string, Product['face']]> = {
  Natural: ['natural matte', 'matte'], Matte: ['matte', 'matte'], Polished: ['polished', 'gloss'], Glossy: ['glossy', 'gloss'], Brillo: ['glossy', 'gloss'], 'Semi-Polished': ['semi-polished', 'satin'], Satin: ['satin', 'satin'], Honed: ['honed', 'satin'], 'Grip/Sanded': ['grip, sanded', 'textured'],
  Anticato: ['anticato, textured', 'textured'], Iridescent: ['iridescent', 'gloss'], Artech: ['Artech', 'matte'], 'Premium Polished': ['premium polished', 'gloss'], Mixed: ['mixed finishes', 'satin'],
};
/** What a collection's own text says it looks like (read 2026-12-28); one that names no material is left out. */
const LOOKS: [RegExp, string][] = [
  [/^(?:acorn|alpi|cypress|stowe|tacoma|modern-oak)\b/, 'wood look'], [/^(?:alsacia|breccia-lunare|crash|dolomite|dorian|kobe|macael|marbella|statik|statuario|stratus|sublime)\b/, 'marble look'], [/^(?:macaubas)\b/, 'veined quartzite look'], [/^(?:cipriani|pietra-d-assisi|navona)\b/, 'travertine look'],
  [/^(?:azuma|baltimore|newton|phase|sonoma|lunar|soft|parker)\b/, 'concrete look'], [/^(?:coralina|limerock|timeless|intricate|atlantic)\b/, 'limestone look'], [/^(?:berwyn|eternity)\b/, 'slate look'], [/^(?:athena|austral|bernini|eva|sierra|utah|waves|x-rock|odine|pietra-di-ane|crew|capraia|cardosia|flint|french-quarter|nextone|salt-stone)\b/, 'stone look'],
  [/^fibra\b/, 'fabric look'], [/^mun\b/, 'terrazzo'], [/^onyx\b/, 'onyx look'], [/^(?:tierra|claystone)\b/, 'cotto look'], [/^zalaja\b/, 'handmade look'],
];
const STONE: Record<string, string> = { bardiglio: 'marble', myra: 'marble', palissandro: 'marble', 'rosso-levanto': 'marble', 'ruby-green': 'marble', botticino: 'marble' };
const OWN = 'Its maker’s own arrangement of pieces.';
type Shape = { what: string; shape: Product['shape']; about?: string; size?: [string, string]; words?: string };
/** Words after or in place of a size. */
function shapeOf(rest: string, mosaic: boolean): Shape {
  const s = rest.toLowerCase().replace(/\s*\(wall\)|\s*2cm( paver)?/g, '').trim(), r = (what: string, shape: Product['shape'] = 'rectangle', about = ''): Shape => ({ what: mosaic ? `${what} mosaic`.trim() : what, shape, ...about ? { about } : {} });
  if (!s) return r(''); if (/^(?:elongated hex|long hex)/.test(s)) return r('elongated hexagon', 'other'); if (/hexagon cube/.test(s)) return { what: 'hexagon, printed cube', shape: 'hexagon', about: 'A printed or raised cube shows on each hexagon, which the app does not draw.' }; if (/3d hex/.test(s)) return r('3D hexagon', 'other'); if (/hex/.test(s)) return r(s.replace(/hexagon|hex/, 'hexagon'), 'hexagon');
  if (/herringbone/.test(s)) return r('herringbone'); if (/chevron/.test(s)) return r('chevron', 'other'); if (/basketweave/.test(s)) return r('basketweave', 'other'); if (/penny round/.test(s)) return r('penny round', 'other'); if (/pebble/.test(s)) return r('flat pebble', 'other'); if (/tumbled/.test(s)) return r('tumbled', 'other', OWN);
  if (/micro/.test(s)) return r('micro'); if (/mini-?brick/.test(s)) return r('mini brick joint'); if (/^brick$/.test(s)) return mosaic ? r('brick joint') : { what: '', shape: 'rectangle' }; if (/mosaic mix/.test(s)) return r('mixed', 'other', OWN); if (/^wave$|^3d wave$/.test(s)) return { what: 'wave', shape: 'rectangle' };
  if (/^(?:3d brushed|3d texture|press)$/.test(s)) return { what: `${s.replace('3d', '3D')}, textured`, shape: 'rectangle', about: 'It has a raised pattern of its maker’s own, which the app does not draw.' }; if (/deco|^dot$|^line$|^mark$|decor/.test(s)) return { what: /deco/.test(s) ? s.replace(/decor$/, 'deco') : `${s} deco`, shape: 'rectangle', about: 'It has a pattern of its maker’s own.' };
  if (/^touch$|^edge$/.test(s)) return { what: s, shape: 'rectangle', about: s === 'edge' ? 'Its face has edges of its maker’s own form, which the app does not draw.' : '' }; if (/french pattern/.test(s)) return { what: 'French pattern set', shape: 'other', about: 'A set of several sizes, which its page does not list.' }; if (/mix muro/.test(s)) return { what: 'mix muro', shape: 'other', about: OWN };
  return r(s.replace('3d', '3D'), mosaic ? 'other' : 'rectangle', mosaic ? OWN : '');
}
/** Glaciar is white throughout: what its page calls a color is the form of the face (seen on its pictures, 2026-12-28). */
const GLACIAR: Record<string, string> = { 'Solid White': '', Wave: 'wave', Nude: 'wave, crossing', Mojave: 'raised relief deco, Mojave', Eden: 'raised relief deco, Eden', Twin: 'raised relief deco, Twin', Leaves: 'raised relief deco, Leaves' };
const title = (s: string) => s.replace(/\b2\.0$/, '').trim();

export function happyCatalog(f: HappyFacts): { file: CatalogFile; left: string[]; pictures: Map<string, string> } {
  const left: string[] = [], rows: Row[] = [], sources: Source[] = [], pictures = new Map<string, string>(), numbers = new Map<string, Set<string>>();
  for (const p of f.pages) for (const v of p.variants) if (v.sku) numbers.set(v.sku, (numbers.get(v.sku) ?? new Set()).add(`${p.title}/${v.color}/${v.size}/${v.finish}`));
  for (const p of f.pages) {
    const key = p.url.split('/').at(-1)!.replace(/^happy-floors-/, ''), src = `happy-${slug(key)}`, stone = STONE[key], d = p.details, series = title(p.title), said = `${d.Material ?? ''} ${p.made}`.toLowerCase(), look = LOOKS.find(([r]) => r.test(key))?.[1] ?? ''; sources.push({ id: src, title: `Happy Floors ${series}, product page`, url: p.url, by: 'maker', dated: '', read: f.read });
    const both = /porcelain/.test(said) && /ceramic/.test(said), glass = /glass/.test(said), dim = stone ? Map.groupBy(p.variants, v => v.size) : null;
    for (const v of p.variants) {
      const line = [v.color, v.size, v.finish].filter(Boolean).join(' / '), says = `${v.sku ? `${v.sku} | ` : ''}${line}`, no = (why: string) => left.push(`${series}, ${says}: ${why}`), m = /^(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*(.*)$/i.exec(v.size), rest = m ? m[3] : v.size, wall = /\(wall\)/i.test(v.size);
      const trim = /bullnose|quarter round/i.test(rest), sheet = !trim && (/mosaic/i.test(v.size) || key === 'iridium' || key === 'sonoma' && v.size === '2x2'), paver = /2cm/i.test(v.size) || key === 'parker';
      // Pages of real marble print the size of a sheet or an edge piece without saying what it is.
      if (stone) { const [a, b] = [+m![1], +m![2]].sort((x, y) => x - y), plain = [[2.95, 12], [3, 12], [5.9, 5.9], [6, 6], [12, 12], [12, 24], [24, 24], [24, 48]].some(([x, y]) => x === a && y === b); if (!plain) { no('its page does not say whether this size is a sheet, an edge piece or a tile'); continue; } if (a === 12 && b === 12 && dim!.get(v.size)!.length > 1) { no('its page has two lines of this size and does not say how they differ'); continue; } }
      if (key === 'marble' && !/^I{1,3}$/.test(v.finish)) { no('it has no version'); continue; }
      const weight = /^weight/i.test(p.third), word = key === 'marble' || weight || !v.finish ? '' : v.finish, how = word ? FINISH[word] : null; if (word && !how) throw new Error(`${p.url}: no finish called ${word}`);
      const own = key === 'parker' ? ['grip, sanded', 'textured'] as const : glass ? ['', 'gloss'] as const : how ?? ['', stone ? 'satin' : 'matte'] as const, body: Product['body'] = stone || key === 'marble' ? 'stone' : glass ? 'glass' : both ? wall ? 'ceramic' : 'porcelain' : /ceramic/.test(said) || key === 'titan' ? 'ceramic' : 'porcelain';
      const shape = trim ? { what: rest.toLowerCase(), shape: '' as const, about: '' } : shapeOf(rest.replace(/\s*mosaic\b/i, () => /mix$/i.test(rest) ? ' mosaic' : '').trim() || '', sheet), finish = own[0], inches = m ? ([+m[1], +m[2]].sort((a, b) => b - a).map(x => `${x} in`) as [string, string]) : null;
      const big = sheet && inches && Math.min(+m![1], +m![2]) >= 9, size = big ? null : inches; // "12x12 Mosaic" is the sheet
      const form = key === 'glaciar' ? GLACIAR[v.color] : undefined; if (form) { shape.what = form; shape.about = 'Its raised form is its maker’s own.'; }
      const facts: [string, string][] = [], fact = (l: string, x: string | undefined) => { if (x) facts.push([l, x]); }, sheetSaid = sheet ? p.sheets.find(s => slug(s.replace(/\(.*/, '')).replace(/-?(?:mosaic|hexagon|hex)/g, '') === slug(v.size).replace(/-?(?:mosaic|hexagon|hex)/g, '') && /hex/i.test(s) === /hex/i.test(v.size)) : undefined, sheetSize = /\(([\d.]+)x([\d.]+) Sheet\)/i.exec(sheetSaid ?? '');
      if (sheet) fact('Sheet', sheetSize ? `${sheetSize[1]} x ${sheetSize[2]} in` : big ? `${inches!.map(x => x.replace(' in', '')).join(' x ')} in` : undefined);
      fact('Its page lists it for', d.Application && /tile/i.test(d.Application) ? d.Application.toLowerCase() : undefined); fact('Shade range on its page', d['Shade Range']?.toLowerCase()); fact('Status', d.Status === 'Closeout' ? 'closeout: sold off while it lasts' : undefined); if (/^>?\s*0?\.\d+$/.test(d.COF ?? '')) fact('Friction (COF) on its page', d.COF);
      if (paver) fact('Thickness', '2 cm, a paver'); else if (!sheet && d.Thickness && !/^2 ?mm/.test(d.Thickness)) fact('Thickness on its page', d.Thickness.replace(/ ?mm$| Millimeters/, ' mm').replace(' Inches', ' in')); if (key === 'marble') fact('Version', `${v.finish}, one of its maker’s mixes of these stones`); if (both) fact('Body', wall ? 'its page says porcelain and ceramic: the sizes marked “wall” are taken as the ceramic ones' : 'its page says porcelain and ceramic: the sizes not marked “wall” are taken as the porcelain ones');
      const uses = d.Application ?? '', floors: Product['floors'] = wall ? 'no' : /floor tile/i.test(uses) ? 'yes' : /wall tile/i.test(uses) && (body === 'ceramic' || body === 'glass') ? 'no' : 'unknown', exterior: Product['exterior'] = key === 'parker' ? 'yes' : 'unknown';
      let sku: string | null = v.sku || null; if (sku && numbers.get(sku)!.size > 1) { left.push(`${series}, ${says}: this number stands on more than one line, so it is left open`); sku = null; }
      const color = form !== undefined ? 'White' : v.color.replace(/\bCross Cut\b/, 'Crosscut').replace(/\bVein Cut\b/, 'Veincut'), words = [look || (stone ? 'marble' : ''), key === 'marble' ? `mix ${v.finish}` : ''].filter(Boolean).join(', ');
      rows.push({ series: stone && !/marble/i.test(series) ? `${series} Marble` : series, kind: trim ? 'tile-trim' : sheet ? 'mosaic' : 'tile', body, finish, face: own[1], look: trim ? '' : words, what: [shape.what, paver && !trim ? '2 cm paver' : ''].filter(Boolean).join(', '), shape: shape.shape, about: shape.about ?? '', sku, seen: sku ?? '', color, size: trim && !inches ? null : size, label: m ? `${m[1]} x ${m[2]}` : '', thickness: paver ? '20 mm' : null,
        pack: { kind: trim ? 'piece' : sheet ? 'sheet' : 'box', pieces: trim ? 1 : null, area: null, litres: null, kg: null }, rated: { wet: 'unknown', floors, exterior }, dcof: null, facts, source: src, says: [says, uses && floors !== 'unknown' ? `Application: ${uses}` : '', d.Status === 'Closeout' ? 'Status: Closeout' : ''].filter(Boolean).join(' | ') });
      if (v.picture && !trim) { const k = `happy floors/${rows.at(-1)!.series}/${color}`.toLowerCase(); if (!pictures.has(k)) pictures.set(k, v.picture); }
    }
  }
  return { file: productsOf('Happy Floors', 'happy', rows, sources, left), left, pictures };
}
