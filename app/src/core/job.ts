// The job file: everything a person decided, and nothing that can be worked out from it. Tile pieces, takeoffs and
// drawings are computed from the job, so they can never disagree with it. See docs/ARCHITECTURE.md.
import { borderDesign, borderStones } from './borderDesign.ts';
import { inlayDesign, stoneCodes } from './inlayDesign.ts';
import { bool, FormatError, list, nullable, num, obj, oneOf, pair, str, variant, type Infer } from './schema.ts';

export const SCHEMA_VERSION = 6;
export const JOB_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const id = str(/^[a-z0-9][a-z0-9-]{0,63}$/);
const color = str(/^#[0-9a-f]{6}$/);
const point = pair(num(-1e6, 1e6));
const ring = list(point, 3);
const positive = num(0.1, 1e6);

/** A hole in the tile work: nothing is laid inside it. */
const opening = obj({
  id, name: str(),
  type: oneOf('outlet', 'window', 'door', 'niche', 'fixture', 'drain', 'obstacle'),
  outline: ring,
});

/** A flat area to be tiled. The outline is measured on the surface itself, y up, so out-of-square is just its real corners. */
const surface = obj({
  id, name: str(),
  type: oneOf('floor', 'wall', 'countertop', 'panel', 'other'),
  outline: ring,
  openings: list(opening),
  /** Where the surface's (0, 0) sits in the room (x, y on the floor, z up), which way it runs, and its tilt: 0 flat, 90 plumb. */
  place: obj({ x: num(-1e6, 1e6), y: num(-1e6, 1e6), z: num(-1e6, 1e6), turnDeg: num(-360, 360), tiltDeg: num(-180, 180) }),
  /** The paint, counter or bare material that shows wherever nothing is laid. */
  color,
  /** Gets wet in normal use, like a shower or steam room; open to the weather. Decides which suitability the materials need. */
  wet: bool, outdoors: bool,
});

const answer = oneOf('yes', 'no', 'unknown');
const material = obj({
  id, name: str(),
  /** Brand, product and color, as the user would order it. */
  maker: str(),
  type: oneOf('tile', 'stone', 'glass', 'grout'),
  shape: oneOf('rectangle', 'hexagon', 'none'),
  /** Real measured size, not the nominal one. For a hexagon both numbers are the size across the flats. */
  size: pair(num(0, 1e5)), thickness: num(0, 1000),
  color, finish: oneOf('gloss', 'satin', 'matte', 'textured'),
  /** How much lighter or darker one tile can be than the next, in percent. For pictures only. */
  variation: num(0, 100),
  /** Stone markings, in percent of the way from `color` to the marking color: thin veins, and soft clouds between them.
   *  `spacing` (mm) is about how far apart the veins are. For pictures only. */
  veins: obj({ amount: num(0, 100), clouds: num(0, 100), spacing: num(2, 5000), color }),
  /** An uneven face: how far (mm) the high points stand above the low ones, and about how far apart they are. For pictures
   *  only: cuts, checks and grout still take the face as flat. */
  relief: obj({ height: num(0, 20), spacing: num(0.5, 2000) }),
  wetAreas: answer, floors: answer, exterior: answer,
  /** False until a person has checked these values against the real product. */
  verified: bool, source: str(),
  /** What one pack holds, as printed on it; null where that is not known. `area` is mm². `litres` is the mixed grout one pack makes. */
  pack: obj({ kind: oneOf('box', 'sheet', 'bag', 'pail'), pieces: nullable(num(1, 1e6)), area: nullable(num(1, 1e10)), litres: nullable(num(0.001, 1e5)) }),
  /** What the user pays, in the job's currency. Null until they enter it: the app never supplies a price. */
  price: nullable(obj({ amount: num(0, 1e7), per: oneOf('piece', 'pack', 'sqft', 'm2') })),
});
export const materialList = list(material);

const pattern = variant({
  grid: obj({ type: oneOf('grid') }),
  /** Each row moves by this fraction of a tile, for example 0.5 or 0.333. */
  'running-bond': obj({ type: oneOf('running-bond'), offset: num(0, 1) }),
  herringbone: obj({ type: oneOf('herringbone') }),
  basketweave: obj({ type: oneOf('basketweave') }),
  hexagon: obj({ type: oneOf('hexagon') }),
});

/** The material each stone letter of a design is cut from. */
const stones = list(obj({ code: str(/^[A-Za-z0-9]{1,4}$/), material: id }));
/** The shop's limits: no part narrower than `minWidth`, and no piece longer than `maxPiece` without a seam. */
const minWidth = num(1, 200), maxPiece = num(20, 3000);

/** Work laid on a surface. Later layers sit on top: earlier ones are cut around them. */
const layer = variant({
  field: obj({
    type: oneOf('field'), id, name: str(), surface: id,
    /** The part of the surface it covers; null is all of it. */
    region: nullable(ring),
    material: id, grout: id, pattern,
    joint: num(0, 100),
    /** Gap left at the edge of the area and around openings, for the movement joint or trim. */
    edgeJoint: num(0, 100),
    /** How far the finished grout sits below the tile face. */
    groutRecess: num(0, 100),
    origin: point, rotationDeg: num(-360, 360),
  }),
  /** A drawing cut from several stones by waterjet or by hand. The inlay engine makes the pieces, with its shop rules. */
  inlay: obj({
    type: oneOf('inlay'), id, name: str(), surface: id,
    /** Kept as it was drawn: inches, y down. `scale` 1 is the size it was drawn at. */
    design: inlayDesign, scale: num(0.02, 50),
    /** Where the middle of the drawing sits on the surface, and how it is turned. */
    center: point, rotationDeg: num(-360, 360),
    stones, grout: id,
    /** Between its own pieces. Around the outside, the joint of the tile it sits in applies. */
    joint: num(0, 10),
    minWidth, maxPiece,
    /** Gap left at the edge of the surface and around openings. */
    edgeJoint: num(0, 100), groutRecess: num(0, 100),
  }),
  /** A band that runs all the way round, inside an outline, and turns its corners. */
  border: obj({
    type: oneOf('border'), id, name: str(), surface: id,
    /** The outline it follows; null is the edge of the surface. */
    region: nullable(ring),
    /** From that outline to the band, and across the band. */
    inset: num(0, 1e5), width: num(5, 1e4),
    fill: variant({
      /** Rows of tile along the band, set out from its inner edge. `across` stands the tiles across it. Each row moves by
       *  `offset` of a tile. A corner is a block cut from `corner`; null cuts the sides on the diagonal instead. */
      tile: obj({ type: oneOf('tile'), material: id, across: bool, offset: num(0, 1), corner: nullable(id) }),
      /** A drawing that repeats a whole number of times on each side. It is enlarged so its height is the width of the band. */
      inlay: obj({ type: oneOf('inlay'), design: borderDesign, stones, miter: bool, minWidth, maxPiece }),
    }),
    grout: id, joint: num(0, 100), edgeJoint: num(0, 100), groutRecess: num(0, 100),
  }),
});

const place3 = obj({ x: num(-1e6, 1e6), y: num(-1e6, 1e6), z: num(-1e6, 1e6) });
/** A saved camera, in room millimetres. `fovDeg` is the angle seen from the bottom to the top of the picture. */
const view = obj({ id, name: str(), from: place3, to: place3, fovDeg: num(5, 120) });

const lighting = obj({
  /** Light from the sky and windows (lux on something facing it), and the direction it mostly comes from: 0 is along x, 90 along y. */
  daylight: num(0, 200000), daylightFromDeg: num(-360, 360),
  /** Makes the whole picture lighter or darker, like a camera's exposure. */
  brightness: num(0.05, 20),
  /** The color of light (kelvin) that a white tile looks neutral under. */
  whiteBalance: num(2000, 10000),
  /** Flat fixtures that shine straight down: a ceiling panel, or a strip under a cabinet. */
  lamps: list(obj({ id, name: str(), at: place3, size: pair(num(1, 10000)), turnDeg: num(-360, 360), lumens: num(0, 1e6), kelvin: num(1700, 20000) })),
});

const jobShape = obj({
  kind: oneOf('tile-job'), schemaVersion: oneOf(SCHEMA_VERSION),
  id: str(JOB_ID), name: str(), client: str(), notes: str(),
  units: oneOf('in', 'mm'),
  /** Written in front of prices. Nothing is converted. */
  currency: str(/^\S{1,4}$/),
  /** The user's own limits. `minPiece`: cut pieces narrower than this (mm) are flagged. `wastePercent`: extra tile to buy.
   *  `minFall`: wet floors that drop less than this, in percent, are flagged. `cutGap` and `cutMargin`: the least space between
   *  pieces of inlay on a slab, and from its edge (mm). */
  rules: obj({ minPiece: num(0, 1000), wastePercent: num(0, 200), minFall: num(0, 20), cutGap: num(0, 200), cutMargin: num(0, 200) }),
  surfaces: list(surface), materials: list(material), layers: list(layer),
  views: list(view), lighting,
});

export type Job = Infer<typeof jobShape>;
export type Surface = Infer<typeof surface>;
export type Opening = Infer<typeof opening>;
export type Material = Infer<typeof material>;
export type Pattern = Infer<typeof pattern>;
export type Layer = Infer<typeof layer>;
export type FieldLayer = Extract<Layer, { type: 'field' }>;
export type InlayLayer = Extract<Layer, { type: 'inlay' }>;
export type BorderLayer = Extract<Layer, { type: 'border' }>;
/** The stones and shop limits of anything made by the inlay engine: an inlay, or a border drawn as one. */
export const inlayOf = (l: Layer) => l.type === 'inlay' ? l : l.type === 'border' && l.fill.type === 'inlay' ? l.fill : null;
/** Everything a layer is cut from, without the grout. */
export const cutFrom = (l: Layer): string[] => {
  const art = inlayOf(l);
  return art ? [...new Set(art.stones.map(s => s.material))] : l.type === 'field' ? [l.material]
    : l.type === 'border' && l.fill.type === 'tile' ? [...new Set([l.fill.material, l.fill.corner ?? l.fill.material])] : [];
};
export type View = Infer<typeof view>;
export type Lighting = Infer<typeof lighting>;
export type Lamp = Lighting['lamps'][number];

// What older files did not have yet. Used by new jobs too, so both start the same.
export const BARE = '#dfe3e2';
export const GROUT_RECESS = 1;
/** Percent, or about 1/4 in per foot. Several secondary sources quote this least fall from section P2709 of the International
 *  Residential Code; the official text has not been checked, and local codes differ. A starting value for the user to confirm. */
export const MIN_FALL = 2;
/** 1/4 in and 1/2 in: starting values of our own, for the user to replace with those of the shop that cuts. */
export const CUT_RULES = { cutGap: 6.35, cutMargin: 12.7 };
export const newLighting = (): Lighting => ({ daylight: 400, daylightFromDeg: -60, brightness: 1, whiteBalance: 5500, lamps: [] });

/** One flat color and a flat face. The other numbers are where the settings start when they are turned on. */
export const plainLook = (): Pick<Material, 'veins' | 'relief'> => ({ veins: { amount: 0, clouds: 0, spacing: 60, color: '#8a8d90' }, relief: { height: 0, spacing: 40 } });

export const newPack = (kind: Material['pack']['kind'] = 'box'): Material['pack'] => ({ kind, pieces: null, area: null, litres: null });

const add = (items: unknown, more: (item: any) => object) =>
  Array.isArray(items) ? items.map(x => typeof x === 'object' && x !== null ? { ...x, ...more(x) } : x) : items;
/** Materials alone, because a library file holds them too. */
export function upgradeMaterials(items: unknown, version: unknown): unknown {
  if (version === 1) items = add(items, () => ({ variation: 0 }));
  if (version === 1 || version === 2) items = add(items, m => ({ maker: '', pack: newPack(m.type === 'grout' ? 'bag' : 'box'), price: null }));
  if (version === 1 || version === 2 || version === 3) items = add(items, plainLook);
  return items;
}
/** Converts a file from an earlier version, one step at a time. Anything malformed is left for the check that follows to report. */
function upgrade(data: any): unknown {
  const from = data?.schemaVersion;
  if (![1, 2, 3, 4, 5].includes(from)) return data;
  data = { ...data, rules: { ...data.rules, ...CUT_RULES } };
  if (from === 4 || from === 5) return { ...data, schemaVersion: SCHEMA_VERSION }; // new kinds of layer
  let d = { ...data, schemaVersion: SCHEMA_VERSION, materials: upgradeMaterials(data.materials, from) };
  if (from === 1) d = { ...d, surfaces: add(d.surfaces, () => ({ color: BARE })), layers: add(d.layers, () => ({ groutRecess: GROUT_RECESS })), views: [], lighting: newLighting() };
  if (from !== 3) d = { ...d, currency: '$', surfaces: add(d.surfaces, () => ({ wet: false, outdoors: false })) };
  return { ...d, rules: { ...d.rules, minFall: MIN_FALL } };
}

export function unique(items: { id: string }[], what: string) {
  const seen = new Set<string>();
  for (const { id } of items) {
    if (seen.has(id)) throw new FormatError(`${what}: "${id}" is used twice`);
    seen.add(id);
  }
  return seen;
}

export function checkSizes(materials: Material[]) {
  for (const m of materials) if (m.shape !== 'none') m.size.forEach((n, i) => positive(n, `materials.${m.id}.size[${i}]`));
}

/** Checks a job read from disk or about to be written. Throws a FormatError that names the field. */
export function checkJob(data: unknown): Job {
  const version = (data as { schemaVersion?: unknown } | null)?.schemaVersion;
  if (typeof version === 'number' && version > SCHEMA_VERSION) throw new FormatError('This job was saved by a newer version of the app.');
  const job = jobShape(upgrade(data), '');
  const surfaces = unique(job.surfaces, 'surfaces');
  const materials = unique(job.materials, 'materials');
  unique(job.layers, 'layers');
  unique(job.views, 'views');
  unique(job.lighting.lamps, 'lamps');
  for (const s of job.surfaces) unique(s.openings, `openings of ${s.id}`);
  for (const l of job.layers) {
    if (!surfaces.has(l.surface)) throw new FormatError(`layers.${l.id}: there is no surface "${l.surface}"`);
    for (const m of [...cutFrom(l), l.grout]) if (!materials.has(m)) throw new FormatError(`layers.${l.id}: there is no material "${m}"`);
    const find = (id: string) => job.materials.find(m => m.id === id)!, grout = find(l.grout);
    for (const m of cutFrom(l).map(find)) if (m.type === 'grout') throw new FormatError(`layers.${l.id}: "${m.name}" is a grout, not a tile`);
    if (grout.type !== 'grout') throw new FormatError(`layers.${l.id}: "${grout.name}" is not a grout`);
    if (l.type !== 'field') {
      for (const m of cutFrom(l).map(find)) if (m.shape !== 'rectangle') throw new FormatError(`layers.${l.id}: "${m.name}" is not a rectangular tile or slab, so ${l.type === 'inlay' ? 'inlay' : 'a border'} cannot be cut from it`);
      const art = inlayOf(l), codes = l.type === 'inlay' ? stoneCodes(l.design) : l.fill.type === 'inlay' ? [...borderStones(l.fill.design).keys()] : [];
      if (l.type === 'border' && art && l.joint > 10) throw new FormatError(`layers.${l.id}.joint: must be at most 10 for inlay`);
      for (const c of codes) if (art!.stones.filter(s => s.code === c).length !== 1) throw new FormatError(`layers.${l.id}: stone "${c}" needs one material`);
      continue;
    }
    const tile = find(l.material);
    if ((l.pattern.type === 'hexagon') !== (tile.shape === 'hexagon')) throw new FormatError(`layers.${l.id}: "${tile.name}" does not fit the ${l.pattern.type} pattern`);
  }
  checkSizes(job.materials);
  return job;
}

/** The exact text written to disk. Field order comes from the shape above, so equal jobs give equal files. */
export const writeJob = (job: Job): string => JSON.stringify(checkJob(job), null, 2) + '\n';
export const readJob = (text: string): Job => {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new FormatError('This file is not a job: it is not valid JSON.'); }
  return checkJob(data);
};

/** "Smith Kitchen" becomes smith-kitchen, with a number added when that is taken. */
export function newId(name: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'item';
  let result = base;
  for (let n = 2; used.has(result); n++) result = `${base}-${n}`;
  return result;
}
