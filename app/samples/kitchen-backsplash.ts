// The backsplash sample job, entered the way a person would: typed lengths, one surface at a time.
// `node samples/kitchen-backsplash.ts` rewrites kitchen-backsplash.json. All sizes are made up for the sample.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { writeJob, type Job, type Thing } from '../src/core/job.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { cutHole, PRESETS } from '../src/core/things.ts';
import { parseArea, parseLength, tidy } from '../src/core/units.ts';
import { addSetting, addTrim, sell } from './setting.ts';
import type { Ring } from '../src/core/geometry.ts';
import { lookOf } from '../src/view/shell.ts';

const len = (text: string): number => {
  const mm = parseLength(text, 'in');
  if (mm === null) throw new Error(`not a length: ${text}`);
  return mm;
};
const at = (corners: [string, string][]): Ring => corners.map(([x, y]) => [len(x), len(y)]);

export function backsplash(): Job {
  const job = newJob('sample-kitchen-backsplash', 'Sample: kitchen backsplash', 'in');
  job.notes = 'Sample job. Sizes are made up. Heights are measured from the countertop, 36 in above the floor.';

  const main = newSurface('range-wall', 'Range wall', 'wall', len('120'), len('18'));
  // Full height behind the range hood; the right side runs up 1/4 in, as measured.
  main.outline = at([['0', '0'], ['120', '0'], ['120', '18 1/4'], ['78', '18 1/8'], ['78', '30'], ['42', '30'], ['42', '18'], ['0', '18']]);
  main.place.z = len('36');
  main.openings = [
    newOpening('outlet-left', 'Outlet, left', 'outlet', len('14 3/4'), len('7 3/8'), len('2 1/4'), len('3 3/4')),
    newOpening('outlet-right', 'Outlet and switch, right', 'outlet', len('96 1/4'), len('7 3/8'), len('4 1/16'), len('3 3/4')),
  ];

  const side = newSurface('window-wall', 'Window wall', 'wall', len('48'), len('18'));
  // Turned a quarter turn so its right-hand end meets the range wall at the left corner.
  side.place = { x: 0, y: len('-48'), z: len('36'), turnDeg: 90, tiltDeg: 90 };
  side.openings = [
    newOpening('window', 'Window', 'window', len('6'), len('6'), len('30'), len('12')),
    newOpening('outlet-window', 'Outlet by the window', 'outlet', len('41 1/4'), len('7 1/8'), len('2 1/4'), len('3 3/4')),
  ];
  // The counter goes round the corner. Nothing is laid on it: it is here for the 3D view and pictures.
  const counter = newSurface('counter', 'Countertop', 'countertop', len('120'), len('48'));
  counter.outline = at([['0', '0'], ['25 1/2', '0'], ['25 1/2', '22 1/2'], ['120', '22 1/2'], ['120', '48'], ['0', '48']]);
  counter.place = { x: 0, y: len('-48'), z: len('36'), turnDeg: 0, tiltDeg: 0 };
  counter.color = '#8d8a84';
  counter.openings = [newOpening('cooktop', 'Cooktop', 'fixture', len('45'), len('25'), len('30'), len('20'))];
  main.color = side.color = '#e9e5dc';
  job.surfaces = [main, side, counter];

  const field = newField('range-field', 'White running bond', 'range-wall');
  field.origin = [len('60'), 0];
  field.grout = 'grout-grey'; // white grout would hide the joints in the drawing
  const accent = { ...newField('range-accent', 'Herringbone behind the range', 'range-wall'), material: 'sage-gloss-2x8', pattern: { type: 'herringbone' as const }, rotationDeg: 45 };
  // As wide as leaves no slivers beside it in either row of the field, and between two level joints, so the rows under and over it stay whole. Its own start
  // leaves no small corners along its edge.
  accent.region = at([['46 3/16', '3 1/8'], ['73 13/16', '3 1/8'], ['73 13/16', '24 7/8'], ['46 3/16', '24 7/8']]);
  accent.origin = [len('60'), len('15 3/4')];
  job.layers = [field, accent, { ...newField('window-field', 'White running bond', 'window-wall'), grout: 'grout-grey', origin: [len('1 1/2'), 0] }];
  // Packs and prices so the buying list has something to add up. No real product or shop.
  sell(job, 'white-gloss-3x6', { pieces: 80, area: parseArea('10 sq ft', 'in') }, 6.5, 'sqft');
  sell(job, 'sage-gloss-2x8', { pieces: 50 }, 1.85, 'piece');
  sell(job, 'grout-grey', { litres: 6 }, 24, 'pack');
  sell(job, 'grout-white', { litres: 6 }, 24, 'pack');
  addSetting(job, 'Cement board on studs');
  addTrim(job, 'range-wall', [1]); // the end that no wall covers
  const above = (inches: string) => tidy(len('36') + len(inches));
  const strip = { size: [len('36'), len('1')] as [number, number], turnDeg: 0, lumens: 300, kelvin: 4000 };
  job.lighting.lamps = [
    { ...strip, id: 'under-cabinet-left', name: 'Under-cabinet strip, left', at: { x: len('24'), y: len('-6'), z: above('17 1/2') } },
    { ...strip, id: 'under-cabinet-right', name: 'Under-cabinet strip, right', at: { x: len('97'), y: len('-6'), z: above('17 1/2') } },
    { id: 'ceiling', name: 'Ceiling panel', at: { x: len('66'), y: len('-60'), z: len('96') }, size: [600, 600], turnDeg: 0, lumens: 3500, kelvin: 4500 },
  ];
  job.room = { ...lookOf(job), furnished: true };
  // For the pictures only: what the backsplash runs up to. The tile was laid out first; nothing here changes a cut.
  const stand = (id: string, name: string, preset: keyof typeof PRESETS, at: [string, string], size: [string, string, string]): Thing => {
    const { kind, color, finish } = PRESETS[preset];
    return { id, name, kind, at: { x: len(at[0]), y: 0, z: len(at[1]) }, size: [len(size[0]), len(size[1]), len(size[2])], turnDeg: 0, color, finish };
  };
  job.things = [
    stand('cabinets-left', 'Wall cabinets, left', 'wall-cabinets', ['0', '54'], ['42', '13', '36']),
    stand('cabinets-right', 'Wall cabinets, right', 'wall-cabinets', ['78', '54 1/4'], ['42', '13', '35 3/4']),
    stand('hood', 'Range hood', 'hood', ['45', '66'], ['30', '20', '30']),
    { ...stand('base', 'Base cabinets, left', 'base-cabinets', ['25 1/2', '0'], ['19 1/2', '24', '34 3/4']), color: '#6f7f78' },
    { ...stand('base-right', 'Base cabinets, right', 'base-cabinets', ['75', '0'], ['45', '24', '34 3/4']), color: '#6f7f78' },
    stand('oven', 'Oven under the cooktop', 'range', ['45', '0'], ['30', '25', '34 3/4']),
    // Under the counter along the window wall, turned like that wall.
    { ...stand('base-window', 'Base cabinets, window', 'base-cabinets', ['0', '0'], ['48', '24', '34 3/4']), at: { x: 0, y: len('-48'), z: 0 }, turnDeg: 90, color: '#6f7f78' },
    // A sink under the window, 5 in from the wall, with its faucet behind it.
    { ...stand('sink', 'Sink', 'sink', ['5', '27 1/8'], ['24', '16', '9']), at: { x: len('5'), y: len('-39'), z: len('27 1/8') }, turnDeg: 90 },
    { ...stand('faucet', 'Faucet', 'faucet', ['1 1/2', '36'], ['4', '8', '12']), at: { x: len('1 1/2'), y: len('-28 1/2'), z: len('36') }, turnDeg: 90 },
  ];
  job.surfaces = cutHole(job, job.things.find(t => t.id === 'sink')!);
  job.views = [
    { id: 'range', name: 'Range, from the left', from: { x: 650, y: -2300, z: 1400 }, to: { x: 1500, y: 0, z: 1230 }, fovDeg: 34 },
    { id: 'corner', name: 'Corner and window', from: { x: 1750, y: -1650, z: 1560 }, to: { x: 130, y: -330, z: 1110 }, fovDeg: 38 },
  ];
  return job;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  writeFileSync(new URL('./kitchen-backsplash.json', import.meta.url), writeJob(backsplash()));
}
