// Pictures for the papers of a job that has none of its design as it is now.
import type { Job } from '../src/core/job.ts';
import { writeJob } from '../src/core/job.ts';
import { sceneMark } from '../src/core/marks.ts';
import { isCurrent } from '../src/share/presentation.ts';
import { photo } from '../src/view/camera.ts';
import { flightsOf } from '../src/core/stairs.ts';
import type { Eyes } from './eyes.ts';

/** The job with pictures for its book. Those in the presentation come first; where none shows the design as it is now, the 3D view is taken from where a photographer would stand. */
export async function pictured(job: Job, eyes: Eyes): Promise<Job> {
  if (job.pictures.some(p => isCurrent(job, p))) return job;
  const [width, height] = [1500, 1000], made = sceneMark(job), out: Job['pictures'] = [];
  const walls = job.surfaces.some(s => (s.type === 'wall' || s.type === 'panel') && job.layers.some(l => l.surface === s.id)); // no pictures of walls that stay bare
  for (const [place, name] of [['front', 'The design from the front'], ['side', 'From the side'], ['close', 'Close up'], ['floor', 'The floor']] as const) {
    const look = place === 'floor' || walls || flightsOf(job).length ? photo(job, place, width / height) : null, seen = look && await eyes.look(writeJob(job), { what: '3d', width, height, look }).catch(() => undefined);
    if (look && seen) out.push({ id: `book-${place}`, name, from: look.from, to: look.to, fovDeg: look.fovDeg, width, height, surroundings: false, made, jpeg: `data:image/jpeg;base64,${seen.jpeg.toString('base64')}` });
  }
  // Those that were taken here before show an older design by now.
  return out.length ? { ...job, pictures: [...out, ...job.pictures.filter(p => !p.id.startsWith('book-'))] } : job;
}
