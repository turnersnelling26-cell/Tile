// Works out suggested designs beside the screen, so that it never stops: laying a whole bathroom four times takes a second or two.
import type { Job, Material } from '../core/job.ts';
import { withLooks, type Catalog } from '../core/products.ts';
import { nearTo, suggest, tileCost, withTile, type Idea, type Near, type Wish } from '../core/suggest.ts';

export type Cost = ReturnType<typeof tileCost>;
/** The designs for a wish; then, for one of them, the tiles that could stand in one place of it, or the same design with one of these laid. */
export type Ask = { /** Sent when it is new. */ catalog?: Catalog; mine: Material[]; job: Job; wish: Wish; n: number } | { n: number; near: { job: Job; idea: Idea; at: number } } | { n: number; lay: { job: Job; idea: Idea; at: number; pick: string } };
export type Answer = { n: number; idea: Idea; cost: Cost } | { n: number; done: true } | { n: number; failed: string } | { n: number; id: string; at: number; near: Near[] } | { n: number; laid: Idea; cost: Cost } | { n: number; id: string; cannot: string };
let catalog: Catalog | null = null;
self.onmessage = (e: MessageEvent<Ask>) => {
  const a = e.data, { n } = a, say = (a: Answer) => self.postMessage(a);
  if ('near' in a) { const { job, idea, at } = a.near; try { say({ n, id: idea.id, at, near: nearTo(job, catalog!, idea, at) }); } catch (x) { say({ n, id: idea.id, cannot: (x as Error).message }); } return; }
  if ('lay' in a) { const { job, idea, at, pick } = a.lay; try { const laid = withTile(job, catalog!, idea, at, pick); say({ n, laid, cost: tileCost(laid) }); } catch (x) { say({ n, id: idea.id, cannot: (x as Error).message }); } return; }
  try { if (a.catalog) catalog = withLooks(a.catalog, a.mine); for (const idea of suggest(a.job, catalog!, a.wish)) say({ n, idea, cost: tileCost(idea) }); say({ n, done: true }); }
  catch (x) { say({ n, failed: (x as Error).message }); }
};
