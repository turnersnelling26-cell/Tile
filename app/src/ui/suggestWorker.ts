// Works out suggested designs beside the screen, so that it never stops: laying a whole bathroom four times takes a second or two.
import type { Job, Material } from '../core/job.ts';
import { withLooks, type Catalog } from '../core/products.ts';
import { suggest, type Idea, type Wish } from '../core/suggest.ts';

export type Ask = { /** Sent when it is new. */ catalog?: Catalog; mine: Material[]; job: Job; wish: Wish; n: number };
export type Answer = { n: number; idea: Idea } | { n: number; done: true } | { n: number; failed: string };
let catalog: Catalog | null = null;
self.onmessage = (e: MessageEvent<Ask>) => {
  const { job, wish, n, mine } = e.data, say = (a: Answer) => self.postMessage(a);
  try { if (e.data.catalog) catalog = withLooks(e.data.catalog, mine); for (const idea of suggest(job, catalog!, wish)) say({ n, idea }); say({ n, done: true }); }
  catch (x) { say({ n, failed: (x as Error).message }); }
};
