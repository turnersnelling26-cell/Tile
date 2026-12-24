// The backsplash sample job, entered the way a person would: typed lengths, one surface at a time.
// `node samples/kitchen-backsplash.ts` rewrites kitchen-backsplash.json. All sizes are made up for the sample.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { writeJob, type Job } from '../src/core/job.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { parseLength } from '../src/core/units.ts';
import type { Ring } from '../src/core/geometry.ts';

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
    newOpening('outlet-left', 'Outlet, left', 'outlet', len('14 1/2'), len('7'), len('2 3/4'), len('4 1/2')),
    newOpening('outlet-right', 'Outlet and switch, right', 'outlet', len('96'), len('7'), len('4 9/16'), len('4 1/2')),
  ];

  const side = newSurface('window-wall', 'Window wall', 'wall', len('48'), len('18'));
  // Turned a quarter turn so its right-hand end meets the range wall at the left corner.
  side.place = { x: 0, y: len('-48'), z: len('36'), turnDeg: 90, tiltDeg: 90 };
  side.openings = [
    newOpening('window', 'Window', 'window', len('6'), len('6'), len('30'), len('12')),
    newOpening('outlet-window', 'Outlet by the window', 'outlet', len('41'), len('6 3/4'), len('2 3/4'), len('4 1/2')),
  ];
  job.surfaces = [main, side];

  const field = newField('range-field', 'White running bond', 'range-wall');
  field.origin = [len('60'), 0];
  field.grout = 'grout-grey'; // white grout would hide the joints in the drawing
  const accent = { ...newField('range-accent', 'Herringbone behind the range', 'range-wall'), material: 'sage-gloss-2x8', pattern: { type: 'herringbone' as const }, rotationDeg: 45 };
  accent.region = at([['45', '3'], ['75', '3'], ['75', '27'], ['45', '27']]);
  accent.origin = [len('60'), len('15')];
  job.layers = [field, accent, { ...newField('window-field', 'White running bond', 'window-wall'), grout: 'grout-grey' }];
  return job;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  writeFileSync(new URL('./kitchen-backsplash.json', import.meta.url), writeJob(backsplash()));
}
