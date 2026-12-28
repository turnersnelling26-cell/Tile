// What goes with a tile: tile like it from any maker, what lies beside it in the same bathroom, and where it cannot go. For somebody who has picked one tile, or only named a wish, and has no
// room drawn yet. What lies under foot, on the curb and at the niche is the judgment of roomIdea.ts: a small shower is made up here, the tile is laid on its wall, and the idea is carried through it,
// so this and carry_idea never say two things. The rest (likeness, the quiet second wall) is our own judgment too.
import type { Item, Product } from './catalog.ts';
import { FAMILIES, finishIn } from './fixtures.ts';
import { groutLineFor, tintedLike, type Grout } from './grouts.ts';
import type { Job, Material, Surface } from './job.ts';
import { cover } from './lay.ts';
import { colorKey, hexOf, photographed, tileLookOf, type TileKind } from './looks.ts';
import { hasFace } from './motifs.ts';
import { plainOff, wantedColor } from './nearColor.ts';
import { patterned } from './patterned.ts';
import { itemKey, readPick } from './picks.ts';
import { asMaterial, materialType, tileSeries, useProduct, type Catalog } from './products.ts';
import { carry, type Carried, type Lead } from './roomIdea.ts';
import { mateOf, whyNotLaid } from './sheeted.ts';
import { buildShower, newShower } from './shower.ts';
import { newJob, newSurface } from './starter.ts';
import { candidates, CHIPS, FAR, PLAIN_CHIPS, speaksAgainst, suits, WIDE_FLOOR, type Cand } from './suggest.ts';
import { trimFits } from './trimFits.ts';
import { metalsFor, type Metal } from './metals.ts';
import { inches } from './units.ts';
import { colorGap, groutFor, lab } from './wear.ts';

/** Where the tile is to lie. The first is what is taken when nobody says. */
export const AT = { shower: 'shower walls', tub: 'walls over a tub', wall: 'dry wall or backsplash', floor: 'bathroom floor', 'shower floor': 'shower floor', outdoors: 'floor outdoors' } as const;
export type At = keyof typeof AT;
export type Role = 'pan' | 'floor' | 'niche' | 'curb' | 'wall' | 'trim' | 'edge' | 'grout';
export type Lead1 = { p: Product; i: Item; /** Null: the app cannot draw it. */ m: Material | null; cand: Cand | null; color: string; /** The color is worked out from its name, not read from its maker's picture. */ guessed: boolean };
export type Mate = { role: Role; p: Product; i: Item; color: string | null; guessed: boolean; why: string; /** Of the second set, which is another direction for the whole room and no runner-up: its floor, wall and joint belong together. */ other?: true };
export type Like = { p: Product; i: Item; color: string; guessed: boolean; gap: number; why: string };
export type Set1 = { lead: Lead1; at: At; similar: Like[]; mates: Mate[]; /** The first, and one other good way. */ metals: [Metal, Metal]; warnings: string[]; none: string[] };

const chroma = (hex: string) => { const [, a, b] = lab(hex); return Math.hypot(a, b); };
const hueApart = (p: string, q: string) => { const at = (h: string) => { const [, a, b] = lab(h); return Math.atan2(b, a) * 180 / Math.PI; }, d = Math.abs(at(p) - at(q)) % 360; return Math.min(d, 360 - d); };
/** Sand and pale stone go under any color: designers count them as neutral. */
const sand = (hex: string) => { const [l, a, b] = lab(hex); return l > 65 && chroma(hex) < 19 && b > 0 && Math.abs(a) < b * 0.6; };
/** Two colors that pull apart: both clear, and far from each other on the wheel. The limits are those of the session tool, a little stricter in hue, because here nobody asked for the second one. */
export const fight = (p: string, q: string): boolean => !sand(p) && !sand(q) && Math.min(chroma(p), chroma(q)) > 9 && Math.max(chroma(p), chroma(q)) > 14 && hueApart(p, q) > 45;
/** As designers see it: light or dark counts for less than hue. */
const seen = (p: string, q: string) => { const [a, b] = [lab(p), lab(q)]; return Math.hypot((a[0] - b[0]) * 0.8, (a[1] - b[1]) * 1.15, (a[2] - b[2]) * 1.15); };
const guessedOf = (p: Product, i: Item) => !photographed(colorKey(p, i));
const spreadOf = (x: Cand) => photographed(colorKey(x.p, x.i))?.spread ?? 0;
const colorName = (i: Item) => i.name.split(',')[0].trim().toLowerCase();

export function leadFrom(c: Catalog, p: Product, i: Item): Lead1 {
  const cand = candidates(c).find(x => x.p === p && x.i === i) ?? null, m = materialType(p, i) ? asMaterial(c, p, i, itemKey(p, i)) : null, photo = photographed(colorKey(p, i));
  return { p, i, m, cand, color: cand?.m.color ?? photo?.color ?? i.color ?? m?.color ?? '#c8c4bc', guessed: !photo };
}

// ---- A wish in words ----
const SHAPES: [RegExp, (x: Cand) => boolean][] = [
  [/\bhex(agons?|es)?\b|honeycomb/, x => x.m.shape === 'hexagon'], [/\bpenn(y|ies)\b|\brounds?\b/, x => x.m.shape === 'round'], [/\bpickets?\b/, x => x.m.shape === 'picket'], [/fish ?-?scales?|scallops?|\bfans?\b|mermaid/, x => x.m.shape === 'fish-scale'],
  [/\bstars?\b/, x => x.m.shape === 'star'], [/\bcross(es)?\b/, x => x.m.shape === 'cross'], [/\bdiamonds?\b|harlequin/, x => x.m.shape === 'diamond'], [/\bsquares?\b/, x => x.m.shape === 'rectangle' && x.long / x.wide < 1.05], [/\bsubway\b|\bbricks?\b/, x => x.m.shape === 'rectangle' && x.wide <= 6.2 && x.long / x.wide > 1.8 && x.long < 16.5], [/\bplanks?\b/, x => x.m.shape === 'rectangle' && x.long / x.wide > 3.4 && x.wide > 5],
];
const KINDS: [RegExp, TileKind[]][] = [[/\bmarble\b|calacatta|carrara/, ['marble']], [/\bwood(en)?\b/, ['wood']], [/terrazzo/, ['terrazzo', 'speckled']], [/concrete|cement/, ['concrete']], [/travertine/, ['travertine']], [/limestone/, ['limestone']], [/slate/, ['slate']], [/\bstone\b/, ['stone', 'limestone', 'slate', 'travertine']], [/hand ?-?(made|crafted)|artisan/, ['handmade']]];
const PATTERNED = /pattern|encaustic|\bdeco\b/, ZELLIGE = /zell?ige/i, OF_STONE = /^(marble|cement|concrete|slate|stone|limestone|travertine|terrazzo|wood)$/;
const faced = new WeakMap<Catalog, Cand[]>();
/** Tile with a drawn pattern, which suggest.ts leaves out because it lays plain tile. One whose name does not say its pattern is drawn in a likeness of our own. */
export function patternedTile(c: Catalog): Cand[] {
  const had = faced.get(c); if (had) return had;
  const all = patterned(c.products.filter(p => p.kind === 'tile').map(p => ({ product: p, items: p.items })), 'any').flatMap(f => f.items.filter(i => materialType(f.product, i)).map((i): Cand => { const m = asMaterial(c, f.product, i, itemKey(f.product, i)), look = tileLookOf(f.product, i)!; return { p: f.product, i, m, kind: look.kind, long: Math.max(...m.size) / 25.4, wide: Math.min(...m.size) / 25.4, series: `${f.product.maker}/${tileSeries(f.product)}`, called: i.name.split(',')[0], small: false, out: false }; }));
  faced.set(c, all); return all;
}
export type Wished = { cand: Cand; /** What was understood, in words. */ read: string[]; /** Words with a meaning that nothing meets together with the rest. */ off: string[] };
/** The tile nearest to a description: its color first, then its shape, size, face and what it is made to look like. Null when the words say none of these. */
export function wished(c: Catalog, words: string, can: (x: Cand) => boolean): Wished | null {
  const text = words.toLowerCase().replace(/[“”"]/g, ' '), told = wantedColor(words), color = told && OF_STONE.test(told.said) ? null : told /* “cement look” is what it is made to look like */, shapes = SHAPES.filter(([r]) => r.test(text)), kinds = KINDS.filter(([r]) => r.test(text)), size = /(\d+(?:\.\d+)?)\s*(?:in)?\s*(?:x|×|by)\s*(\d+(?:\.\d+)?)/.exec(text), dims = size ? [Number(size[1]), Number(size[2])].sort((a, b) => a - b) : null;
  const matte = /\bmatte?\b|\bflat\b|\bsatin\b|unglazed/.test(text), gloss = /\bgloss|\bshiny|\bglazed\b|polished/.test(text), motif = PATTERNED.test(text), light = color ? null : /\bdark\b|\bblack\b|charcoal/.test(text) ? 'dark' : /\b(light|pale|bright)\b/.test(text) ? 'pale' : null, maker = [...new Set(c.products.map(p => p.maker))].find(m => text.includes(m.toLowerCase().replace(/ tile$/, '')));
  if (!color && !shapes.length && !kinds.length && !motif && !dims && light === null && !ZELLIGE.test(text)) return null;
  const by = [
    { on: light !== null, say: light === 'dark' ? 'dark' : 'pale', off: (x: Cand) => { const l = lab(x.m.color)[0]; return 1.2 * Math.max(0, light === 'dark' ? l - 38 : 82 - l); }, far: 12 }, { on: !!color, say: color?.said || color?.color || '', off: (x: Cand) => (plainOff(color!.color, x.m.color, x.i.name) ?? seen(color!.color, x.m.color)) + (guessedOf(x.p, x.i) ? 9 : 0), far: 24 }, { on: shapes.length > 0, say: shapes.map(([r]) => r.exec(text)![0]).join(' and '), off: (x: Cand) => shapes.some(([, f]) => f(x)) ? 0 : 60, far: 1 },
    { on: kinds.length > 0, say: kinds.map(([r]) => r.exec(text)![0]).join(' and '), off: (x: Cand) => (!motif || /cement|concrete|encaustic/i.test(x.p.name)) && kinds.some(([, k]) => k.includes(x.kind)) ? color || !/marble/.test(text) || /calacatta|carrara|statuar|arabescato/i.test(`${x.p.name} ${x.i.name}`) ? 0 : 0.9 : motif ? /cement|concrete|encaustic/i.test(x.p.name) ? 0 : 7 /* patterned porcelain says neither */ : 35, far: 1 }, { on: ZELLIGE.test(text), say: 'zellige', off: (x: Cand) => ZELLIGE.test(x.p.name) ? 0 : x.kind === 'handmade' ? 22 : 40, far: 1 }, { on: motif, say: 'patterned', off: (x: Cand) => x.m.motif ? 0 : 70, far: 1 },
    { on: !!dims, say: dims?.join(' x ') ?? '', off: (x: Cand) => 22 * (Math.abs(Math.log(x.wide / dims![0])) + Math.abs(Math.log(x.long / dims![1]))), far: 9 }, { on: matte !== gloss, say: matte ? 'matte' : 'glossy', off: (x: Cand) => (x.m.finish === 'gloss') === gloss ? 0 : 14, far: 1 },
    { on: !!maker, say: maker ?? '', off: (x: Cand) => x.p.maker === maker ? 0 : 50, far: 1 },
  ].filter(t => t.on);
  let best: Cand | null = null, low = Infinity; for (const x of motif ? [...patternedTile(c), ...candidates(c)] : candidates(c)) { if (!can(x)) continue; const n = by.reduce((n, t) => n + t.off(x), 0) + (motif && !color ? chroma(x.m.color) * 0.3 + (x.m.motif && Math.min(...x.m.size) > 260 ? 4 : 0) : 0) + (x.small && !shapes.length && !dims ? 8 : 0) + (x.m.bumps && !/flut|rib|wav|textur|3d|relief/.test(text) ? 7 : 0); if (n < low) { low = n; best = x; } }
  return best && { cand: best, read: by.map(t => t.say), off: by.filter(t => t.off(best) > t.far).map(t => t.say) };
}
export type Read1 = { said: string; lead: Lead1 | null; /** sure: that very tile. near: the nearest to a description, or one of several of that name. */ how: 'sure' | 'near' | 'none'; note: string };
/** What was picked or wished, as one tile. A name that is not in the catalog is never swapped silently: `note` says so. */
export function readLead(c: Catalog, said: string, can: (x: Cand) => boolean): Read1 {
  const r = readPick(c, said), get = (t: { product: string; item: string }) => { const p = c.products.find(p => p.id === t.product), i = p?.items.find(i => (i.sku ?? i.name) === t.item); return p && i ? { p, i } : null; };
  // “White star and cross” is also what a printed square is called that the app cannot draw: tile in those shapes comes first, and the other is named.
  const first = r.state === 'sure' && !r.tiles.some(t => candidates(c).some(x => x.i === get(t)?.i)) && SHAPES.some(([s]) => s.test(said.toLowerCase())) ? wished(c, said, can) : null;
  if (first && !first.off.length) return { said, lead: leadFrom(c, first.cand.p, first.cand.i), how: 'near', note: `The nearest to ${first.read.join(', ')}. If ${r.tiles[0].name} is meant, give {"product": "${r.tiles[0].product}", "item": "${r.tiles[0].item}"}.` };
  if (r.state === 'sure') { const all = r.tiles.flatMap(t => get(t) ?? []), one = all.find(t => candidates(c).some(x => x.i === t.i && can(x))) ?? all[0]; if (one) return { said, lead: leadFrom(c, one.p, one.i), how: 'sure', note: [all.length > 1 ? `Sold in ${all.length} sizes or finishes; this is one of them.` : '', r.note.includes('read as') ? r.note : ''].filter(Boolean).join(' ') }; }
  const text = ` ${said.toLowerCase()} `, named = r.tiles.flatMap(t => get(t) ?? []).filter(t => tileSeries(t.p).toLowerCase().split(/\s+/).some(w => w.length > 3 && text.includes(w))), series = new Set(named.map(t => `${t.p.maker}/${tileSeries(t.p)}`));
  if (named.length) { const w = wished(c, said, x => series.has(x.series) && can(x)), at = w?.cand ?? named[0]; return { said, lead: leadFrom(c, at.p, at.i), how: 'near', note: `One of several it could be. ${r.note}` }; }
  const w = wished(c, said, can) ?? wished(c, said, () => true); if (!w) return { said, lead: null, how: 'none', note: r.note };
  return { said, lead: leadFrom(c, w.cand.p, w.cand.i), how: 'near', note: `${/no tile made by|no item number/.test(r.note) ? `NOT IN THE CATALOG: ${r.note} Say so to the customer. This is only t` : 'T'}he nearest to ${w.read.join(', ')}${w.off.length ? `; nothing here is ${w.off.join(' and ')} as well` : ''}.` };
}

// ---- Tile like it ----
const sizeOff = (a: Material, b: Material) => { const [s, t] = [a, b].map(m => [Math.min(...m.size), Math.max(...m.size)]); return Math.abs(Math.log(s[0] / t[0])) + Math.abs(Math.log(s[1] / t[1])); };
const KIN: TileKind[][] = [['plain', 'handmade'], ['concrete', 'limestone', 'stone', 'slate'], ['marble'], ['wood'], ['terrazzo', 'speckled'], ['travertine', 'limestone']];
const kinKind = (a: TileKind, b: TileKind) => a === b || KIN.some(k => k.includes(a) && k.includes(b));
function similarTo(c: Catalog, lead: Lead1, on: { job: Job; at: Surface[] }, most: number): Like[] {
  const base = lead.cand?.m ?? lead.m, own = `${lead.p.maker}/${tileSeries(lead.p)}`, kind = lead.cand?.kind ?? (lead.m ? tileLookOf(lead.p, lead.i)?.kind : undefined), gloss = (base?.finish ?? lead.p.face) === 'gloss', pool = base?.motif ? patternedTile(c) : candidates(c), rows: (Like & { rank: number; series: string })[] = [];
  for (const x of pool) {
    if (x.i === lead.i || x.series === own && colorName(x.i) === colorName(lead.i) || !suits(on.job, on.at, x)) continue;
    const off = seen(lead.color, x.m.color); const shape = !base || base.shape === x.m.shape ? 0 : 20; if (off > (shape ? 18 : 24) || colorGap(lead.color, x.m.color) > 20 || fight(lead.color, x.m.color)) continue;
    const bumps = (base?.bumps ?? '') === (x.m.bumps ?? '') ? 0 : 8, size = base ? sizeOff(base, x.m) : 0, finish = gloss === (x.m.finish === 'gloss') ? 0 : 7, made = !kind || kinKind(kind, x.kind) ? 0 : 12, busy = !!lead.m?.motif === !!x.m.motif ? 0 : 14;
    rows.push({ p: x.p, i: x.i, color: x.m.color, guessed: guessedOf(x.p, x.i), gap: colorGap(lead.color, x.m.color), series: x.series, rank: off * 1.3 + shape + Math.min(26, size * 11) + finish + made + busy + bumps + (guessedOf(x.p, x.i) ? 5 : 0) + (x.series === own ? 8 : 0), why: [shape ? 'other shape' : size < 0.12 ? 'same size' : size < 0.7 ? 'close in size' : 'other size', bumps ? x.m.bumps ? `with ${x.m.bumps}` : 'flat' : '', finish ? gloss ? 'matte, not glossy' : 'glossy, not matte' : '', made ? `${x.kind}, another face` : ''].filter(Boolean).join(', ') });
  }
  const out: typeof rows = []; for (const r of rows.sort((a, b) => a.rank - b.rank)) { if (out.length >= most || r.rank > 44) break; if (out.some(o => o.series === r.series) || out.filter(o => o.p.maker === r.p.maker).length >= 2) continue; out.push(r); }
  return out;
}

// ---- The room that is made up ----
export type Small = { job: Job; pan: Surface[]; floor: Surface[]; wet: Surface[]; wall: Surface[]; out: Surface[]; outWall: Surface[] };
export function smallRoom(rules?: Job['rules']): Small {
  const shower = newShower('in', 2), built = buildShower({ ...shower, drain: { type: 'point', fromLeft: inches(30), fromBack: inches(18), size: inches(4) }, niches: [{ wall: 'back', left: inches(22), bottom: inches(46), width: inches(16), height: inches(24), depth: inches(3.5) } as never] }).surfaces;
  // One wall is enough to say its color, and less to lay out.
  const keep = built.filter(s => s.type === 'floor' || /curb/.test(s.id) || /back/.test(s.id)), floor = newSurface('room-floor', 'Bathroom floor', 'floor', inches(84), inches(60)), wall = newSurface('dry-wall', 'Dry wall', 'wall', inches(84), inches(48)), out = { ...newSurface('patio', 'Patio', 'floor', inches(84), inches(60)), outdoors: true };
  const base = newJob('made-up', 'Made up', 'in'), job: Job = { ...base, rules: rules ?? base.rules, surfaces: [...keep, floor] };
  return { job, pan: keep.filter(s => s.type === 'floor'), floor: [floor], wet: keep.filter(s => s.type === 'wall' && s.wet && !/niche|curb/.test(s.id)), wall: [wall], out: [out], outWall: [{ ...wall, id: 'patio-wall', name: 'Patio wall', outdoors: true }] };
}
/** Whether its maker lets a tile lie there. */
export function canLie(at: At, rules?: Job['rules']): (x: Cand) => boolean { const room = smallRoom(rules), on = surfacesAt(room, at); return x => suits(room.job, on, x); }
const surfacesAt = (r: Small, at: At): Surface[] => ({ shower: r.wet, tub: r.wet, wall: r.wall, floor: r.floor, 'shower floor': r.pan, outdoors: r.out })[at];

/** Names of faces with a relief that is not quiet, also where no word of it is drawn. */
const LIVELY = /\b(chevron|lattice|arabesque|chex|fluted|3d|dimensional|plateau|wave|relief|textured)\b/i;
/** The quiet tile for the walls that step back: pale, with a breath of the lead in it, plain, the same series first. */
function quietWall(c: Catalog, lead: Lead1, on: { job: Job; at: Surface[] }, not: Cand | null = null): { x: Cand; same: boolean } | null {
  const faces = [...lead.m?.motif?.colors ?? []].sort((a, b) => lab(b)[0] - lab(a)[0]), of = faces[0] && lab(faces[0])[0] > 82 ? faces[0] /* beside a print its palest color */ : lead.color, [l, a, b] = lab(of), strong = chroma(of), pale = l > 82, by = Math.min(strong > 12 ? 0.3 : 0.8, 8 / Math.max(1, strong)), want = pale ? of : strong < 6 ? hexOf([91, 0, 2.5]) /* beside black and gray a clean, soft white, not a bluish one */ : hexOf([88, a * by, b * by]), own = `${lead.p.maker}/${tileSeries(lead.p)}`, gloss = (lead.m?.finish ?? lead.p.face) === 'gloss', base = lead.m, busy = !!base && (hasFace(base) || !!lead.cand && spreadOf(lead.cand) > 12);
  // A white that leans to pink looks dirty beside a clean or greenish one, and more so beside green and blue.
  const [, ta, tb] = lab(of), offWhite = (hex: string) => { const [, p, q] = lab(hex); return pale ? Math.hypot(ta - p, tb - q) > 2 : ta < -3 && p > 1; };
  // Two whites are judged by a hair, so one whose color is only guessed from its name is taken only where nothing else is left.
  for (const guess of [false, true]) { let best: Cand | null = null, low = Infinity; for (const x of candidates(c)) {
    if (guessedOf(x.p, x.i) !== guess || x.small || x.m.shape !== 'rectangle' || hasFace(x.m) || x.kind === 'wood' || x.i === lead.i || lab(x.m.color)[0] < 78 || x.series === not?.series || !suits(on.job, on.at, x) || x.m.bumps && busy || LIVELY.test(x.p.name.split(',').slice(1).join())) continue;
    if (x.series === own && colorName(x.i) === colorName(lead.i) && base?.shape === 'rectangle') continue; // the same tile again is no second one
    const off = seen(want, x.m.color); if (off > 14 || fight(lead.color, x.m.color) || offWhite(x.m.color)) continue;
    const n = off * (pale ? 2.4 /* two whites side by side show the least step */ : 1.4) + Math.max(0, spreadOf(x) - 5) * (busy ? 1.2 : 0.6) - (x.series === own ? 9 : 0) + ((x.m.finish === 'gloss') === gloss ? 0 : 3) + (lead.cand && kinKind(lead.cand.kind, x.kind) ? 0 : x.kind === 'plain' ? 2 : 6) + (base?.shape === 'rectangle' ? Math.min(9, 4 * sizeOff(base, x.m)) : x.wide > 6.5 ? 5 : 0) + (x.m.bumps ? 12 : 0);
    if (n < low) { low = n; best = x; }
  }
  if (best) return { x: best, same: best.series === own }; }
  return null;
}
/** The tile of the wall in a clearly smaller size, for the niche. Nothing else: another shape, a print or a neighboring color in a niche was judged a mistake in most pictures. */
function accentOf(c: Catalog, lead: Lead1, on: { job: Job; at: Surface[] }): Cand | null {
  const m = lead.cand?.m, own = `${lead.p.maker}/${tileSeries(lead.p)}`, area = (x: Material) => x.size[0] * x.size[1]; if (!m || m.shape !== 'rectangle' || m.laidAs) return null;
  return candidates(c).filter(x => x.series === own && colorName(x.i) === colorName(lead.i) && x.m.shape === 'rectangle' && !x.m.laidAs && Math.min(x.wide, x.long) > 0.9 && area(x.m) < area(m) * 0.45 && x.m.finish === m.finish && colorGap(x.m.color, lead.color) < 5 && suits(on.job, on.at, x)).sort((a, b) => area(b.m) - area(a.m))[0] ?? null;
}

// ---- The second set ----
type Other = { floor?: Cand; pan?: Cand; wall?: Cand; metal?: Metal; why: { floor: string; pan: string; wall: string } };
/** The tile nearest to a color that fits, may lie there and is known by its maker's picture. A lively face counts against it: the tile that leads is the one that speaks. */
function nearest(c: Catalog, want: string, far: number, on: { job: Job; at: Surface[] }, fits: (x: Cand) => boolean, more: (x: Cand) => number = () => 0): Cand | null {
  let best: Cand | null = null, low = Infinity; for (const x of candidates(c)) { if (hasFace(x.m) && !WIDE_FLOOR(x) /* the clouds of stone and concrete are quiet */ || x.m.bumps || x.kind === 'wood' || guessedOf(x.p, x.i) || !fits(x) || seen(want, x.m.color) > far || !suits(on.job, on.at, x)) continue; const n = seen(want, x.m.color) + Math.max(0, spreadOf(x) - 4) * 0.7 + more(x); if (n < low) { low = n; best = x; } } return best;
}
/** Another direction, as good as the first: where that sets a warm ground against a color, this one stays in the color; where the first is quiet, this one has a contrast. Null where the catalog has no ground for it. */
function otherWay(c: Catalog, lead: Lead1, at: At, room: Small, first: { floor?: Mate; pan?: Mate; wall?: Mate; clay: boolean }): Other | null {
  const [l, a, b] = lab(lead.color), strong = chroma(lead.color), near = b < -5 && a > b * 0.7 ? 40 : b > 0 && a > -4 ? 28 : 10, neutral = strong < 7 || l > 80 && strong < 12, warm = b > 0 && a > -4, floorLead = at === 'floor' || at === 'shower floor', tone = (light: number, much: number) => { const by = Math.min(1, much / Math.max(1, strong)); return hexOf([light, a * by, b * by]); };
  const far = (x: Cand | null, m: Mate | undefined, least: number) => x && (!m?.color || seen(x.m.color, m.color) > least) ? x : null, matte = (x: Cand) => x.m.finish !== 'gloss', inTone = (x: Cand) => !fight(lead.color, x.m.color) && chroma(x.m.color) > Math.max(5, Math.min(strong, 20) * 0.42) && hueApart(lead.color, x.m.color) < near, turned = (x: Cand) => hueApart(lead.color, x.m.color) * 0.2;
  const wide = (want: string, most: number, fits: (x: Cand) => boolean = () => true, more?: (x: Cand) => number) => nearest(c, want, most, { job: room.job, at: room.floor }, x => WIDE_FLOOR(x) && matte(x) && !fight(lead.color, x.m.color) && fits(x), more), chip = (want: string, most: number, fits: (x: Cand) => boolean = () => true) => nearest(c, want, most, { job: room.job, at: room.pan }, x => PLAIN_CHIPS(x) && matte(x) && !fight(lead.color, x.m.color) && fits(x), x => (x.m.shape === 'hexagon' ? 0 : 1.5) + Math.hypot(lab(want)[1] - lab(x.m.color)[1], lab(want)[2] - lab(x.m.color)[2]) * 0.6);
  // Beside glazed tile the second wall is glazed, beside a floor it is a wall tile one likes to look at; tile of another thickness needs a trim where they meet.
  const upright = (want: string, most: number, fits: (x: Cand) => boolean = () => true, shiny = (lead.m?.finish ?? lead.p.face) === 'gloss', more: (x: Cand) => number = () => 0) => nearest(c, want, most, { job: room.job, at: at === 'wall' ? room.wall : room.wet }, x => x.m.shape === 'rectangle' && !x.small && x.i !== lead.i && !fight(lead.color, x.m.color) && !LIVELY.test(x.p.name.split(',').slice(1).join()) && fits(x), x => ((x.m.finish === 'gloss') === shiny ? 0 : 5) + (x.wide > 6.5 && (floorLead || lead.m?.shape !== 'rectangle' || Math.min(...lead.m.size) < 165) ? 6 : 0) + (!floorLead && x.m.thickness && lead.m?.thickness && Math.abs(x.m.thickness - lead.m.thickness) > 2 ? 4 : 0) + more(x));
  if (floorLead) {
    // Under white walls a floor speaks alone; the other way is a pale breath of its own warm color on them. Walls in a middle tone looked dull beside every floor, so there is no other way for a cold or black one.
    if (lead.m?.motif || !warm || strong < 7) return null; const by = Math.min(1, 14 / strong), wall = far(upright(hexOf([82, a * by, b * by]), 13, x => chroma(x.m.color) > 6 && lab(x.m.color)[0] > 77 && hueApart(lead.color, x.m.color) < 30, true), first.wall, 8); if (!wall) return null;
    const pan = far(chip(hexOf([82, lab(wall.m.color)[1] * 0.3, 11]), 14, x => lab(x.m.color)[2] > 6 /* beside clay a gray is dirty */), first.pan, 10);
    return { wall, ...pan && { pan }, why: { floor: '', wall: 'The other way: the walls take up a pale breath of the floor instead of staying white, so the room is softer and all of one color.', pan: 'For the other way: pale like the walls.' } };
  }
  const paleWall = () => far(upright('#ede7dc', 11, x => lab(x.m.color)[2] > 2.5 && lab(x.m.color)[1] > -1.5, true), first.wall, 4);
  // Only where the catalog has the color itself: a floor or wall that leans from green to blue spoils it, and it shows there sooner than within blue. A strong warm color all over smothers, and a darker ground makes a middle green drab: those keep a second ground of stone.
  if (!neutral && (warm ? strong < 18 : l < 50)) {
    // Tone on tone: the ground is the color itself, muted, and never blacker than the wall.
    for (const [light, much] of [[Math.min(62, Math.max(40, l - (l > 55 ? 14 : -4))), 15], [Math.min(70, Math.max(46, l + 6)), 11]]) {
      const floor = far(wide(tone(light, much), 14, inTone, turned), first.floor, 12); if (!floor) continue;
      const pan = far(chip(floor.m.color, 15, x => chroma(x.m.color) > 5 && hueApart(lead.color, x.m.color) < Math.max(near, 28) && chroma(x.m.color) < chroma(floor.m.color) + 8.5 /* no brighter than the ground beside it */), first.pan, 10), golden = b > Math.abs(a) * 2.2 /* a middle yellow is mud: its next step is butter */, wall = far(upright(golden ? tone(86, 20) : tone(74, 14), 13, inTone, undefined, x => 2 * turned(x)), first.wall, 7);
      return { floor, ...pan && { pan }, ...wall && { wall }, why: { floor: `The other way, tone on tone: the floor stays in the color of the wall, only quieter, where the first sets ${first.floor?.color && lab(first.floor.color)[2] > 6 ? 'warm sand' : 'a pale ground'} against it.`, pan: 'For tone on tone: the color goes on under foot.', wall: 'For tone on tone: a middle step of the same color, not a white.' } };
    }
  }
  if (!neutral) return null;
  if (l < 40) {
    // Beside black the first ground is warm; the other way is black and white.
    const floor = far(wide('#eeece6', 9, x => x.kind === 'marble' || x.kind === 'plain'), first.floor, 8), pan = far(chip('#eeece6', 9), first.pan, 8); if (!floor) return null;
    return { floor, ...pan && { pan }, metal: { family: 'nickel', why: 'silver with black and white, crisp instead of warm' }, why: { floor: 'The other way, black and white: a pale, cool floor, crisp where the first is warm.', pan: 'For black and white: the pale ground goes on.', wall: '' } };
  }
  if (l > 80 && !first.clay) {
    // White on quiet stone, or white on clay. The clay stays out of the shower where nothing small has its color.
    const floor = far(wide(warm || strong < 5 ? '#b3805f' : '#b89c7c', 17, x => chroma(x.m.color) > 14 && lab(x.m.color)[2] > lab(x.m.color)[1] * 1.15 /* clay, not old rose */), first.floor, 14); if (!floor) return null; const like = chip(floor.m.color, 9), pan = far(like ?? chip('#d9cdb8', 9), first.pan, 9);
    return { floor, ...pan && { pan }, metal: { family: 'bronze', why: 'dark and warm, with the clay floor' }, why: { floor: 'The other way, a warm contrast: a clay floor under the white, where the first stays pale all over.', pan: like ? 'For the warm contrast: the clay goes on in the shower.' : 'For the warm contrast: sand, between the white and the clay.', wall: '' } };
  }
  if (l > 80) {
    const floor = far(wide(hexOf([84, 1, 7]), 10), first.floor, 14), wall = paleWall(); if (!floor) return null; const pan = far(chip(floor.m.color, 9), first.pan, 9);
    return { floor, ...pan && { pan }, ...wall && { wall }, why: { floor: 'The other way, pale all over: light stone in place of the clay, so only the shape speaks.', pan: 'For the pale way: the light ground goes on.', wall: 'For the pale way: cream instead of white.' } };
  }
  // Stone and gray: the first runs on in one tone, so the other has one dark ground, and light on glazed cream walls.
  const floor = far(wide(hexOf([Math.max(34, l - 22), Math.max(1, a), Math.max(4, b)]), 13, x => lab(x.m.color)[2] > 1), first.floor, 16); if (!floor) return null; const pan = far(chip(floor.m.color, 11, x => Math.hypot(lab(x.m.color)[1] - lab(floor.m.color)[1], lab(x.m.color)[2] - lab(floor.m.color)[2]) < 3 /* two charcoals, one brown and one cold, miss each other */), first.pan, 10), wall = paleWall();
  return { floor, ...pan && { pan }, ...wall && { wall }, metal: { family: 'bronze', why: 'takes up the dark floor' }, why: { floor: 'The other way, light on dark: a deep, warm ground under the pale stone, where the first keeps one tone all over.', pan: 'For light on dark: the deep ground goes on.', wall: 'For light on dark: glazed cream, which catches the light that stone swallows.' } };
}

const WARM = 'Warm and pale like stone: takes the chill off a strong color.';
const roundish = (m: Material | null) => !!m && m.shape !== 'rectangle';
/** Everything round one tile. `rules`: those of the job, for its least slip number. */
export function goesWith(c: Catalog, lead: Lead1, at: At = 'shower', o: { rules?: Job['rules']; similar?: number } = {}): Set1 {
  const room = smallRoom(o.rules), here = surfacesAt(room, at), mates: Mate[] = [], none: string[] = [], warnings: string[] = [], all = candidates(c), by = new Map(all.map(x => [itemKey(x.p, x.i), x])), own = `${lead.p.maker}/${tileSeries(lead.p)}`;
  const add = (role: Role, x: { p: Product; i: Item }, color: string | null, why: string) => { if (!mates.some(m => m.role === role && m.i === x.i)) mates.push({ role, p: x.p, i: x.i, color, guessed: color !== null && role !== 'grout' && guessedOf(x.p, x.i), why }); };
  const floorLead = at === 'floor' || at === 'shower floor' || at === 'outdoors', wet = at === 'shower' || at === 'shower floor';

  // Its color on the wall of the made-up shower, in its own tile where that can be laid there, or else in a plain one in this color.
  let job = room.job, id = ''; const wall = room.wet[0], plain = all.find(x => x.m.shape === 'rectangle' && x.kind === 'plain' && !x.small && suits(job, room.wet, x))!, able = lead.cand && !lead.m?.laidAs ? lead.cand : null, from = able ?? plain, used = useProduct(job, c, from.p, from.i); job = used.job; id = used.id;
  if (!able) job = { ...job, materials: job.materials.map(m => m.id === id ? { ...m, color: lead.color, floors: lead.m?.floors ?? m.floors } : m) };
  const joint = inches(1 / 8), laid = job.materials.find(m => m.id === id)!, line = groutLineFor(job, c, joint)!, tones = tintedLike(lead.color, line.items.filter((i): i is Grout['i'] => !!i.color && lab(i.color)[0] < 86).map(i => ({ p: line, i, color: i.color }))), blend = groutFor(lead.color, 'blend', tones), soft = groutFor(lead.color, 'soft', tones);
  const set = cover(job, wall, laid, { grout: useGrout(blend?.i ?? line.items[0]), joint }); job = set.job;
  function useGrout(i: Item): string { const g = useProduct(job, c, line, i); job = g.job; return g.id; }
  const told: Lead = { surfaces: [wall.id], tones: [{ material: { ...laid, ...lead.m && { finish: lead.m.finish, motif: lead.m.motif } }, share: 1 }], foot: lead.color, footTile: laid, mean: lead.color }, metals = metalsFor(lead.color, { drawn: roundish(lead.m), marble: (lead.cand?.kind ?? tileLookOf(lead.p, lead.i)?.kind) === 'marble', outdoors: at === 'outdoors' }), pearl = lab(lead.color)[0] > 80 && chroma(lead.color) < 12;
  const ways = (['deep', 'calm', 'light'] as const).map(w => { try { return carry(job, c, w, told); } catch { return null; } }), of = (x: Carried | null, place: string) => { const p = x?.places.find(p => p.place === place); return p?.pick ? { x: by.get(p.pick)!, off: p.off } : null; };
  const strongLead = chroma(lead.color) > 9 && lab(lead.color)[0] < 75, dark = !strongLead && lab(lead.color)[0] < 40, stony: TileKind[] = ['limestone', 'travertine', 'stone', 'concrete'], ground = (want: string, kinds: TileKind[], /** Of another series than this one, and to be told from it by eye. */ not?: Cand): { x: Cand; off: number } | null => {
    const rows = all.filter(x => WIDE_FLOOR(x) && (!not || x.series !== not.series && colorGap(x.m.color, not.m.color) > 6) && kinds.includes(x.kind) && x.m.finish !== 'gloss' && !guessedOf(x.p, x.i) && spreadOf(x) < 9 && suits(room.job, room.floor, x)).map(x => ({ x, off: colorGap(want, x.m.color), n: colorGap(want, x.m.color) + Math.max(0, spreadOf(x) - 3) * 0.8 /* a lively floor quarrels with a wall that speaks */ + (x.kind === 'travertine' || x.kind === 'stone' ? 6 : 0) })).sort((a, b) => a.n - b.n);
    // Several are as good as the best: the tile that leads decides which, always the same for one tile, so that not every bathroom of a customer gets the same floor.
    const good = rows.filter((y, n) => y.off < 12 && y.n < rows[0].n + 3.5 && rows.findIndex(z => z.x.series === y.x.series) === n).slice(0, 4), turn = [...itemKey(lead.p, lead.i)].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 9973, 7);
    return good[turn % good.length] ?? null;
  };
  // Warm ground under a clear or dark color; which one goes by the wall, or every shower would get the same sand.
  const [sandOf, otherOf] = lab(lead.color)[2] > 5 && lab(lead.color)[1] > 0 ? ['#d8ccba', '#b7a68f'] : lab(lead.color)[1] < -3 && lab(lead.color)[2] > -5 ? ['#cdbfa8', '#e0d7c8'] : ['#d6cab6', '#b9a88f'], warmFirst = strongLead || dark ? ground(sandOf, stony) : null, warmNext = warmFirst ? ground(otherOf, stony, warmFirst.x) : null, clayGround = pearl && roundish(lead.m) && at !== 'outdoors' ? ground('#a9714f', ['plain', 'handmade', ...stony]) : null;
  // Beside caramel and clay a middle gray looks cold and like a leftover: there the ground is warm as well.
  const [, , warmth] = lab(lead.color), cold = (hex: string) => { const [l, , b] = lab(hex); return clayGround ? l < 90 && b < 7 : dark ? l > 45 && l < 85 && b < 4 : l < 82 && (chroma(lead.color) > 20 && warmth > 14 ? b < (l < 76 ? 11 : 8) : warmth > 3 && chroma(lead.color) < 20 && b < (warmth > 8 && chroma(lead.color) > 9 && lab(lead.color)[1] > -2 ? 5 : -0.5) /* sand on gray looks dirty */); };
  const good = (y: { x: Cand; off: number } | null) => y?.x && !fight(lead.color, y.x.m.color) && !cold(y.x.m.color) ? y : null;
  // One tile in all its sizes is the surest family: its own small sheet under foot, and the tile itself on the floor.
  const kin = (fits: (x: Cand) => boolean, on: Surface[]) => all.filter(x => x.series === own && fits(x) && colorName(x.i) === colorName(lead.i) && suits(room.job, on, x) && colorGap(x.m.color, lead.color) < 8).sort((a, b) => Number(b.m.dcof !== null) - Number(a.m.dcof !== null))[0];

  // Two grays under foot that are not the same look like a mistake: the quiet shower floor follows the bathroom floor.
  const panLike = (f: Mate): { x: Cand; off: number } | null => {
    const [x] = all.filter(x => PLAIN_CHIPS(x) && x.m.finish !== 'gloss' && !hasFace(x.m) && suits(room.job, room.pan, x)).map(x => ({ x, off: colorGap(x.m.color, f.color!) , n: seen(x.m.color, f.color!) - (x.series === `${f.p.maker}/${tileSeries(f.p)}` && colorName(x.i) === colorName(f.i) ? 6 : 0) + (guessedOf(x.p, x.i) ? 4 : 0) + (x.m.shape === 'hexagon' ? 0 : 1.5) })).sort((a, b) => a.n - b.n);
    const [, a, b] = lab(f.color!), tint = x ? Math.hypot(a - lab(x.x.m.color)[1], b - lab(x.x.m.color)[2]) : 0; return x && x.off < 7 && tint < 2.5 ? x : null;
  };
  if (!floorLead) {
    const self = lead.cand && WIDE_FLOOR(lead.cand) && suits(room.job, room.floor, lead.cand) ? lead.cand : kin(WIDE_FLOOR, room.floor), deep = good(of(ways[0], 'floor')), calm = good(of(ways[1], 'floor')), light = good(of(ways[2], 'floor'));
    const stone = self ? null : warmFirst, next = self ? null : clayGround ? ground('#d3c6b2', stony) : warmNext, at0 = (y: { x: Cand } | null) => !!y && !!panLike({ role: 'floor', p: y.x.p, i: y.x.i, color: y.x.m.color, guessed: false, why: '' });
    if (self) add('floor', self, self.m.color, self === lead.cand ? 'The same tile runs on over the floor.' : 'The same tile in a floor size.');
    const soft = pearl && !clayGround ? ground(hexOf([86, lab(lead.color)[1] * 0.6, lab(lead.color)[2] + 1.5]), ['marble', ...stony]) : null, tintOff = (x: Cand) => Math.hypot(lab(x.m.color)[1] - lab(lead.color)[1], lab(x.m.color)[2] - lab(lead.color)[2]), palest = light ?? calm, /* a greenish or bluish white under a warm one looks dirty */ quiet = lab(lead.color)[0] > 80 ? soft && (!palest || tintOff(palest.x) > 2 && tintOff(soft.x) < tintOff(palest.x)) ? soft : palest : calm ?? deep ?? light, /* the ground that has a shower floor to go with it comes first */ first = clayGround ?? (stone && at0(stone) ? stone : quiet); if (first && !(self && colorGap(self.m.color, first.x.m.color) < 12)) add('floor', first.x, first.x.m.color, first === clayGround ? 'Clay under white: warm, and it takes up the clay of the joints.' : first === stone ? WARM : 'A quiet ground with a breath of the wall in it.');
    if (!self) { const second = [next, first === stone ? quiet : stone, deep, light].find(y => y && first && colorGap(y.x.m.color, first.x.m.color) > (y === next ? 6 : 12)) ?? (first ? null : stone); if (second) add('floor', second.x, second.x.m.color, second === next ? lab(second.x.m.color)[0] > lab(first!.x.m.color)[0] ? 'The other way, paler: a lighter stone, so the room is more open.' : 'The other way, deeper: a darker stone, so the room is more grounded.' : second === stone ? WARM : second === quiet ? 'A quiet ground with a breath of the wall in it.' : second === deep ? 'Darker and grounded, for more depth.' : 'Paler, for a small room.'); }
    // Pale stone from wall to wall looks flat: one darker ground gives the room its depth.
    if (self && !mates.some(m => m.role === 'floor' && m.i !== self.i)) { const under = [deep, calm].find(y => y && colorGap(y.x.m.color, self.m.color) > 14); if (under) { add('floor', under.x, under.x.m.color, 'Darker, so pale walls do not look flat.'); if (pearl && self.kind === 'marble') mates.unshift(mates.pop()!); } }
  }
  if (at === 'floor') {
    const same = kin(x => CHIPS(x) && PLAIN_CHIPS(x), room.pan), self = lead.cand && CHIPS(lead.cand) && suits(room.job, room.pan, lead.cand) ? lead.cand : null, deep = good(of(ways[0], 'pan')), close = !!deep && deep.off < 8 && !guessedOf(deep.x.p, deep.x.i) /* nearly the same is worse than clearly another */, y = close ? deep : good(of(ways[2], 'pan'));
    if (self) add('pan', self, self.m.color, 'The floor runs on into the shower.'); else if (same) add('pan', same, same.m.color, 'The same tile in its own small sheet.'); else if (y) add('pan', y.x, y.x.m.color, close ? 'In the color of the floor, so it runs on into the shower.' : 'Pale like the walls: nothing in the color of the floor may lie there, and nearly the same would look like a mistake.');
    else { const pale = nearest(c, '#e6e1d8', 12, { job: room.job, at: room.pan }, x => PLAIN_CHIPS(x) && x.m.finish !== 'gloss'); if (pale) add('pan', pale, pale.m.color, 'Pale like the walls: nothing in the color of the floor may lie there.'); }
  }
  if (wet && at !== 'shower floor') {
    const same = kin(x => CHIPS(x) && PLAIN_CHIPS(x), room.pan), deep = good(of(ways[0], 'pan')), light = good(of(ways[2], 'pan')), close = !!deep && deep.off < 8 && chroma(deep.x.m.color) < chroma(lead.color) + 5 /* a brighter blue under navy is another blue */, base = mates.find(m => m.role === 'floor' && m.p !== lead.p && `${m.p.maker}/${tileSeries(m.p)}` !== own), under = base && panLike(base), calm = under ?? good(of(ways[1], 'pan'));
    if (same) add('pan', same, same.m.color, 'The same tile in its own small sheet, so wall and floor are one.');
    else if (close) add('pan', deep.x, deep.x.m.color, 'It takes up the color of the wall, so the edge between them disappears.');
    const other = (lab(lead.color)[0] > 70 ? [light, calm] : [calm, light]).find(y => y && colorGap(y.x.m.color, mates.find(m => m.role === 'pan')?.color ?? '#000000') > 12); if (other) add('pan', other.x, other.x.m.color, other === light ? 'Paler: keeps a small shower open.' : under ? under.x.series === `${base!.p.maker}/${tileSeries(base!.p)}` ? 'The bathroom floor in its own small sheet, so the ground is one and the wall speaks.' : 'In the color of the bathroom floor, so the ground is one and the wall speaks.' : 'Quieter, so the wall alone speaks.');
    // The color of the wall under foot where it only nearly exists comes second, and says so.
    if (deep && !close && deep.off <= FAR && !same && !mates.some(m => m.role === 'pan')) add('pan', deep.x, deep.x.m.color, 'The nearest to the color of the wall that may lie there, a step off it: hold both samples together.');
    // A bright or black wall that runs on under foot is a cave: there the quiet ground is named first.
    const pans = mates.filter(m => m.role === 'pan'); if (pans.length > 1 && close && (dark || chroma(lead.color) > 30)) mates.push(...mates.splice(mates.indexOf(pans[0]), 1));
    if (!pans.length && !mates.some(m => m.role === 'pan')) none.push('No shower floor in the catalog comes near this color and may lie there.');
  }
  const second = at === 'outdoors' ? null : quietWall(c, lead, { job: room.job, at: at === 'wall' ? room.wall : room.wet });
  if (second) add('wall', second.x, second.x.m.color, floorLead ? 'Pale and plain in the same family, so the floor speaks.' : second.same ? 'The plain, paler tile of the same series: lets one wall speak.' : 'Pale and plain in the same family, for the walls that step back.');
  const third = floorLead && second ? quietWall(c, lead, { job: room.job, at: room.wet }, second.x) : null; if (third) add('wall', third.x, third.x.m.color, 'Another white, from another series: the same direction, for another touch of light and size.');
  if (!second && at !== 'outdoors') none.push('No quiet wall tile in this family.');
  if (at === 'shower' || at === 'tub') {
    add('niche', lead, lead.color, 'The wall tile runs on into it: the calmest niche.');
    const x = accentOf(c, lead, { job: room.job, at: room.wet }); if (x) add('niche', x, x.m.color, 'The same tile, smaller: seen, and nothing falls out of the wall.');
  }
  if (at === 'outdoors') {
    const pool = all.filter(x => !x.small && x.i !== lead.i && !guessedOf(x.p, x.i) && !fight(lead.color, x.m.color) && x.kind !== 'wood' && !cold(x.m.color) && suits(room.job, room.out, x)), [l] = lab(lead.color), hue = (x: Cand) => { const [, p, q] = lab(x.m.color), [, a, b] = lab(lead.color); return Math.hypot(a - p, b - q); };
    const other = kin(x => !x.small && !!lead.m && sizeOff(lead.m, x.m) > 0.4, room.out); if (other) add('floor', other, other.m.color, 'The same tile in another size, for a pattern of two sizes or for steps.');
    const near = (l0: number) => pool.filter(x => x.wide > 5 && Math.abs(lab(x.m.color)[0] - l) > 12).map(x => ({ x, n: Math.abs(lab(x.m.color)[0] - l0) + 1.5 * hue(x) + Math.max(0, spreadOf(x) - 8) - (x.series === own ? 8 : 0) - (x.p.maker === lead.p.maker ? 2 : 0) })).sort((a, b) => a.n - b.n)[0];
    const deep = l > 38 ? near(l - 24) : undefined, pale = l < 76 ? near(Math.min(84, l + 24)) : undefined; if (deep && deep.n < 22) add('floor', deep.x, deep.x.m.color, 'Darker, for a border, the edge of steps or a second level.'); if (pale && pale.n < 22) add('floor', pale.x, pale.x.m.color, 'Paler and cooler under bare feet, for the part in the sun.');
    // For the wall of a planter, bench or outdoor kitchen.
    const [up] = all.filter(x => x.m.shape === 'rectangle' && x.wide < 9 && !x.small && x.i !== lead.i && !guessedOf(x.p, x.i) && x.kind !== 'wood' && !cold(x.m.color) && !fight(lead.color, x.m.color) && suits(room.job, room.outWall, x)).map(x => ({ x, n: hue(x) * 1.4 + Math.abs(lab(x.m.color)[0] - (l > 62 ? l - 8 : l + 22)) * 0.6 + (x.long / x.wide > 1.8 ? 0 : 5) })).sort((a, b) => a.n - b.n);
    if (up && up.n < 24) add('wall', up.x, up.x.m.color, 'For a planter, a bench or the wall of an outdoor kitchen, in the same family.');
  }
  if (at === 'shower' || at === 'tub') {
    const curb = at === 'shower' ? good(of(ways[0], 'curb')) : null; if (curb) add('curb', curb.x, curb.x.m.color, 'Sawn into strips as wide as the curb, one row, so it looks like one stone.');
  }
  if (!floorLead) {
    const trims = c.products.filter(p => p.kind === 'tile-trim' && p.maker === lead.p.maker && tileSeries(p).toLowerCase() === tileSeries(lead.p).toLowerCase()), item = trims.flatMap(p => p.items.map(i => ({ p, i }))).filter(t => /bullnose|quarter|pencil|jolly/i.test(t.i.name)).sort((a, b) => Number(colorName(b.i) === colorName(lead.i)) - Number(colorName(a.i) === colorName(lead.i)))[0];
    if (item && (colorName(item.i) === colorName(lead.i) || /^(bullnose|quarter|pencil|jolly)/i.test(item.i.name))) add('trim', item, null, colorName(item.i) === colorName(lead.i) ? 'Its own trim in this color.' : 'Its own trim; order it in the color of the tile.');
    const thick = lead.m?.thickness ?? 0, all = trimFits(c, thick, false);
    metals.forEach(({ family }, n) => {
      const word = new RegExp(family, 'i'), best = (r: RegExp) => (a: typeof all[0], b: typeof all[0]) => Number(r.test(b.p.name)) - Number(r.test(a.p.name)), by = best(/jolly|schiene/i), edge = all.filter(t => finishIn(t.i, family)).sort((a, b) => by(a, b) || Number(word.test(b.i.name)) - Number(word.test(a.i.name)) || Number(/satin|brushed/i.test(b.i.name)) - Number(/satin|brushed/i.test(a.i.name)) || a.high - b.high)[0];
      if (edge) add('edge', edge, null, n ? 'The same edge in the other metal.' : 'Ends the tile at open edges and round the niche.'); else if (thick && !n) none.push(`No metal edge in ${FAMILIES[family].toLowerCase()} for tile this thick.`);
    });
  }
  // The joint: shapes want their outline to show softly, bricks do not. Pale shapes may be drawn in a warm clay: the design its owner graded best was one.
  const shaped = roundish(lead.m), clear = dark ? groutFor('#7a7067', 'blend', line.items.filter((i): i is Grout['i'] => !!i.color).map(i => ({ p: line, i, color: i.color! }))) : null /* on black a soft joint is not seen at all */, first = shaped ? clear ?? soft : blend; if (first) add('grout', first, first.i.color, shaped ? 'Shows the shape softly.' : colorGap(lead.color, first.i.color) > 16 ? 'No grout has this color; a quiet neutral as deep as the tile.' : 'Blends in, so the color speaks.');
  if (shaped && pearl) { const clay = line.items.filter(i => i.color).sort((a, b) => colorGap(a.color!, '#b08d6e') - colorGap(b.color!, '#b08d6e'))[0]; if (clay && clay !== first?.i) add('grout', { p: line, i: clay }, clay.color, 'Warm clay draws every outline.');
    if (clayGround) mates.push(...mates.splice(mates.findIndex(m => m.role === 'grout'), 1)); } // with the clay floor the clay joint comes first: the two belong together
  else if (shaped && blend && blend.i !== first?.i) add('grout', blend, blend.i.color, 'Blends in, for one calm surface.');

  // The second of each place together is one other direction. What was a runner-up before goes; the same tile in another size stays the surest family and is no runner-up.
  if (at !== 'outdoors') {
    const firstOf = (r: Role) => mates.find(m => m.role === r), other = otherWay(c, lead, at, room, { floor: firstOf('floor'), pan: firstOf('pan'), wall: firstOf('wall'), clay: !!clayGround });
    if (other) for (const role of ['floor', 'pan', 'wall'] as const) {
      const x = other[role]; if (!x || role === 'pan' && !(wet && at !== 'shower floor' || at === 'floor')) continue;
      const [top, ...rest] = mates.filter(m => m.role === role); mates.splice(0, mates.length, ...mates.filter(m => !rest.includes(m) || m.i === lead.i && m !== top)); if (x.i === top?.i) continue;
      mates.push({ role, p: x.p, i: x.i, color: x.m.color, guessed: false, why: other.why[role], other: true });
    }
    // The shower floor goes with the ground it lies beside, in the second set too.
    if (!other && at === 'shower') { const [f1, f2] = mates.filter(m => m.role === 'floor'), [p1, p2] = mates.filter(m => m.role === 'pan'), like = f2 && f2.i !== lead.i && f1.i !== lead.i ? panLike(f2) : null; if (like && p1 && !p2 && colorGap(p1.color!, like.x.m.color) > 6) add('pan', like.x, like.x.m.color, 'With the other bathroom floor, in its color.'); }
    if (other?.metal && other.metal.family !== metals[0].family) { metals[1] = other.metal; }
  }

  warnings.push(...against(c, lead, room, at));
  if (!floorLead && lead.m?.thickness) for (const [n, m] of mates.filter(m => m.role === 'wall').entries()) { const thick = by.get(itemKey(m.p, m.i))?.m.thickness ?? 0, near = Math.abs(thick - lead.m.thickness); if (thick && near > 2) warnings.push(`${n ? 'The other second wall tile' : 'The second wall tile'} is ${near.toFixed(0)} mm ${thick > lead.m.thickness ? 'thicker' : 'thinner'}: keep them on separate walls or level them with a trim.`); }
  return { lead, at, similar: similarTo(c, lead, { job: room.job, at: here }, o.similar ?? 4), mates, metals, warnings, none };
}

/** A lead as suggest.ts wants it, also where that leaves it out because of its print. */
const asCand = (lead: Lead1): Cand | null => { const m = lead.cand?.m ?? lead.m; return lead.cand ?? (m && { p: lead.p, i: lead.i, m, kind: tileLookOf(lead.p, lead.i)?.kind ?? 'plain', long: Math.max(...m.size) / 25.4, wide: Math.min(...m.size) / 25.4, series: '', called: '', small: lead.p.kind === 'mosaic', out: false }); };
export const mayLie = (lead: Lead1, can: (x: Cand) => boolean): boolean => { const x = asCand(lead); return !!x && can(x); };
/** Where a tile cannot go, each with its reason; the place it is meant for first, in capitals. */
export function against(c: Catalog, lead: Lead1, room: Small = smallRoom(), at: At = 'shower'): string[] {
  const out: string[] = [], x = lead.cand; if (!lead.m) out.push(`CANNOT BE DRAWN: ${whyNotLaid(lead.p, lead.i)}. Its color can still lead.`);
  const m = x?.m ?? lead.m; if (!m) return out;
  const like = asCand(lead)!, why = (k: At) => speaksAgainst(room.job, surfacesAt(room, k), like);
  const here = why(at); if (here) out.push(`NOT FOR THE ${AT[at].toUpperCase()}: ${here}.`);
  const rest = new Map<string, string[]>(); for (const k of ['shower', 'floor', 'shower floor', 'outdoors'] as At[]) { if (k === at || at === 'tub' && k === 'shower') continue; const w = why(k); if (w) rest.set(w, [...rest.get(w) ?? [], AT[k]]); }
  for (const [w, places] of rest) out.push(`Not on ${places.join(' or ')}: ${w}.`);
  const mate = mateOf(c.products, lead.p); if (mate) { const i = mate.items.find(i => colorName(i) === colorName(lead.i)); out.push(`Laid only together with ${/cross/.test(mate.name) ? 'its cross' : 'its star'}: {"product": "${mate.id}"${i ? `, "item": "${i.sku ?? i.name}"` : ''}}.`); }
  if (x === null && lead.m && lead.m.motif) { if (!patterned([{ product: lead.p, items: [lead.i] }], 'any')[0]?.named) out.push('Its print is drawn in a likeness of our own: show the maker’s picture of it.'); }
  else if (x === null && lead.m) out.push('Its pattern or color is not drawn as its maker has it: the picture shows a stand-in.');
  if (!m.thickness) out.push('Its thickness is not known: measure it before choosing trim.');
  return out;
}
