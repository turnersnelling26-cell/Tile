// The entryway sample job: an L-shaped floor with an inlaid border that turns every corner, and a medallion.
// `node samples/entryway.ts` rewrites entryway.json. All sizes are made up for the sample.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readBorders } from '../src/core/borderDesign.ts';
import { readDesigns } from '../src/core/inlayDesign.ts';
import { writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { LOOKS, newBorder, newField, newInlay, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { newThing } from '../src/core/things.ts';
import { suggestStarts } from '../src/core/checks.ts';
import { wallsRound } from '../src/core/spaces.ts';
import { inches, SQFT_MM2, tidy } from '../src/core/units.ts';
import { addSetting, sell, sellStones } from './setting.ts';

const inlay = (path: string) => readFileSync(new URL(`../../inlay/${path}`, import.meta.url), 'utf8');

export function entryway(): Job {
  const job = newJob('sample-entryway', 'Sample: entryway floor', 'in'), n = inches;
  job.notes = 'Sample job. Sizes are made up. The front door is at the bottom of the drawing; the corner at the top right is a closet.';
  job.materials.push({ ...newMaterial('tile'), id: 'limestone-12x12', name: 'Pale limestone 12 x 12', type: 'stone', size: [n(12), n(12)], thickness: n(3 / 8), color: '#d8cfbd', finish: 'matte', variation: 5, ...LOOKS.limestone.look });

  const floor = newSurface('entry-floor', 'Entry floor', 'floor', n(144), n(126));
  floor.outline = [[0, 0], [n(144), 0], [n(144), n(84)], [n(102), n(84)], [n(102), n(126)], [0, n(126)]];
  job.surfaces = [floor];

  job.materials.push({ ...newMaterial('tile'), id: 'dark-marble-3x3', name: 'Dark marble 3 x 3', type: 'stone', size: [n(3), n(3)], thickness: n(3 / 8), color: '#5a4336', finish: 'satin', variation: 6, veins: { ...LOOKS.marble.look.veins, amount: 35, color: '#a08a78' } });
  // Octagons with small dark squares between them: two tiles in one pattern.
  const field: FieldLayer = { ...newField('field', 'Limestone octagons with dark squares', floor.id, 'limestone-12x12', 'grout-grey'), pattern: { type: 'octagon-dot', others: ['dark-marble-3x3'] } };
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

  const start = suggestStarts(job, field)[0];
  field.origin = start.origin.map(tidy) as FieldLayer['origin']; // the fewest narrow cuts, as the app suggests it

  // Painted walls, a front door behind the camera, another in the back wall, and baseboards: for the pictures.
  const walls = wallsRound(job, floor, n(96)).map(w => ({ ...w, color: '#cfd0c6' }));
  job.surfaces = [floor, ...walls];
  addSetting(job, 'Concrete slab');
  // Packs and prices so the buying list has something to add up. No real product or shop.
  sell(job, 'limestone-12x12', { pieces: 10, area: 10 * SQFT_MM2 }, 9.5, 'sqft'); sell(job, 'dark-marble-3x3', { pieces: 32 }, 1.4, 'piece'); sell(job, 'grout-grey', { litres: 6 }, 24, 'pack'); sellStones(job);
  const back = walls.find(w => w.place.y === n(126) && w.place.turnDeg === 0)!, door = newThing(job, 'door', back);
  door.at.z = n(3 / 8);
  job.things = [door];
  for (const w of walls) {
    const board = newThing(job, 'baseboard', w);
    if (w.place.x === n(102) && w.place.turnDeg === -90) board.size[0] += board.size[1]; // round the corner of the closet
    if (w !== back) { job.things.push(board); continue; }
    const side = door.at.x - board.at.x; // on both sides of the door
    job.things.push({ ...board, size: [side, board.size[1], board.size[2]] });
    const right = newThing(job, 'baseboard', w);
    job.things.push({ ...right, at: { ...right.at, x: door.at.x + door.size[0] }, size: [board.size[0] - side - door.size[0], board.size[1], board.size[2]] });
  }
  job.lighting = { ...job.lighting, daylight: 350, daylightFromDeg: -90, brightness: 1.35, lamps: [{ id: 'hall', name: 'Hall light', at: { x: n(54), y: n(54), z: n(100) }, size: [500, 500], turnDeg: 0, lumens: 2600, kelvin: 4000 }] };
  job.views = [
    { id: 'door', name: 'From the front door', from: { x: 1500, y: -900, z: 1650 }, to: { x: 1700, y: 1500, z: 250 }, fovDeg: 58 },
    { id: 'corner', name: 'Closet corner', from: { x: 1900, y: 700, z: 1300 }, to: { x: 2650, y: 2050, z: 0 }, fovDeg: 45 },
  ];
  return job;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  writeFileSync(new URL('./entryway.json', import.meta.url), writeJob(entryway()));
}
