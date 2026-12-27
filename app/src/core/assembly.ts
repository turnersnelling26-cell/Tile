// The build-up behind the tile: from studs or subfloor out to the sealant, one maker's system at a time, in real products of the catalog and in the
// amounts the drawing asks for. What the drawings count becomes a material; what is bought by the piece becomes a part that is counted from the drawing.
//
// Which product goes where is our reading of what each maker says about it, kept in one place (`lay` below) so that it can be checked. Every fact about a
// product comes from the catalog with its page. What the catalog does not hold is said to be missing, never made up.
import { areaMm2, lengthMm, type Item, type Kind, type Product } from './catalog.ts';
import { atDrain, GROUP_WORDS, inGroups, liveParts, packsFor, stoneFace, workGroups } from './amounts.ts';
import { bases, SHORT, trayWay } from './base.ts';
import { BOARD_RULES, overheadOf } from './boards.ts';
import { curbCuts, curbRuns, slantedCorners } from './curbs.ts';
import { bounds, rect, type Ring } from './geometry.ts';
import { smallOnMat } from './checks.ts';
import { groutBeside, sealAll } from './edges.ts';
import { HEAT_RULES, heatsOf, withMat } from './heat.ts';
import { hasSteam, STEAM, steamFound } from './steam.ts';
import { cutFrom, newId, withoutMaterial, type Build, type Counts, type Group, type Job, type Material, type NOTCHES, type Opening, type Part, type Surface } from './job.ts';
import { matchingSealants } from './grouts.ts';
import { asMaterial, asPart, coverageOf, groutLitres, isListPrice, itemName, KIND_NAMES, listPartPrice, sourceLine, type Catalog } from './products.ts';
import { readyCounts } from './fitted.ts';
import { READY_SEATS, seatCounts, seatFix, seatHangs, seatKinds } from './seats.ts';
import { flangeSize, readyIn, READY_NICHES } from './niches.ts';
import { edgeAt, meetings, sidesOf, withEdge } from './sides.ts';
import { floorBeds, floorDrains } from './floorDrain.ts';
import { isHalf, jobTakeoff } from './takeoff.ts';
import { facesOf, laySheets, WET_RULES } from './wet.ts';
import { layoutSurface } from './layout.ts';
import { usedBy } from './library.ts';
import { SYSTEM_NAMES } from './words.ts';
import { isCeiling, toRoom } from './surface.ts';
import { formatCut, formatLength, inches, tidy } from './units.ts';

export type System = Build['system'];
export const SYSTEM_ABOUT: Record<System, string> = {
  schluter: 'KERDI sheet and foam board, DITRA mat, ready trays, curbs and drains', laticrete: 'HYDRO BAN board and liquid membrane, STRATA_MAT, matching grout and silicone',
  custom: 'Cement board with RedGard, uncoupling mat, matching grout and silicone', mapei: 'Cement board with Mapelastic AquaDefense, matching grout and silicone',
};
export const BASE_WORDS: Record<Build['walls'], string> = { studs: 'Bare studs', drywall: 'Drywall that stays', 'cement-board': 'Cement board that is up', concrete: 'Concrete or masonry' };
export const FLOOR_WORDS: Record<Build['floor'], string> = { wood: 'Plywood or OSB', concrete: 'Concrete' };
export const PAN_WORDS: Record<Build['pan'], string> = { tray: 'Ready foam tray, if one fits', mortar: 'Sloped mortar bed' };
export const GROUT_WORDS: Record<Build['grout'], string> = { keep: 'Keep the grout of the job', custom: 'Custom Prism', laticrete: 'LATICRETE PERMACOLOR', mapei: 'MAPEI Ultracolor Plus FA' };

const GROUTS = { custom: 'custom-prism', laticrete: 'laticrete-permacolor', mapei: 'mapei-ultracolor-plus-fa' };
/** The grout a build-up asks for, as a product of the catalog; null when the grout of the job stays. */
export const groutOf = (build: Pick<Build, 'grout' | 'groutLine'>): string | null => build.groutLine ?? (build.grout === 'keep' ? null : GROUTS[build.grout]);
/** Grouts to choose from: every line of the catalog with a real range of colors. */
export const groutLines = (c: Catalog): Product[] => c.products.filter(p => (p.kind === 'grout' || p.kind === 'epoxy-grout') && p.items.filter(i => i.color).length >= 8).sort((a, b) => a.maker.localeCompare(b.maker) || a.name.localeCompare(b.name));

/** What to start from for a job: its last choice, or bare studs and a wood floor. */
export const startBuild = (job: Job): Build => job.build ?? {
  system: 'schluter', walls: 'studs', dryWalls: 'drywall', floor: 'wood', pan: 'tray', studs: inches(16), picks: [], skip: [],
  grout: job.materials.some(m => m.type === 'grout' && !m.product && job.layers.some(l => l.grout === m.id)) ? 'custom' : 'keep',
};

export type Choice = { product: string; item: string; name: string };
export type Line = {
  role: string; /** What it does, in the words of the trade. */ does: string; on: Group[]; /** Why this one. */ why: string;
  /** Null when the catalog has nothing for it. */ product: Product | null; item: Item | null;
  /** The material or part of the job it became; empty when it is missing or left out. */ id: string; part: boolean;
  /** Where the product was read. */ source: string; /** Others that do the same. */ others: Choice[]; skipped: boolean; /** Has to be looked at by a person. */ check: string;
};
export type Plan = { job: Job; lines: Line[]; /** Things that do not go together, or that the drawing has otherwise. */ warnings: string[]; /** Kinds of surface it is for. */ groups: Group[]; /** The drain as the chosen grate is, where it is drawn otherwise. */ drain: { surface: string; opening: string; outline: Ring } | null; /** Whether this maker has ready trays for this drain, so that tray or mortar bed is a choice. */ trays: boolean; /** Swaps that were not taken, because the product does something else. */ refused: { role: string; text: string }[] };

/** Our own starting values, for the user to confirm: the least thickness of a mortar bed at the drain, and the trowel for a tile whose longest side is up to so many inches.
 *  Whether a trowel gives enough contact can only be seen by lifting a tile. */
/** Width of the usual KERDI-BAND, 5 in. */
const BAND_MM = 125, WIDE_BAND_MM = 185, BED_MM = inches(1.25), TROWELS: [number, Notch][] = [[8, '1/4 x 1/4'], [15, '1/4 x 3/8'], [Infinity, '1/2 x 1/2']];
export type Notch = typeof NOTCHES[number];
/** How the data sheets write each trowel, and how it is called here. */
export const NOTCH_WORDS: Record<Notch, string> = { '1/4 x 1/4': '1/4 x 1/4 in square', '1/4 x 3/8': '1/4 x 3/8 in square', '1/2 x 1/2': '1/2 x 1/2 in square', '3/4': '3/4 in U-notch' };
const NOTCH_IN_SHEET: Record<Notch, RegExp> = { '1/4 x 1/4': /1\/4 x 1\/4/, '1/4 x 3/8': /1\/4 x 3\/8/, '1/2 x 1/2': /1\/2 x 1\/2/, '3/4': /3\/4 (x 9\/16|in trowel)/ };
export const TROWEL_SIZES = ['Tile up to 8 in', 'Tile up to 15 in', 'Longer tile'] as const;
export const startTrowels = (): [Notch, Notch, Notch] => [TROWELS[0][1], TROWELS[1][1], TROWELS[2][1]];
/** The least and most tile for which a KERDI-LINE frame is made comes from its facts: "1/8\" to 9/16\"". */
const rangeOf = (p: Product): [number, number] | null => { const m = /^(\S+?"?) .*?to (\S+?"?)(?: |$)/.exec((p.facts.find(f => f.label === 'Tile thickness')?.value ?? '').replace(/\s*\([^)]*\)/g, '')); try { return m ? [lengthMm(m[1].replace(/"?$/, ' in')), lengthMm(m[2].replace(/"?$/, ' in'))] : null; } catch { return null; } };
const factOf = (p: Product, label: string) => p.facts.find(f => f.label === label)?.value;
const rgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), light = (c: string) => { const [r, g, b] = rgb(c); return (3 * r + 6 * g + b) / 10; };
const apart = (a: string, b: string) => { const [p, q] = [rgb(a), rgb(b)]; return Math.hypot(...p.map((v, i) => v - q[i])); };
const sizeMm = (i: Item): [number, number] => [lengthMm(i.size![0]), lengthMm(i.size![1]!)];
const keyOf = (p: Product, i: Item): Choice => ({ product: p.id, item: i.sku ?? i.name, name: itemName(p, i) });

type Want = [product: string, fits?: (i: Item) => boolean, better?: (a: Item, b: Item) => number];
// What each maker's system uses, as ids of the catalog. An empty list means that the catalog has nothing for it yet, and the plan says so.
const LIQUID: Record<Exclude<System, 'schluter'>, string> = { laticrete: 'laticrete-hydro-ban', custom: 'custom-redgard', mapei: 'mapei-aquadefense' };
const BANDS: Record<Exclude<System, 'schluter'>, Want> = { laticrete: ['laticrete-waterproofing-fabric', i => i.size?.[1] === '6 in'], custom: ['custom-membrane-mesh'], mapei: ['mapei-reinforcing-fabric', i => i.size?.[1] === '6 in'] };
/** The sheet each maker has for steam rooms (steam.ts). MAPEI: none was read. */
const STEAM_SHEETS: Record<System, string | null> = { schluter: 'schluter-kerdi-ds', laticrete: 'laticrete-hydro-ban-sheet', custom: 'custom-redgard-fabric', mapei: null };
/** HYDRO BAN Sealing Tape, 5 in wide, in the roll that leaves least over. */
const steamBand = (need: number): Want => ['laticrete-hydro-ban-sheet-tape', i => i.size?.[1] === '125 mm', packFor(need, i => lengthMm(i.size![0]))];
/** What kind of product does the work of a role, so that a sheet cannot stand in for a board. The first that fits counts. */
const ROLE_KINDS: [RegExp, Kind[]][] = [
  [/mortar/, ['mortar', 'epoxy-mortar']], [/-board$/, ['board']], [/screws$/, ['fastener']], [/membrane$/, ['waterproof-sheet', 'waterproof-liquid']], [/-mat$/, ['uncoupling']], [/^tray$/, ['tray']], [/^(floor-)?bed$/, ['leveler', 'mortar']], [/^(floor-)?drain$/, ['drain']], [/^(floor-)?grate$/, ['grate']],
  [/^curb$/, ['curb']], [/tape$|band/, ['band']], [/corners$/, ['corner']], [/seals$/, ['seal']], [/^grout/, ['grout', 'epoxy-grout']], [/sealant/, ['sealant']], [/^sealer$/, ['sealer']], [/^ready-niche/, ['niche']], [/^ready-seat/, ['bench']],
];
const TAPES = ['fibatape-cement-board', 'usg-durock-tape'];
const BOARD_SCREWS: Want[] = [['backer-on-rock-on-screws', i => /1-1\/4/.test(i.name)], ['buildex-rock-on-screws', i => /1-1\/4/.test(i.name)], ['usg-durock-screws-wood', i => /1-1\/4/.test(i.name)], ['buildex-backer-on-screws']];
/** Cement boards that can go on studs or a wood floor whatever the system, because its membrane goes over them: product of the catalog, thickness on walls, thickness on floors. */
export const CEMENT_BOARDS: Record<string, [string, RegExp, RegExp]> = { 'hardie-backer': ['HardieBacker', /^500/, /^1\/4 in/], 'usg-durock': ['USG Durock', /^1\/2 in/, /^1\/4 in/], 'custom-wonderboard-lite': ['WonderBoard Lite', /^7\/16 in/, /^1\/4 in/] };
/** All boards that can be asked for by name. GoBoard is foam and waterproof itself once its joints and screws are sealed, so no membrane goes over it. */
export const BOARDS: typeof CEMENT_BOARDS = { ...CEMENT_BOARDS, 'jm-goboard': ['GoBoard', /^1\/2 in/, /^1\/4 in/] };
const BOARD_ORDER = (system: System): string[] => system === 'custom' ? ['custom-wonderboard-lite', 'usg-durock', 'hardie-backer'] : ['usg-durock', 'custom-wonderboard-lite', 'hardie-backer'];

/** Sorts packs for a need: the one that leaves the least over with up to three of it comes first, then the larger ones. */
/** Penetrating sealers for stone; the first is the one the app takes. */
export const SEALERS = ['aqua-mix-sealers-choice-gold-pf', 'aqua-mix-penetrating-sealer', 'tilelab-surfacegard', 'laticrete-stonetech-bulletproof-sealer', 'laticrete-stonetech-heavy-duty-sealer', 'laticrete-stonetech-impregnator-pro-sealer', 'laticrete-stonetech-enhancer-pro-sealer'];
const packFor = (need: number, holds: (i: Item) => number | null) => {
  const rank = (i: Item): [number, number] => { const h = holds(i) ?? 0, n = h ? Math.ceil(need / h - 1e-6) : Infinity; return n <= 3 ? [0, n * h - need] : [1, -h]; };
  return (a: Item, b: Item) => { const [p, q] = [rank(a), rank(b)]; return p[0] - q[0] || (Math.abs(p[1] - q[1]) > 1e-6 ? p[1] - q[1] : (holds(b) ?? 0) - (holds(a) ?? 0)); };
};

/** Works the build-up out and puts it into a copy of the job. What an earlier run put in is taken out first, so it can be run again with other choices. */
export function assemble(start: Job, c: Catalog, build: Build): Plan {
  const before = new Set([...start.surfaces.flatMap(s => s.waterproofing ?? []), ...start.layers.flatMap(l => l.mortar ?? [])]);
  const steam = hasSteam(start), refused: Plan['refused'] = []; let job: Job = { ...start, build, parts: start.parts.filter(p => !p.role || isHalf(p)) };
  const w = workGroups(job), lines: Line[] = [], warnings: string[] = [], had = new Map(start.parts.filter(p => p.role).map(p => [`${p.role}/${p.product}/${p.sku}`, p]));
  const has = (...g: Group[]) => g.some(x => w.groups.get(x)?.length), len = (n: number) => formatLength(n, job.units), count = (x: Omit<Counts, 'per' | 'less'> & Partial<Counts>, per = 1): number => packsFor(job, { per, less: 0, ...x }, w);
  const only = (...g: Group[]) => g.filter(x => has(x)), groups = only('pan', 'curb', 'wet-walls', 'niches', 'ready-niches', 'seats', 'ready-seats', 'floors', 'dry-walls', 'outdoors');

  /** What the user picked for a role, unless it is a product that does something else. */
  function suited(role: string, does: string, own: Kind[], usual?: string): Build['picks'][number] | undefined {
    const pick = build.picks.find(x => x.role === role), p = pick && c.products.find(x => x.id === pick.product), kinds = [...new Set([...own, ...ROLE_KINDS.find(([is]) => is.test(role))?.[1] ?? []])];
    if (!p || !kinds.length || kinds.includes(p.kind)) return pick;
    const low = (s: string) => /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s, sheet = /board$/.test(role) && p.kind.startsWith('waterproof-');
    const text = `${p.name} is no ${kinds.map(k => low(KIND_NAMES[k])).join(' or ')} but ${low(KIND_NAMES[p.kind])}, so it cannot be the “${low(does)}” (${role}).${usual ? ` ${usual} fits there.` : ''}${sheet ? ` A membrane needs a board to go on: choose a cement board for the studs, such as USG Durock, and ${p.name} as the membrane over it.` : ''}`;
    if (!refused.some(r => r.role === role)) { refused.push({ role, text }); warnings.push(`${text} The app chose again.`); }
  }
  /** Chooses among the products that would do, or what the user picked instead. */
  function choose(role: string, does: string, on: Group[], wants: Want[], why: string, check = ''): (Line & { product: Product; item: Item }) | null {
    const found = wants.flatMap(([id, fits, better]) => { const p = c.products.find(x => x.id === id), items = p ? p.items.filter(i => !fits || fits(i)).sort(better ?? (() => 0)) : []; return p && items.length ? [{ p, items }] : []; });
    const all = found.flatMap(({ p, items }) => items.map(i => ({ p, i }))), pick = suited(role, does, found.map(f => f.p.kind), all[0] && itemName(all[0].p, all[0].i)), mine = pick && (all.find(({ p, i }) => p.id === pick.product && (i.sku ?? i.name) === pick.item) ?? c.products.flatMap(p => p.id === pick.product ? p.items.filter(i => (i.sku ?? i.name) === pick.item).map(i => ({ p, i })) : [])[0]);
    if (pick && !mine) warnings.push(`${does}: “${pick.item}” of ${pick.product} is not in the catalog any more, so the app chose again.`);
    const own = mine ?? all[0], skipped = build.skip.includes(role), others = [...new Map([...found.map(f => ({ p: f.p, i: f.items[0] })), ...all].map(x => [`${x.p.id}/${x.i.sku ?? x.i.name}`, x])).values()].filter(x => x.i !== own?.i).slice(0, 60).map(x => keyOf(x.p, x.i));
    const line: Line = { role, does, on, why: mine ? 'Your choice.' : why, product: own?.p ?? null, item: own?.i ?? null, id: '', part: false, source: own ? sourceLine(c, own.p, 'sku') : '', others, skipped, check };
    lines.push(line);
    return own && !skipped ? line as Line & { product: Product; item: Item } : null;
  }
  /** Puts a chosen product in as a part that is counted from the drawing, or as so many. */
  function part(line: ReturnType<typeof choose>, counts: Omit<Counts, 'less' | 'step'> & Partial<Counts> | number, note: string, dry?: Group[]) {
    if (!line) return;
    const { product: p, item: i, role } = line, id = newId(`${role} ${i.sku ?? p.name}`, job.parts.map(x => x.id)), old = had.get(`${role}/${p.id}/${i.sku ?? ''}`), rule = typeof counts === 'number' ? undefined : { less: 0, step: [0, 0] as [number, number], ...counts };
    const made: Part = { ...asPart(c, p, i, id, rule ? packsFor(job, rule, w) : counts as number, note), price: old?.price ?? start.parts.find(x => x.product === p.id && x.sku === (i.sku ?? ''))?.price ?? listPartPrice(c, p, i), verified: old?.verified ?? false, role, ...rule ? { counts: rule } : {}, ...dry ? { dry } : {} };
    job = { ...job, parts: [...job.parts, made] }; line.id = id; line.part = true;
  }
  /** Puts it in as a material and gives its id. The same product with the same coverage is there only once. */
  function material(line: ReturnType<typeof choose>, coverage?: string, change: (m: Material) => Material = m => m): string | null {
    if (!line) return null;
    const { product: p, item: i } = line, made = change(asMaterial(c, p, i, newId(`${p.maker} ${i.sku ?? p.name}`, job.materials.map(m => m.id)), coverage)), same = job.materials.find(m => m.product === p.id && (m.sku ?? '') === (i.sku ?? '') && m.name === made.name && m.packFor === made.packFor && m.type === made.type);
    if (!same) job = { ...job, materials: [...job.materials, made] };
    line.id = same?.id ?? made.id;
    return line.id;
  }
  const membrane = (on: Group[], id: string | null) => { if (id) { const ids = new Set(inGroups(w, on).map(s => s.id)); job = { ...job, surfaces: job.surfaces.map(s => ids.has(s.id) ? { ...s, waterproofing: id } : s) }; } };
  /** Boards are laid out sheet by sheet, and counted from that. */
  const laid = (line: Line & { product: Product; item: Item }): NonNullable<Counts['board']> => ({ product: line.product.id, sheet: sizeMm(line.item) });
  const cover = (p: Product, i: Item, how: RegExp): Product['coverage'][number] | undefined => coverageOf(p, i).find(x => how.test(x.how));
  /** Of the packs that cover by a certain line of their table, the one that does the job with the least left over. */
  const byArea = (id: string, how: RegExp, on: Group[], more = 0): [((i: Item) => boolean) | undefined, (a: Item, b: Item) => number] => { const p = c.products.find(x => x.id === id), need = count({ by: 'area', on, step: [0, 0] }, 1) + more; return [i => !!i.pack.area || !p || !!cover(p, i, how), packFor(need, i => i.pack.area ? areaMm2(i.pack.area) : p && cover(p, i, how) ? areaMm2(cover(p, i, how)!.least) : null)]; };

  const { system } = build, name = SYSTEM_NAMES[system], S = system === 'schluter', wetWalls = only('wet-walls', 'niches', 'seats'), panelsOn = build.walls === 'studs';
  /** Clears what an earlier membrane or band was, so that nothing is counted twice. */
  const bands = new Set(job.materials.filter(m => m.type === 'strip' && (m.product ? c.products.find(p => p.id === m.product)?.kind === 'band' : true)).map(m => m.id));
  const wet = new Set(inGroups(w, only('pan', 'curb', 'wet-walls', 'niches', 'seats', 'ready-seats')));
  const planned = new Set(inGroups(w, groups));
  job = { ...job, surfaces: job.surfaces.map(s => planned.has(s) ? { ...s, waterproofing: null, edges: s.edges.flatMap(e => {
    const inside = w.all.some(m => m.corner === 'inside' && [m.one, m.other].some(x => x.surface === s && x.side === e.side && (x.opening?.id ?? null) === e.opening)), strips = inside ? e.strips.filter(id => !bands.has(id)) : e.strips;
    return strips.length === e.strips.length ? [e] : strips.length || e.sealant || e.free || e.against || e.laps !== null || e.doors?.length ? [{ ...e, strips }] : [];
  }) } : s) };

  // ---- Shower floor, drain and curb ----
  const setting: Record<System, string> = { schluter: 'schluter-all-set', laticrete: 'laticrete-254-platinum', custom: 'custom-versabond-hp', mapei: 'mapei-ultraflex-lft' };
  /** Mortar that holds a membrane, mat or board, apart from the one under the tile. */
  const under = (role: string, does: string, on: Group[], how: RegExp, trowel: string, note = '') => { const line = choose(role, does, on, [[setting[system], i => /gr[ae]y/i.test(i.name)]], `${S ? 'One of the three that Schluter approves for its membranes; SET is not recommended over plywood or OSB.' : `Made by ${name} too.`} Counted for ${trowel}.`), at = line && cover(line.product, line.item, how); if (line) part(line, at ? { by: 'area', on, per: areaMm2(at.least) } : 1, at ? note || at.how : 'How many is not worked out: its coverage is not known'); };
  const pan = w.groups.get('pan') ?? [], drains = pan.flatMap(s => s.openings.filter(o => o.type === 'drain').map(o => ({ s, o }))), slot = drains.find(({ o }) => { const [x, y] = size(o.outline); return Math.max(x, y) > 2.5 * Math.min(x, y); });
  const plan = panBox(pan), tileUp = Math.max(0, ...job.layers.filter(l => pan.some(s => s.id === l.surface)).flatMap(cutFrom).map(id => job.materials.find(m => m.id === id)!.thickness));
  let readyPan = false, foot = 0, kit = false, trays = false, drawnDrain: Plan['drain'] = null;
  if (pan.length) {
    // The side with the linear drain, and how far the floor runs to it.
    const run = slot ? (() => { const [along, up] = size(slot.s.outline), [x, y] = size(slot.o.outline); return x >= y ? [along, up] : [up, along]; })() : null;
    const covers = (i: Item) => { const [a, b] = sizeMm(i), fits = (p: number, q: number) => p >= (run ?? plan)[0] - 1 && q >= (run ?? plan)[1] - 1; return !/neo-angle|off-center/.test(i.name) && (fits(a, b) || !run && fits(b, a)); }, least = (a: Item, b: Item) => { const [p, q] = [sizeMm(a), sizeMm(b)]; return p[0] * p[1] - q[0] * q[1]; };
    trays = S || system === 'laticrete' && !slot;
    // How much of the floor a tray leaves open when its drain comes under the drawn one. Of those that cover the floor the one that leaves least, then the smallest.
    const shower = run || drains.length !== 1 ? undefined : bases(job, w)[0], open = (i: Item): number => { if (!shower?.drain) return 0; const { short } = trayWay(sizeMm(i), i.sku ?? undefined, shower.size, shower.drain.at); return short > SHORT ? short : 0; }, fit = (a: Item, b: Item) => open(a) - open(b) || least(a, b);
    const openest = (id: string) => Math.min(Infinity, ...c.products.find(p => p.id === id)!.items.filter(covers).map(open)), T: Want = ['schluter-kerdi-shower-t', covers, fit], TS: Want = ['schluter-kerdi-shower-ts', covers, fit], TT: Want = ['schluter-kerdi-shower-tt', covers, fit], ended = S && !run && openest(TS[0]) < Math.min(openest(T[0]), openest(TT[0]));
    if (trays && build.pan === 'tray') {
      const line = choose('tray', 'Sloped shower tray', ['pan'], !S ? [['laticrete-hydro-ban-modular-pan', covers, fit]] : run ? [['schluter-kerdi-shower-lts', covers, least]] : ended ? [TS, T, TT] : [T, TT],
        `The smallest tray that covers the ${len((run ?? plan)[0])} x ${len((run ?? plan)[1])} floor. ${run ? 'It slopes one way to the drain; its height in the list is that of the high end, from which its direction was read.' : ended ? 'Its drain lies toward one end, as it is drawn here. Cut it back so that the drain stays where it is drawn.' : shower?.drain && Math.max(Math.abs(shower.drain.at[0] - shower.size[0] / 2), Math.abs(shower.drain.at[1] - shower.size[1] / 2)) > SHORT ? 'Cut it back so that its drain comes where it is drawn.' : 'Cut it back evenly, so that its drain stays in the middle of the slopes.'} ${S ? 'Its top is KERDI already.' : 'It is waterproof itself and ready to tile; the collar for the drain comes with it.'}`, run ? 'Hold its size against the slope you want before you order.' : S ? '' : 'Read in the maker’s instructions how far it may be cut.');
      if (line && line.item.size?.[1] && line.why === 'Your choice.' && !covers(line.item) && !/neo-angle|off-center/.test(line.item.name)) warnings.push(`${itemName(line.product, line.item)}, which was chosen by hand, does not cover the floor of ${len((run ?? plan)[0])} x ${len((run ?? plan)[1])}. Choose a larger tray, or a mortar bed.`);
      if (line && line.item.size?.[1] && open(line.item)) warnings.push(`${itemName(line.product, line.item)}: with its drain under the one that is drawn it leaves ${len(open(line.item))} of the floor open. Fill that up in the slope of the tray, choose a mortar bed, or draw the drain where the tray has it.${S ? '' : ' LATICRETE also makes trays with the drain off the center, but where it lies in them was not read.'}`);
      if (line) { part(line, 1, 'Shower floor', ['pan']); readyPan = true; foot = line.item.thickness ? lengthMm(line.item.thickness) : 0; S ? under('tray-mortar', 'Mortar under the tray', ['pan'], /^1\/4 x 3\/8/, 'a 1/4 x 3/8 in trowel, which has to fill the whole back of the tray', '1/4 x 3/8 in trowel, to the subfloor. Its sheet has no line for trays, so it is counted like tile over a mat') : under('tray-mortar', 'Mortar under the tray', ['pan'], /1\/2 x 1\/2/, 'the 1/2 x 1/2 in trowel that its sheet asks for'); }
      else if (!lines.at(-1)!.skipped) { lines.pop(); warnings.push(`No ready tray in the catalog covers a floor of ${len((run ?? plan)[0])} x ${len((run ?? plan)[1])}, so a mortar bed is planned.`); }
    }
    if (!readyPan && !build.skip.includes('tray')) {
      const mud: Want[] = system === 'laticrete' || system === 'mapei' ? [['laticrete-3701-mortar-bed'], ['laticrete-quick-cure-mortar-bed'], ['custom-speedslope']] : [['custom-speedslope'], ['laticrete-3701-mortar-bed'], ['laticrete-quick-cure-mortar-bed']];
      const line = choose('bed', 'Sloped mortar bed', ['pan'], mud, `Counted for ${len(BED_MM)} at the drain, rising with the slope that is drawn. That thickness is our own starting value.`, 'Settle the thickness, and how the bed is held to the floor, with the maker’s instructions.'), per = line && cover(line.product, line.item, /\b1 in thick/);
      if (line) foot = BED_MM + Math.max(0, ...pan.flatMap(s => s.outline.map(p => toRoom(s, p)[2]))) - Math.min(...pan.flatMap(s => s.outline.map(p => toRoom(s, p)[2])));
      if (line && per) part(line, { by: 'bed', on: ['pan'], per: areaMm2(per.least) * 25.4, step: [BED_MM, 0] }, 'Shower floor'); else if (line) part(line, 1, 'Shower floor. How many is not worked out: its coverage is not known');
    }
    if (S && slot) {
      const wide = run![0], over = (i: Item) => { const p = c.products.find(x => x.id === 'schluter-kerdi-line-center')!, v = factOf(p, `Overall length (L1), ${i.sku}`); return v ? lengthMm(v) : Infinity; };
      const body = choose('drain', 'Linear drain body', ['pan'], [['schluter-kerdi-line-center', i => over(i) <= wide + 1, (a, b) => over(b) - over(a)]], `The longest channel whose flange fits on the ${len(wide)} side. Outlet in the middle.`, 'Check the place of the outlet with the plumber.');
      part(body, { by: 'drains', on: ['pan'], per: 1 }, 'At the low side of the shower floor');
      if (body) {
        kit = /corners/.test(factOf(body.product, 'Included') ?? '');
        const cm = / (\d+)$/.exec(body.item.sku ?? '')?.[1], same = (i: Item) => (i.sku ?? '').endsWith(` ${cm}`), made = ['schluter-kerdi-line-solid-19', 'schluter-kerdi-line-square-19', 'schluter-kerdi-line-solid-30', 'schluter-kerdi-line-square-30', 'schluter-kerdi-line-tile', 'schluter-kerdi-line-curve', 'schluter-kerdi-line-floral', 'schluter-kerdi-line-pure'].filter(id => { const p = c.products.find(x => x.id === id), r = p && rangeOf(p); return p && (!r || !tileUp || tileUp >= r[0] - 0.3 && tileUp <= r[1] + 0.3); });
        const grate = choose('grate', 'Drain grate', ['pan'], made.map((id): Want => [id, same]), `The same length as the channel, with a frame for ${tileUp ? `tile ${len(tileUp)} thick` : 'thin tile'}. Choose the look and finish.`);
        part(grate, { by: 'drains', on: ['pan'], per: 1 }, 'Shower floor');
        if (grate?.item.size?.[1]) { const [a, b] = sizeMm(grate.item), [x, y] = size(slot.o.outline), [l, d] = [Math.max(x, y), Math.min(x, y)]; if (Math.abs(a - l) > 6 || Math.abs(b - d) > 6) { drawnDrain = { surface: slot.s.id, opening: slot.o.id, outline: likeGrate(slot.s, slot.o, a, b) }; warnings.push(`The drain is drawn ${len(l)} x ${len(d)}, and this grate is ${len(a)} x ${len(b)}. Change the drain in the drawing, so that the cuts beside it are right.`); } }
      }
    } else if (S) {
      const body = choose('drain', 'Drain body', ['pan'], [['schluter-kerdi-drain-flange-kit', i => i.pack.pieces === 1], ['schluter-kerdi-drain-complete']], 'Bonding flange for KERDI, boxed with 4 inside and 2 outside corners, a pipe seal and a valve seal.', 'PVC or ABS, 2 or 3 in: it has to match the waste pipe.');
      part(body, { by: 'drains', on: ['pan'], per: 1 }, 'Shower floor'); kit = !!body;
      if (body?.product.id !== 'schluter-kerdi-drain-complete' && body) part(choose('grate', 'Drain grate', ['pan'], [['schluter-kerdi-drain-grate-classic', i => i.pack.pieces === 1], ['schluter-kerdi-drain-grate-pure'], ['schluter-kerdi-drain-grate-curve'], ['schluter-kerdi-drain-grate-floral'], ['schluter-kerdi-drain-grate-tile']], 'Flange and grate are sold apart. Choose the look and finish.'), { by: 'drains', on: ['pan'], per: 1 }, 'Shower floor');
    } else {
      // The troughs are named by the length of their grate, and have a flange of 1 in all around.
      const L = system === 'laticrete', long = (i: Item) => lengthMm(i.name), wants: Want[] = !L ? [] : slot ? [['laticrete-hydro-ban-linear-drain', i => long(i) + inches(2) <= run![0] + 1, (a, b) => long(b) - long(a)]] : [['laticrete-hydro-ban-bonding-flange-drain']];
      const drain = choose('drain', slot ? 'Linear drain body' : 'Drain body', ['pan'], wants, !L ? 'A drain with a bonding flange, which the membrane runs onto.' : slot ? `The longest trough whose flange fits on the ${len(run![0])} side.` : 'Its flange bonds to HYDRO BAN, so the membrane runs straight onto it.', slot ? 'Check the place of the outlet and the pipe with the plumber.' : 'PVC or ABS, 2 or 3 in: it has to match the waste pipe.');
      part(drain, { by: 'drains', on: ['pan'], per: 1 }, slot ? 'At the low side of the shower floor' : 'Shower floor');
      if (drain && !/^Tile-in/.test(drain.item.name)) part(choose('grate', 'Drain grate', ['pan'], [[slot ? 'laticrete-hydro-ban-linear-grate' : 'laticrete-hydro-ban-point-drain-grate']], `Sold apart from the drain. Choose the look and finish${slot ? `, and order it ${drain.item.name} long` : ''}.`), { by: 'drains', on: ['pan'], per: 1 }, slot ? `${drain.item.name} long` : 'Shower floor');
      if (!lines.at(-1)!.product) lines.at(-1)!.check = `Not in the catalog yet. Use a drain with a bonding flange that ${name} accepts with its membrane.`;
    }
  }
  // ---- A drain in the floor of a room ----
  if (floorDrains(job).length) {
    const mud: Want[] = system === 'laticrete' || system === 'mapei' ? [['laticrete-3701-mortar-bed'], ['laticrete-quick-cure-mortar-bed'], ['custom-speedslope']] : [['custom-speedslope'], ['laticrete-3701-mortar-bed'], ['laticrete-quick-cure-mortar-bed']], beds = floorBeds(job);
    if (beds.length) {
      const line = choose('floor-bed', 'Sloped mortar bed under the floor', ['floors'], mud, `Makes the fall to the floor drain: ${beds.map(b => `${len(b.low)} thick at the drain and ${formatCut(b.high, job.units)} at the edge`).join('; ')}, counted from the slope that was entered.`, 'Its maker’s sheet says how thin it may get and how it is held to the slab. The whole floor comes up by the thickness at the edge: check doors and thresholds.'), per = line && cover(line.product, line.item, /\b1 in thick/);
      if (line) part(line, per ? { by: 'floor-bed', on: ['floors'], per: areaMm2(per.least) * 25.4 } : 1, per ? 'Under the floor tile, sloped to the drain' : 'Under the floor tile. How many is not worked out: its coverage is not known');
    }
    const body = choose('floor-drain', 'Floor drain', ['floors'], S ? [['schluter-kerdi-drain-f']] : [], 'Its maker names it for the floors of bathrooms and laundries, with a collar that ties into DITRA.', 'Material and outlet have to match the waste pipe, and a commercial floor may ask for another drain: ask the plumber.');
    if (body) { part(body, { by: 'drains', on: ['floors'], per: 1 }, 'In the floor of the room'); part(choose('floor-grate', 'Grate of the floor drain', ['floors'], [['schluter-kerdi-drain-grate-classic', i => i.pack.pieces === 1 && /^4 in\b/.test(i.size?.[0] ?? '4 in')], ['schluter-kerdi-drain-grate-pure']], 'Drain and grate are sold apart. 6 in grates and the tileable one do not fit this drain, says its maker.'), { by: 'drains', on: ['floors'], per: 1 }, 'In the floor of the room'); }
    else if (!lines.at(-1)!.product) lines.at(-1)!.check = `The catalog has no floor drain of ${name} for a room without a shower. The plumber brings one, or take another with swap: {"role": "floor-drain", "product": …}.`;
  }
  const curbTops = (w.groups.get('curb') ?? []).filter(s => Math.abs(s.place.tiltDeg) < 45);
  let readyCurb = false;
  if (curbTops.length) {
    const [long, wide] = size(curbTops[0].outline).sort((a, b) => b - a), found = curbRuns(w), runs = typeof found !== 'string' && found.length > 1 ? found : null;
    // Round a corner: the length that needs the fewest joints within a run, then the fewest pieces, with the least left over.
    const cut = (i: Item) => { const [l, w] = sizeMm(i); return curbCuts(runs!, { wide: w || wide, long: l }); }, better = runs ? (a: Item, b: Item) => { const [p, q] = [cut(a), cut(b)]; return p.joined - q.joined || p.count - q.count || p.count * sizeMm(a)[0] - q.count * sizeMm(b)[0]; } : packFor(long, i => sizeMm(i)[0]);
    const ready: Want[] = S ? [['schluter-kerdi-board-sc', undefined, better]] : system === 'laticrete' ? [['laticrete-hydro-ban-curb', undefined, better]] : [];
    if (ready.some(([id]) => c.products.some(p => p.id === id))) {
      const line = choose('curb', 'Ready curb', ['curb'], ready, runs ? `A foam curb that is waterproof by itself. It turns the corner: ${runs.map(r => len(r.inner[1] - r.inner[0])).join(' and ')} on the shower’s side.` : `A foam curb that is waterproof by itself, for the ${len(long)} entrance.`);
      if (line) {
        part(line, line.item.size && runs ? cut(line.item).count : line.item.size ? curbTops.reduce((n, s) => n + Math.ceil(Math.max(...size(s.outline)) / sizeMm(line.item)[0] - 0.01), 0) : curbTops.length, runs ? 'Entrance and open side' : 'Entrance', ['curb']); readyCurb = true;
        const high = factOf(line.product, 'Height') ?? factOf(line.product, line.item.name.startsWith('2 ft') ? 'Height, 2 ft curb' : 'Height, 4, 5 and 6 ft curbs')?.split('"')[0].concat('"'), h = high ? lengthMm(high.replace('"', ' in')) : null, drawn = curbHeight(curbTops[0], pan) + (S ? foot : 0), w2 = line.item.size?.[1] ? sizeMm(line.item)[1] : null;
        if (h && w2 && (Math.abs(w2 - wide) > 6 || Math.abs(h - drawn) > 6)) warnings.push(`The curb is drawn ${formatCut(wide, job.units)} wide${S ? `, with its top about ${formatCut(drawn, job.units)} over the subfloor` : ` and about ${formatCut(drawn, job.units)} high`}, and ${line.item.name} is the ready one. ${S ? 'Have it drawn as it is bought, or cut' : 'Cut'} the tile that meets it when it stands.`);
      }
    }
  }

  // ---- Walls ----
  const behind = [...wetWalls, ...readyCurb ? [] : only('curb')], sheets: Group[] = [...readyPan ? [] : only('pan'), ...readyCurb ? [] : only('curb')];
  const screws = (role: string, on: Group[], board: Line & { product: Product; item: Item }, floor = false) => {
    const { id } = board.product, at = BOARD_RULES[id], every = at && (floor ? at.floor : at.wall), own = id === 'schluter-kerdi-board', each = (i: Item) => (i.pack.pieces ?? 1) / (i.name.includes('washers') ? 2 : 1), by = { by: 'board-screws' as const, on, step: [0, 0] as [number, number], board: laid(board) };
    const need = count(by), better = packFor(need, each), what = own ? 'Screws and washers' : 'Screws', where = at ? `One every ${every} in ${floor ? 'both ways' : `on studs ${len(build.studs)} apart`}, as drawn on the board sheets. ${at.says}${!floor && inGroups(w, on).some(isCeiling) ? ` On the ceiling one every ${overheadOf(at).every} in. ${overheadOf(at).says}` : ''}` : 'How far apart they go is for the maker’s instructions. Drawn and counted every 8 in.';
    const line = choose(role, what, on, own ? [['schluter-kerdi-board-zt-zs', undefined, better]] : id === 'laticrete-hydro-ban-board' ? [] : BOARD_SCREWS.map(([p, fits]): Want => [p, fits, better]), where, at ? own || floor ? '' : 'For wood studs. Steel studs need the self-tapping kind.' : 'The spacing was not read: check it with the maker.');
    if (at?.studs && !floor && build.studs > inches(at.studs) + 1) warnings.push(`${board.product.name} in this thickness is for studs up to ${at.studs} in apart, and these are ${len(build.studs)}. Choose a thicker board or add studs.`);
    if (id === 'laticrete-hydro-ban-board' && !line) lines.at(-1)!.check = `The catalog has no item number for the HYDRO BAN Board Screws. You need about ${need} of them, 1-5/8 in long.`;
    if (line) part(line, { ...by, per: each(line.item) }, `Every ${every ?? 8} in`);
  };
  /** The cement board that was asked for by name, before those the app would take. */
  const cement = (on: Group[], role: string, floor = false, own?: string) => {
    const fits = (id: string) => (i: Item) => (floor ? BOARDS[id][2] : BOARDS[id][1]).test(i.name), smaller = (a: Item, b: Item) => sizeMm(a)[0] - sizeMm(b)[0], ids = BOARD_ORDER(system);
    const line = choose(`${role}-board`, own === 'jm-goboard' ? 'Foam board' : 'Cement board', on, [...own ? [own] : [], ...ids.filter(x => x !== own)].map((id): Want => [id, fits(id), smaller]), `${own ? 'The board you asked for. ' : ''}${floor ? 'A firm base for tile over the subfloor. It does not make the floor stiffer.' : own === 'jm-goboard' ? 'Light foam board that takes the tile.' : 'Takes the tile and stands up to moisture. It is not waterproof by itself' + (on[0] === 'dry-walls' ? ', which a dry wall does not need.' : ', so the membrane goes over it.')}`);
    if (!line) return;
    const board = laid(line), tape = { by: 'board-joints' as const, on, step: [0, 0] as [number, number], board };
    part(line, { by: 'boards', on, per: 1, step: [0, 0], board }, floor ? 'Over the subfloor, cut as on the board sheets' : 'On the studs, cut as on the board sheets'); if (floor) under(`${role}-mortar`, 'Mortar under the boards', on, /1\/4 x 1\/4/, 'a 1/4 x 1/4 in trowel. It fills the hollows; the screws hold the board'); screws(`${role}-screws`, on, line, floor);
    part(choose(`${role}-tape`, 'Mesh tape for the seams', on, TAPES.map((id): Want => [id, undefined, packFor(count(tape), i => i.size ? lengthMm(i.size[0]) : null)]), 'Alkali-resistant tape, bedded in mortar over every seam and corner.'), tapeLength(lines.at(-1)!) ? { ...tape, per: tapeLength(lines.at(-1)!)! } : 1, 'Seams and inside corners');
    if (!lines.at(-1)!.product) lines.at(-1)!.check = 'Not in the catalog yet. Use alkali-resistant mesh tape, 2 in or wider.';
  };
  /** A foam board that is waterproof by itself: what it covers needs no membrane. */
  const foam = (line: ReturnType<typeof choose>) => { if (line) part(line, { by: 'boards', on: behind, per: 1, step: [0, 0], board: laid(line) }, 'On the studs, cut as on the board sheets', behind); };
  // Swapping the foam board for a cement one comes to the same as asking for cement board: it needs the membrane.
  const wished = build.picks.find(x => x.role === 'wall-board')?.product ?? build.wallBoard, wallBoard = wished && BOARDS[wished] ? wished : undefined, /** Another board that was swapped in, whose own word on steam then counts. */ other = !!wished && !wallBoard && c.products.some(p => p.id === wished && p.kind === 'board'), cementUp = !!wallBoard || steam && S && !other, floorBoard = build.floor === 'wood' && build.floorBoard && BOARDS[build.floorBoard] ? build.floorBoard : undefined;
  const sealed = behind.length > 0 && panelsOn && wallBoard === 'jm-goboard' && !steam;
  if (sealed) {
    const line = choose('wall-board', 'Waterproof foam board', behind, [['jm-goboard', i => BOARDS['jm-goboard'][1].test(i.name), (a, b) => sizeMm(a)[0] - sizeMm(b)[0]]], 'The board you asked for. It goes straight on the studs and is waterproof by itself once its joints and screws are sealed.');
    foam(line);
    if (line) {
      screws('wall-screws', behind, line);
      const run = count({ by: 'board-joints', on: behind, step: [0, 0], board: laid(line) }); choose('joint-sealant', 'Sealant for joints and screws', behind, [], 'Johns Manville wants every joint, edge, corner and screw of the board sealed, also where it meets the pan or tub. Sealed so, it needs no membrane, except in a steam shower.', `Not in the catalog yet. Use a polyurethane sealant: a continuous bead in about ${job.units === 'in' ? `${Math.ceil(run / 304.8)} ft` : `${Math.ceil(run / 1000)} m`} of seams and corners, waste included, 1 in wide on each side, and a patch over every screw.`);
    }
  }
  /** KERDI-BAND over seams and rows of screws of the foam board, and folded over the outside edges of niches, benches and curbs. */
  const overSeams = (board?: Line & { product: Product; item: Item }) => {
    const rule = { by: 'band-seams' as const, on: [...only('pan'), ...behind], step: [0, 0] as [number, number], ...board ? { board: laid(board) } : {} }, need = rule.on.length ? count(rule) : 0;
    if (need) part(choose('seam-band', board ? 'Band over seams, screws and edges' : 'Band over the outside edges', rule.on, [['schluter-kerdi-band', i => i.size?.[1] === '125 mm' && lengthMm(i.size[0]) < 50000, packFor(need, i => lengthMm(i.size![0]))]], `${board ? 'Seals the seams between boards and every row of screws, and folds' : 'Folds'} over the outside edges of niches, bench and curb.`), { ...rule, per: lengthMm(lines.at(-1)!.item?.size?.[0] ?? '5 m') }, board ? 'Seams, rows of screws and outside edges' : 'Outside edges');
  };
  if (behind.length) {
    if (S) {
      if (sealed) { /* It needs no sheet membrane. */ } else if (panelsOn && !cementUp) {
        const line = choose('wall-board', 'Waterproof foam board', behind, [['schluter-kerdi-board', i => i.thickness === '12.5 mm' && sizeMm(i)[0] > 2400], ['schluter-kerdi-board', i => /^(12.5|15) mm$/.test(i.thickness ?? '')]], 'Goes straight on the studs and is waterproof by itself, so no sheet membrane is needed on it.');
        foam(line);
        if (line) { screws('wall-screws', behind, line); overSeams(line); }
      } else {
        if (panelsOn) cement(behind, 'wall', false, wallBoard);
        sheets.unshift(...wetWalls); overSeams();
      }
      if (sheets.length) {
        // The rolls that its strips really take, laps and offcuts included.
        const faces = facesOf(w, inGroups(w, sheets)), taken = new Map<Item, number>(), rolls = (i: Item) => { if (!taken.has(i)) taken.set(i, laySheets(faces, sizeMm(i), inches(WET_RULES['schluter-kerdi'].lap), build.membrane).rolls.length); return taken.get(i)!; }, better = (a: Item, b: Item) => { const rank = (i: Item) => [rolls(i) <= 3 ? 0 : 1, rolls(i) * sizeMm(i)[0], rolls(i)], [p, q] = [rank(a), rank(b)]; return p[0] - q[0] || p[1] - q[1] || p[2] - q[2]; };
        const plain: Want = ['schluter-kerdi', i => i.size![1] === '1 m', better], line = choose('membrane', 'Sheet membrane', sheets, steam ? [['schluter-kerdi-ds'], plain] : [plain, ['schluter-kerdi-ds']], steam ? `Schluter’s sheet for steam rooms: ${STEAM['schluter-kerdi-ds'].says}. Set in thin-set, then tiled over directly.` : 'Set in thin-set, then tiled over directly. The roll that its strips take with the least left over.');
        membrane(sheets, material(line)); if (line) under('membrane-mortar', 'Mortar under the membrane', sheets, /^KERDI-TROWEL/, 'the 1/8 x 1/8 in trowel made for it');
      }
    } else if (system === 'laticrete' && panelsOn && !wallBoard) {
      const line = choose('wall-board', 'Waterproof foam board', behind, [['laticrete-hydro-ban-board', i => /^1\/2 in, 4 x 8/.test(i.name)], ['laticrete-hydro-ban-board', i => /^(1\/2|5\/8) in/.test(i.name)]], 'Goes straight on the studs and is waterproof by itself once its joints and screws are sealed.');
      foam(line);
      if (line && steam) { screws('wall-screws', behind, line); steamTape(line); }
      else if (line) { screws('wall-screws', behind, line); part(choose('joint-sealant', 'Sealant for joints and screws', behind, [['laticrete-hydro-ban-adhesive-sealant']], 'LATICRETE wants every joint and fastener of the board sealed. One tube fills 25 ft of 1/4 x 1/4 in joint.'), { by: 'board-joints', on: behind, step: [0, 0], board: laid(line), per: 25 * 304.8 }, 'Seams, corners and screw heads'); }
      if (sheets.length) liquid('membrane', sheets);
    } else if (sealed) { if (sheets.length) liquid('membrane', sheets); } else { if (panelsOn) cement(behind, 'wall', false, wallBoard); liquid('membrane', [...new Set([...behind, ...readyPan ? [] : only('pan')])]); }
  } else if (sheets.length) S ? membrane(sheets, material(choose('membrane', 'Sheet membrane', sheets, [['schluter-kerdi']], 'Set in thin-set, then tiled over directly.'))) : liquid('membrane', sheets);
  /** What seals the seams of a sheet or board for steam: a tape of its maker. The one of Custom is not in the catalog. */
  function steamTape(board?: Line & { product: Product; item: Item }): void {
    const on = board ? behind : [...new Set([...behind, ...sheets])];
    if (system === 'laticrete') {
      const rule = { by: 'band-seams' as const, on: [...new Set([...only('pan'), ...on])], step: [0, 0] as [number, number], ...board ? { board: laid(board) } : {} }, need = count(rule); if (!need) return;
      part(choose('seam-band', board ? 'Tape over seams, screws and edges' : 'Tape over the outside edges', rule.on, [steamBand(need)], board ? 'In a steam shower LATICRETE asks for this tape in thin-set, in place of the sealant (HYDRO BAN Board data sheet, page 3).' : 'Set in thin-set over the outside edges. The strips of the sheet lap each other.'), { ...rule, per: lengthMm(lines.at(-1)!.item?.size?.[0] ?? '5 m') }, board ? 'Seams, rows of screws and outside edges' : 'Outside edges');
      return;
    }
    const run = count({ by: 'corner-lengths', on, step: [0, 0] });
    choose('seam-band', 'Tape over the seams and corners of the sheet', on, [], '', `Not in the catalog yet. Use RedGard Seam Tape in thin-set (RedGard Fabric Membrane data sheet, page 1). About ${job.units === 'in' ? `${Math.ceil(run / 304.8)} ft` : `${Math.ceil(run / 1000)} m`} of corners, waste included; the seams between strips come on top.`);
  }
  function liquid(role: string, on: Group[]): void {
    const sheet = steam && on.every(g => g !== 'floors' && g !== 'outdoors') ? STEAM_SHEETS[system] : null;
    if (sheet) {
      const roll = (i: Item) => sizeMm(i)[0] * sizeMm(i)[1], need = count({ by: 'area', on, step: [0, 0] }), line = choose(role, 'Sheet membrane for steam', on, [[sheet, undefined, packFor(need, roll)], ...(system === 'custom' ? [['custom-redgard']] : []) as Want[]], `The sheet ${name} has for steam showers: ${STEAM[sheet].says}. Set in thin-set, then tiled over.`);
      if (line?.product.kind === 'waterproof-liquid') line.check = 'Build it up to the thickness for steam, and flood-test the shower floor before you tile.';
      membrane(on, material(line, line ? cover(line.product, line.item, /waterproofing, all coats/)?.how : undefined, m => line!.product.kind === 'waterproof-sheet' && !m.pack.area && line!.item.size?.[1] ? { ...m, pack: { ...m.pack, area: tidy(roll(line!.item)) } } : m));
      if (line?.product.kind === 'waterproof-sheet') { under('membrane-mortar', 'Mortar under the membrane', on, /1\/4 x 1\/4/, 'a 1/4 x 1/4 in trowel'); if (!lines.some(l => l.role === 'seam-band')) steamTape(); }
      return;
    }
    // RedGard has a table of its own for shower pans: more of it goes on there.
    if (system === 'custom' && on.includes('pan')) { if (on.length > 1) liquid(role, on.filter(g => g !== 'pan')); on = ['pan']; role = 'pan-membrane'; }
    const id = LIQUID[system as Exclude<System, 'schluter'>], how = role === 'pan-membrane' ? /shower pan liner/ : /waterproofing, all coats|all coats|2 coats/, [fits, better] = byArea(id, how, on), line = choose(role, 'Liquid membrane', on, [[id, fits, better], ...(system === 'laticrete' ? [['laticrete-hydro-barrier'], ['laticrete-9235']] : system === 'custom' ? [['custom-redgard-speedcoat'], ['custom-9240']] : []) as Want[]], `Rolled on in two coats over ${on.map(g => GROUP_WORDS[g].toLowerCase()).join(', ')}. One pail counts for all its coats.`, on.includes('pan') ? 'Build it up to the wet thickness on the pail, and flood-test the shower floor before you tile.' : 'Build it up to the wet thickness on the pail.');
    membrane(on, material(line, line ? cover(line.product, line.item, how)?.how : undefined));
  }
  // ---- Ready-made niches: chosen on the drawing, because their size is part of it ----
  const niches = [...Map.groupBy(readyIn(job), x => `${x.ready.product}/${x.ready.item}`).values()].map(all => all[0].ready), letter = (k: number) => k ? `-${String.fromCharCode(97 + k)}` : '';
  niches.forEach((r, k) => {
    const rule = READY_NICHES[r.product], line = choose(`ready-niche${letter(k)}`, 'Ready-made niche', ['ready-niches'], [[r.product, i => i.sku === r.item]], 'Chosen on the drawing, which has its size. Waterproof by itself, so its inside needs no board and no membrane.', [rule?.fix, rule?.note].filter(Boolean).join(' '));
    if (line) line.others = [];
    part(line, readyCounts(r), 'In a stud wall', ['ready-niches']);
  });
  for (const [k, id] of [...new Set(niches.map(r => r.product))].entries()) {
    const s = READY_NICHES[id]?.sealant, mine = niches.filter(r => r.product === id); if (!s) continue;
    // By the largest of them, so that it is enough for each.
    const round = Math.max(...mine.map(r => { const [a, b] = flangeSize(r); return 2 * (a + b); }));
    part(choose(`niche-sealant${letter(k)}`, 'Sealant for the ready-made niche', ['ready-niches'], [[s.product, i => !s.item || i.sku === s.item]], s.why), { by: 'ready-niches', on: ['ready-niches'], per: s.inches ? inches(s.inches) / round : 1, niche: { product: id, item: '' } }, 'Round the flange');
  }
  if (niches.length && build.walls === 'concrete') warnings.push('A ready-made niche stands between studs, and the wet walls here are concrete or masonry. Fur the wall out or build the niche another way.');

  // ---- Ready-made seats: chosen on the drawing too ----
  const seats = seatKinds(job);
  seats.forEach((r, k) => {
    const rule = READY_SEATS[r.product], line = choose(`ready-seat${letter(k)}`, 'Ready-made seat', ['ready-seats'], [[r.product, i => (i.sku ?? i.name) === r.item]], 'Chosen on the drawing, which has its size. Waterproof by itself, so it needs no frame, no board and no membrane.', [seatFix(r.product, seatHangs(job, r)), rule?.seal, rule?.note].filter(Boolean).join(' '));
    if (line) line.others = [];
    part(line, seatCounts(r), 'In the corner', ['ready-seats']);
  });

  // The seams between the surfaces, and what goes through them.
  const wetAll = only('pan', 'curb', 'wet-walls', 'niches', 'seats').filter(g => !sealed || g === 'pan' || sheets.includes(g)); // sealed boards have sealant there
  if (wetAll.length) {
    // A ready seat is banded to the walls and the floor. Schluter packs the corner pieces for it in its box.
    const banded: Group[] = [...wetAll, ...only('ready-seats')], cornered = seats.some(r => r.product !== 'schluter-kerdi-board-sb') ? banded : wetAll;
    // Foam board is waterproof, so the screws through it are what has to be covered. A washer 1 1/4 in across cannot sit nearer to a corner than 5/8 in, and 2 in past its screw is more
    // than half of the 5 in band. Rows in the middle of a wall have the band centered on them, and the foot is covered by the base.
    const screwed = S && job.parts.some(p => p.role === 'wall-board' && p.product === 'schluter-kerdi-board') ? w.all.filter(m => m.corner === 'inside' && [m.one, m.other].every(x => !x.opening && w.groups.get('wet-walls')?.includes(x.surface) && Math.abs(x.inward[1]) < 0.1)) : [];
    const wideRun = screwed.reduce((t, m) => t + m.length, 0) * (1 + job.rules.wastePercent / 100), corner = count({ by: 'corner-lengths', on: banded, step: [0, 0] }), taped = steam && system === 'laticrete', band = choose('corner-band', S ? 'Band in the corners' : taped ? 'Tape in the corners' : 'Fabric or band in the corners', banded, taped ? [steamBand(corner)] : steam && !S && STEAM_SHEETS[system] ? [] : S ? [['schluter-kerdi-band', i => i.size?.[1] === '125 mm' && lengthMm(i.size[0]) < 50000, packFor(corner - wideRun, i => lengthMm(i.size![0]))]] : [BANDS[system as Exclude<System, 'schluter'>]], 'Runs down every inside corner and along the floor, where a building moves most.', S || taped ? '' : 'Some makers let their membrane go without it. Read the data sheet.');
    const id = material(band), wide = id && screwed.length ? material(choose('corner-band-wide', 'Wide band where two walls meet', ['wet-walls'], [['schluter-kerdi-band', i => i.size?.[1] === `${WIDE_BAND_MM} mm` && lengthMm(i.size[0]) < 50000, packFor(wideRun, i => lengthMm(i.size![0]))]], 'The boards are screwed close to these corners, and the band has to reach 2 in past the screws (Schluter’s handbook, page 22). The 5 in band has 2 1/2 in on each side, and a washer alone keeps the screw 5/8 in out.')) : null;
    const isWide = (s: Surface, x: { side: number; opening: { id: string } | null }) => screwed.some(m => m.one.surface.id === s.id && m.one.side === x.side && !x.opening);
    if (id) job = { ...job, surfaces: job.surfaces.map(s => { const was = s; if (!wet.has([...wet].find(x => x.id === s.id)!)) return s; return sidesOf(s).filter(x => w.all.some(m => m.corner === 'inside' && !atDrain(m) && m.one.surface.id === s.id && m.one.side === x.side && (m.one.opening?.id ?? null) === (x.opening?.id ?? null) && [...wet].includes(m.other.surface))).reduce((now, x) => { const at = { ...x, surface: now }, e = edgeAt(at); return { ...now, edges: withEdge(at, { strips: [...new Set([...e.strips, wide && isWide(s, x) ? wide : id])] }) }; }, was); }) };
    else if (!band && !lines.at(-1)!.product) lines.pop();
    // Without a sheet membrane nothing else counts the thin-set that holds the band. One part follows one length, so it goes by the seams and carries the corners along.
    if ((S || taped) && id && !lines.some(l => l.role === 'membrane-mortar' && l.product)) {
      const mortar = choose('band-mortar', 'Mortar under the band', banded, [[setting[system], i => /gr[ae]y/i.test(i.name)]], S ? 'Holds KERDI-BAND and the ready corners. The handbook asks for the KERDI-TROWEL or a 1/4 x 3/16 in V-notch (page 22).' : 'Holds the tape and the ready corners. LATICRETE asks for a 1/4 x 3/16 in V-notch (HYDRO BAN Board data sheet, page 3); it is counted for a 1/4 x 1/4 in trowel, which takes more.'), at = mortar && cover(mortar.product, mortar.item, S ? /^KERDI-TROWEL/ : /1\/4 x 1\/4/), seams = job.parts.find(p => p.role === 'seam-band')?.counts, more = seams ? count({ ...seams, per: 1, less: 0 }) : 0, laid5 = corner + (wide ? wideRun * (WIDE_BAND_MM / BAND_MM - 1) : 0);
      if (mortar && at) part(mortar, seams && more > 0 ? { ...seams, per: areaMm2(at.least) / BAND_MM * more / (more + laid5) } : { by: 'corner-lengths', on: banded, per: areaMm2(at.least) / BAND_MM * (wide ? corner / laid5 : 1) }, S ? 'KERDI-TROWEL or 1/4 x 3/16 in V-notch, for the band and corners' : '1/4 x 3/16 in V-notch, for the tape and corners');
    }
    const n = (by: Counts['by'], less = 0, on = by.endsWith('corners') ? cornered : wetAll) => count({ by, on, step: [0, 0], less }), piece = (role: string, does: string, by: Counts['by'], wants: Want[], why: string, less: number) => { if (!wants.length || !n(by, less)) return; const on = by.endsWith('corners') ? cornered : wetAll, line = choose(role, does, on, wants, why); part(line, { by, on, per: line?.item.pack.pieces ?? 1, less }, less ? 'Besides those boxed with the drain' : ''); };
    const [inside, outside] = [kit ? 4 : 0, kit ? 2 : 0], packs = (re: RegExp, need: number): Want => ['schluter-kerdi-kereck-f', i => re.test(i.name), packFor(need, i => i.pack.pieces)];
    piece('inside-corners', 'Ready inside corners', 'inside-corners', S ? [packs(/90 degree inside/, n('inside-corners', inside))] : steam && system === 'laticrete' ? [['laticrete-hydro-ban-corners']] : [], 'Where three waterproofed faces meet.', inside);
    piece('outside-corners', 'Ready outside corners', 'outside-corners', S ? [packs(/90 degree outside/, n('outside-corners', outside))] : steam && system === 'laticrete' ? [['laticrete-hydro-ban-corners']] : [], 'At the ends of the curb and the front of niches.', outside);
    // One kit seals the two corners of a neo-angle curb.
    if (S && slantedCorners(w)) { const line = choose('slanted-corners', 'Ready corners for the slanted curb', cornered, [['schluter-kerdi-kers-b', i => i.name.includes('kit')]], 'For the two corners of a neo-angle curb, which are not square. The set has one right and one left outside corner and two inside corners.', 'They are made for 135 degrees, as in a neo-angle shower whose entrance is slanted by half a right angle. At any other angle fold them from KERDI.'); part(line, { by: 'slanted-corners', on: cornered, per: 2 }, 'Where the runs of the curb meet'); }
    piece('pipe-seals', 'Pipe seals', 'pipes', S ? [['schluter-kerdi-seal-ps', i => i.pack.pieces === 1]] : system === 'laticrete' ? [['laticrete-hydro-ban-seals', i => i.name.startsWith('Pipe collar')]] : [], 'For the shower arm, hand shower or tub spout.', kit ? 1 : 0);
    piece('valve-seals', 'Valve seal', 'valves', S ? [['schluter-kerdi-seal-mv', i => i.pack.pieces === 1]] : system === 'laticrete' ? [['laticrete-hydro-ban-seals', i => i.name.startsWith('Mixing valve')]] : [], 'For the opening of the mixing valve.', kit ? 1 : 0);
  }
  if (has('dry-walls') && build.dryWalls === 'studs') cement(['dry-walls'], 'dry-wall', false, wallBoard);

  // ---- Floors and outdoors ----
  const mats: Record<System, Want[]> = { schluter: [['schluter-ditra'], ['schluter-ditra-xl']], laticrete: [['laticrete-strata-mat']], custom: [['custom-redgard-uncoupling-mat']], mapei: [] };
  // A warmed floor needs the mat that holds the cable. When only some are warmed, the others keep the usual mat.
  const heats = heatsOf(job), heated = heats.map(h => h.surface.id), hot = HEAT_RULES[heats[0]?.heat.system ?? 'schluter'], warm = (w.groups.get('floors') ?? []).filter(s => heated.includes(s.id)), heatMats = hot.mats.map((id): Want => { const [, better] = byArea(id, /./, ['floors']); return [id, undefined, better]; });
  if (has('floors') && warm.length && warm.length === w.groups.get('floors')!.length) {
    const line = choose('floor-mat', 'Mat that holds the heating cable', ['floors'], heatMats, 'The floor is warmed: its studs hold the cable, and it lets the floor move a little without cracking the tile.', hot.maker === name ? '' : `It is ${hot.maker}’s: the warmed floor was chosen from them.`); membrane(['floors'], material(line));
    if (line) under('mat-mortar', 'Mortar under the mat', ['floors'], S && hot.maker === name ? /^DITRA-HEAT/ : /^(?!.*DITRA).*1\/4 x 1\/4|^1\/4 x 1\/4/, 'a 1/4 x 1/4 in trowel');
  } else if (has('floors')) {
    const wants = mats[system].map(([id]): Want => { const [, better] = byArea(id, /./, ['floors']); return [id, i => !/full pallets only/.test(i.name), better]; });
    if (floorBoard) cement(['floors'], 'floor', true, floorBoard);
    else if (wants.length) {
      const line = choose('floor-mat', 'Uncoupling mat', ['floors'], wants, `Lets ${build.floor === 'wood' ? 'the wood floor' : 'the slab'} move a little without cracking the tile.`);
      membrane(['floors'], material(line, line ? coverageOf(line.product, line.item)[0]?.how : undefined));
      if (line) under('mat-mortar', 'Mortar under the mat', ['floors'], S ? /^DITRA-TROWEL/ : /1\/4 x 1\/4/, S ? 'the 11/64 in trowel made for DITRA' : 'a 1/4 x 1/4 in trowel, for you to check with the mat’s sheet');
      if (line?.product.id === 'schluter-ditra' && build.floor === 'wood') line.check = `For joists ${factOf(line.product, 'Joist spacing, single-layer plywood or OSB subfloor') ?? ''} For wider ones choose DITRA-XL.`;
    } else { if (build.floor === 'wood') cement(['floors'], 'floor', true); liquid('floor-membrane', ['floors']); lines.at(-1)!.why = 'Keeps small cracks of the floor out of the tile. The catalog has no uncoupling mat of this maker.'; }
  }
  for (const s of warm) { const had = job, now = job.surfaces.find(x => x.id === s.id)!; const { heat } = heats.find(h => h.surface.id === s.id)!; job = withMat(job, c, now, heat.system); if (job !== had && warm.length < w.groups.get('floors')!.length) warnings.push(`${s.name} is warmed, so ${HEAT_RULES[heat.system].mat} goes under its tile in place of what the other floors have. Its mortar is counted with theirs: use a 1/4 x 1/4 in trowel there.`); }
  if (has('outdoors')) {
    if (S) { const [, better] = byArea('schluter-ditra', /./, ['outdoors']), line = choose('outdoor-mat', 'Uncoupling mat', ['outdoors'], [['schluter-ditra', i => !/full pallets only/.test(i.name), better]], 'Listed by Schluter for use outdoors, over concrete.', 'Water has to drain off below the tile too: plan the slope and the edges.'); membrane(['outdoors'], material(line)); if (line) under('outdoor-mortar', 'Mortar under the mat', ['outdoors'], /^DITRA-TROWEL/, 'the 11/64 in trowel made for DITRA'); }
    else { liquid('outdoor-membrane', ['outdoors']); lines.at(-1)!.check = 'Water has to drain off below the tile too: plan the slope and the edges.'; }
  }

  // ---- Tile mortar, one line for each trowel ----
  const tiled = job.layers.filter(l => [...planned].some(s => s.id === l.surface)), tileOf = (id: string) => job.materials.find(m => m.id === id)!, glassy = (all: Material[]) => all.some(m => m.type === 'glass'), paleFor = (all: Material[]) => glassy(all) || all.some(m => m.type === 'stone' && light(m.color) > 150) || all.every(m => light(m.color) > 215);
  for (const [, layers] of Map.groupBy(tiled, l => { const all = cutFrom(l).map(tileOf), long = Math.max(...all.map(m => Math.max(...m.size))) / 25.4; return `${TROWELS.findIndex(([most]) => (l.type === 'field' ? long : 6) < most - 0.4)}${glassy(all) ? ' glass' : ''}${paleFor(all) ? ' white' : ''}`; })) {
    const all = [...new Set(layers.flatMap(cutFrom))].map(tileOf), glass = glassy(all), k = TROWELS.findIndex(([most]) => Math.max(...layers.map(l => l.type === 'field' ? Math.max(...cutFrom(l).map(id => Math.max(...tileOf(id).size))) / 25.4 : 6)) < most - 0.4), notch = (build.trowels ?? startTrowels())[k], how = NOTCH_IN_SHEET[notch], words = NOTCH_WORDS[notch].replace(' square', ''), pale = paleFor(all);
    const on = groups.filter(g => w.groups.get(g)!.some(s => layers.some(l => l.surface === s.id))), kerdi = S && on.every(g => ['pan', 'curb', 'wet-walls', 'niches', 'ready-niches', 'seats', 'ready-seats'].includes(g)), white = (i: Item) => /white/i.test(i.name) === pale, wants: Want[] = [...glass && system === 'custom' ? [['custom-glass-tile-mortar']] as Want[] : [], [setting[system], white], ...(({ schluter: ['schluter-set', 'schluter-fast-set'], laticrete: ['laticrete-254r-platinum-rapid', 'laticrete-multimax-lite', 'laticrete-253-gold'], custom: ['custom-prolite', 'custom-megalite', 'custom-versabond-lht'], mapei: ['mapei-keraflex-super', 'mapei-ultraflex-lft-rapid', 'mapei-keraflex-plus'] } as Record<System, string[]>)[system].map((id): Want => [id, white]))];
    const line = choose(`tile-mortar-${k}${glass ? '-glass' : pale ? '-white' : ''}`, 'Mortar under the tile', on, wants, `${pale ? 'White, because the tile is light, stone or glass and gray could show through' : 'Gray, because the tile is not see-through'}. Counted for a ${words} trowel, ${build.trowels ? 'your own choice' : 'our starting value'} for tile ${TROWELS[k][0] === Infinity ? `over ${TROWELS[k - 1][0]} in` : `up to ${TROWELS[k][0]} in`}.`, 'Lift a tile now and then and look at its back: the sheet wants nearly all of it covered in wet areas.'), at = line && (coverageOf(line.product, line.item).find(x => how.test(x.how) && kerdi && /tile over KERDI/.test(x.how)) ?? coverageOf(line.product, line.item).find(x => how.test(x.how) && !/to the floor|to wall/.test(x.how)) ?? coverageOf(line.product, line.item)[0]);
    if (line && at && !how.test(at.how)) line.check = `Its data sheet gives no amount for a ${words} trowel, so this is counted for: ${at.how}. ${line.check}`;
    const id = material(line, at?.how);
    if (id) { const mine = new Set(layers.map(l => l.id)); job = { ...job, layers: job.layers.map(l => mine.has(l.id) ? { ...l, mortar: id } : l) }; }
    if (line?.product.id === 'schluter-set' && build.floor === 'wood' && on.includes('floors')) warnings.push('SET is under the tile only. Schluter does not recommend it for bonding the mat to plywood or OSB.');
  }

  // ---- Grout and sealant ----
  const SEALANTS = { custom: 'custom-silicone', laticrete: 'laticrete-latasil', mapei: 'mapei-mapesil-t-plus' };
  const nearest = (color: string) => (a: Item, b: Item) => (a.color ? apart(a.color, color) : 999) - (b.color ? apart(b.color, color) : 999);
  const line0 = groutOf(build);
  // An epoxy that somebody chose is never turned into cement grout because another place still had a stand-in: only a line that is named takes its place.
  const epoxy = build.groutLine ? new Set<string>() : new Set(job.materials.filter(m => m.type === 'grout' && c.products.find(p => p.id === m.product)?.kind === 'epoxy-grout').map(m => m.id)), used = [...new Set(tiled.map(l => l.grout))];
  if (line0) for (const id of used) if (epoxy.has(id)) warnings.push(`${tileOf(id).name} stays: it is an epoxy grout that was chosen for this job. Name a grout line to have another everywhere.`);
  /** Litres the joints take, with waste, which decides the size of the bag. */
  const joints = new Map(!line0 ? [] : jobTakeoff(start).items.flatMap(i => i.unit === 'litres' ? [[i.material.id, i.need] as const] : []));
  if (line0) used.filter(id => !epoxy.has(id)).forEach((id, n) => {
    const old = tileOf(id), on = groups.filter(g => w.groups.get(g)!.some(s => tiled.some(l => l.surface === s.id && l.grout === id))), line = choose(n ? `grout-${n + 1}` : 'grout', 'Grout', on, [[line0, undefined, (a, b) => nearest(old.color)(a, b) || packFor(joints.get(id) ?? 0, i => groutLitres(c.products.find(p => p.id === line0)!, i))(a, b)]], `The color nearest to “${old.name}”.`, 'Judge the color on a sample board.');
    if (!line) return;
    const next = asMaterial(c, line.product, line.item, id), made = line.item.color ? next : { ...next, color: old.color }, wide = tiled.find(l => l.grout === id && l.joint > 0 && made.joints && (l.joint < made.joints[0] - 0.05 || l.joint > made.joints[1] + 0.05));
    if (!line.item.color) line.check = 'The catalog does not hold its colors: choose one from the maker’s chart.';
    if (wide) warnings.push(`${made.name} is for joints of ${len(made.joints![0])} to ${len(made.joints![1])}, and ${wide.name} has ${len(wide.joint)}.`);
    job = { ...job, materials: job.materials.map(m => m.id === id ? { ...made, price: old.product === made.product && old.sku === made.sku ? old.price ?? made.price : made.price } : m) }; line.id = id;
  });
  if (tiled.length) {
    const grout = tileOf(used[0]), maker = (Object.keys(GROUTS) as (keyof typeof GROUTS)[]).find(k => c.products.find(p => p.id === grout.product)?.maker === SYSTEM_NAMES[k]) ?? (build.grout !== 'keep' ? build.grout : S ? 'custom' : system as keyof typeof GROUTS);
    // The silicone its maker names after the grout; without one, the nearest color.
    const from = c.products.find(p => p.id === grout.product), worn = from?.items.find(i => i.sku === (grout.sku ?? null) && grout.name === itemName(from, i)), own = from && worn ? matchingSealants(c, from, worn) : [], same = own.find(x => x.p.id === SEALANTS[maker])?.i, other = Object.values(SYSTEM_NAMES).includes(from?.maker ?? '') ? undefined : own[0];
    const line = choose('sealant', 'Sealant in corners and movement joints', groups, [...other ? [[other.p.id, undefined, (a, b) => Number(b === other.i) - Number(a === other.i)] as Want] : [], [SEALANTS[maker], i => !/clear/i.test(i.name), (a, b) => Number(b === same) - Number(a === same) || nearest(grout.color)(a, b)]], 'Silicone in the grout’s color, never grout, wherever two planes meet.'), old = new Set([...job.surfaces.flatMap(s => [...s.edges.map(e => e.sealant), ...s.movementJoints.map(j => j.sealant)]), ...before]), id = material(line, undefined, m => line!.item.color ? m : { ...m, color: grout.color });
    if (id) { job = { ...job, surfaces: job.surfaces.map(s => planned.has(start.surfaces.find(x => x.id === s.id)!) || [...planned].some(x => x.id === s.id) ? { ...s, edges: s.edges.map(e => e.sealant ? { ...e, sealant: id } : e), movementJoints: s.movementJoints.map(j => j.profile ? j : { ...j, sealant: id }) } : s) }; job = { ...job, surfaces: sealAll(job, id) }; for (const x of old) if (x) before.add(x); }
    // The other grouts: each joint in the color of the grout beside it, and where a wall stands on a floor in that of the floor, where water and dirt show it first. That is our own choice.
    if (id && !build.picks.some(p => p.role === 'sealant')) {
      const by = new Map([[used[0], id]]);
      used.slice(1).forEach((g, k) => {
        const next = tileOf(g), p = c.products.find(p => p.id === next.product), had = p?.items.find(i => i.sku === (next.sku ?? null) && next.name === itemName(p, i)), twin = p && had ? matchingSealants(c, p, had).find(x => x.p.id === line!.product.id)?.i : undefined, on = groups.filter(x => w.groups.get(x)!.some(s => tiled.some(l => l.surface === s.id && l.grout === g)));
        const best = twin ?? line!.product.items.filter(i => !/clear/i.test(i.name) && i.color).sort(nearest(next.color))[0]; if (!best || best === line!.item) { by.set(g, id); return; }
        const more = choose(`sealant-${k + 2}`, 'Sealant beside another grout', on, [[line!.product.id, i => !/clear/i.test(i.name), (a, b) => Number(b === best) - Number(a === best) || nearest(next.color)(a, b)]], `In the color of ${next.name}, which is used there.`), its = material(more, undefined, m => more!.item.color ? m : { ...m, color: next.color }); by.set(g, its ?? id);
      });
      const met = meetings(job);
      job = { ...job, surfaces: job.surfaces.map(s => !tiled.some(l => l.surface === s.id) ? s : { ...s, edges: s.edges.map(e => { const side = e.sealant === id && sidesOf(s).find(x => x.side === e.side && (x.opening?.id ?? null) === e.opening); return side ? { ...e, sealant: by.get(groutBeside(job, side, met) ?? '') ?? id } : e; }), movementJoints: s.movementJoints.map(j => j.sealant === id ? { ...j, sealant: by.get(tiled.find(l => l.surface === s.id)!.grout) ?? id } : j) }) };
      // A color that no joint took after all is not bought.
      for (const l of lines.filter(l => /^sealant-/.test(l.role) && l.id && l.id !== id)) if (!usedBy(job, l.id).length) { job = { ...job, ...withoutMaterial(job, l.id) }; lines.splice(lines.indexOf(l), 1); }
    }
  }

  // ---- Sealer for real stone ----
  const stony = groups.filter(g => w.groups.get(g)!.some(s => stoneFace(job, s) > 0));
  if (stony.length) {
    const need = count({ by: 'stone-face', on: stony, step: [0, 0] }), holds = (p: string) => (i: Item) => { const x = c.products.find(q => q.id === p), at = x && x.coverage.find(k => k.how.startsWith(i.name)); return at ? areaMm2(at.least) : null; };
    const of = (p: string): Want => [p, i => holds(p)(i) !== null, packFor(need, holds(p))], line = choose('sealer', 'Sealer for natural stone', stony, SEALERS.map(of), 'Real stone drinks water and stains. Daltile’s care page strongly recommends sealing all stone, and again every couple of years. Counted once over the face of the stone, at the least its maker says one bottle covers; dense, polished stone can take a quarter of that.', 'Try it on a spare piece first: some sealers change the color.');
    if (line) { const at = line.product.coverage.find(k => k.how.startsWith(line.item.name)), wait = line.product.facts.find(f => f.label === 'Seal new work after')?.value; part(line, at ? { by: 'stone-face', on: stony, per: areaMm2(at.least) } : 1, wait ? `For the stone, once the grout has dried ${wait}` : 'For the stone, after grouting, when its label allows'); }
  }

  // A single wall touches nothing in the drawing, though it stands on a counter.
  const seal = lines.find(l => l.role === 'sealant');
  if (seal?.product && !seal.skipped && !job.surfaces.some(x => x.edges.some(e => e.sealant === seal.id) || x.movementJoints.some(j => j.sealant === seal.id))) seal.check = 'Not counted yet: the drawing has no joint for it. Where the tile meets a counter or a tub, choose it for that edge under Setting.';
  if (job.surfaces.some(x => [...planned].some(y => y.id === x.id) && [x, ...x.openings].some(y => /\bfire/i.test(y.name)))) warnings.push('There is a fireplace. Nothing here was chosen for heat: check the board, mat, mortar and sealant, and how far from the opening each may be used, with the fireplace’s manual and the local code.');

  // Small stones and mosaic over a mat that is not made for them: the mat stays in the plan, since the rest of the floor may want it, but it is said.
  for (const s of job.surfaces) if ([...planned].some(p => p.id === s.id) && s.waterproofing) {
    const laid = (() => { try { return layoutSurface(job, s.id); } catch { return null; } })(); // what cannot be laid is reported with its surface
    const small = smallOnMat(job, s, laid); if (!small.length) continue;
    const role = lines.find(l => l.id === s.waterproofing)?.role ?? 'floor-mat';
    warnings.push(`${s.name}: ${small.map(x => x.text).join(' ')} The mat is in the plan all the same, because it is the usual one of this system for the whole floor. Before you buy it, leave it out (“${role}”) and tile on the ${build.floor === 'wood' ? 'floor board instead' : 'slab itself'}, or keep the small pieces off this floor.`);
  }

  // ---- What the tile is set on, in words ----
  const said = (g: Group): string => {
    const on = lines.filter(l => l.on.includes(g) && l.product && !l.skipped && /board|tray|bed|membrane|mat$|curb$|^ready-niche/.test(l.role) && !/mortar/.test(l.role)).map(l => l.product!.name), base = g === 'pan' ? FLOOR_WORDS[build.floor] : g === 'floors' ? FLOOR_WORDS[build.floor] : g === 'outdoors' ? 'Concrete' : BASE_WORDS[g === 'dry-walls' ? build.dryWalls : build.walls];
    return [base, ...new Set(on)].join(', then ');
  };
  const words = new Map(groups.flatMap(g => w.groups.get(g)!.map(s => [s.id, said(g)] as const)));
  job = { ...job, surfaces: job.surfaces.map(s => words.has(s.id) ? { ...s, substrate: words.get(s.id)!, edges: s.edges.toSorted((a, b) => (a.opening ?? '').localeCompare(b.opening ?? '') || a.side - b.side) } : s) };

  // Materials the build-up replaced, unless they carry a price somebody entered.
  for (const id of [...before, ...bands]) { const m = job.materials.find(x => x.id === id); if (m && (!m.price || isListPrice(c, m)) && !usedBy(job, id).length) job = { ...job, ...withoutMaterial(job, id) }; }
  const makers = [...new Set(lines.filter(l => l.product && !l.skipped && !/^(grout|sealant|sealer)/.test(l.role)).map(l => l.product!.maker))], boards = new Set(['USG', 'James Hardie', 'Johns Manville', 'Buildex', 'Backer-On', 'Saint-Gobain ADFORS', 'Custom Building Products'].filter(m => m !== 'Custom Building Products' || lines.every(l => l.product?.maker !== m || /-(board|screws|tape)$/.test(l.role)))), mixed = makers.filter(m => !boards.has(m) && m !== name);
  if (mixed.length) warnings.push(`${mixed.join(' and ')} ${mixed.length === 1 ? 'is' : 'are'} mixed into the ${name} system. A system warranty often asks for one maker’s parts throughout: ask ${name} before you count on it.`);
  // Counted again now that all of it is there: with the base known, the boards of its walls go down to the subfloor.
  job = { ...job, parts: liveParts(job) };
  if (steam) {
    if (!STEAM_SHEETS[system]) warnings.push(`Nothing that was read says that a membrane of ${name} is for steam showers, so the usual one is in the plan. Ask ${name}, or take ${(Object.keys(STEAM_SHEETS) as System[]).filter(k => STEAM_SHEETS[k]).map(k => SYSTEM_NAMES[k]).join(', ')}, who each have a sheet for them.`);
    const met = steamFound(job)!; warnings.push(...met.out, ...met.open);
  }
  return { job, lines, warnings, groups, drain: drawnDrain, trays, refused };
}

/** What the build-up would add now, because something was drawn after it was worked out: a first niche or valve, another wall. */
export type Behind = { /** What it does, in the words of the plan, and for which kinds of surface. */ lines: { role: string; does: string; on: Group[]; part: boolean }[]; /** Its result with the choices of the job. */ job: Job };
/** The same, and what the build-up still counts though the drawing no longer has it: the tray of a shower floor that was taken out, or has another size now. */
export type OutOfDate = Behind & { extra: { role: string; name: string; count: number; unit: string }[] };
export function behindWords(b: Pick<Behind, 'lines'>): string {
  const words = [...new Set(b.lines.map(l => l.does.replace(/^[A-Z](?=[a-z])/, x => x.toLowerCase())))], on = [...new Set(b.lines.flatMap(l => l.on))], where = on.length <= 2 ? ` (${on.map(g => GROUP_WORDS[g].toLowerCase()).join(', ')})` : '';
  return words.join(', ') + where;
}
/** A tray or a curb is bought in a size, and does not grow with the drawing: whether the floor or entrance as it is drawn now takes another one. A pick of the user is in the plan as well, so it is
 *  the same on both sides. One that was set to none by hand is left alone, and so is another number of the same size, which may be what is on hand. */
const otherSize = (had: Part[], now: Part): boolean => /^(tray|curb)$/.test(now.role ?? '') && !now.counts && now.count > 0 && had.some(p => p.count > 0) && had.every(p => !p.counts && (p.product !== now.product || p.sku !== now.sku || p.name !== now.name));
/** Null when the job has no build-up, or nothing is missing. Amounts of what is there follow the drawing by themselves; what was changed by hand is not held against it. */
export function behind(job: Job, c: Catalog): Behind | null { const found = outOfDate(job, c); return found?.lines.length ? found : null; }
/** Null when the build-up is right for the drawing: nothing is missing in it and nothing is left over. */
export function outOfDate(job: Job, c: Catalog): OutOfDate | null {
  if (!job.build) return null;
  const plan = assemble(job, c, job.build), was = new Map(job.surfaces.map(s => [s.id, s])), laid = new Map(job.layers.map(l => [l.id, l])), w = workGroups(job), groupOf = new Map([...w.groups].flatMap(([g, all]) => all.map(s => [s.id, g] as const)));
  const lines = plan.lines.flatMap((l): Behind['lines'] => {
    if (!l.product || l.skipped || !l.id) return [];
    let on: Group[] = [];
    if (l.part) {
      const now = plan.job.parts.find(p => p.id === l.id)!, had = job.parts.filter(p => p.role === l.role);
      on = !had.length ? now.count > 0 ? l.on : [] : otherSize(had, now) ? l.on : now.counts ? now.counts.on.filter(g => had.every(p => p.counts && !p.counts.on.includes(g))) : [];
    } else {
      const bare = plan.job.surfaces.filter(s => s.waterproofing === l.id && !was.get(s.id)?.waterproofing || s.edges.some(e => e.strips.includes(l.id) && !(was.get(s.id)?.edges.find(x => x.side === e.side && x.opening === e.opening)?.strips.length))).map(s => s.id), under = plan.job.layers.filter(x => x.mortar === l.id && !laid.get(x.id)?.mortar).map(x => x.surface);
      on = [...new Set([...bare, ...under].flatMap(id => groupOf.get(id) ?? []))];
    }
    return on.length ? [{ role: l.role, does: l.does, on, part: l.part }] : [];
  });
  // Left over for sure is only what the build-up has no use for any more and what still has a number. What is counted from the drawing went to none by itself.
  const roles = new Set(plan.lines.map(l => l.role)), extra = liveParts(job).flatMap(p => p.role && !isHalf(p) && p.count > 0 && (!roles.has(p.role) || plan.job.parts.some(now => now.role === p.role && otherSize([p], now))) ? [{ role: p.role, name: p.name, count: p.count, unit: p.unit }] : []);
  return lines.length || extra.length ? { lines, extra, job: plan.job } : null;
}

const size = (r: Surface['outline']): [number, number] => { const b = bounds([r]); return [b.x1 - b.x0, b.y1 - b.y0]; };
/** A slot drain in the size of its grate: its middle stays along the floor, and across it the side that is at the wall. */
function likeGrate(s: Surface, o: Opening, long: number, wide: number): Ring {
  const b = bounds([o.outline]), floor = bounds([s.outline]), level = b.x1 - b.x0 >= b.y1 - b.y0, [w, h] = level ? [long, wide] : [wide, long];
  const at = (p: number, q: number, n: number, low: number, high: number) => p - low < 1 ? low : high - q < 1 ? high - n : (p + q - n) / 2;
  return rect(tidy(level ? (b.x0 + b.x1 - w) / 2 : at(b.x0, b.x1, w, floor.x0, floor.x1)), tidy(level ? at(b.y0, b.y1, h, floor.y0, floor.y1) : (b.y0 + b.y1 - h) / 2), w, h);
}
/** The job with the drain drawn as its grate is. */
export const fitDrain = (job: Job, d: NonNullable<Plan['drain']>): Job => ({ ...job, surfaces: job.surfaces.map(s => s.id === d.surface ? { ...s, openings: s.openings.map(o => o.id === d.opening ? { ...o, outline: d.outline } : o) } : s) });
/** The floor of a shower as one rectangle in plan, whatever number of slopes it has. */
function panBox(pan: Surface[]): [number, number] {
  if (!pan.length) return [0, 0];
  const turn = pan[0].place.turnDeg * Math.PI / 180, pts = pan.flatMap(s => { const t = s.place.turnDeg * Math.PI / 180, ct = Math.cos(s.place.tiltDeg * Math.PI / 180); return s.outline.map(([u, v]) => { const x = s.place.x + u * Math.cos(t) - v * ct * Math.sin(t), y = s.place.y + u * Math.sin(t) + v * ct * Math.cos(t); return [x * Math.cos(turn) + y * Math.sin(turn), y * Math.cos(turn) - x * Math.sin(turn)] as [number, number]; }); });
  return size(pts);
}
const curbHeight = (top: Surface, pan: Surface[]) => top.place.z - Math.max(...(pan.length ? pan : [top]).flatMap(s => s.outline.map(([, v]) => s.place.z + v * Math.sin(s.place.tiltDeg * Math.PI / 180))));
const tapeLength = (l: Line): number | null => l.item?.size ? lengthMm(l.item.size[0]) : null;
