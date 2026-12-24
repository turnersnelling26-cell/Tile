// What to buy, counted from the real pieces.
import type { Job, Layer, Material } from './job.ts';
import { area } from './geometry.ts';
import { layoutSurface } from './layout.ts';
import { faceArea } from './library.ts';
import { crossed } from './surface.ts';
import { SQFT_MM2 } from './units.ts';

export type LayerTakeoff = {
  layer: Layer;
  /** Tiles used, counting a whole tile for every cut one: offcuts are not reused. */ tiles: number;
  /** With the job's waste allowance, rounded up. */ order: number;
  /** Area of tile laid (mm²). */ tileArea: number;
  /** Joints filled with grout (mm²). The edge gap is left out: it takes sealant or trim. */ jointArea: number;
  /** Grout for joints filled to the full tile thickness, before waste (cm³). */ groutCm3: number;
};

export function takeoff(job: Job, surfaceId: string): LayerTakeoff[] {
  const { layers } = layoutSurface(job, surfaceId);
  return layers.map(({ layer, material, pieces, grouted }) => {
    const tiles = new Set(pieces.map(p => p.tile)).size, tileArea = pieces.reduce((s, p) => s + p.area, 0);
    const jointArea = Math.max(0, area(grouted) - tileArea);
    return {
      // Rounded first, so 70 tiles plus 10% is 77 and not 78 from a stray 0.0000001.
      layer, tiles, order: Math.ceil(+(tiles * (1 + job.rules.wastePercent / 100)).toFixed(6)),
      tileArea, jointArea, groutCm3: jointArea * material.thickness / 1000,
    };
  });
}

/** One line of the buying list: a material, for the whole job. */
export type Purchase = {
  material: Material;
  layers: string[];
  /** Tiles (or litres of mixed grout) the drawings need, before waste. */ used: number;
  /** With waste. Whole tiles, or litres. */ need: number;
  /** Whole packs to buy; null when the pack's contents are not entered. */ packs: number | null;
  /** Null when there is no price, or it cannot be worked out. */ cost: number | null;
  /** What is still missing or worth knowing, in words. */ notes: string[];
};
export type JobTakeoff = { items: Purchase[]; /** Sum of the known costs. */ total: number; /** Items without a cost. */ unpriced: number; /** Surfaces that could not be laid out, so are not counted. */ failed: string[] };

// Rounded first, so 70 tiles plus 10% is 77 and not 78 from a stray 0.0000001.
const up = (n: number) => Math.ceil(+n.toFixed(6));

function purchase(material: Material, layers: string[], used: number, cells: number, waste: number): Purchase {
  const { pack, price, type } = material, grout = type === 'grout', notes: string[] = [];
  const need = grout ? used * waste : up(used * waste);
  // Area is counted with the joints, the way sheets and boxes state what they cover.
  const cell = used ? cells / used : 0;
  const packs = grout ? pack.litres ? up(need / pack.litres) : null
    : pack.pieces ? up(need / pack.pieces) : pack.area ? up(need * cell / pack.area) : null;
  if (packs === null) notes.push(grout ? `Enter how many litres one ${pack.kind} makes to count ${pack.kind}s.` : `Enter what one ${pack.kind} holds to count ${pack.kind}s.`);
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
  return { material, layers, used, need, packs, cost: cost === null ? null : Math.round(cost * 100) / 100, notes };
}

/** Everything the job needs, one line per material. Waste is added to the total, so this can be a few tiles less than the surfaces added up. */
export function jobTakeoff(job: Job): JobTakeoff {
  const waste = 1 + job.rules.wastePercent / 100, failed: string[] = [];
  const sums = new Map<string, { layers: string[]; used: number; cells: number }>();
  const add = (id: string, layer: string, used: number, cells = 0) => {
    const s = sums.get(id) ?? { layers: [], used: 0, cells: 0 };
    sums.set(id, { layers: [...s.layers, layer], used: s.used + used, cells: s.cells + cells });
  };
  for (const s of job.surfaces) {
    if (!job.layers.some(l => l.surface === s.id)) continue;
    let rows: LayerTakeoff[];
    if (crossed(job, s)) { failed.push(s.name); continue; }
    try { rows = takeoff(job, s.id); } catch { failed.push(s.name); continue; }
    for (const { layer, tiles, groutCm3 } of rows) {
      const m = job.materials.find(x => x.id === layer.material)!, name = `${s.name}: ${layer.name}`;
      add(m.id, name, tiles, tiles * faceArea(m, layer.joint));
      add(layer.grout, name, groutCm3 / 1000);
    }
  }
  const items = job.materials.filter(m => sums.has(m.id)).map(m => { const s = sums.get(m.id)!; return purchase(m, s.layers, s.used, s.cells, waste); })
    .sort((a, b) => Number(a.material.type === 'grout') - Number(b.material.type === 'grout'));
  return { items, failed, total: Math.round(items.reduce((t, i) => t + (i.cost ?? 0), 0) * 100) / 100, unpriced: items.filter(i => i.cost === null).length };
}
