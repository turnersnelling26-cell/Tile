// Lays one tile into another beside the screen (ComposeSecond.tsx): at once as asked, then with the cleanest cuts that a longer search finds near the line. A new question ends the worker, because the search does not look up.
import { drift, type Drift, type Drifted } from '../core/drift.ts';
import { tidied } from '../core/driftTidy.ts';
import type { Job } from '../core/job.ts';

export type Ask = { job: Job; drift: Drift; /** mm the line may move; left out, one tile. */ within?: number };
export type Answer = { done: boolean; layers: Job['layers']; materials: Job['materials']; /** Tiles of the second kind cut round the outlines of the first. */ cut: number; narrow: number } | { failed: string };

const tell = (d: Drifted, narrow: number, done: boolean): Answer => ({ done, layers: d.job.layers, materials: d.job.materials, cut: d.layers.reduce((n, l) => n + l.round, 0), narrow });
self.onmessage = (e: MessageEvent<Ask>) => {
  const { job, drift: asked, within } = e.data;
  try {
    const first = drift(job, asked); self.postMessage(tell(first, first.layers.reduce((n, l) => n + l.narrow, 0), false));
    const best = tidied(job, asked, within); self.postMessage(tell(best, best.left.filter(l => l.by === 'seam').length, true));
  } catch (x) { self.postMessage({ failed: (x as Error).message } satisfies Answer); }
};
