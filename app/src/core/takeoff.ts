// What to buy, counted from the real pieces.
import { inlayOf, type Job, type Layer, type Material } from './job.ts';
import { area, sides } from './geometry.ts';
import { layoutSurface } from './layout.ts';
import { faceArea } from './library.ts';
import { crossed } from './surface.ts';
import { formatLength, SQFT_MM2, type Units } from './units.ts';
import { cutPlan, type StonePlan } from '../make/nest.ts';

export type StoneUse = { material: Material; pieces: number; /** Finished area (mm²). */ area: number;
  /** Area of the smallest rectangle around each piece (mm²): what it takes when offcuts are not reused. */ blanks: number };
export type TileUse = { material: Material; tiles: number; order: number };
export type LayerTakeoff = {
  layer: Layer;
  /** Each tile it is made of. A border can have another one for its corners. */ kinds: TileUse[];
  /** Inlay stone, which is cut from tiles or slabs. Then the two tile counts are 0. */ stones: StoneUse[];
  /** Tiles used, counting a whole tile for every cut one: offcuts are not reused. */ tiles: number;
  /** With the job's waste allowance, rounded up. */ order: number;
  /** Area of tile laid (mm²). */ tileArea: number;
  /** Joints filled with grout (mm²). The edge gap is left out: it takes sealant or trim. */ jointArea: number;
  /** Grout for joints filled to the full tile thickness, before waste (cm³). */ groutCm3: number;
};

export function takeoff(job: Job, surfaceId: string): LayerTakeoff[] {
  const { layers } = layoutSurface(job, surfaceId), waste = 1 + job.rules.wastePercent / 100;
  return layers.map(({ layer, depth, pieces, grouted }) => {
    const inlay = inlayOf(layer) !== null;
    const kinds = inlay ? [] : [...Map.groupBy(pieces, p => p.material)].map(([material, own]): TileUse => { const tiles = new Set(own.map(p => p.tile)).size; return { material, tiles, order: up(tiles * waste) }; });
    const tiles = kinds.reduce((s, k) => s + k.tiles, 0), tileArea = pieces.reduce((s, p) => s + p.area, 0);
    const jointArea = Math.max(0, area(grouted) - tileArea);
    return {
      layer, kinds, tiles, order: kinds.reduce((s, k) => s + k.order, 0),
      tileArea, jointArea, groutCm3: jointArea * depth / 1000,
      stones: inlay ? [...Map.groupBy(pieces, p => p.material)].map(([material, own]) => ({
        material, pieces: own.length, area: own.reduce((s, p) => s + p.area, 0),
        blanks: own.reduce((s, p) => { const [a, b] = sides(p.whole); return s + a * b; }, 0),
      })) : [],
    };
  });
}

/** One line of the buying list: a material, for the whole job. */
export type Purchase = {
  material: Material;
  layers: string[];
  /** What it is counted in. A stone used both as field tile and in an inlay has a line for each. */ unit: 'tiles' | 'litres' | 'area';
  /** Tiles, litres of mixed grout, or finished inlay (mm²) in the drawings, before waste. */ used: number;
  /** With waste. Whole tiles, litres, or for inlay the area of the rectangles its pieces are cut from (mm²). */ need: number;
  /** Whole packs to buy; null when the pack's contents are not entered. */ packs: number | null;
  /** Null when there is no price, or it cannot be worked out. */ cost: number | null;
  /** What is still missing or worth knowing, in words. */ notes: string[];
};
export type JobTakeoff = { items: Purchase[]; /** Sum of the known costs. */ total: number; /** Items without a cost. */ unpriced: number; /** Surfaces that could not be laid out, so are not counted. */ failed: string[] };

// Rounded first, so 70 tiles plus 10% is 77 and not 78 from a stray 0.0000001.
const up = (n: number) => Math.ceil(+n.toFixed(6));

const plural = (kind: Material['pack']['kind']) => kind === 'box' ? 'boxes' : `${kind}s`;

function purchase(material: Material, layers: string[], used: number, cells: number, waste: number): Purchase {
  const { pack, price, type } = material, grout = type === 'grout', notes: string[] = [];
  const need = grout ? used * waste : up(used * waste);
  // Area is counted with the joints, the way sheets and boxes state what they cover.
  const cell = used ? cells / used : 0;
  const packs = grout ? pack.litres ? up(need / pack.litres) : null
    : pack.pieces ? up(need / pack.pieces) : pack.area ? up(need * cell / pack.area) : null;
  if (packs === null) notes.push(grout ? `Enter how many litres one ${pack.kind} makes to count ${plural(pack.kind)}.` : `Enter what one ${pack.kind} holds to count ${plural(pack.kind)}.`);
  let cost: number | null = null;
  if (!price) notes.push('No price entered.');
  else if (price.per === 'pack') cost = packs === null ? null : packs * price.amount;
  else if (grout) notes.push('Grout is priced by the pack.');
  else {
    // Full packs are paid for in full, even when the price is by the piece or by area.
    const pieces = packs !== null && pack.pieces ? packs * pack.pieces : need;
    const area = packs !== null && pack.area ? packs * pack.area : pieces * cell;
    cost = price.amount * (price.per === 'piece' ? pieces : area / (price.per === 'sqft' ? SQFT_MM2 : 1e6));
    if (price.per === 'piece' && packs !== null && !pack.pieces) { cost = null; notes.push(`Priced by the piece, but the number of pieces in a ${pack.kind} is not entered.`); }
  }
  return { material, layers, unit: grout ? 'litres' : 'tiles', used, need, packs, cost: cost === null ? null : Math.round(cost * 100) / 100, notes };
}

/** Stone for inlay goes by area: how many tiles or slabs it takes depends on how the pieces are arranged on them. */
function stonePurchase(material: Material, layers: string[], used: number, blanks: number, waste: number, plan: StonePlan | undefined, units: Units): Purchase {
  const { pack, price } = material, need = blanks * waste, packs = pack.area ? up(need / pack.area) : null, notes = ['Cut into inlay. Ask the cutting shop how much stone it needs before ordering.'];
  if (plan?.sheets.length) notes.push(`Arranged under Cutting, the pieces take ${plan.sheets.length} ${plan.sheets.length === 1 ? 'tile or slab' : 'tiles or slabs'} of ${formatLength(plan.sheet[0], units)} × ${formatLength(plan.sheet[1], units)}, with nothing added for breakage.`);
  if (plan?.tooBig.length) notes.push(`${plan.tooBig.length} of its pieces ${plan.tooBig.length === 1 ? 'is' : 'are'} too big for one tile or slab of this size.`);
  if (packs === null) notes.push(`Enter the area one ${pack.kind} covers to count ${plural(pack.kind)}.`);
  let cost: number | null = null;
  if (!price) notes.push('No price entered.');
  else if (price.per === 'pack') cost = packs === null ? null : packs * price.amount;
  else if (price.per === 'piece') notes.push('Inlay stone is counted by area, so a price by the piece cannot be used.');
  else cost = price.amount * (packs !== null && pack.area ? packs * pack.area : need) / (price.per === 'sqft' ? SQFT_MM2 : 1e6);
  return { material, layers, unit: 'area', used, need, packs, cost: cost === null ? null : Math.round(cost * 100) / 100, notes };
}

/** Everything the job needs, one line per material and way of using it. Waste is added to the total, so this can be a few tiles less than the surfaces added up. */
export function jobTakeoff(job: Job): JobTakeoff {
  const waste = 1 + job.rules.wastePercent / 100, failed: string[] = [];
  const sums = new Map<string, { layers: string[]; used: number; cells: number }>();
  const add = (id: string, layer: string, used: number, cells = 0) => {
    const s = sums.get(id) ?? { layers: [], used: 0, cells: 0 };
    sums.set(id, { layers: [...s.layers, layer], used: s.used + used, cells: s.cells + cells });
  };
  const stones = new Map<Material, { layers: string[]; used: number; blanks: number }>();
  for (const s of job.surfaces) {
    if (!job.layers.some(l => l.surface === s.id)) continue;
    let rows: LayerTakeoff[];
    if (crossed(job, s)) { failed.push(s.name); continue; }
    try { rows = takeoff(job, s.id); } catch { failed.push(s.name); continue; }
    for (const { layer, kinds, groutCm3, stones: cut } of rows) {
      const name = `${s.name}: ${layer.name}`;
      for (const { material, tiles } of kinds) add(material.id, name, tiles, tiles * faceArea(material, layer.joint));
      for (const c of cut) {
        const before = stones.get(c.material) ?? { layers: [], used: 0, blanks: 0 };
        stones.set(c.material, { layers: [...before.layers, name], used: before.used + c.area, blanks: before.blanks + c.blanks });
      }
      add(layer.grout, name, groutCm3 / 1000);
    }
  }
  const plans = stones.size ? cutPlan(job).stones : [];
  const items = job.materials.filter(m => sums.has(m.id)).map(m => { const s = sums.get(m.id)!; return purchase(m, s.layers, s.used, s.cells, waste); })
    .concat(job.materials.filter(m => stones.has(m)).map(m => { const s = stones.get(m)!; return stonePurchase(m, s.layers, s.used, s.blanks, waste, plans.find(p => p.material === m), job.units); }))
    .sort((a, b) => Number(a.material.type === 'grout') - Number(b.material.type === 'grout'));
  return { items, failed, total: Math.round(items.reduce((t, i) => t + (i.cost ?? 0), 0) * 100) / 100, unpriced: items.filter(i => i.cost === null).length };
}
