// Cuts inlays and mosaics beside the screen, so that it never stops: a stone floor of hundreds of pieces takes some seconds.
import type { Job, Layer } from '../core/job.ts';
import { placeInlay, recordCuts, type Cuts } from '../core/inlay.ts';
import { chipsOf, layAnew } from '../core/layout.ts';
import { packedChips, type PackedChips } from '../core/mosaic.ts';
import type { OutOfDate } from '../core/assembly.ts';
import type { Catalog } from '../core/products.ts';
import { lateNow } from '../install/late.ts';
import { cutPlan, recordPacks, type CutPlan, type Packs } from '../make/nest.ts';

export type CutAsk = { n: number; job: Job; layers: Layer[]; /** Whether to arrange all pieces of the job on their stone, too. */ plan?: boolean;
  /** Other designs of the job, whose pieces are arranged as well. */ more?: Job[]; /** Whether to see what the build-up does not count yet. */ late?: boolean; /** Sent when it is new. */ catalog?: Catalog };
export type CutAnswer = { n: number; cuts: Cuts; /** Of the mosaics that were asked for. */ chips: PackedChips[]; packs: Packs; plan?: CutPlan; late?: OutOfDate | null };
let catalog: Catalog | null = null;
self.onmessage = (e: MessageEvent<CutAsk>) => {
  const { n, job, layers, plan, more, late } = e.data; if (e.data.catalog) catalog = e.data.catalog;
  const cuts: Cuts = [], chips: PackedChips[] = [];
  // What cannot be cut is left out here, and says why where it is laid.
  for (const l of layers) cuts.push(...recordCuts(() => { try { if (l.type === 'inlay') placeInlay(l); else if (l.type === 'mosaic') { const own = chipsOf(job, l); own?.lay(); const packed = own && packedChips(own.key); if (packed) chips.push(packed); } else layAnew({ ...job, layers: [l] }, l.surface); } catch { /* see above */ } }));
  let arranged: CutPlan | undefined, behind: OutOfDate | null | undefined;
  const packs = recordPacks(() => {
    if (plan) try { arranged = cutPlan(job); } catch { /* the screen does it itself then, and says why */ }
    // What a drawing of another design was cut into is told as well, or the screen would cut it again.
    for (const j of more ?? []) cuts.push(...recordCuts(() => { try { cutPlan(j); } catch { /* as above */ } }));
    if (late) behind = lateNow(job, catalog);
  });
  self.postMessage({ n, cuts, chips, packs, ...arranged ? { plan: arranged } : {}, ...late ? { late: behind } : {} } satisfies CutAnswer, { transfer: chips.flatMap(c => [c.of.buffer, c.at.buffer]) });
};
