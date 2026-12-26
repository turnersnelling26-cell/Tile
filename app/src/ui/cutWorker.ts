// Cuts inlays and mosaics beside the screen, so that it never stops: a stone floor of hundreds of pieces takes some seconds.
import type { Job, Layer } from '../core/job.ts';
import { drawnAreas, placeInlay, recordCuts, type Cuts } from '../core/inlay.ts';
import { layoutSurface } from '../core/layout.ts';
import { mosaicShop } from '../core/mosaic.ts';
import { cutPlan, type CutPlan } from '../make/nest.ts';

export type CutAsk = { n: number; job: Job; layers: Layer[]; /** Whether to arrange all pieces of the job on their stone, too. */ plan?: boolean };
export type CutAnswer = { n: number; cuts: Cuts; plan?: CutPlan };
self.onmessage = (e: MessageEvent<CutAsk>) => {
  const { n, job, layers, plan } = e.data, cuts: Cuts = [];
  // What cannot be cut is left out here, and says why where it is laid.
  for (const l of layers) cuts.push(...recordCuts(() => { try { if (l.type === 'inlay') placeInlay(l); else if (l.type === 'mosaic') { const s = mosaicShop(l); drawnAreas(l.design, l.scale, s.joint, s.minWidth); } else layoutSurface({ ...job, layers: [l] }, l.surface); } catch { /* see above */ } }));
  let arranged: CutPlan | undefined; if (plan) try { arranged = cutPlan(job); } catch { /* the screen does it itself then, and says why */ }
  self.postMessage({ n, cuts, ...arranged ? { plan: arranged } : {} } satisfies CutAnswer);
};
