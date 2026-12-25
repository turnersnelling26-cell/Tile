// Cuts inlays and mosaics beside the screen, so that it never stops: a stone floor of hundreds of pieces takes some seconds.
import type { Job, Layer } from '../core/job.ts';
import { drawnAreas, placeInlay, recordCuts, type Cuts } from '../core/inlay.ts';
import { layoutSurface } from '../core/layout.ts';
import { mosaicShop } from '../core/mosaic.ts';

export type CutAsk = { n: number; job: Job; layers: Layer[] };
export type CutAnswer = { n: number; cuts: Cuts };
self.onmessage = (e: MessageEvent<CutAsk>) => {
  const { n, job, layers } = e.data, cuts: Cuts = [];
  // What cannot be cut is left out here, and says why where it is laid.
  for (const l of layers) cuts.push(...recordCuts(() => { try { if (l.type === 'inlay') placeInlay(l); else if (l.type === 'mosaic') { const s = mosaicShop(l); drawnAreas(l.design, l.scale, s.joint, s.minWidth); } else layoutSurface({ ...job, layers: [l] }, l.surface); } catch { /* see above */ } }));
  self.postMessage({ n, cuts } satisfies CutAnswer);
};
