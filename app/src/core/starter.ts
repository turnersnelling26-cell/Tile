// Things a new job starts with. Generic sizes only: no manufacturer's data. All are marked unverified so the app keeps
// asking for the real product's measurements.
import { BARE, GROUT_RECESS, newLighting, newPack, SCHEMA_VERSION, type Job, type Layer, type Material, type Opening, type Surface } from './job.ts';
import { rect } from './geometry.ts';
import { inches, type Units } from './units.ts';

export const PLACEHOLDER = 'Placeholder. Measure the real product and check its data sheet.';
const tile = (id: string, name: string, w: number, h: number, color: string, finish: Material['finish'], more: Partial<Material> = {}): Material => ({
  id, name, maker: '', type: 'tile', shape: 'rectangle', size: [inches(w), inches(h)], thickness: inches(5 / 16), color, finish, variation: 3,
  wetAreas: 'unknown', floors: 'unknown', exterior: 'unknown', verified: false, source: PLACEHOLDER,
  pack: newPack(), price: null, ...more,
});
const grout = (id: string, name: string, color: string): Material => ({
  id, name, maker: '', type: 'grout', shape: 'none', size: [0, 0], thickness: 0, color, finish: 'matte', variation: 0,
  wetAreas: 'unknown', floors: 'unknown', exterior: 'unknown', verified: false, source: PLACEHOLDER,
  pack: newPack('bag'), price: null,
});
/** A material to fill in. Its id is random, so two different products never share one, even across jobs. */
export const newMaterial = (type: 'tile' | 'grout'): Material => {
  const id = freshId(type);
  return type === 'grout' ? grout(id, 'New grout', '#c9c5bc') : tile(id, 'New tile', 12, 12, '#d9d6cf', 'matte');
};
export const freshId = (type: string) => `${type}-${crypto.randomUUID().slice(0, 13)}`;

// Sizes are written long side first, so a new layout lies flat.
export const starterMaterials = (): Material[] => [
  tile('white-gloss-3x6', 'White gloss 3 x 6', 6, 3, '#f1f0ea', 'gloss'),
  tile('sage-gloss-2x8', 'Sage gloss 2 x 8', 8, 2, '#8fa58c', 'gloss'),
  tile('charcoal-matte-12x24', 'Charcoal matte 12 x 24', 24, 12, '#4a4c4f', 'matte'),
  tile('sand-matte-12x12', 'Sand matte 12 x 12', 12, 12, '#cdbfa6', 'matte'),
  tile('white-hex-2', 'White matte 2 in hexagon', 2, 2, '#ecebe6', 'matte', { shape: 'hexagon', thickness: inches(1 / 4) }),
  tile('marble-1x2', 'White marble 1 x 2', 2, 1, '#e4e4e0', 'satin', { type: 'stone', thickness: inches(3 / 8), variation: 8 }),
  grout('grout-white', 'White grout', '#e6e4dd'),
  grout('grout-grey', 'Warm grey grout', '#a7a39b'),
  grout('grout-charcoal', 'Charcoal grout', '#3f4042'),
];

export const newJob = (id: string, name: string, units: Units): Job => ({
  kind: 'tile-job', schemaVersion: SCHEMA_VERSION, id, name, client: '', notes: '', units, currency: '$',
  // Starting values for the user to change, not from any standard.
  rules: { minPiece: units === 'in' ? inches(1) : 25, wastePercent: 10 },
  surfaces: [], materials: starterMaterials(), layers: [], views: [], lighting: newLighting(),
});

export const newSurface = (id: string, name: string, type: Surface['type'], w: number, h: number): Surface => ({
  id, name, type, outline: rect(0, 0, w, h), openings: [],
  place: { x: 0, y: 0, z: 0, turnDeg: 0, tiltDeg: type === 'floor' || type === 'countertop' ? 0 : 90 }, color: BARE, wet: false, outdoors: false,
});

export const newOpening = (id: string, name: string, type: Opening['type'], x: number, y: number, w: number, h: number): Opening =>
  ({ id, name, type, outline: rect(x, y, w, h) });

export const newField = (id: string, name: string, surface: string, material = 'white-gloss-3x6', grout = 'grout-white'): Layer => ({
  type: 'field', id, name, surface, region: null, material, grout,
  pattern: { type: 'running-bond', offset: 0.5 }, joint: inches(1 / 8), edgeJoint: inches(1 / 8), groutRecess: GROUT_RECESS, origin: [0, 0], rotationDeg: 0,
});
