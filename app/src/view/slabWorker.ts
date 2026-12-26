// Paints slabs of stone beside the screen: a picture of a dozen stones takes some seconds.
import { paintSlab, type Faced, type Slab } from './slab.ts';

export type SlabAsk = { m: Faced; px: number };
self.onmessage = (e: MessageEvent<SlabAsk>) => {
  const slab: Slab = paintSlab(e.data.m, e.data.px);
  self.postMessage(slab, { transfer: [slab.color, slab.relief].flatMap(s => s ? [s.data.buffer as ArrayBuffer] : []) });
};
