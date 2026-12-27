// The user's own materials, kept between jobs. A job holds a full copy of each material it uses, so opening an old job
// never depends on the library, and a price changed here does not alter a job already quoted.
import { SURFACES } from './finishes.ts';
import { checkSizes, cutFrom, isTile, materialList, readJob, SCHEMA_VERSION, unique, upgradeMaterials, type Job, type Material } from './job.ts';
import { misfit, othersOf } from './mix.ts';
import { FormatError, obj, oneOf } from './schema.ts';
import { freshId, PLACEHOLDER } from './starter.ts';
import { sheetArea } from './sheets.ts';
import { faceArea, oneSize, shapeFor } from './tileShape.ts';
import { formatArea, formatLength, SQFT_MM2, type Units } from './units.ts';

const shape = obj({ kind: oneOf('tile-materials'), schemaVersion: oneOf(SCHEMA_VERSION), materials: materialList });

/** Reads the materials of a library file, or of a job, so a product can be taken from an earlier job. */
export function readMaterials(text: string): Material[] {
  let data: any;
  try { data = JSON.parse(text); } catch { throw new FormatError('This file holds no materials: it is not valid JSON.'); }
  if (data?.kind === 'tile-job') return readJob(text).materials;
  if (typeof data?.schemaVersion === 'number' && data.schemaVersion > SCHEMA_VERSION) throw new FormatError('These materials were saved by a newer version of the app.');
  if (data?.kind === 'tile-materials' && data.schemaVersion < SCHEMA_VERSION) data = { ...data, schemaVersion: SCHEMA_VERSION, materials: upgradeMaterials(data.materials, data.schemaVersion) };
  const { materials } = shape(data, '');
  unique(materials, 'materials');
  checkSizes(materials);
  return materials;
}
export const writeMaterials = (materials: Material[]): string => {
  const text = JSON.stringify(shape({ kind: 'tile-materials', schemaVersion: SCHEMA_VERSION, materials }, ''), null, 2) + '\n';
  readMaterials(text);
  return text;
};

/** Both come from the same checker, which fixes the order of the fields. */
export const same = (a: Material, b: Material): boolean => JSON.stringify(materialList([a], '')) === JSON.stringify(materialList([b], ''));
/** Puts a material in a list, in place of the one with the same id if there is one. */
export const put = (list: Material[], m: Material): Material[] => list.some(x => x.id === m.id) ? list.map(x => x.id === m.id ? m : x) : [...list, m];
export const copyOf = (m: Material, name = m.name): Material => ({ ...m, id: freshId(isTile(m) ? 'tile' : m.type), name });
/** Adds materials from a file, leaving alone the ones already there. Another product under a taken id gets its own. */
export function merge(list: Material[], more: Material[]): Material[] {
  const add = more.filter(m => !list.some(x => same({ ...x, id: m.id }, m)));
  return [...list, ...add.map(m => list.some(x => x.id === m.id) ? copyOf(m) : m)];
}

/** The layers, surfaces and stone on hand that use a material. */
export const usedBy = (job: Job, id: string): { id: string; name: string }[] => [...job.layers.filter(l => cutFrom(l).includes(id) || l.grout === id || l.mortar === id || (l.type === 'field' && l.soldAs === id)),
  ...job.surfaces.filter(s => s.waterproofing === id || s.movementJoints.some(j => j.sealant === id || j.profile === id) || s.edges.some(e => e.sealant === id || e.strips.includes(id) || e.doors?.some(d => d.profile === id))), ...job.stock.filter(s => s.material === id).map(s => ({ id: s.id, name: `stone on hand: ${s.name}` }))];

/** Why a changed material cannot go into the job, in words for the user, or null when it can. */
export function conflict(job: Job, next: Material): string | null {
  for (const l of job.layers) {
    const wrong = l.type !== 'field' && cutFrom(l).includes(next.id) ? !isTile(next) || next.shape !== 'rectangle' ? `cuts its ${l.type} from this, which takes a rectangular tile or slab` : null
      : l.type === 'field' && cutFrom(l).includes(next.id) ? !isTile(next) ? 'uses this as its tile'
      : shapeFor(l.pattern.type, othersOf(l.pattern).indexOf(next.id) + 1) !== next.shape ? `lays this in a ${l.pattern.type.replace('-', ' ')} pattern`
      : misfit(l, id => id === next.id ? next : job.materials.find(m => m.id === id)!) ? 'lays this together with other tile, and with this size they no longer fit each other' : null
      : l.grout === next.id && next.type !== 'grout' ? 'uses this as its grout' : null;
    if (wrong) return `“${l.name}” ${wrong}. Give that layer another material first.`;
  }
  if (job.stock.some(s => s.material === next.id) && (!isTile(next) || next.shape !== 'rectangle')) return 'Some of this is entered as stone on hand, which has to be a rectangular tile or slab. Take that out under Cutting first.';
  // Only tiles can change into another kind of thing, so this is a product from the library under the same id.
  const now = job.materials.find(m => m.id === next.id);
  if (now && !isTile(now) && now.type !== next.type && usedBy(job, next.id).length) return `${usedBy(job, next.id).map(u => `“${u.name}”`).join(', ')} uses this as ${now.type}. Take it off there first.`;
  return null;
}

const FACTS = ['type', 'shape', 'size', 'point', 'thickness', 'finish', 'wetAreas', 'floors', 'exterior', 'dcof', 'spread', 'sheet', 'pack', 'joints'] as const;
/** Applies an edit. Changing something that was checked against the real product means it has to be checked again. */
export function editMaterial(m: Material, patch: Partial<Material>): Material {
  const next = { ...m, ...patch };
  if (oneSize(next.shape) && next.size[0] !== next.size[1]) next.size = [next.size[0], next.size[0]];
  if (next.shape === 'picket') {
    if (m.shape !== 'picket') { const [short, long] = [...next.size].sort((a, b) => a - b); next.size = [short, Math.max(long, 2 * short)]; next.point = short / 2; } // points of 90 degrees, to correct
    next.point = Math.min(next.point, next.size[1] * 0.49);
  } else next.point = 0;
  if (next.shape !== 'rectangle' && next.shape !== 'hexagon') next.sheet = null;
  if (next.type !== 'tile') next.clay = null;
  // A thickness the maker's page does not give is only assumed: measuring it changes nothing about which tile it is.
  const assumed = /( It gives no thickness: )[^.]* is assumed/, measured = m.product && next.thickness !== m.thickness && assumed.test(m.source); if (measured && patch.source === undefined) next.source = m.source.replace(assumed, '$1it was entered by hand');
  // Another size or make of tile has another item number, and is no longer what the catalog says.
  if (m.product && (['type', 'shape', 'size', 'point', 'thickness', 'maker', 'sheet'] as const).some(k => !(measured && k === 'thickness') && JSON.stringify(m[k]) !== JSON.stringify(next[k]))) { delete next.product; delete next.showerFloor; delete next.laidAs; if (patch.sku === undefined) delete next.sku; }
  if (m.packFor && patch.pack && patch.pack.area !== m.pack.area && patch.packFor === undefined) delete next.packFor;
  for (const k of ['sku', 'packFor', 'product'] as const) if (next[k] === '') delete next[k];
  // A surface and a short finish say one thing: the one that is changed takes the other along.
  if (patch.surface && patch.finish === undefined) next.finish = SURFACES[patch.surface].finish;
  else if (patch.finish !== undefined && patch.finish !== m.finish && patch.surface === undefined) delete next.surface;
  if (next.finishWords && 'surface' in patch && patch.surface !== m.surface && patch.finishWords === undefined) delete next.finishWords;
  if (!isTile(next)) { delete next.surface; delete next.edge; delete next.finishWords; }
  for (const k of ['marks', 'bumps', 'motif', 'surface', 'edge', 'finishWords'] as const) if (!next[k]) delete next[k];
  const changed = FACTS.some(k => JSON.stringify(m[k]) !== JSON.stringify(next[k]));
  if ((changed && patch.verified === undefined) || !hasSource(next)) next.verified = false;
  return next;
}
export const hasSource = (m: Material): boolean => m.source.trim() !== '' && m.source !== PLACEHOLDER;
/** What is still open about a material, in a few words for the lists; null once a person has compared it with the real thing. */
export const standing = (m: Material): string | null => m.verified ? null : m.product ? 'From the catalog, not yet compared with the real product' : 'Not checked against the real product';

/** Area that one of what is bought covers with its joints (mm²): a tile, or a sheet of them. */
export const unitArea = (m: Material, joint: number): number => m.sheet ? sheetArea(m) : faceArea(m, joint);

/** Entries that look like a slip or are still missing. */
export function materialNotes(m: Material, units: Units): string[] {
  const notes: string[] = [];
  if (!hasSource(m)) notes.push('Say where these values come from: a data sheet, or your own measurements.');
  if (m.pack.pieces && m.pack.area && isTile(m) && !(m.sheet && m.pack.kind === 'sheet')) {
    // Printed coverage includes joints and nominal sizes, so only a clear mismatch is worth a question.
    const tiles = m.pack.pieces * unitArea(m, 0), ratio = m.pack.area / tiles;
    if (ratio < 0.85 || ratio > 1.3) notes.push(`${m.pack.pieces} ${m.sheet ? 'sheets' : 'pieces'} of this size make ${formatArea(tiles, units)}, but one ${m.pack.kind} is entered as covering ${formatArea(m.pack.area, units)}. Check the size and the ${m.pack.kind}.`);
  }
  if (m.sheet && sheetArea(m) > 4 * SQFT_MM2) notes.push(`One sheet would cover ${formatArea(sheetArea(m), units)}, with tiles of ${formatLength(m.size[0], units)}. Sheets are usually about 1 sq ft: check how many tiles one holds.`);
  return notes;
}
