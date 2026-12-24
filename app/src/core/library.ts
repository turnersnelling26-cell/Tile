// The user's own materials, kept between jobs. A job holds a full copy of each material it uses, so opening an old job
// never depends on the library, and a price changed here does not alter a job already quoted.
import { checkSizes, cutFrom, materialList, readJob, SCHEMA_VERSION, unique, upgradeMaterials, type Job, type Layer, type Material } from './job.ts';
import { FormatError, obj, oneOf } from './schema.ts';
import { freshId, PLACEHOLDER } from './starter.ts';
import { formatArea, type Units } from './units.ts';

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
export const copyOf = (m: Material, name = m.name): Material => ({ ...m, id: freshId(m.type === 'grout' ? 'grout' : 'tile'), name });
/** Adds materials from a file, leaving alone the ones already there. Another product under a taken id gets its own. */
export function merge(list: Material[], more: Material[]): Material[] {
  const add = more.filter(m => !list.some(x => same({ ...x, id: m.id }, m)));
  return [...list, ...add.map(m => list.some(x => x.id === m.id) ? copyOf(m) : m)];
}

export const usedBy = (job: Job, id: string): Layer[] => job.layers.filter(l => cutFrom(l).includes(id) || l.grout === id);

/** Why a changed material cannot go into the job, in words for the user, or null when it can. */
export function conflict(job: Job, next: Material): string | null {
  for (const l of job.layers) {
    const wrong = l.type !== 'field' && cutFrom(l).includes(next.id) ? next.type === 'grout' || next.shape !== 'rectangle' ? `cuts its ${l.type} from this, which takes a rectangular tile or slab` : null
      : l.type === 'field' && l.material === next.id ? next.type === 'grout' ? 'uses this as its tile'
      : (l.pattern.type === 'hexagon') !== (next.shape === 'hexagon') ? `lays this in a ${l.pattern.type.replace('-', ' ')} pattern` : null
      : l.grout === next.id && next.type !== 'grout' ? 'uses this as its grout' : null;
    if (wrong) return `“${l.name}” ${wrong}. Give that layer another material first.`;
  }
  return null;
}

const FACTS = ['type', 'shape', 'size', 'thickness', 'finish', 'wetAreas', 'floors', 'exterior', 'pack'] as const;
/** Applies an edit. Changing something that was checked against the real product means it has to be checked again. */
export function editMaterial(m: Material, patch: Partial<Material>): Material {
  const next = { ...m, ...patch };
  if (next.shape === 'hexagon' && next.size[0] !== next.size[1]) next.size = [next.size[0], next.size[0]];
  const changed = FACTS.some(k => JSON.stringify(m[k]) !== JSON.stringify(next[k]));
  if ((changed && patch.verified === undefined) || !hasSource(next)) next.verified = false;
  return next;
}
export const hasSource = (m: Material): boolean => m.source.trim() !== '' && m.source !== PLACEHOLDER;

/** Area of one tile's face (mm²), or with a joint, of the tile and its share of the joints around it. */
export const faceArea = (m: Material, joint = 0): number =>
  (m.size[0] + joint) * (m.shape === 'hexagon' ? (m.size[0] + joint) * Math.sqrt(3) / 2 : m.size[1] + joint);

/** Entries that look like a slip or are still missing. */
export function materialNotes(m: Material, units: Units): string[] {
  const notes: string[] = [];
  if (!hasSource(m)) notes.push('Say where these values come from: a data sheet, or your own measurements.');
  if (m.pack.pieces && m.pack.area && m.type !== 'grout') {
    // Printed coverage includes joints and nominal sizes, so only a clear mismatch is worth a question.
    const tiles = m.pack.pieces * faceArea(m), ratio = m.pack.area / tiles;
    if (ratio < 0.85 || ratio > 1.3) notes.push(`${m.pack.pieces} pieces of this size make ${formatArea(tiles, units)}, but one ${m.pack.kind} is entered as covering ${formatArea(m.pack.area, units)}. Check the size and the ${m.pack.kind}.`);
  }
  return notes;
}
