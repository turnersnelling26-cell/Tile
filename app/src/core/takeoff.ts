// What to buy, counted from the real pieces.
import { keptDry, liveParts, packsUsed, workGroups } from './amounts.ts';
import { sealantAt, profilesThrough, sealantThrough, stripsNeeded, undecidedEdge } from './edges.ts';
import { edgesInView } from './freeEdge.ts';
import { spacingGaps } from './spacing.ts';
import { bareDoors, doorsOf } from './doorways.ts';
import { levelerUnderBed } from './prep.ts';
import { wetPlan } from './wet.ts';
import { showing } from './courses.ts';
import { edgeAt, endRuns, freeEnds, meetings, miters, outsides, sameSide, sidesOf, sideWhere, stretchesOf, type Side } from './sides.ts';
import { cutFrom, inlayOf, isTile, newId, type Job, type Layer, type Material, type Part, type Surface } from './job.ts';
import { area, bounds, ringArea } from './geometry.ts';
import { layoutSurface, type Piece, type SurfaceLayout } from './layout.ts';
import { unitArea } from './library.ts';
import { isMixed, sameFace } from './mix.ts';
import { blankNotes, moreBlanks } from './making.ts';
import { withOffcuts } from './offcuts.ts';
import { isPanel, panelPlans, planFaces } from './panels.ts';
import { ledgerCorner, setTight } from './raised.ts';
import { laidSheets, perSheet, type LaidSheet } from './sheets.ts';
import { countedTwice, throughs } from './through.ts';
import { endsAtFloor, flightsOf, isNosing, nosedPart, type Flight } from './stairs.ts';
import { crossed, tileable } from './surface.ts';
import { formatArea, formatLength, formatRun, inches, SQFT_MM2, type Units } from './units.ts';
import { plural as count } from './words.ts';
import { BASE_CORNER, baseCornerParts, isFoot } from './wallBase.ts';
import { cutPlan, toBuy, type StonePlan } from '../make/nest.ts';

export type StoneUse = { material: Material; pieces: number; /** Finished area (mm²). */ area: number };
export type TileUse = { material: Material; tiles: number; order: number;
  /** For tile that comes on sheets: sheets laid, counting a whole one for every cut one, or for tile taken off them the share of a sheet it takes;
   *  and that with waste, rounded up. */ sheets: { used: number; order: number; /** Laid sheet by sheet. */ whole: boolean } | null };
export type LayerTakeoff = {
  layer: Layer;
  /** Each tile it is made of. A border can have another one for its corners. */ kinds: TileUse[];
  /** Inlay stone, which is cut from tiles or slabs. Then the two tile counts are 0. */ stones: StoneUse[];
  /** Tiles used, counting a whole tile for every cut one: offcuts are not reused. */ tiles: number;
  /** With the job's waste allowance, rounded up. */ order: number;
  /** Area of tile laid (mm²). */ tileArea: number;
  /** Joints filled with grout (mm²). The edge gap is left out: it takes sealant or trim. */ jointArea: number;
  /** Grout for joints filled to the full tile thickness, before waste (cm³). */ groutCm3: number;
  /** What its mortar has to cover: the tile and its joints (mm²). */ bedded: number;
};

/** A sheet of mosaic that single tiles are exchanged on is kept from this share of one color on; with less it is quicker to set its place chip by chip. Our own choice. */
const KEEP_SHEET = 0.75;
/** Mosaic that comes on sheets of one color, laid in several colors: what the setter does with each sheet. `one`: it goes on as it comes. `mended`: chips are cut out of it and others put in. `built`: its place is set chip by chip. */
export type HandSheet = { sheet: LaidSheet; way: 'one' | 'mended' | 'built'; /** The color it is bought in; null when built. */ lead: Material | null; /** Chips that are put in by hand. */ chips: number };
/** Null for a layer whose tile does not come on sheets, is all alike, or could not be laid in its sheets anyway. */
export function handSheets(layer: Layer, main: Material, pieces: Piece[]): HandSheet[] | null {
  if (layer.type !== 'field' || !main.sheet || !isMixed(layer) || layer.soldAs || 'others' in layer.pattern) return null;
  const laid = laidSheets({ ...layer, mix: null, swaps: [] }, main, pieces), like = (m: Material) => m.sheet?.across === main.sheet!.across && m.sheet.up === main.sheet!.up;
  return laid?.map((sheet): HandSheet => {
    const colors = [...Map.groupBy(sheet.pieces, p => p.material)].map(([m, own]) => [m, new Set(own.map(p => p.tile)).size] as const).sort((a, b) => b[1] - a[1]), all = colors.reduce((n, c) => n + c[1], 0), [lead, most] = colors[0];
    return !like(lead) || most < KEEP_SHEET * all ? { sheet, way: 'built', lead: null, chips: all } : { sheet, way: most === all ? 'one' : 'mended', lead, chips: all - most };
  }) ?? null;
}
/** The extra work of such layers of a job, all together; null when there is none. */
export function handWork(job: Job): { sheets: number; one: number; mended: number; built: number; chips: number } | null {
  const sum = { sheets: 0, one: 0, mended: 0, built: 0, chips: 0 };
  for (const s of job.surfaces) {
    if (!job.layers.some(l => l.surface === s.id && l.type === 'field' && isMixed(l) && job.materials.find(m => m.id === l.material)?.sheet) || crossed(job, s)) continue;
    try { for (const { layer: l, pieces } of layoutSurface(job, s.id).layers) if (l.type === 'field') for (const h of handSheets(l, job.materials.find(m => m.id === l.material)!, pieces) ?? []) { sum.sheets++; sum[h.way]++; sum.chips += h.chips; } } catch { continue; }
  }
  return sum.chips ? sum : null;
}

export function takeoff(job: Job, surfaceId: string, layout: SurfaceLayout = layoutSurface(job, surfaceId)): LayerTakeoff[] {
  const { layers } = layout, waste = 1 + job.rules.wastePercent / 100;
  return layers.map(({ layer, depth, pieces, grouted, sheets }) => {
    const inlay = inlayOf(layer) !== null;
    const hand = layer.type === 'field' ? handSheets(layer, job.materials.find(m => m.id === layer.material)!, pieces) : null, /** Sheets of a color that go on, also where an edge cuts them: with only their chips counted there would be too few. */ kept = (m: Material) => hand?.filter(h => h.lead === m).length ?? 0;
    const kinds = inlay ? [] : [...Map.groupBy(pieces, p => p.material)].map(([material, own]): TileUse => { const tiles = layer.type === 'mosaic' ? up(new Set(own.map(p => p.tile)).size / chipsFrom(material, layer.chip)) : new Set(own.map(p => p.tile)).size; const used = sheets?.length ?? (material.sheet ? Math.max(kept(material), tiles / perSheet(material)) : 0); return { material, tiles, order: up(tiles * waste), sheets: material.sheet ? { used, order: up(used * waste), whole: !!sheets } : null }; });
    const tiles = kinds.reduce((s, k) => s + k.tiles, 0), tileArea = pieces.reduce((s, p) => s + p.area, 0);
    const bedded = area(grouted), jointArea = Math.max(0, bedded - tileArea);
    return {
      layer, kinds, tiles, order: kinds.reduce((s, k) => s + k.order, 0),
      tileArea, jointArea, groutCm3: setTight(job, layer) ? 0 : jointArea * depth / 1000, bedded,
      stones: inlay ? [...Map.groupBy(pieces, p => p.material)].map(([material, own]) => ({
        material, pieces: own.length, area: own.reduce((s, p) => s + p.area, 0),
      })) : [],
    };
  });
}

/** How many chips one tile gives: 1 when it is a chip itself. Nothing is taken off for the width of the cuts. */
export const chipsFrom = (m: Material, chip: number): number => Math.max(1, Math.floor(m.size[0] / chip + 1e-6)) * Math.max(1, Math.floor(m.size[1] / chip + 1e-6));

/** One line of the buying list: a material, for the whole job. */
export type Purchase = {
  material: Material;
  /** The layers, or for setting materials the surfaces, it is for. */ layers: string[];
  /** What it is counted in. A stone used both as field tile and in an inlay has a line for each. */ unit: 'tiles' | 'sheets' | 'litres' | 'area' | 'length' | 'stone';
  /** Tiles or whole sheets, litres of mixed grout or sealant, area (mm², also for the finished stone of an inlay) or length (mm) in the drawings, before waste. */ used: number;
  /** With waste. Whole tiles or sheets, litres, mm², or for a length the number of pieces to buy, and for inlay the number of whole tiles or slabs. */ need: number;
  /** What is there already and taken off: tiles, sheets or pieces, or packs of what is counted in litres or by area. Null for stone for inlay (see `stock`) and tile made in clay. */ have: number | null;
  /** Whole packs to buy; null when the pack's contents are not entered. */ packs: number | null;
  /** Null when there is no price, or it cannot be worked out. */ cost: number | null;
  /** What is still missing or worth knowing, in words. */ notes: string[];
  /** Nothing is bought for this line: it comes out of bags that are counted on another. In words, with how much. */ shared?: string;
};
export type JobTakeoff = { items: Purchase[]; /** What is bought by the piece, as entered, with what it costs. */ parts: { part: Part; cost: number | null; /** As with `shared` of a purchase. */ shared?: string }[]; /** Sum of the known costs. */ total: number; /** Items without a cost. */ unpriced: number; /** Surfaces that could not be laid out, so are not counted. */ failed: string[];
  /** What the job does not say yet, so is not in the list, in words. */ gaps: string[]; /** Edges of the tile of which nobody has said how they end, so that nothing is counted for them; empty when there are none. */ undecided: string };

/** The last line of the list. Nothing priced at all is no $0.00: `amount` is null then. */
export function sumOf({ items, parts, total, unpriced }: Pick<JobTakeoff, 'items' | 'parts' | 'total' | 'unpriced'>): { label: string; amount: number | null } {
  if (!unpriced) return { label: 'Total', amount: total };
  if (!items.some(i => i.cost !== null && !i.shared && (i.cost > 0 || i.material.price)) && !parts.some(p => p.cost !== null && !p.shared && p.part.price !== null)) return { label: 'No total yet: nothing on this list has a price', amount: null };
  return { label: `Total so far, without ${count(unpriced, 'item')} that ${unpriced === 1 ? 'has' : 'have'} no cost`, amount: total };
}

// Rounded first, so 70 tiles plus 10% is 77 and not 78 from a stray 0.0000001.
const up = (n: number) => Math.ceil(+n.toFixed(6));
const cents = (n: number | null) => n === null ? null : Math.round(n * 100) / 100;

const plural = (kind: Material['pack']['kind']) => kind === 'box' ? 'boxes' : `${kind}s`;

/** What is left to buy once `have` of it is taken off, and what to say about that. `one` is what it is counted in. */
function less(need: number, have: number, one: string, check: string): { buy: number; notes: string[]; /** Nothing has to be bought. */ enough: boolean } {
  const buy = Math.max(0, need - have), many = (n: number) => `${+n.toFixed(2)} ${n === 1 ? one : one === 'box' ? 'boxes' : `${one}s`}`;
  return { buy, enough: have > 0 && buy === 0, notes: have ? [`${many(have)} on hand${buy ? `, so ${many(buy)} to buy` : ', which is enough'}. ${check}`.trim()] : [] };
}

function tilePurchase(material: Material, layers: string[], used: number, cells: number, waste: number, have: number, units: Units, /** Blanks for tests and spares of decorated tile. */ more = 0): Purchase {
  const { price } = material, notes: string[] = [], need = up(used * waste + (material.sheet ? more / perSheet(material) : more)), sheeted = material.sheet !== null, one = sheeted ? 'sheet' : 'piece';
  // A pack of one sheet holds just that, whatever else was entered before the tile was put on sheets.
  const pack = sheeted && material.pack.kind === 'sheet' ? { ...material.pack, pieces: 1, area: null } : material.pack;
  // Area is counted with the joints, the way sheets and boxes state what they cover.
  const cell = used ? cells / used : 0;
  const { buy, enough, notes: own } = less(need, have, sheeted ? 'sheet' : 'tile', 'Check that its lot and shade match before mixing it in.');
  notes.push(...own);
  if (enough) return { material, layers, unit: sheeted ? 'sheets' : 'tiles', used: sheeted ? up(used) : used, need, have, packs: 0, cost: 0, notes };
  const packs = pack.pieces ? up(buy / pack.pieces) : pack.area ? up(buy * cell / pack.area) : null;
  if (packs === null) notes.push(pack.kind === 'sheet' ? `Ask for sheets for ${formatArea(buy * cell, units)}, waste included. Enter the area one sheet covers to have them counted.` : `Enter what one ${pack.kind} holds to count ${plural(pack.kind)}.`);
  let cost: number | null = null;
  if (!price) notes.push('No price entered.');
  else if (price.per === 'pack') cost = packs === null ? null : packs * price.amount;
  else if (price.per === 'ft' || price.per === 'm') notes.push('Tile cannot be priced by length.');
  else {
    // Full packs are paid for in full, even when the price is by the piece or by area.
    const pieces = packs !== null && pack.pieces ? packs * pack.pieces : buy;
    const area = packs !== null && pack.area ? packs * pack.area : pieces * cell;
    cost = price.amount * (price.per === 'piece' ? pieces : area / (price.per === 'sqft' ? SQFT_MM2 : 1e6));
    if (price.per === 'piece' && packs !== null && !pack.pieces) { cost = null; notes.push(`Priced by the ${one}, but the number of ${one}s in a ${pack.kind} is not entered.`); }
  }
  return { material, layers, unit: sheeted ? 'sheets' : 'tiles', used: sheeted ? up(used) : used, need, have, packs, cost: cents(cost), notes };
}

/** Packs to buy besides those on hand. */
function packsLeft({ pack: { kind } }: Material, packs: number | null, have: number): { packs: number | null; notes: string[]; enough: boolean } {
  if (packs === null) return { packs, enough: false, notes: have ? [`What is on hand is taken off once it is known what one ${kind} holds.`] : [] };
  const { buy, notes, enough } = less(packs, have, kind, 'Check that it is still good to use.');
  return { packs: up(buy), notes, enough };
}

/** Grout and sealant, in litres. */
function volumePurchase(material: Material, layers: string[], used: number, waste: number, have: number, laid?: Laid): Purchase {
  const { pack, price } = material, need = used * waste, { packs, notes, enough } = packsLeft(material, laid?.packs ?? (pack.litres ? up(need / pack.litres) : null), have), what = material.type === 'grout' ? 'Grout' : 'Sealant';
  if (laid) notes.unshift(laid.note);
  if (packs === null) notes.push(`Enter how many litres one ${pack.kind} ${material.type === 'grout' ? 'makes' : 'holds'} to count ${plural(pack.kind)}.`);
  if (enough) return { material, layers, unit: 'litres', used, need, have, packs, cost: 0, notes };
  if (!price) notes.push('No price entered.');
  else if (price.per !== 'pack') notes.push(`${what} is priced by the pack.`);
  return { material, layers, unit: 'litres', used, need, have, packs, cost: price?.per === 'pack' && packs !== null ? cents(packs * price.amount) : null, notes };
}

/** What several lines take together from the same packs, not rounded yet, and in whole packs. */
type Laid = { need: number; packs: number; note: string; whole: number };
/** What goes by area: mortar, waterproofing, and tile sold in sets. */
function areaPurchase(material: Material, layers: string[], used: number, waste: number, have: number, laid?: { need: number; packs: number; note: string }): Purchase {
  const { pack, price } = material, need = laid?.need ?? used * waste, { packs, notes, enough } = packsLeft(material, laid?.packs ?? (pack.area ? up(need / pack.area) : null), have);
  if (laid) notes.unshift(laid.note);
  if (packs === null) notes.push(`Enter the area one ${pack.kind} covers${material.type === 'mortar' ? ' with your trowel' : material.type === 'waterproofing' ? ' with all its coats' : material.type === 'set' ? ', joints included,' : ''} to count ${plural(pack.kind)}.`);
  if (enough) return { material, layers, unit: 'area', used, need, have, packs, cost: 0, notes };
  let cost: number | null = null;
  if (!price) notes.push('No price entered.');
  else if (price.per === 'pack') cost = packs === null ? null : packs * price.amount;
  else if (price.per !== 'sqft' && price.per !== 'm2') notes.push(`This is counted by area, so a price by the ${price.per === 'piece' ? 'piece' : 'length'} cannot be used.`);
  else cost = price.amount * (packs !== null && pack.area ? packs * pack.area : need) / (price.per === 'sqft' ? SQFT_MM2 : 1e6);
  return { material, layers, unit: 'area', used, need, have, packs, cost: cents(cost), notes };
}
const wholes = (n: number) => `${n} ${n === 1 ? 'tile or slab' : 'tiles or slabs'}`;
/** Stone for inlay. It is bought in whole tiles or slabs, however little of the last one is used, and only what is not there already. */
function stonePurchase(material: Material, layers: string[], used: number, plan: StonePlan | undefined, waste: number, units: Units): Purchase {
  const { pack, price } = material, [w, h] = plan?.sheet ?? material.size, need = plan ? toBuy(plan, waste) : 0, notes: string[] = [], taken = plan?.sheets.length ?? 0, own = plan?.sheets.filter(s => s.stock).length ?? 0;
  if (taken) notes.push(`Arranged under Cutting, the pieces take ${wholes(taken)}${own ? `, ${own === taken ? own === 1 ? 'which is' : 'all of them' : own} on hand` : ''}. New ones are ${formatLength(w, units)} × ${formatLength(h, units)}.`);
  notes.push('Cut into inlay. Ask the cutting shop how much stone it needs before ordering.');
  if (plan?.tooBig.length) notes.push(`${plan.tooBig.length} of its pieces ${plan.tooBig.length === 1 ? 'is' : 'are'} too big for one tile or slab of this size, so not counted.`);
  const each = pack.pieces ?? (pack.kind === 'piece' ? 1 : null), packs = each ? up(need / each) : pack.area ? up(need * w * h / pack.area) : null;
  if (packs === null && need) notes.push(`Enter what one ${pack.kind} holds to count ${plural(pack.kind)}.`);
  const bought = packs !== null && each ? packs * each : need;
  let cost: number | null = null;
  if (!need && !plan?.tooBig.length) cost = 0;
  else if (!price) notes.push('No price entered.');
  else if (price.per === 'pack') cost = packs === null ? null : packs * price.amount;
  else if (price.per === 'piece') cost = bought * price.amount;
  else if (price.per === 'ft' || price.per === 'm') notes.push('Stone cannot be priced by length.');
  else cost = price.amount * (packs !== null && !each ? packs * pack.area! : bought * w * h) / (price.per === 'sqft' ? SQFT_MM2 : 1e6);
  return { material, layers, unit: 'stone', used, need, have: null, packs, cost: cents(cost), notes };
}

/** Inlay tile the user forms from clay. It is not bought, so only a cost of their own by area can be counted. */
function clayPurchase(material: Material, layers: string[], used: number, waste: number): Purchase {
  const { price } = material, need = used * waste, byArea = price?.per === 'sqft' || price?.per === 'm2', notes = ['Made in clay by you: the cutters, spares and amount of clay are under Cutting. Clay and glaze are not on this list.'];
  if (!price) notes.push('No price entered. Enter what it costs you by area, or 0.');
  else if (!byArea) notes.push('Tile you make is counted by its finished area, so give its cost by area.');
  return { material, layers, unit: 'area', used, need, have: null, packs: null, cost: byArea ? cents(price!.amount * need / (price!.per === 'sqft' ? SQFT_MM2 : 1e6)) : null, notes };
}

/** Trim and band, cut from pieces of one length. */
function stripPurchase(material: Material, layers: string[], runs: number[], waste: number, units: Units, have: number, laid?: Laid): Purchase {
  const { pack, price, size: [piece] } = material, { pieces: own1, joined } = stripsNeeded(runs, piece, waste), pieces = laid?.packs ?? own1, over = pieces * piece - (laid ? laid.whole * piece : runs.reduce((a, b) => a + b, 0) * waste), boxed = pack.kind === 'box', { buy, enough, notes: own } = less(pieces, have, 'piece', ''), left = up(buy);
  const packs = !boxed || enough ? left : pack.pieces ? up(left / pack.pieces) : null, notes = [`For ${count(runs.length, 'side')}, in ${pack.kind === 'roll' ? 'rolls' : 'pieces'} of ${formatRun(piece, units)}.`, ...laid ? [laid.note] : [], ...own];
  // Some makers sell their band in one long roll only. Whoever orders it for a few feet should see that.
  if (pack.kind === 'roll' && over > piece / 50) notes.push(leftOver(over, units));
  if (joined) notes.push(`${joined === 1 ? 'One side is' : `${joined} sides are`} longer than a piece, so ${joined === 1 ? 'it has' : 'they have'} a joint.`);
  if (packs === null) notes.push('Enter how many pieces one box holds to count boxes.');
  let cost: number | null = null;
  const bought = packs !== null && boxed ? packs * pack.pieces! : left;
  if (enough) cost = 0;
  else if (!price) notes.push('No price entered.');
  else if (price.per === 'pack') cost = packs === null ? null : packs * price.amount;
  else if (price.per === 'piece') cost = bought * price.amount;
  else if (price.per === 'ft' || price.per === 'm') cost = bought * piece / (price.per === 'ft' ? 304.8 : 1000) * price.amount;
  else notes.push('Trim is counted by length, so a price by area cannot be used.');
  return { material, layers, unit: 'length', used: runs.reduce((a, b) => a + b, 0), need: pieces, have, packs, cost: cents(cost), notes };
}

/** Epoxy grout of which the color is one box and what makes it hard another, each with an item number of its own. One goes with each color pack, by the maker's own page
 *  (`goesWith` of the product in the catalog). Without it the grout cannot be mixed, so it is a line of the list by itself, and follows the color pack. */
const HALVES: Record<string, Pick<Part, 'name' | 'sku' | 'unit' | 'note'>> = {
  'custom-ceg-lite': { name: 'CEG-Lite Part B, 9.5 lb pail', sku: 'LWCEGB1-EA', unit: 'pail', note: 'One with each color tub (part A). The grout is mixed from both' },
  'bostik-ezpoxy-ezclean': { name: 'EzPoxy EzClean Resin Kit, part A and part B', sku: '30850997', unit: 'box', note: 'One with each sand/colorant pack. The grout is mixed from both' },
};
export const isHalf = (p: Part): boolean => p.role === 'grout-half' || p.role === CORNER || p.role === BASE_CORNER;
/** The maker's corner pieces of stacked stone. Like the other half of a grout they follow a line of the list, are always counted anew, and are only kept in the job for their price. */
const CORNER = 'ledger-corner';
type Turned = { rows: number; corners: number; /** What the legs of those pieces lie on, of both sides together (mm²). */ covered: number };
/** The long and the short leg of the corner piece of a stacked stone (mm), or null where that cannot be told. MSI prints "6 x 12 x 6" or "6 x 18" on the page for one kind of number, "…618COR", and
 *  "9 x 12 x 6" or "9 x 18" for "…918COR": the height, then the legs, 18 in together. "6 x 6" can be read in two ways, so nothing is taken off for it. `counts-14.test.ts` holds this against the catalog. */
const cornerLegs = (m: Material): [number, number] | null => /[69]18COR/.test(ledgerCorner(m) ?? '') ? [inches(12), inches(6)] : null;
/** How many corner pieces each stacked stone takes: in every upright outside corner that it turns, one for each row, whichever leg lies on which side. Our own count, from the height of the
 *  corner and of a panel. Corners with a trim or a miter take none, and neither does stone that is set upright. Rows are not looked at one by one: a corner is rounded up to whole rows. */
function cornerPieces(job: Job): Map<string, Turned> {
  const out = new Map<string, Turned>(), legs = (m: Material, x: Side) => { const l = cornerLegs(m), b = bounds([x.surface.outline]), room = (Math.abs(x.inward[0]) > 0.5 ? b.x1 - b.x0 : b.y1 - b.y0) / Math.max(1, new Set(all.filter(c => c.square && c.one.surface === x.surface).map(c => c.one.side)).size); return l ? l.reduce((n, v) => n + Math.min(v, room), 0) / 2 : 0; }, all = job.materials.some(m => m.bumps === 'ledger') ? outsides(job) : [];
  for (const c of all) {
    // Every other corner piece is turned round, so each side gets the long leg in one row and the short one in the next: half of both, or less where the side is narrower than a leg.
    if (!c.square || edgeAt(c.one).laps !== 0 || edgeAt(c.other).laps !== null) continue;
    const back = all.find(x => x.one === c.other && x.other === c.one)!, there = showing(job, back.one, back.from, back.length);
    for (const m of job.materials) {
      if (m.bumps !== 'ledger') continue;
      const on = (list: typeof there) => list.filter(x => x.layer.type === 'field' && x.layer.material === m.id && x.layer.rotationDeg % 180 === 0 && x.high - x.low > 0.9 * x.length);
      const met = on(showing(job, c.one, c.from, c.length)).flatMap(a => on(there).map(b => Math.min(a.high, b.high) - Math.max(a.low, b.low))).filter(h => h > 1);
      if (!met.length) continue;
      const had = out.get(m.id) ?? { rows: 0, corners: 0, covered: 0 }; out.set(m.id, { covered: had.covered + met.reduce((n, h) => n + h, 0) * (legs(m, c.one) + legs(m, c.other)), rows: had.rows + met.reduce((n, h) => n + up(+(h / Math.min(...m.size)).toFixed(2)), 0), corners: had.corners + 1 });
    }
  }
  return out;
}
/** Those of a stone whose corner is in the catalog, as lines of the buying list. */
function cornersOf(job: Job, turned: Map<string, Turned>, waste: number): Part[] {
  return [...turned].flatMap(([id, { rows, corners }]) => {
    const m = job.materials.find(x => x.id === id)!, sku = ledgerCorner(m), kept = job.parts.find(p => p.role === CORNER && p.sku === sku);
    if (!sku || job.parts.some(p => p.role !== CORNER && p.sku === sku && p.count > 0)) return []; // not known, or put in by hand
    return [{ id: kept?.id ?? newId(`corner ${sku}`, job.parts.map(p => p.id)), name: `${m.name.split(', ')[0]}, corners`, maker: m.maker, sku, product: m.product ? `${m.product}-corner` : '', count: up(rows * waste), unit: 'piece', note: count(corners, 'outside corner') /* how they are counted is said with the panels; these few words are in the Spanish book */, price: kept?.price ?? null, source: m.source, verified: kept?.verified ?? false, role: CORNER }];
  });
}
/** The other halves of the grout on the list. A price that was typed for one stays in the job's own parts; how many is always worked out here. */
function halvesOf(job: Job, items: Purchase[]): Part[] {
  const by = Map.groupBy(items.filter(p => { const h = p.material.type === 'grout' && HALVES[p.material.product ?? '']; return h && h.sku !== p.material.sku; }), p => p.material.product!);
  return [...by].flatMap(([product, of]) => {
    const h = HALVES[product], kept = job.parts.find(p => p.role === 'grout-half' && p.product === product);
    if (job.parts.some(p => p.role !== 'grout-half' && p.product === product && p.sku === h.sku && p.count > 0)) return []; // put in by hand
    return [{ id: newId(`half ${h.sku}`, job.parts.filter(p => p !== kept).map(p => p.id)), maker: of[0].material.maker, product, price: null, source: of[0].material.source, verified: false, ...h, ...kept ? { id: kept.id, price: kept.price, verified: kept.verified } : {}, role: 'grout-half', count: of.reduce((n, p) => n + (p.packs ?? 0), 0) }];
  });
}

const ORDER: Material['type'][] = ['set', 'grout', 'mortar', 'waterproofing', 'sealant', 'strip'];
const names = (list: string[]) => [...new Set(list)].join(', ');

/** Everything the job needs, one line per material and way of using it. Waste is added to the total, so this can be a few tiles less than the surfaces added up. */
export function jobTakeoff(job: Job): JobTakeoff {
  const waste = 1 + job.rules.wastePercent / 100, failed: string[] = [], find = (id: string) => job.materials.find(m => m.id === id)!;
  const sums = new Map<string, { layers: string[]; used: number; cells: number; runs: number[] }>();
  const add = (id: string, layer: string, used: number, cells = 0) => {
    const s = sums.get(id) ?? { layers: [], used: 0, cells: 0, runs: [] };
    sums.set(id, { layers: s.layers.includes(layer) ? s.layers : [...s.layers, layer], used: s.used + used, cells: s.cells + cells, runs: cells ? s.runs : [...s.runs, used] });
  };
  const stones = new Map<Material, { layers: string[]; used: number }>();
  const sets = new Map<string, Set<Material>>(); // the tiles that come in each set
  const loose = new Set<Material>(), about = new Map<Material, Set<string>>();
  const large = new Map<Material, { all: number; less: number }>();
  const onFloors = new Map<string, SurfaceLayout['layers'][number]['pieces']>();
  const layouts = new Map<Surface, SurfaceLayout>(), twice = new Set<string>(), bare: string[] = [], dry: string[] = [], unsealed: string[] = [];
  const dryAlready = keptDry(job), flights: Flight[] = job.surfaces.some(s => s.type === 'other') ? flightsOf(job) : [], short = new Map<string, { rest: number; /** On a side that does not touch the steps all along, because the floor falls there. */ undrawn: boolean }>(), touching = flights.length ? outsides(job) : [];
  const setting = (s: Surface, layout: SurfaceLayout | null) => {
    if (s.waterproofing) add(s.waterproofing, s.name, area(tileable(s))); else if (s.wet && layout && !dryAlready.has(s)) dry.push(s.name);
    for (const side of sidesOf(s)) {
      const e = edgeAt(side);
      if (e.sealant && layout) add(e.sealant, s.name, sealantAt(job, side, layout));
      for (const id of e.strips) {
        // A nosing on the side of a patio is there for the steps, and is counted and drawn as wide as they are.
        const part = isNosing(find(id)) ? nosedPart(flights, side) : null, there = stretchesOf(side);
        for (const [from, to] of part ?? there) add(id, s.name, to - from);
        if (part) short.set(id, { undrawn: !!short.get(id)?.undrawn || !touching.some(c => sameSide(c.one, side)), rest: (short.get(id)?.rest ?? 0) + Math.max(0, there.reduce((n, [x, y]) => n + y - x, 0) - part.reduce((n, [x, y]) => n + y - x, 0)) });
      }
    }
    for (const { door: d } of doorsOf(s)) if (d.profile) add(d.profile, `${s.name}, ${d.name}`, d.width);
    for (const j of layout ? profilesThrough(s, layout) : []) for (const run of j.runs) add(j.id, s.name, run);
    for (const j of layout ? sealantThrough(s, layout!) : []) if (j.id) add(j.id, s.name, j.cm3); else unsealed.push(s.name);
  };
  for (const s of job.surfaces) {
    const laid = job.layers.some(l => l.surface === s.id);
    if (crossed(job, s)) { if (laid || s.waterproofing) failed.push(s.name); continue; }
    if (!laid) { setting(s, null); continue; }
    let rows: LayerTakeoff[], layout: SurfaceLayout;
    try { layout = layoutSurface(job, s.id); layouts.set(s, layout); rows = takeoff(job, s.id, layout); } catch { failed.push(s.name); continue; }
    if (s.type === 'floor') for (const l of layout.layers) onFloors.set(l.layer.id, l.pieces);
    // What the pattern asks of its main tile also goes for the tiles mixed in with it.
    for (const l of layout.layers) if (l.about && l.layer.type === 'field') { const main = find(l.layer.material); for (const m of new Set(l.pieces.map(p => p.material))) if (sameFace(m, main)) about.set(m, (about.get(m) ?? new Set()).add(l.about)); }
    for (const { layer, kinds, groutCm3, stones: cut, bedded, tileArea } of rows) {
      const name = `${s.name}: ${layer.name}`, set = layer.type === 'field' ? layer.soldAs : null;
      if (set && tileArea) {
        // Every tile that is used counts whole, with its share of the joints.
        const tiles = new Map(layout.layers.find(l => l.layer === layer)!.pieces.map(p => [p.tile, ringArea(p.whole)])), faces = [...tiles.values()].reduce((a, b) => a + b, 0);
        add(set, name, faces * bedded / tileArea); sets.set(set, new Set([...sets.get(set) ?? [], ...kinds.map(k => k.material)]));
      } else for (const { material, tiles, sheets } of kinds) { if (layer.type === 'field' && !sheets) { const less = withOffcuts(material, layout.layers.find(l => l.layer === layer)!.pieces.filter(p => p.material === material)), had = large.get(material) ?? { all: 0, less: 0 }; if (less !== null) large.set(material, { all: had.all + tiles, less: had.less + less }); } const n = sheets?.used ?? tiles; add(material.id, name, n, n * unitArea(material, layer.joint)); if (sheets && !sheets.whole && n) loose.add(material); }
      for (const c of cut) {
        const before = stones.get(c.material) ?? { layers: [], used: 0 };
        stones.set(c.material, { layers: [...before.layers, name], used: before.used + c.area });
      }
      if (!setTight(job, layer)) add(layer.grout, name, groutCm3);
      if (layer.type === 'field' && layer.trim) for (const run of endRuns(freeEnds(job, layer))) add(layer.trim.strip, name, run);
      // A large panel is spread on the wall and on its own back.
      const backs = layout.layers.find(l => l.layer === layer)!.pieces.reduce((t, p) => t + (isPanel(p.material) ? p.area : 0), 0); if (backs && layer.mortar) twice.add(layer.mortar);
      if (layer.mortar) add(layer.mortar, name, bedded + backs); else if (bedded > 0) bare.push(name);
    }
    setting(s, layout);
  }
  // One tile that lies across a doorway, on two floors, is bought once.
  const ways = throughs(job), across = ways.length ? countedTwice(job, onFloors, ways) : new Map<string, number>();
  for (const [id, n] of across) {
    const s = sums.get(id); if (!s || !s.used || find(id).sheet) continue;
    sums.set(id, { ...s, used: s.used - n, cells: s.cells * (s.used - n) / s.used }); const m = find(id), had = large.get(m); if (had) large.set(m, { all: had.all - n, less: Math.max(0, had.less - n) });
  }
  // Large porcelain panels are counted from what is cut from each, as the panel sheets show it.
  const slabs = new Map(panelPlans(job, s => layouts.get(s) ?? null).map(p => [p.material, p])), slabNotes = (m: Material): string[] => { const p = slabs.get(m); return p ? [`${count(p.panels.length, 'whole panel')} as laid out on the panel sheet${p.single > p.panels.length ? `, where a new one for every piece would take ${p.single}` : ''}.${planFaces(p)} ${p.kept ? 'Every piece keeps its place in the panel, so that the veins meet as drawn. ' : ''}The waste of the job is the spare: panels break.`] : []; };
  /** For tile that is cut into chips: what one gives. */
  const chipNotes = (m: Material): string[] => [...new Set(job.layers.flatMap(l => l.type === 'mosaic' && cutFrom(l).includes(m.id) ? [l.chip] : []))].filter(c => chipsFrom(m, c) > 1)
    .map(c => `One gives ${chipsFrom(m, c)} mosaic chips of ${formatLength(c, job.units)}, with nothing taken off for the width of the cuts.`);
  // Tile that laps over the next in an outside corner shows its own end, unless a trim covers it.
  const ends = new Map<string, number>();
  for (const c of outsides(job)) if (c.square && edgeAt(c.one).laps === 0 && edgeAt(c.other).laps === null) for (const x of showing(job, c.one, c.from, c.length)) if (x.layer.type === 'field') ends.set(x.layer.material, (ends.get(x.layer.material) ?? 0) + x.length);
  const stops = new Map<string, number>();
  for (const [s, layout] of layouts) for (const [m, n] of edgesInView(job, s, layout)) stops.set(m.id, (stops.get(m.id) ?? 0) + n);
  const beveled = new Map<string, number>();
  for (const s of job.surfaces) for (const c of miters(job, s)) for (const x of showing(job, c.one, c.from, c.length)) if (x.layer.type === 'field') beveled.set(x.layer.material, (beveled.get(x.layer.material) ?? 0) + x.length);
  const miterNotes = (m: Material): string[] => { const n = beveled.get(m.id); return n && n > 1 ? [`It is mitered along ${formatRun(n, job.units)} of its edge. That suits only tile that is the same all through, and thin edges chip: allow spares.`] : []; };
  const blanks = job.prints?.some(p => p.work) ? moreBlanks(job) : new Map<string, { count: number; why: string[] }>(), carried = job.prints?.length ? blankNotes(job) : new Map<string, string[]>(), blank = (m: Material) => blanks.get(m.id)?.count ?? 0;
  const turned = cornerPieces(job), cornerParts = cornersOf(job, turned, waste);
  const taken = new Map([...turned].flatMap(([id, t]) => { const m = find(id), legs = cornerParts.some(p => p.sku === ledgerCorner(m)) ? cornerLegs(m) : null, panels = legs ? Math.floor(+(t.covered / (m.size[0] * m.size[1])).toFixed(6)) : 0; return legs && panels ? [[m, { legs: legs[0] + legs[1], panels }] as const] : []; }));
  const cornerNote = (m: Material, run: number): string => {
    const at = `It turns outside corners along ${formatRun(run, job.units)}.`, sku = ledgerCorner(m), rows = turned.get(m.id)?.rows, part = sku && cornerParts.find(p => p.sku === sku);
    if (!rows) return `${at} Order its maker’s corner pieces for there: they are not counted here.`;
    const each = `One goes in every row: ${count(rows, 'piece')}, ${up(rows * waste)} with waste`;
    return !sku ? `${at} Order its maker’s corner pieces for there. ${each}. They are not on this list: their item number is not known.` : part ? `${at} ${each}, of its corner piece ${sku}, which has a line of its own.${taken.has(m) ? ` The two legs of a corner piece cover ${formatLength(taken.get(m)!.legs, job.units)} of its row, by the size its maker gives. That is taken off the panels: ${count(taken.get(m)!.panels, 'panel')} fewer.` : ' What the corners cover is not taken off the panels: the length of their legs is not known.'}` : `${at} ${each}, of its corner piece ${sku}, which you put on the list yourself: compare the number.`;
  };
  const footed = job.parts.some(p => p.role === BASE_CORNER) ? new Set(job.layers.filter(isFoot).map(l => l.material)) : new Set<string>(); // a base with corner pieces, which have a line of their own
  const endNotes = (m: Material): string[] => { const n = ends.get(m.id); return n && n > 1 && !footed.has(m.id) ? m.bumps === 'ledger' ? [cornerNote(m, n)] : [`Its edge shows along ${formatRun(n, job.units)} of outside corners. Order tile with a finished edge (such as bullnose) for there, polish it, or choose a trim under Setting. Such tile is not counted apart.`] : []; };
  const stopNotes = (m: Material): string[] => { const n = stops.get(m.id); return n && n > 1 ? [`Its edge shows along ${formatRun(n, job.units)} where the tile stops in the middle of a surface. Order tile with a finished edge for there, polish it, or choose a trim under Setting.`] : []; };
  /** Worth a line from two tiles and a twentieth up. */
  /** Stacked stone: what is cut off one row starts the next, so a whole panel for every cut would buy far too many. Our own reading of how it is set. */
  const reuses = (m: Material) => { const n = large.get(m); return m.bumps === 'ledger' && n && n.less < n.all ? n : null; };
  /** What that is in boxes, with the same waste, where it is fewer: what one would order who starts the next row with the rest of the last. */
  const fewer = (m: Material, n: { all: number; less: number }): string => { const s = sums.get(m.id); if (!s) return ''; const of = (used: number) => tilePurchase(m, s.layers, used, s.cells * (s.used ? used / s.used : 1), waste, have(m), job.units, blank(m)), [a, b] = [of(s.used - n.all + n.less), of(s.used)]; return a.packs && b.packs && a.packs < b.packs ? ` With the same waste that is ${a.need} tiles, ${a.packs} ${a.packs === 1 ? m.pack.kind : plural(m.pack.kind)} in place of ${b.packs}.` : ''; };
  const cutNotes = (m: Material): string[] => { const n = large.get(m); return reuses(m) ? [`Counted with offcuts used, as stacked stone is set: ${n!.less} pieces in place of ${n!.all}, before waste.`] : n && n.all - n.less >= Math.max(2, n.all / 20) ? [`With offcuts used: about ${n.less} tiles in place of ${n.all}, before waste, where veins or a direction allow it.${fewer(m, n)} The list counts a whole tile for every cut.`] : []; };
  const have = (m: Material) => job.onHand.find(x => x.material === m.id)?.count ?? 0;
  const plans = stones.size ? cutPlan(job).stones : [];
  const setPurchase = (m: Material, s: { layers: string[]; used: number }): Purchase => {
    const p = areaPurchase(m, s.layers, s.used, waste, have(m)), inside = [...sets.get(m.id) ?? []];
    return { ...p, notes: [`Holds ${names(inside.map(x => x.name))}, which are not listed apart. Check that it holds them in the numbers the pattern takes.`, ...inside.flatMap(x => [...about.get(x) ?? [], ...endNotes(x), ...stopNotes(x), ...miterNotes(x)]), ...p.notes] };
  };
  /** A sheet membrane is counted from its strips, laps and offcuts included, instead of by area with waste. */
  const strips = (m: Material) => { const x = m.pack.kind === 'roll' ? wetPlan(job).sheets.find(x => x.material.id === m.id) : undefined; return x && { need: x.cut, packs: x.rolls.length, note: `${count(x.strips.length, 'strip')} laid out on the waterproofing sheets, with laps of ${formatLength(inches(x.rule.lap), job.units)}. No spare is counted: ${formatRun(x.roll[0] * x.rolls.length - x.rolls.reduce((t, r) => t + r.used, 0), job.units)} is left on the ${x.rolls.length > 1 ? 'rolls' : 'roll'}.` }; };
  const strip = (m: Material, s: { layers: string[]; runs: number[] }, laid?: Laid): Purchase => { const p = stripPurchase(m, s.layers, s.runs, waste, job.units, have(m), laid), rest = short.get(m.id); return rest ? { ...p, notes: [`Counted only as wide as the steps. Nothing is counted for the other ${formatRun(rest.rest, job.units)} of that side of the floor.`, ...rest.undrawn ? ['The one at the side of the floor that falls is counted, but not in the drawing.'] : [], ...p.notes] } : p; };
  const items = [...sums].map(([id, s]): Purchase => {
    const m = find(id), again = reuses(m), slab = slabs.get(m), used = slab ? s.used - slab.single + slab.panels.length : Math.max(0, (again ? s.used - again.all + again.less : s.used) - (taken.get(m)?.panels ?? 0));
    const bought = isTile(m) ? tilePurchase(m, s.layers, used, s.cells * (s.used ? used / s.used : 1), waste, have(m), job.units, blank(m)) : null;
    return bought ? { ...bought, notes: [...carried.get(m.id) ?? [], ...blanks.get(m.id)?.why ?? [], ...m.sheet ? [`One sheet holds ${count(perSheet(m), 'tile')}.${loose.has(m) ? ' Some of it is taken off the sheets and set tile by tile.' : ''}`] : [], ...about.get(m) ?? [], ...chipNotes(m), ...slabs.has(m) ? slabNotes(m) : cutNotes(m), ...endNotes(m), ...stopNotes(m), ...miterNotes(m), ...bought.notes] } : m.type === 'strip' ? strip(m, s)
      : m.type === 'set' ? setPurchase(m, s) : m.type === 'grout' || m.type === 'sealant' ? volumePurchase(m, s.layers, s.used / 1000, waste, have(m)) : areaPurchase(m, s.layers, s.used, waste, have(m), m.type === 'waterproofing' ? strips(m) : undefined);
  }).map(p => twice.has(p.material.id) ? { ...p, notes: ['Large panels count twice: mortar goes on the wall and on the back of the panel, here with the same trowel. A finer one on the back takes a little less.', ...p.notes] } : p).concat([...stones].map(([m, s]) => m.clay ? clayPurchase(m, s.layers, s.used, waste) : stonePurchase(m, s.layers, s.used, plans.find(p => p.material === m), waste, job.units)));
  const rank = ({ material: m, unit }: Purchase) => (isTile(m) ? unit === 'stone' || unit === 'area' ? 1 : 0 : 2 + ORDER.indexOf(m.type)) * 1e6 + job.materials.indexOf(m);
  items.sort((a, b) => rank(a) - rank(b));
  const met = meetings(job), treads = new Set(flights.flatMap(f => f.steps.flatMap(x => x.tread && x.tread.surface !== endsAtFloor(f) ? [x.tread.surface] : [])));
  const openOf = (list: Surface[]) => list.flatMap(s => { const sides = sidesOf(s).filter(x => undecidedEdge(job, x, met)).map(x => sideWhere(x) ?? x.name); return sides.length ? [`${s.name}, ${[...new Set(sides)].join(', ')}`] : []; });
  // Past the outer edges of a patio there is lawn or gravel as often as a wall. Nothing drawn says that a trim goes there, so none is asked for; that nothing is counted is said.
  const [yard, rest] = [true, false].map(out => openOf(job.surfaces.filter(s => !crossed(job, s) && (s.type === 'floor' && s.outdoors && !treads.has(s)) === out)));
  const undecided = [...rest.length ? [`No trim or sealant chosen yet for edges of ${rest.join('; ')}.`] : [], ...yard.length ? [`Nothing is drawn past these outer edges, so nothing is counted for them: ${yard.join('; ')}.`] : []].join(' ');
  const doors = bareDoors(job), gaps = [...levelerUnderBed(job).map(n => `Self-leveler and a sloped mortar bed are both counted for ${n}. Take one off.`), ...(bare.length ? [`No mortar chosen for ${names(bare)}.`] : []), ...(dry.length ? [`Gets wet, but no waterproofing chosen: ${names(dry)}.`] : []), ...(unsealed.length ? [`No sealant chosen for a movement joint in ${names(unsealed)}.`] : []), ...(doors.length ? [`No transition chosen for ${names(doors)}.`] : []), ...spacingGaps(job)];
  const priced = (part: Part) => ({ part, cost: part.price === null ? null : cents(part.price * part.count) });
  const { items: list, parts: own } = shareBags(job, items, liveParts(job).filter(p => !isHalf(p)).map(priced), waste, p => sums.get(p.material.id)!.runs, (p, laid) => { const m = p.material, s = sums.get(m.id)!; return m.type === 'strip' ? strip(m, s, laid) : m.type === 'mortar' ? areaPurchase(m, p.layers, p.used, waste, p.have ?? 0, laid) : volumePurchase(m, p.layers, p.used, waste, p.have ?? 0, laid); });
  // The other half of a grout follows its packs once those are shared.
  const parts = [...own, ...[...halvesOf(job, list), ...cornerParts, ...baseCornerParts(job, waste)].map(priced)], all = [...list, ...parts];
  return { items: list, parts, failed, gaps, undecided, total: Math.round(all.reduce((t, i) => t + (i.cost ?? 0), 0) * 100) / 100, unpriced: all.filter(i => i.cost === null).length };
}

/** One product is bought once, whatever it is for: the bag that beds the tray also beds the tile, and the roll of band for the corners also covers the seams. Each line was rounded up to whole packs by
 *  itself, which bought seven bags where four do. Lines with the same item number now share, which for grout and sealant is the same color too: one line has all the packs, and the others say what they
 *  take from them. Band of one width shares also where the lines asked for rolls of different length: the roll is taken that leaves the least over with up to three of it, else the longest. */
function shareBags(job: Job, items: Purchase[], parts: JobTakeoff['parts'], waste: number, runsOf: (p: Purchase) => number[], again: (p: Purchase, laid: Laid) => Purchase): Pick<JobTakeoff, 'items' | 'parts'> {
  /** `size`: how much one pack holds; the lines of one kind are all in the same measure. */
  type Line = { at: number; part: boolean; takes: number; size: number; priced: boolean; kind: Material['pack']['kind'] };
  const lines = new Map<string, Line[]>(), put = (key: string | null, l: Line) => { if (key) lines.set(key, [...lines.get(key) ?? [], l]); };
  const same = (kind: string, product: string | undefined, sku: string | undefined, name: string) => !product ? null : kind === 'roll' ? name.includes(' x ') ? `roll/${product}/${name.slice(0, name.lastIndexOf(' x '))}` : null : sku ? `${kind}/${product}/${sku}` : null;
  items.forEach((p, at) => {
    const { type, pack, size, name, product, sku } = p.material, holds = type === 'mortar' ? pack.kind === 'bag' ? pack.area : null : type === 'grout' || type === 'sealant' ? pack.litres : type === 'strip' && pack.kind === 'roll' ? size[0] : null;
    if (p.packs !== null && holds) put(type === 'strip' ? same('roll', product, sku, name) : product && sku ? `${pack.kind}/${product}/${sku}` : null, { at, part: false, takes: type === 'strip' ? p.used * waste : p.need, size: holds, priced: p.cost !== null, kind: pack.kind });
  });
  const w = parts.some(p => p.part.counts) ? workGroups(job) : null;
  if (w) parts.forEach(({ part: p, cost }, at) => { if (!p.counts || p.unit !== 'bag' && p.unit !== 'roll') return; const packs = packsUsed(job, p.counts, w), size = p.unit === 'roll' ? p.counts.per : 1; if (packs > 0) put(same(p.unit, p.product, p.sku, p.name), { at, part: true, takes: packs * size, size, priced: cost !== null, kind: p.unit }); });
  const bought = [...items], pieces = [...parts], say = (n: number) => String(Math.max(0.01, Math.round(n * 100) / 100)), have = (x: Line) => x.part ? 0 : items[x.at].have ?? 0;
  for (const l of lines.values()) {
    const [{ kind }] = l, roll = kind === 'roll', kinds = plural(kind);
    if (l.length < 2 || !roll && l.every(x => x.part)) continue;
    // Bags of mortar are one item, so a part counts in bags and the tile by area: both come to bags.
    const packs = (x: Line) => x.takes / x.size, able = l.filter(x => roll || !x.part), total = (all: Line[], lead: Line) => all.reduce((n, x) => n + (roll ? x.takes / lead.size : packs(x)), 0);
    /** Runs that do not fit the rolls end to end can take more of them than their length alone. */
    const buys = (all: Line[], lead: Line) => Math.max(up(total(all, lead)), ...roll ? all.filter(x => !x.part).map(x => stripsNeeded(runsOf(items[x.at]), lead.size, waste).pieces) : []);
    const rank = (x: Line) => { const n = buys(l, x); return roll ? n <= 3 ? n * x.size : 1e9 - x.size : 0; };
    const [lead] = able.toSorted((a, b) => have(b) - have(a) || rank(a) - rank(b) || Number(b.priced) - Number(a.priced) || packs(b) - packs(a)), all = l.filter(x => x === lead || !have(x)), whole = total(all, lead), n = buys(all, lead);
    if (all.length < 2) continue; // a line with packs of its own on hand stays by itself
    // Just over two rolls together can be more band than a long and a short roll apart.
    if (roll && n * lead.size > all.reduce((sum, x) => sum + buys([x], x) * x.size, 0) + 1) continue;
    const mortar = !lead.part && items[lead.at].material.type === 'mortar', note = `These ${kinds} are for ${all.length} lines of this list together: ${say(whole)} ${kinds} in all, before rounding up.`;
    for (const x of all) if (x !== lead) {
      const shared = `${say(roll ? x.takes / lead.size : packs(x))} of a ${kind}, from the ${kinds} ${mortar ? 'bought for the tile' : 'on the other line of this product'}`;
      if (x.part) pieces[x.at] = { part: { ...parts[x.at].part, count: 0 }, cost: 0, shared }; else bought[x.at] = { ...items[x.at], have: null, packs: 0, cost: 0, shared, notes: items[x.at].notes.filter(n => !/^No price entered|left over, with the waste/.test(n)) };
    }
    if (lead.part) { const { part: p } = parts[lead.at], over = (n - whole) * lead.size; pieces[lead.at] = { part: { ...p, count: n, note: [p.note.replace(/\.$/, ''), note.replace(/\.$/, ''), ...over > lead.size / 50 ? [leftOver(over, job.units).replace(/\.$/, '')] : []].filter(Boolean).join('. ') + '.' }, cost: p.price === null ? null : cents(p.price * n) }; }
    else bought[lead.at] = again(items[lead.at], { need: items[lead.at].need, packs: n, whole, note });
  }
  return { items: bought, parts: pieces };
}
const leftOver = (mm: number, units: Units) => `About ${formatRun(mm, units)} is left over, with the waste of the job counted.`;

/** What `have` of a purchase is counted in. */
export const haveWord = (p: Purchase): string => p.unit === 'tiles' ? 'tiles' : p.unit === 'sheets' ? 'sheets' : p.unit === 'length' ? 'pieces' : plural(p.material.pack.kind);
/** An amount in words, before waste (`used`) or with it. */
export function amountOf(p: Purchase, which: 'used' | 'need', units: Units): string {
  const n = p[which];
  return p.unit === 'litres' ? `${n.toFixed(2)} litres` : p.unit === 'area' ? formatArea(n, units) : p.unit === 'tiles' || p.unit === 'sheets' ? count(n, p.unit === 'tiles' ? 'tile' : 'sheet') : p.unit === 'stone' ? which === 'used' ? formatArea(n, units) : wholes(n) : which === 'used' ? formatRun(n, units) : count(n, 'piece');
}
