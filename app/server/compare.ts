// Two to four tiles, patterns or grouts on the same surface in one picture, taken from the same place, for a program that has to choose. Nothing in the job is changed.
import type { Job } from '../src/core/job.ts';
import { writeJob } from '../src/core/job.ts';
import type { Ask } from '../src/ui/Shot.tsx';
import { alike, type Exposed, nearlyAs } from '../src/view/develop.ts';
import type { Eyes } from './eyes.ts';

export type Try = { /** What it is, in a few words. */ title: string; /** The letter it is known by; that of its place in the picture when left out. */ letter?: string; /** Tile, pattern and grout: over the pictures stand only those that differ, because there is little room. */ parts: string[]; job: Job; /** What laying it brought with it, or warns of. */ said: string[] };
export const heading = (t: Try, all: Try[]): string => t.parts.filter((p, i) => all.some(o => o.parts[i] !== p)).join(', ') || t.title;
/** `ask`: the size is that of the whole picture; each gets its share. The first decides where all are seen from. */
export async function compared(eyes: Eyes, tries: Try[], ask: Ask, /** Wide walls, such as a kitchen, stand under one another, each as wide as the picture; five and six in two columns. */ stacked = false): Promise<{ jpeg: Buffer; failed: string[] }> {
  // Four stand two by two, five and six three to a row, three beside one another and so upright, two beside one another.
  const across = stacked ? tries.length > 4 ? 2 : 1 : tries.length === 3 || tries.length > 4 ? 3 : 2, size = stacked ? { width: Math.floor(ask.width / across), height: Math.floor(ask.width / across * 0.5) } : { width: Math.floor(ask.width / across), height: Math.floor(ask.height * (tries.length > 3 ? 0.5 : 0.75)) };
  const cells: { jpeg: Buffer; title: string; letter?: string }[] = [], failed: string[] = [], exposed: Exposed[] = [], from: Ask[] = []; let look = ask.look;
  for (const t of tries) {
    const own: Ask = { ...ask, ...size, ...look ? { look, view: undefined, surface: undefined } : {} }, seen = await eyes.look(writeJob(t.job), own); from.push(own); if (seen.exposed) exposed.push(seen.exposed);
    look ??= seen.look; cells.push({ jpeg: seen.jpeg, title: heading(t, tries), letter: t.letter }); if (seen.failed.length) failed.push(`${t.title}: ${seen.failed.join(', ')}`);
  }
  // Each picture was exposed for itself, as by a camera, which makes a gray wall as light as a white one. Side by side they have to be taken alike: those that were not are taken again.
  if (exposed.length === tries.length && exposed.length > 1) { const as = alike(exposed); for (const [n, t] of tries.entries()) if (!nearlyAs(exposed[n], as)) cells[n].jpeg = (await eyes.look(writeJob(t.job), { ...from[n], as })).jpeg; }
  return { jpeg: await eyes.sheet(cells, size, across), failed };
}
