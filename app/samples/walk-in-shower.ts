// The walk-in shower sample job: no curb, linear drain along the back, bench and niche, made with the shower builder.
// `node samples/walk-in-shower.ts` rewrites walk-in-shower.json. All sizes are made up for the sample.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { writeJob, type Job, type FieldLayer } from '../src/core/job.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { LOOKS, newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { suggestStarts } from '../src/core/checks.ts';
import { largestCuts } from '../src/core/largest.ts';
import { lineUp } from '../src/core/courses.ts';
import { cutHole, newThing } from '../src/core/things.ts';
import { inches, SQFT_MM2, tidy } from '../src/core/units.ts';
import { addSetting, addTrim, sell } from './setting.ts';

export function shower(): Job {
  const job = newJob('sample-walk-in-shower', 'Sample: walk-in shower', 'in'), n = inches;
  job.notes = 'Sample job. Sizes are made up. Heights are measured from the bathroom floor.';
  job.materials.push({ ...newMaterial('tile'), id: 'marble-look-12x24', name: 'Veined marble 12 x 24', type: 'stone', size: [n(24), n(12)], thickness: n(3 / 8), color: '#ecebe8', finish: 'satin', variation: 4, ...LOOKS.marble.look });

  job.materials.find(m => m.id === 'white-hex-2')!.sheet = { across: 6, up: 6, joint: n(1 / 8), offset: 0 };

  const { surfaces, problems } = buildShower({
    ...newShower('in', job.rules.minFall), width: n(66), depth: n(42), height: n(90),
    drain: { type: 'linear', along: 'back', length: n(51), width: n(2.5) }, curb: null,
    bench: { along: 'right', depth: n(15), height: n(18) },
    niches: [{ wall: 'back', across: n(18), up: n(44), width: n(24), height: n(13), depth: n(3.5) }],
  });
  if (problems.length) throw new Error(problems.join(' '));
  const bathroom = { ...newSurface('bathroom-floor', 'Bathroom floor', 'floor', n(66), n(48)) };
  bathroom.place.y = n(-90);
  job.surfaces = [...surfaces, bathroom];

  const lay = (surface: string, more: Partial<FieldLayer>): FieldLayer => ({ ...newField(`${surface}-tile`, 'Tile', surface), grout: 'grout-grey', ...more });
  const large: Partial<FieldLayer> = { name: 'Marble 12 x 24', material: 'marble-look-12x24', pattern: { type: 'running-bond', offset: 0.333 } };
  const small: Partial<FieldLayer> = { name: '2 in hexagon', material: 'white-hex-2', pattern: { type: 'hexagon' } };
  job.layers = job.surfaces.map(s => s.id === 'shower-niche-back' || s.id === 'shower-floor' ? lay(s.id, small)
    // Full tiles start at the top of the bathroom floor, so the rows line up round the corners.
    : s === bathroom ? lay(s.id, { name: 'Charcoal 12 x 24', material: 'charcoal-matte-12x24', grout: 'grout-charcoal', pattern: { type: 'running-bond', offset: 0.333 } })
    : lay(s.id, s.type === 'wall' ? { ...large, origin: [0, -s.place.z] } : large));
  job.layers = lineUp(job, job.layers.find(l => l.surface === 'shower-back-wall')!); // the bench too
  // A shower head and its valve on the left wall, with the holes for them. The sizes of the holes are made up.
  const plumbed = job.surfaces.find(s => s.id === 'shower-left-wall')!;
  job.things = [newThing(job, 'shower-head', plumbed), newThing(job, 'shower-valve', plumbed)].map(t => ({ ...t, at: { ...t.at, y: tidy(t.at.y - n(3)), z: t.kind === 'shower-valve' ? n(40) : t.at.z } })); // each hole well inside a tile
  for (const t of job.things) job.surfaces = cutHole(job, t);
  // The start with the fewest narrow cuts, as the app suggests it.
  const floor = job.layers.find(l => l.surface === 'shower-floor') as FieldLayer;
  floor.origin = suggestStarts(job, floor)[0].origin.map(tidy) as FieldLayer['origin'];
  addSetting(job, 'Made up for the sample: cement board on studs, sloped mortar bed');
  // Packs and prices so the buying list has something to add up. No real product or shop.
  sell(job, 'marble-look-12x24', { pieces: 6, area: 12 * SQFT_MM2 }, 14, 'sqft'); sell(job, 'charcoal-matte-12x24', { pieces: 8, area: 16 * SQFT_MM2 }, 5.5, 'sqft'); sell(job, 'white-hex-2', { pieces: 12 }, 11, 'piece');
  for (const id of ['grout-grey', 'grout-charcoal']) sell(job, id, { litres: 6 }, 24, 'pack');
  addTrim(job, 'shower-back-wall', [0, 1, 2, 3], job.surfaces.find(s => s.id === 'shower-back-wall')!.openings[0].id); // round the niche
  job.layers = largestCuts(job, job.layers.filter(l => l.type === 'field').map(l => l.id))!.job.layers;
  job.lighting = { ...job.lighting, daylight: 250, daylightFromDeg: -110, whiteBalance: 4200, brightness: 0.8, lamps: [
    { id: 'ceiling', name: 'Shower light', at: { x: n(30), y: n(-22), z: n(94) }, size: [300, 300], turnDeg: 0, lumens: 1800, kelvin: 4000 },
    { id: 'room', name: 'Bathroom light', at: { x: n(33), y: n(-75), z: n(94) }, size: [500, 500], turnDeg: 0, lumens: 2500, kelvin: 4000 },
  ] };
  // A clear screen beside the bench, for the pictures: it stands across the entrance, seen from the bathroom.
  job.things = [...job.things, { ...newThing(job, 'glass'), at: { x: n(36), y: n(-42), z: 0 }, size: [n(30), n(3 / 8), n(78)] }];
  job.views = [
    { id: 'entrance', name: 'From the entrance', from: { x: 650, y: -3300, z: 1550 }, to: { x: 860, y: 0, z: 1010 }, fovDeg: 42 },
    { id: 'floor', name: 'Floor and drain', from: { x: 500, y: -1500, z: 1650 }, to: { x: 720, y: -350, z: 0 }, fovDeg: 45 },
  ];
  return job;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  writeFileSync(new URL('./walk-in-shower.json', import.meta.url), writeJob(shower()));
}
