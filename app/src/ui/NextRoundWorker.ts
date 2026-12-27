// Works out the next round beside the screen (RoundView.tsx), from what the customer said of the last one. The rules are in core/nextRound.ts.
import type { Job, Material } from '../core/job.ts';
import { nextRound, type Next } from '../core/nextRound.ts';
import { withLooks, type Catalog } from '../core/products.ts';

export type Ask = { job: Job; catalog: Catalog; mine: Material[] };
export type Answer = { made: Next[]; notes: string[] } | { failed: string };
self.onmessage = ({ data: { job, catalog, mine } }: MessageEvent<Ask>) => {
  try { self.postMessage(nextRound(job, withLooks(catalog, mine), 4) satisfies Answer); } catch (e) { self.postMessage({ failed: (e as Error).message } satisfies Answer); }
};
