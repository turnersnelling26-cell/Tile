// Turns the lists of Emser's shop into catalog products: no LLM, no prices, nothing guessed. tools/read-emser.ts reads the lists; its facts are kept in known/emser.json.gz, and the same facts always give the same file.
//
// A title says nearly everything: "MILZETTI - 6X12/12X12 GROOVE, AMBER, TEXTURED" is series, size of a piece and of its sheet, version, color and finish. Sizes are the names the trade uses. Beside it stand some fifty answers: thickness, joint, slip, and where it may go. Many items leave
// these out; then those of the same size and finish in another color are taken, as long as all of them agree, and the product names the item they are from. Its picture server refuses programs, so colors come from the names and from the main color the shop files each under.
import type { CatalogFile, Item, Product, Source } from '../../src/core/catalog.ts';
import { productsOf, slug, type Answers, type Row } from './rows.ts';

export type EmserRow = { sku: string; title: string; path: string; shelves: string[]; units: [string, number][]; image: string; says: Record<string, string> };
export type EmserFacts = { read: string; rows: EmserRow[] };
type Title = { series: string; size: string; version: string; color: string; finish: string };
const readTitle = (t: string): Title | null => { const m = /^(.*?) - (\S+)\s*(.*?), (.*), ([^,]+)$/.exec(t); return m && { series: m[1], size: m[2], version: m[3], color: m[4], finish: m[5] }; };

const FINISH: Record<string, [string, Product['face']]> = {
  MATTE: ['matte', 'matte'], GLOSSY: ['glossy', 'gloss'], POLISHED: ['polished', 'gloss'], HONED: ['honed', 'satin'], GRIP: ['grip, textured', 'textured'], SATIN: ['satin', 'satin'], 'MATTE/SATIN': ['satin matte', 'matte'], 'GLOSSY/MATTE': ['glossy and matte', 'satin'], BRUSHED: ['brushed', 'matte'], SPLITFACE: ['split face', 'textured'],
  'INDOOR R11': ['matte, slip resistant R11', 'matte'], TUMBLED: ['tumbled', 'textured'], TEXTURED: ['textured', 'textured'], 'GLOSSY/HONED/TEXTURE': ['mixed finishes', 'satin'], CHISELLED: ['chiseled', 'textured'], LAPPATO: ['lappato', 'satin'], 'MATTE/SATIN & TEXTURED': ['satin matte, textured', 'textured'], 'POLISHED/MATTE': ['polished and matte', 'satin'],
  SEMI: ['semi-gloss', 'satin'], FLAMED: ['flamed', 'textured'], 'TUMBLED & UNFILLED': ['tumbled, unfilled', 'textured'],
};
/** What a collection's own text says it looks like (read 2026-12-28); one that names no material is left out. */
const LOOKS: [RegExp, string][] = [
  [/^(?:CONTESSA|DUCHESSA|ELEGAN|LAMARBLE|NEWPORT|NOBLEZA|PARKVIEW|PERSONA|PREFERA|RESERVA|SAVINO|SCULPTURE|SERENDRA|SOLARA|STERLINA|STERLINA II)$/, 'marble look'], [/^CHRONICLE$/, 'vein-cut marble look'], [/^(?:DISTRICT|ESPLANADE|JARGON|LETRAV|POTENZA)$/, 'travertine look'], [/^(?:LUNARA|TORTOLA)$/, 'limestone look'], [/^(?:MOOD|CAPISCO)$/, 'quartzite look'], [/^MILESTONE$/, 'slate look'],
  [/^(?:AGIO|CARU|CAVERNA|CIUDAD|CULVER|KUDOS|LISTONE|MODIVA|NOVALES|PRODIGY|REFORM|RIFT|SABE|STONE FUSION|TECHNIQUE|TERRAMOR|TOLEDO|TROVATA II|VERNON|PERENNE)$/, 'stone look'], [/^(?:BIMOVA|COGENT|UPTOWN|NETWORK|CHIADO II|CITIZEN|COSMOPOLITAN|BB CONCRETE|PORTO II)$/, 'concrete look'], [/^(?:ANVAYA|TATSU|MILZETTI|TERAZIO)$/, 'terrazzo'], [/^(?:CLAYTONE|IMPRINT)$/, 'cotto look'],
  [/^(?:ANGELES|BANZAI|BARN|BB WOOD OAK|BOXWOOD|CABIN|CHORUS|FINEWOOD|HEIRLOOM|HOLLYWOOD|LARCHMONT|LEGATI|MOKUZAI II|ORCHARD|POCONO|RAVENNA|VICTUS|YAKEDO)$/, 'wood look'], [/^(?:JUTE|THREAD II|GENESIS)$/, 'fabric look'], [/^ANTIGO$/, 'zellige look'], [/^(?:PLURIFY|PIGMENTA|GLISTRA|IKIGAI|KANJI|ECLISSI|METAMOR|RAKU)$/, 'handcrafted look'], [/^BRIQUE$/, 'brick look'],
  [/^(?:MURALI|NAVALI|KASIDA|LUMA|PICCOLO|RIBBELLA|FLUTIQUE)$/, 'fluted'], [/^KEFI$/, 'handcrafted look, fluted'], [/^CONNECT$/, 'stacked stone look'],
];
/** Eclissi, its only star: 136 mm x √2. A star then covers 0.233 sqft and a cross 0.165; its lists say 0.232 and 0.166. */
const STAR_TIP = '192.3 mm';
/** The look the shop files a tile under, where a collection has only one. */
const TILE_LOOK: Record<string, string> = { 'Stone Look': 'stone look', Stone: 'stone look', 'Natural Stone': 'stone look', 'Concrete Look': 'concrete look', Concrete: 'concrete look', 'Wood Look': 'wood look', Marble: 'marble look', Metallic: 'metallic', Fluted: 'fluted', Encaustic: 'encaustic deco' };
/** Versions whose word says what they are. All others ("Peak", "Knit") are a form or pattern that neither the lists nor the names explain. */
const VERSIONS: Record<string, { what?: string; shape?: Product['shape']; plain?: true }> = {
  GROOVE: { what: 'ribbed groove' }, WAVE: { what: 'wave' }, HEX: { what: 'hexagon', shape: 'hexagon' }, HEXAGON: { what: 'hexagon deco' }, PICKET: { what: 'picket', shape: 'other' }, STAR: { what: 'star', shape: 'other' }, CROSS: { what: 'cross', shape: 'other' }, DIAMOND: { what: 'diamond', shape: 'other' }, FEATHER: { what: 'feather', shape: 'other' }, CHEVRON: { what: 'chevron deco' }, DECO: { what: 'deco' },
  SLIM: { what: 'slim', plain: true }, '2CM': { what: '2 cm paver', plain: true }, '6MM': { what: '6 mm panel', plain: true }, WOOD: { what: 'wood look', plain: true }, STONE: { what: 'stone look', plain: true }, CEMENT: { what: 'concrete look', plain: true }, PLAIN: { plain: true }, FLAT: { plain: true, what: 'flat' }, SQUARE: { plain: true }, '3D': { what: '3D', plain: true },
};
/** Kinds of sheet, by the maker's word for it or else by the letters in its number ("MHX", "MSKP"). */
const SHEETS: [RegExp, RegExp | null, string, Product['shape']][] = [
  [/^hexagon$/i, /^M(?:\dH|H\d|HX|HW)|^HHX|^HX/, 'hexagon', 'hexagon'], [/^penny$/i, /^MOP[PM]$/, 'penny round', 'other'], [/^pebble$/i, /^MF$|^MFP/, 'flat pebble', 'other'], [/^herringbone$/i, /^MM?HB/, 'herringbone', 'rectangle'], [/stacked/i, /^MSK/, 'stacked', 'other'], [/offset/i, /^MM?OF/, 'brick joint', 'rectangle'], [/^square$/i, /^MO\d/, '', 'rectangle'],
  [/^picket$/i, /^MPK/, 'picket', 'other'], [/^chevron$/i, /^MCV/, 'chevron', 'other'], [/^arabesque$/i, /^MLA|^MAR/, 'arabesque', 'other'], [/^leaf$/i, /^MLF/, 'leaf', 'other'], [/^pinwheel$/i, /^MPH/, 'pinwheel', 'other'], [/^linear$/i, /^MO[LB]$/, 'linear blend', 'other'], [/^cube$/i, /^MCU/, 'cube', 'other'],
];
/** Edge pieces, by the maker's word or the letters of the number. */
const TRIM: [RegExp, RegExp, string][] = [[/SINGLE BULLNOSE/, /^SB/, 'bullnose'], [/BULLNOSE CORNER/, /^BC/, 'bullnose corner'], [/JOLLY/, /^JL/, 'jolly liner'], [/COVE BASE/, /^CB/, 'cove base'], [/BEAK/, /^BK/, 'beak'], [/QUARTER ROUND/, /^QR/, 'quarter round'], [/COPING/, /^CP/, 'coping'], [/COVE OUT CORNER/, /^CO/, 'cove corner'], [/STAIR TREAD/, /^ST(?:GR|INR)/, 'stair tread'], [/^CGM$/, /^C[GI]/, 'corner or molding'], [/^NATURAL STONE TILE$/, /^(?:STKC|S3DC|.*CRNSET)/, 'corner piece']];

/** The letters behind the size in a number: "W51NEWTIV1212MSKP" ends in MSKP. */
const lettersOf = (sku: string) => /\d{4,5}([A-Z][A-Z0-9]*)$/.exec(sku)?.[1] ?? '';
/** A sheet whose title gives only its own size, by those letters. */
const SHEET_ONLY = /^M(?:CV|CR|CU|CA|MA|PL|PK|O|F)/;
const small = (s: string) => s.toLowerCase().replace(/(^|[\s/&-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
const named = (s: string) => small(s).replace(/\bIi\b/g, 'II').replace(/^Bb /, 'BB ').replace(/^L'a/, "L'A").replace(/ & /g, ' & ');
const NUMBER = /^(\d*\.?\d+)X(\d*\.?\d+)$/, two = (s: string): [number, number] | null => { const m = NUMBER.exec(s); return m ? [+m[1], +m[2]] : null; };
const inches = ([a, b]: [number, number]): [string, string] => [Math.max(a, b), Math.min(a, b)].map(x => `${x} in`) as [string, string];
const SAYS_NOTHING = /^(?:TIP|N\/A.*|NA|NA[, ].*|NOT APPLICABLE|)$/i, YES = (v: string | undefined) => v === 'YES' ? true : v === 'NO' ? false : null;
/** The questions whose answers do not depend on the color. */
const SHARED = ['Tile Look', 'Item Length (mm)', 'Item Width (mm)', 'Item Thickness (mm)', 'Edge Treatment', 'DCOF', 'Shade Variation', 'Grout Joint Width (Inches)', 'Residential Floor', 'Commercial Floor Dry', 'Commercial Floor Wet', 'Shower Wall', 'Shower Floor Residential', 'Exterior Floor (Not Pool)', 'Exterior Wall', 'Pool Deck', 'Pool Waterline', 'Fully Submersible', 'Kitchen Counter', 'Fireplace Façade', 'Mosaic Tile Type', 'Material', 'Format Type', 'Freeze-Thaw Cycling (C1026)', 'Trim'];

export function emserCatalog(f: EmserFacts): { file: CatalogFile; left: string[]; pictures: Map<string, string> } {
  const left: string[] = [], rows: Row[] = [], sources = new Map<string, Source>(), sizes = new Map<string, EmserRow[]>(), of = (r: EmserRow) => { const t = readTitle(r.title); return t ? [t.series, t.size, t.version, t.finish, r.shelves.includes('Trim') ? lettersOf(r.sku) : ''].join('|') : r.sku; };
  for (const r of f.rows) { const k = of(r); sizes.set(k, [...sizes.get(k) ?? [], r]); }
  const filed = new Map<string, Set<string>>(); for (const r of f.rows) { const s = readTitle(r.title)?.series, l = TILE_LOOK[r.says['Tile Look'] ?? '']; if (s && l) filed.set(s, (filed.get(s) ?? new Set()).add(l)); }
  const colorsOf = new Map<string, Set<string>>(); for (const r of f.rows) { const t = readTitle(r.title), c = r.says.Color; if (t && c && c !== 'MULTICOLOR') { const k = `${t.series}|${t.color}`; colorsOf.set(k, (colorsOf.get(k) ?? new Set()).add(c)); } }
  for (const r of [...f.rows].sort((a, b) => a.title < b.title ? -1 : a.title > b.title ? 1 : a.sku < b.sku ? -1 : 1)) {
    const no = (why: string) => { left.push(`${r.sku} | ${r.title}: ${why}`); }, t = readTitle(r.title); if (!t) { no('its title could not be read'); continue; }
    if (r.says.Material === 'PVC' || /^EMCORE/.test(t.series)) { no('vinyl'); continue; } if (/SHELF/.test(t.series)) { no('a shelf, whose text is still a dummy'); continue; } if (r.says['Format Type'] === 'FABRICATED PRODUCT') { no('a part made to order'); continue; }
    const same = sizes.get(of(r))!, said = (q: string): string => { const own = r.says[q] ?? ''; if (own) return SAYS_NOTHING.test(own) ? '' : own; const all = new Set(same.map(x => x.says[q] ?? '').filter(Boolean)); return all.size === 1 && !SAYS_NOTHING.test([...all][0]) ? [...all][0] : ''; };
    const lent = SHARED.some(q => !r.says[q] && said(q)) ? same.find(x => x !== r && x.says['Shower Wall']) : undefined, [first, second] = t.size.split('/'), piece = two(first), sheet = second ? two(second) : null, suffix = lettersOf(r.sku), trim = r.shelves.includes('Trim'), mosaic = !trim && (!!second || /^FIELD MOSAIC$/.test(said('Format Type')) || SHEET_ONLY.test(suffix));
    const material = said('Material').toUpperCase(), shelf = r.shelves.filter(s => s !== 'Trim')[0] ?? '', body: Product['body'] = trim ? '' : material ? material === 'PORCELAIN' ? 'porcelain' : material === 'CERAMIC' ? 'ceramic' : material === 'GLASS' ? 'glass' : 'stone' : shelf === 'Porcelain' ? 'porcelain' : shelf === 'Ceramic' ? 'ceramic' : shelf === 'Glass' ? 'glass' : 'stone';
    const how = FINISH[t.finish]; if (!how) throw new Error(`${r.sku}: no finish called ${t.finish}`); const facts: [string, string][] = [], fact = (l: string, v: string) => { if (v) facts.push([l, v]); };
    // Under the shelf names of stone the version is the stone itself: "GRANITE - 12X24 ABSOLUTE BLACK, BLACK".
    const stoneName = body === 'stone' && !trim && t.version && !VERSIONS[t.version] && !/^(?:STACK|MINI|PALACE|CASTLE|MANOR|BAMBOO|GRAND|NAVE|SET|CORVO|LINEAR)/.test(t.version), color = small(stoneName ? t.version.includes(t.color) ? t.version : `${t.version} ${t.color}` : t.color).replace(/\bIi\b/g, 'II'), version = stoneName || trim ? '' : t.version;
    let what = '', shape: Product['shape'] = 'rectangle', about = '', size: Item['size'] = piece && inches(piece), label = piece ? `${piece[0]} x ${piece[1]}` : '';
    if (trim) { what = TRIM.find(([w]) => w.test(r.says.Trim ?? ''))?.[2] ?? TRIM.find(([, c]) => c.test(suffix))?.[2] ?? 'edge piece'; shape = ''; if (/^SB4/.test(suffix)) what = 'bullnose on the short side'; }
    else {
      const v = VERSIONS[version]; if (version && v) { what = v.what ?? ''; shape = v.shape ?? 'rectangle'; if (/deco/.test(what)) about = 'It has a pattern of its maker’s own, which the app does not draw.'; }
      else if (version) { what = version === 'PEBBLE' ? 'pebbled' : small(version); about = `Its maker calls this version “${small(version)}”. Its lists do not say how it differs: the app draws it like the plain tile.`; }
      if (mosaic) {
        const type = said('Mosaic Tile Type'), kind = SHEETS.find(([w]) => w.test(type)) ?? (type ? undefined : SHEETS.find(([, c]) => c?.test(suffix) && !(suffix === 'MOP' || suffix === 'MO'))), square = !kind && piece && piece[0] === piece[1] && sheet;
        const arranged = kind ? kind[2] : square && /^MO/.test(suffix) ? '' : type ? type.toLowerCase() : 'pattern'; shape = kind ? kind[3] : square && /^MO/.test(suffix) ? 'rectangle' : 'other'; if (!kind && shape === 'other') about = 'Its maker’s own arrangement of pieces.';
        const long = piece && Math.max(...piece) / Math.min(...piece); if (kind?.[2] === 'hexagon' && long && long > 1.3) { what = [what, 'elongated hexagon mosaic'].filter(Boolean).join(', '); shape = 'other'; } else what = [what, `${arranged} mosaic`.trim()].filter(Boolean).join(', ');
        if (sheet) fact('Sheet', `${sheet[0]} x ${sheet[1]} in`); else if (piece) { fact('Sheet', `${piece[0]} x ${piece[1]} in`); size = null; } if (what === 'flat pebble') size = null;
      }
      const outline = r.says['Tile Shape'] ?? ''; if (!mosaic) { if (outline === 'Hexagon' && (!what || /^(?:Pattern)$/.test(what))) { what = [what, 'hexagon'].filter(Boolean).join(' '); shape = 'hexagon'; } else if (outline === 'Hexagon' && version !== 'DIAMOND') shape = 'hexagon'; else if (outline === 'Arch') { what = 'scallop'; shape = 'other'; } else if (t.series === 'SKITE') { what = 'kite'; shape = 'other'; } else if (version === 'VIRTUE') { what = 'interlocking'; shape = 'other'; about = 'Pieces with eight corners that lock into each other.'; } }
      // A hexagon whose area does not fit its size is not drawn by it.
      if (shape === 'hexagon' && !mosaic && piece) { const area = Object.fromEntries(r.units).PC, flat = Math.min(...piece); if (area < 1 || r.units[0][0] === 'SF') { const real = Math.sqrt(area * 144 / 0.8660254); if (Math.abs(real - flat) > flat * 0.1) shape = 'other'; } }
      if (shape === 'hexagon' && piece) { const flat = Math.min(...piece); if (piece[0] !== piece[1]) fact('Length and width in the list', `${piece[0]} x ${piece[1]} in, point to point and flat to flat`); size = [`${flat} in`, `${flat} in`]; }
      if (what === 'cross') fact('Its star', STAR_TIP); if (version === 'SET') { what = `${t.size.toLowerCase()} pattern set`; shape = 'other'; about = 'A set of several sizes, which its page does not list.'; }
    }
    // The names cut fractions off: a "2X5" is really 2 1/2 x 5 in. Where the measured size is given it is taken, and where the area of a piece says otherwise, that is told.
    if (what === 'star') { size = [STAR_TIP, STAR_TIP]; fact('Size', 'from point to point. Its page gives 136 mm, the side of the two squares it is made of: the area it states for a star and a cross fits only that'); }
    else if (!mosaic && !trim && shape !== 'hexagon' && piece && size) {
      const mms = [said('Item Length (mm)'), said('Item Width (mm)')].map(Number), [a, b] = [Math.max(...mms), Math.min(...mms)], long = Math.max(...piece), short = Math.min(...piece), near = (mm: number, n: number) => mm / 25.4 > n - 0.6 && mm / 25.4 < n + 1.05;
      if (b > 0 && near(a, long) && near(b, short)) { size = [`${a} mm`, `${b} mm`]; fact('Size', 'measured, as its page gives it; its name is rounded'); }
      else { const area = Object.fromEntries(r.units).PC; if (r.units[0][0] === 'SF' && area && Math.abs(area * 144 / (long * short) - 1) > 0.06) fact('Size', `its name is rounded: one piece covers ${+area.toFixed(3)} sqft. Measure one before the layout is final`); }
    }
    const mm = said('Item Thickness (mm)'), thickness = /^\d+(?:\.\d+)?$/.test(mm) && +mm > 1 && +mm < 80 ? `${mm} mm` : null, unit = Object.fromEntries(r.units), feet = 'SF' in unit, box = unit.CT, one = unit.PC, count = feet && box && one ? box / one : !feet && box ? box : null, whole = count !== null && Math.abs(count - Math.round(count)) < 0.02 && Math.round(count) >= 1 ? Math.round(count) : null;
    const covers = feet && !trim ? box ?? one : null, pack: Item['pack'] = trim ? { kind: 'piece', pieces: 1, area: null, litres: null, kg: null } : { kind: mosaic ? 'sheet' : box ? 'box' : 'piece', pieces: mosaic ? null : box ? whole : 1, area: covers ? `${+covers.toFixed(3)} sqft` : null, litres: null, kg: null }; if (mosaic && whole) fact('Sheets in a box', String(whole));
    // Where it may go.
    const home = YES(said('Residential Floor')), dry = YES(said('Commercial Floor Dry')), damp = YES(said('Commercial Floor Wet')), wall = YES(said('Shower Wall')), pan = YES(said('Shower Floor Residential')), out = YES(said('Exterior Floor (Not Pool)')), outWall = YES(said('Exterior Wall'));
    const uses = [[home, 'floors at home'], [dry, damp ? 'commercial floors (dry and wet)' : 'dry commercial floors'], [YES(said('Kitchen Counter')), 'counters'], [wall, 'shower walls'], [pan, 'shower floors'], [YES(said('Fireplace Façade')), 'fireplaces'], [outWall, 'outdoor walls'], [out, 'outdoor floors'], [YES(said('Pool Deck')), 'pool decks'], [YES(said('Pool Waterline')), 'pool waterlines'], [YES(said('Fully Submersible')), 'under water']].filter(([y]) => y).map(([, w]) => w).join(', ');
    const rated: Answers | null = trim ? null : { wet: wall === null && pan === null ? 'unknown' : wall || pan ? 'yes' : 'no', floors: home === null ? 'unknown' : home ? 'yes' : 'no', exterior: out ? 'yes' : out === false && outWall === false ? 'no' : 'unknown', ...pan === null ? {} : { showerFloor: pan ? 'yes' as const : 'no' as const } };
    const slip = said('DCOF'), least = /^[>≥] ?(0\.\d+)$/.exec(slip)?.[1], joint = /^(\d+\/\d+)"?$/.exec(said('Grout Joint Width (Inches)'))?.[1], shade = /([1-4])$/.exec(said('Shade Variation'))?.[1], edge = said('Edge Treatment').toLowerCase(), look = LOOKS.find(([x]) => x.test(t.series))?.[1] ?? (filed.get(t.series)?.size === 1 ? [...filed.get(t.series)!][0] : ''), mains = colorsOf.get(`${t.series}|${t.color}`), main = mains?.size === 1 ? [...mains][0].toLowerCase() : r.says.Color && r.says.Color !== 'MULTICOLOR' ? r.says.Color.toLowerCase() : '';
    if (!trim) {
      fact('Its maker lists it for', uses); if (outWall && out === false) fact('Outdoors', 'walls only'); fact('Main color', main); fact('Shade variation', shade ? `V${shade}` : ''); fact('Edge', edge.replace('pressed continuous lug', 'lugged').replace('pressed lug', 'lugged')); if (joint && !/^(?:1\/18|3\/64)$/.test(joint) /* narrower than any tile is set */) fact('Joint its maker recommends', `${joint} in`); if (/interlock/i.test(said('Grout Joint Width (Inches)'))) fact('Sheets', 'interlock with each other');
      if (slip && !least) fact('Slip', /^R\d/.test(slip) ? slip : /^< ?0\.42/.test(slip) ? 'DCOF under 0.42: not for floors that get wet' : slip); const freeze = said('Freeze-Thaw Cycling (C1026)'); if (freeze) fact('Frost', /NOT|NON/.test(freeze) ? 'not resistant' : 'resistant');
      if (lent) fact('Answers read from', `${lent.sku}, the same tile in another color`); if (t.series === 'RADIANT') fact('Special', 'made to hold strips of light'); if (version === 'PEBBLE') fact('Its maker’s word', 'Pebble');
    }
    const src = `emser-${slug(t.series)}`.slice(0, 80); if (!sources.has(src)) sources.set(src, { id: src, title: `Emser ${named(t.series)}, shop page`, url: `https://www.emser.com${r.path}`, by: 'maker', dated: '', read: f.read });
    const from = lent ?? r, answers = ['Residential Floor', 'Shower Wall', 'Shower Floor Residential', 'Exterior Floor (Not Pool)', 'Exterior Wall', 'DCOF'].filter(q => from.says[q]).map(q => `${q}: ${from.says[q]}`), says = [r.sku, r.title, r.units.filter(([u]) => u === 'SF' || u === 'PC' || u === 'CT').map(([u, n]) => `${n} ${u}`).join(' = '), mm && `${mm} mm thick`, ...trim ? [] : answers].filter(Boolean).join(' | ');
    rows.push({ series: named(t.series), kind: trim ? 'tile-trim' : mosaic ? 'mosaic' : 'tile', body, finish: how[0], face: how[1], look: trim ? '' : body === 'stone' ? stoneOf(r) : look, what, shape, about, sku: r.sku, seen: r.sku, color, size, label, thickness: trim ? null : thickness, pack, rated, dcof: least ? +least : null, facts, source: src, says });
  }
  return { file: productsOf('Emser', 'emser', rows, [...sources.values()], left), left, pictures: new Map() };
}
/** What stone it is, in one word, by the shelf it stands on. */
const stoneOf = (r: EmserRow): string => ({ Marble: 'marble', Travertine: 'travertine', Limestone: 'limestone', Granite: 'granite', 'Slate & Quartzite': r.says.Material === 'QUARTZITE' ? 'quartzite' : r.says.Material === 'SLATE' ? 'slate' : '' } as Record<string, string>)[r.shelves.find(s => !/^(?:Natural Stone|Trim)$/.test(s)) ?? ''] ?? '';
