// The mural wall sample job: a magnolia branch before a low moon in stone, 96 x 72 in, framed by a border, in a wall of plain tile.
// `node samples/mural-wall.ts` rewrites mural-wall.json. All sizes are made up for the sample.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readBorders } from '../src/core/borderDesign.ts';
import { rect } from '../src/core/geometry.ts';
import { readDesigns } from '../src/core/inlayDesign.ts';
import { writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { newBorder, newField, newInlay, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { inches, SQFT_MM2 } from '../src/core/units.ts';
import { levelled } from '../src/core/level.ts';
import { addSetting, sell, sellStones } from './setting.ts';

const inlay = (path: string) => readFileSync(new URL(`../../inlay/${path}`, import.meta.url), 'utf8');

export function mural(): Job {
  const job = newJob('sample-mural-wall', 'Sample: mural wall', 'in'), n = inches;
  job.notes = 'Sample job. Sizes are made up. The stones are 24 x 24 in tiles here; the real ones are the user’s choice.';
  const wall = { ...newSurface('mural-wall', 'Mural wall', 'wall', n(132), n(96)), color: '#e9e5dc' };
  job.surfaces = [wall];
  job.materials.push({ ...newMaterial('tile'), id: 'white-matte-4x12', name: 'Warm white matte 4 x 12', size: [n(12), n(4)], color: '#e8e4da', finish: 'matte', variation: 4 });

  const field: FieldLayer = { ...newField('field', 'Warm white, stacked', wall.id, 'white-matte-4x12', 'grout-grey'), pattern: { type: 'grid' }, origin: [n(66 + 1 / 16), n(48 + 1 / 16)] };
  const branch = readDesigns(inlay('designs/batch-007/candidates.json')).find(d => d.id === 'b7-magnolia-night-moon')!;
  const art = newInlay('mural', 'Magnolia and moon', wall.id, branch, [n(66), n(48)], [n(132), n(96)], job.materials, 'grout-grey');
  art.layer.maxPiece = n(18); // the stone comes in tiles of 24 in, so fewer seams are needed than usual
  job.materials.push(...art.materials);
  const frame = newBorder('frame', 'Frame', wall.id, readBorders(inlay('borders/borders.json')).find(b => b.id === 'two-lines')!, job.materials, 'grout-grey');
  job.materials.push(...frame.materials);
  Object.assign(frame.layer, { region: rect(n(66 - 51), n(48 - 39), n(102), n(78)), inset: 0 });
  for (const m of job.materials) if (m.type === 'stone' && m.id.startsWith('stone-')) m.size = [n(24), n(24)];
  job.layers = [field, frame.layer, art.layer];

  addSetting(job, 'Cement board on studs');
  // Packs and prices so the buying list has something to add up. No real product or shop.
  sell(job, 'white-matte-4x12', { pieces: 33, area: 11 * SQFT_MM2 }, 7.25, 'sqft'); sell(job, 'grout-grey', { litres: 6 }, 24, 'pack'); sellStones(job);
  job.layers = levelled(job, wall); // the stone is thicker than the tile
  job.lighting = { ...job.lighting, daylight: 500, lamps: [{ id: 'wash', name: 'Wall washer', at: { x: n(66), y: n(-30), z: n(108) }, size: [2400, 100], turnDeg: 0, lumens: 4500, kelvin: 4000 }] };
  job.views = [{ id: 'front', name: 'Whole wall', from: { x: 1000, y: -4200, z: 1500 }, to: { x: 1676, y: 0, z: 1180 }, fovDeg: 40 }];
  return job;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  writeFileSync(new URL('./mural-wall.json', import.meta.url), writeJob(mural()));
}
