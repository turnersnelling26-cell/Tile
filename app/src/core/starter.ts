// Things a new job starts with. Generic sizes only: no manufacturer's data. All are marked unverified so the app keeps
// asking for the real product's measurements.
import { BARE, BED, CLAY_TOOLING, CUT_RULES, GROUT_RECESS, isTile, LEVEL_RULES, FLAT_RULES, MIN_FALL, newLighting, newRecords, newPack, plainLook, plainMake, plainStone, SCHEMA_VERSION, SETTING_RULES, type BorderLayer, type FieldLayer, type InlayLayer, type Job, type Material, type MosaicLayer, type Opening, type Surface } from './job.ts';
import { borderStones, type BorderDesign } from './borderDesign.ts';
import { designSize, stoneCodes, type InlayDesign } from './inlayDesign.ts';
import { MAT } from './inlay-engine.js';
import { rect, type Point } from './geometry.ts';
import { inches, type Units } from './units.ts';

export const PLACEHOLDER = 'Placeholder. Measure the real product and check its data sheet.';
const tile = (id: string, name: string, w: number, h: number, color: string, finish: Material['finish'], more: Partial<Material> = {}): Material => ({
  id, name, maker: '', type: 'tile', shape: 'rectangle', size: [inches(w), inches(h)], thickness: inches(5 / 16), color, finish, variation: 3, ...plainLook(), ...plainMake(), ...plainStone(),
  wetAreas: 'unknown', floors: 'unknown', exterior: 'unknown', dcof: null, verified: false, source: PLACEHOLDER,
  pack: newPack(), price: null, ...more,
});
const grout = (id: string, name: string, color: string): Material => ({
  id, name, maker: '', type: 'grout', shape: 'none', size: [0, 0], thickness: 0, color, finish: 'matte', variation: 0, ...plainLook(), ...plainMake(), ...plainStone(),
  wetAreas: 'unknown', floors: 'unknown', exterior: 'unknown', dcof: null, verified: false, source: PLACEHOLDER,
  pack: newPack('bag'), price: null,
});
/** A material to fill in. Its id is random, so two different products never share one, even across jobs. */
export const newMaterial = (type: 'tile' | Exclude<Material['type'], 'tile' | 'stone' | 'glass'>): Material => {
  const id = freshId(type);
  if (type === 'strip') return { ...tile(id, 'New trim', 0, 0, '#b9bcbd', 'satin', { type, pack: newPack('piece'), variation: 0 }), size: [inches(96), inches(3 / 8)], thickness: inches(3 / 8) };
  if (type === 'set') return { ...grout(id, 'New tile set', '#c9c5bc'), type, pack: newPack('sheet') };
  if (type !== 'grout' && type !== 'tile') return { ...grout(id, `New ${type}`, '#c9c5bc'), type, pack: newPack(type === 'sealant' ? 'tube' : type === 'mortar' ? 'bag' : 'pail') };
  return type === 'grout' ? grout(id, 'New grout', '#c9c5bc') : tile(id, 'New tile', 12, 12, '#d9d6cf', 'matte');
};
export const freshId = (type: string) => `${type}-${crypto.randomUUID().slice(0, 13)}`;

/** Starting points for the look of a material, to adjust by eye. Not taken from any product. looks.ts has more, made to go with the color of a tile. */
export const LOOKS = {
  marble: { name: 'Veined marble', look: { veins: { amount: 75, clouds: 25, spacing: 90, color: '#7d8289' }, relief: { height: 0, spacing: 40 } } },
  limestone: { name: 'Cloudy stone', look: { veins: { amount: 0, clouds: 45, spacing: 40, color: '#a08c6c' }, relief: { height: 0, spacing: 40 } } },
  slate: { name: 'Split stone', look: { marks: 'cleft' as const, veins: { amount: 55, clouds: 26, spacing: 110, color: '#2f3437' }, relief: { height: 2, spacing: 60 } } },
  handmade: { name: 'Hand-made glaze', look: { veins: { amount: 0, clouds: 30, spacing: 30, color: '#6f7a70' }, relief: { height: 1, spacing: 60 } } },
} satisfies Record<string, { name: string; look: Pick<Material, 'veins' | 'relief'> & { marks?: Material['marks'] } }>;

// Sizes are written long side first, so a new layout lies flat.
export const starterMaterials = (): Material[] => [
  tile('white-gloss-3x6', 'White gloss 3 x 6', 6, 3, '#f1f0ea', 'gloss'),
  tile('sage-gloss-2x8', 'Sage gloss 2 x 8', 8, 2, '#8fa58c', 'gloss'),
  tile('charcoal-matte-12x24', 'Charcoal matte 12 x 24', 24, 12, '#4a4c4f', 'matte'),
  tile('sand-matte-12x12', 'Sand matte 12 x 12', 12, 12, '#cdbfa6', 'matte'),
  tile('white-hex-2', 'White matte 2 in hexagon', 2, 2, '#ecebe6', 'matte', { shape: 'hexagon', thickness: inches(1 / 4) }),
  tile('marble-1x2', 'White marble 1 x 2', 2, 1, '#e4e4e0', 'satin', { type: 'stone', thickness: inches(3 / 8), variation: 8, ...LOOKS.marble.look }),
  grout('grout-white', 'White grout', '#e6e4dd'),
  grout('grout-grey', 'Warm grey grout', '#a7a39b'),
  grout('grout-charcoal', 'Charcoal grout', '#3f4042'),
];

export const newJob = (id: string, name: string, units: Units): Job => ({
  kind: 'tile-job', schemaVersion: SCHEMA_VERSION, id, name, client: '', notes: '', units, currency: '$',
  // Starting values for the user to change, not from any standard.
  rules: { minPiece: units === 'in' ? inches(1) : 25, wastePercent: 10, minFall: MIN_FALL, ...CUT_RULES, ...SETTING_RULES, ...LEVEL_RULES, ...FLAT_RULES },
  surfaces: [], materials: starterMaterials(), layers: [], stock: [], onHand: [], parts: [], clay: structuredClone(CLAY_TOOLING), views: [], lighting: newLighting(), things: [], ...newRecords(),
});

/** A job as somebody starts it. Daylight is its only light until lamps are added, so white is set to look white in it: cream tile must not look grey, or a grey one blue. */
export const startedJob = (id: string, name: string, units: Units): Job => ({ ...newJob(id, name, units), lighting: { ...newLighting(), daylight: 600, whiteBalance: 6500 } });
/** Light on a bright day outside, for the pictures. */
export const SUNNY = { daylight: 900, brightness: 0.9, whiteBalance: 5800 };
/** The light of a job that gets its first surfaces: in the sun when all of them lie out of doors, unless its light was set by hand. */
export function firstLight(was: Job, made: Surface[]): { lighting?: Job['lighting'] } {
  const start = startedJob('x', 'X', was.units).lighting, l = was.lighting;
  return !was.surfaces.length && made.length && made.every(s => s.outdoors) && !l.lamps.length && l.daylight === start.daylight && l.brightness === start.brightness && l.whiteBalance === start.whiteBalance ? { lighting: { ...l, ...SUNNY } } : {};
}

export const newSurface = (id: string, name: string, type: Surface['type'], w: number, h: number): Surface => ({
  id, name, type, outline: rect(0, 0, w, h), openings: [],
  place: { x: 0, y: 0, z: 0, turnDeg: 0, tiltDeg: type === 'floor' || type === 'countertop' ? 0 : 90 }, color: BARE, wet: false, outdoors: false,
  substrate: '', waterproofing: null, edges: [], movementJoints: [],
});

export const newOpening = (id: string, name: string, type: Opening['type'], x: number, y: number, w: number, h: number): Opening =>
  ({ id, name, type, outline: rect(x, y, w, h) });

export const newField = (id: string, name: string, surface: string, material = 'white-gloss-3x6', grout = 'grout-white'): FieldLayer => ({
  type: 'field', id, name, surface, region: null, material, grout, mortar: null, bed: BED,
  pattern: { type: 'running-bond', offset: 0.5 }, joint: inches(1 / 8), edgeJoint: inches(1 / 8), trim: null, groutRecess: GROUT_RECESS, origin: [0, 0], rotationDeg: 0, mix: null, soldAs: null, swaps: [],
});

/** Rock to start from for a stone of the inlay engine: its name and colors, with a generic size. An existing one is used again. */
export function inlayStone(name: string, have: Material[]): Material {
  const known = Object.hasOwn(MAT, name) ? MAT[name] : null, id = `stone-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`;
  return have.find(m => m.id === id && isTile(m) && m.shape === 'rectangle')
    ?? tile(have.some(m => m.id === id) ? freshId('stone') : id, known?.n ?? name, known?.look ? 24 : 12, known?.look ? 24 : 12, known?.c ?? '#b9b4aa', 'satin',
      // Striped marble is for petals: cut from many places of the slab, each is a little lighter or darker than its neighbor.
      { type: 'stone', ...known?.marks === 'streaks' ? { variation: 8 } : /* mostly a wide ground, sawn from one slab: a step in tone shows its seams */ name === 'ivory' ? { variation: 1 } : {}, grain: known?.look ? known.run ?? 'drawn' : 'any', thickness: inches(3 / 8), veins: { amount: known?.look?.[0] ?? (known ? 35 : 0), clouds: known?.look?.[1] ?? (known ? 20 : 0), spacing: known?.look?.[2] ?? 90, color: known?.v ?? '#8a8d90' }, ...known?.marks ? { marks: known.marks } : {} });
}
/** An inlay in the middle of an area, shrunk if it has to be to fit in it, and the stones it needs that the job does not have.
 *  The limits are the inlay project's own shop rules: 1/4 in least width, 12 in longest piece, 1/32 in joints. */
export function newInlay(id: string, name: string, surface: string, design: InlayDesign, center: Point, room: Point, have: Material[], grout: string): { layer: InlayLayer; materials: Material[] } {
  const { stones, materials } = stonesFor(stoneCodes(design).map(c => [c, design.stones[c]]), have);
  const [w, h] = designSize(design).map(inches), fits = Math.min(1, room[0] / w, room[1] / h);
  return { materials, layer: {
    type: 'inlay', id, name, surface, design, scale: Math.max(0.02, Math.floor(fits * 100) / 100), center, rotationDeg: 0, stones, grout, mortar: null, bed: BED,
    joint: INLAY_JOINT, ...SHOP, edgeJoint: inches(1 / 8), groutRecess: 0,
  } };
}

/** The same drawing as a mosaic: 3/8 in chips, 1/16 in apart, in sections of about 12 in. These are starting values of our own. */
export function newMosaic(id: string, name: string, surface: string, design: InlayDesign, center: Point, room: Point, have: Material[], grout: string): { layer: MosaicLayer; materials: Material[] } {
  const { layer: { design: d, scale, stones, edgeJoint }, materials } = newInlay(id, name, surface, design, center, room, have, grout);
  return { materials, layer: { type: 'mosaic', id, name, surface, design: d, scale, center, rotationDeg: 0, stones, shades: [], grout, mortar: null, bed: BED, joint: inches(1 / 16), chip: inches(3 / 8), minChip: inches(1 / 8), rows: 2, section: inches(12), edgeJoint, groutRecess: GROUT_RECESS } };
}

/** What changes when a layer gets another version of its drawing. Stones that are the same as before keep the material chosen for them. */
export function redrawn(l: InlayLayer | MosaicLayer, design: InlayDesign, have: Material[]): { patch: Pick<InlayLayer, 'design' | 'stones'> & Partial<Pick<MosaicLayer, 'shades'>>; materials: Material[] } {
  const kept = new Map(l.stones.filter(s => l.design.stones[s.code] === design.stones[s.code]).map(s => [s.code, s])), codes = stoneCodes(design);
  const made = stonesFor(codes.filter(c => !kept.has(c)).map(c => [c, design.stones[c]]), have), fresh = new Map(made.stones.map(s => [s.code, s]));
  return { patch: { design, stones: codes.map(c => kept.get(c) ?? fresh.get(c)!), ...l.type === 'mosaic' ? { shades: l.shades.filter(s => kept.has(s.code) && codes.includes(s.code)) } : {} }, materials: made.materials };
}

/** The same for a border. */
export function redrawnBorder(l: BorderLayer, design: BorderDesign, have: Material[]): { fill: BorderLayer['fill']; materials: Material[] } {
  if (l.fill.type !== 'inlay') return { fill: l.fill, materials: [] };
  const was = borderStones(l.fill.design), now = borderStones(design), kept = new Map(l.fill.stones.filter(s => was.get(s.code) === now.get(s.code)).map(s => [s.code, s]));
  const made = stonesFor([...now].filter(([c]) => !kept.has(c)), have), fresh = new Map(made.stones.map(s => [s.code, s]));
  return { fill: { ...l.fill, design, stones: [...now.keys()].map(c => kept.get(c) ?? fresh.get(c)!) }, materials: made.materials };
}

/** Finds the materials for the stones of a design, and makes the ones the job does not have. */
function stonesFor(names: Iterable<[string, string]>, have: Material[]): { stones: InlayLayer['stones']; materials: Material[] } {
  const materials: Material[] = [], stones = [...names].map(([code, name]) => {
    const m = inlayStone(name, [...have, ...materials]);
    if (!have.includes(m) && !materials.includes(m)) materials.push(m);
    return { code, material: m.id };
  });
  return { stones, materials };
}
const SHOP = { minWidth: inches(1 / 4), maxPiece: inches(12) }, INLAY_JOINT = inches(1 / 32);

/** A border round the edge of a surface: one row of tile, or a drawing at the size it was drawn. */
export function newBorder(id: string, name: string, surface: string, of: Material | BorderDesign, have: Material[], grout: string): { layer: BorderLayer; materials: Material[] } {
  const layer = { type: 'border' as const, id, name, surface, region: null, strip: null, inset: inches(4), edgeJoint: inches(1 / 8), grout, mortar: null, bed: BED };
  if ('size' in of) return { materials: [], layer: { ...layer, width: Math.max(5, of.size[1]), joint: inches(1 / 8), groutRecess: GROUT_RECESS, fill: { type: 'tile', material: of.id, across: false, offset: 0, corner: of.id } } };
  const { stones, materials } = stonesFor(borderStones(of), have);
  return { materials, layer: { ...layer, width: inches(designSize(of.repeat)[1]), joint: INLAY_JOINT, groutRecess: 0, fill: { type: 'inlay', design: of, stones, miter: false, ...SHOP } } };
}
