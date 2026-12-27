// Lays compositions beside the screen (ComposeWall.tsx) and draws their small pictures, so that the page never waits while a slider is dragged.
import { compose, covers, type Composition } from '../core/compose.ts';
import type { FieldLayer, Job } from '../core/job.ts';
import { recipeOf, type Values } from '../core/readyCompositions.ts';
import { bareWalls, pictureSvg, type Bare } from './ComposeWallPicture.ts';

/** One picture: a ready composition with its sliders, or a recipe that stands as it is. */
export type Item = { key: string } & ({ ready: string; values: Values } | { recipe: Composition });
export type Ask = { n: number; /** Sent when it is new. */ job?: Job; layer: string; walls: string[]; tones: string[]; items: Item[] };
export type Answer = { n: number; key: string; svg: string; layers: FieldLayer[]; composed: Job['composed']; said: string[] } | { n: number; key: string; failed: string };

let job: Job | null = null, bare: { walls: string; of: Bare } | null = null;
/** The newest question about each picture: older ones need no answer any more. */
const newest = new Map<string, number>();
self.onmessage = async (e: MessageEvent<Ask>) => {
  const { n, layer, walls, tones, items } = e.data; if (e.data.job) { job = e.data.job; bare = null; } for (const i of items) newest.set(i.key, n);
  const on = job!, field = on.layers.find((l): l is FieldLayer => l.id === layer && l.type === 'field')!;
  for (const item of items) {
    await new Promise(r => setTimeout(r)); if (newest.get(item.key) !== n || on !== job) continue;
    try {
      const c = 'recipe' in item ? item.recipe : recipeOf(on, field, { ready: item.ready, values: item.values, walls, tones }), made = compose(on, c), its = covers(c), key = c.surfaces.join();
      if (bare?.walls !== key) bare = { walls: key, of: bareWalls(on, c.surfaces) };
      self.postMessage({ n, key: item.key, svg: pictureSvg(bare.of, made.job.layers, on.materials), layers: made.job.layers.filter((l): l is FieldLayer => l.type === 'field' && its.includes(l.surface)), composed: made.job.composed, said: made.said } satisfies Answer);
    } catch (x) { self.postMessage({ n, key: item.key, failed: (x as Error).message } satisfies Answer); }
  }
};
