// Two to four tiles, patterns or grouts on the same surface in one picture, taken from the same place, for a program that has to choose. Nothing in the job is changed.
import type { Job } from '../src/core/job.ts';
import { writeJob } from '../src/core/job.ts';
import type { Ask } from '../src/ui/Shot.tsx';
import type { Eyes } from './eyes.ts';

export type Try = { /** What it is, in a few words. */ title: string; /** Tile, pattern and grout: over the pictures stand only those that differ, because there is little room. */ parts: string[]; job: Job; /** What laying it brought with it, or warns of. */ said: string[] };
export const heading = (t: Try, all: Try[]): string => t.parts.filter((p, i) => all.some(o => o.parts[i] !== p)).join(', ') || t.title;
/** `ask`: the size is that of the whole picture; each gets its share. The first decides where all are seen from. */
export async function compared(eyes: Eyes, tries: Try[], ask: Ask, /** Wide walls, such as a kitchen, stand under one another, each as wide as the picture; five and six in two columns. */ stacked = false): Promise<{ jpeg: Buffer; failed: string[] }> {
  // Four stand two by two, five and six three to a row, three beside one another and so upright, two beside one another.
  const across = stacked ? tries.length > 4 ? 2 : 1 : tries.length === 3 || tries.length > 4 ? 3 : 2, size = stacked ? { width: Math.floor(ask.width / across), height: Math.floor(ask.width / across * 0.5) } : { width: Math.floor(ask.width / across), height: Math.floor(ask.height * (tries.length > 3 ? 0.5 : 0.75)) };
  const cells: { jpeg: Buffer; title: string }[] = [], failed: string[] = []; let look = ask.look;
  for (const t of tries) {
    const seen = await eyes.look(writeJob(t.job), { ...ask, ...size, ...look ? { look, view: undefined, surface: undefined } : {} });
    look ??= seen.look; cells.push({ jpeg: seen.jpeg, title: heading(t, tries) }); if (seen.failed.length) failed.push(`${t.title}: ${seen.failed.join(', ')}`);
  }
  return { jpeg: await eyes.sheet(cells, size, across), failed };
}
