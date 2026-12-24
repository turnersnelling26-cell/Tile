// The mosaic panel sample job: a freestanding panel covered by a branch of camellias in small stone chips.
// `node samples/mosaic-panel.ts` rewrites mosaic-panel.json. All sizes are made up for the sample.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readDesigns } from '../src/core/inlayDesign.ts';
import { writeJob, type Job } from '../src/core/job.ts';
import { newJob, newMosaic, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { addSetting } from './setting.ts';

export function mosaicPanel(): Job {
  const job = newJob('sample-mosaic-panel', 'Sample: mosaic panel', 'in'), n = inches;
  job.notes = 'Sample job. Sizes are made up. The chips are cut from 12 x 12 in stone tiles here; the real ones are the user’s choice.';
  const panel = { ...newSurface('panel', 'Mosaic panel', 'panel', n(48), n(72)), place: { x: 0, y: 0, z: n(12), turnDeg: 0, tiltDeg: 90 } };
  job.surfaces = [panel];
  const design = readDesigns(readFileSync(new URL('../../inlay/designs/batch-006/candidates.json', import.meta.url), 'utf8')).find(d => d.id === 'b6-camellia-garden-rise')!;
  const { layer, materials } = newMosaic('mosaic', 'Camellias', panel.id, design, [n(24), n(36)], [n(48), n(72)], job.materials, 'grout-grey');
  Object.assign(layer, { scale: 2, rows: null, edgeJoint: 0 }); // twice the size it was drawn, which fills the panel
  for (const m of materials) Object.assign(m, { variation: 10 });
  job.materials.push(...materials);
  job.layers = [layer];
  addSetting(job, 'Tile backer panel on a steel frame');
  job.lighting = { ...job.lighting, daylight: 600 };
  job.views = [{ id: 'front', name: 'Whole panel', from: { x: 200, y: -3400, z: 1300 }, to: { x: 610, y: 0, z: 1200 }, fovDeg: 40 }, { id: 'close', name: 'Flowers, close', from: { x: 800, y: -800, z: 1900 }, to: { x: 900, y: 0, z: 1850 }, fovDeg: 40 }];
  return job;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  writeFileSync(new URL('./mosaic-panel.json', import.meta.url), writeJob(mosaicPanel()));
}
