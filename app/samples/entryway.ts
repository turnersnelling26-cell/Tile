// The entryway sample job: an L-shaped floor with an inlaid border that turns every corner, and a medallion.
// `node samples/entryway.ts` rewrites entryway.json. All sizes are made up for the sample.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readBorders } from '../src/core/borderDesign.ts';
import { readDesigns } from '../src/core/inlayDesign.ts';
import { writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { LOOKS, newBorder, newField, newInlay, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { addSetting } from './setting.ts';

const inlay = (path: string) => readFileSync(new URL(`../../inlay/${path}`, import.meta.url), 'utf8');

export function entryway(): Job {
  const job = newJob('sample-entryway', 'Sample: entryway floor', 'in'), n = inches;
  job.notes = 'Sample job. Sizes are made up. The front door is at the bottom of the drawing; the corner at the top right is a closet.';
  job.materials.push({ ...newMaterial('tile'), id: 'limestone-12x12', name: 'Pale limestone 12 x 12', type: 'stone', size: [n(12), n(12)], thickness: n(3 / 8), color: '#d8cfbd', finish: 'matte', variation: 5, ...LOOKS.limestone.look });

  const floor = newSurface('entry-floor', 'Entry floor', 'floor', n(144), n(126));
  floor.outline = [[0, 0], [n(144), 0], [n(144), n(84)], [n(102), n(84)], [n(102), n(126)], [0, n(126)]];
  job.surfaces = [floor];

  const field: FieldLayer = { ...newField('field', 'Limestone, laid diagonally', floor.id, 'limestone-12x12', 'grout-grey'), pattern: { type: 'grid' }, rotationDeg: 45, origin: [n(60), n(67)] };
  const vine = newBorder('border', 'Vine border', floor.id, readBorders(inlay('borders/borders.json')).find(b => b.id === 'flower-vine')!, job.materials, 'grout-grey');
  job.materials.push(...vine.materials);
  vine.layer.inset = n(6);
  const lotus = readDesigns(inlay('designs/batch-001/candidates.json')).find(d => d.id === 'lotus-mandala')!;
  // Calmer stones, like the border's, instead of the drawing's own bright ones.
  const stones = { O: 'bardiglio', R: 'rosa', B: 'thassos', C: 'verde', W: 'thassos', Y: 'onyx', A: 'emperador', S: 'emperador' };
  const art = newInlay('medallion', 'Medallion', floor.id, { ...lotus, stones }, [n(54), n(54)], [n(36), n(36)], job.materials, 'grout-grey');
  job.materials.push(...art.materials);
  // Large enough for the 12 in pieces of the border's ground.
  for (const m of job.materials) if (m.id.startsWith('stone-')) m.size = [n(24), n(24)];
  job.layers = [field, vine.layer, art.layer];

  addSetting(job, 'Concrete slab');
  job.lighting = { ...job.lighting, daylight: 700, daylightFromDeg: -90, brightness: 1.5, lamps: [{ id: 'hall', name: 'Hall light', at: { x: n(54), y: n(54), z: n(100) }, size: [500, 500], turnDeg: 0, lumens: 3000, kelvin: 4000 }] };
  job.views = [
    { id: 'door', name: 'From the front door', from: { x: 1370, y: -1500, z: 1650 }, to: { x: 1500, y: 1350, z: 0 }, fovDeg: 55 },
    { id: 'corner', name: 'Closet corner', from: { x: 1900, y: 700, z: 1300 }, to: { x: 2650, y: 2050, z: 0 }, fovDeg: 45 },
  ];
  return job;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  writeFileSync(new URL('./entryway.json', import.meta.url), writeJob(entryway()));
}
