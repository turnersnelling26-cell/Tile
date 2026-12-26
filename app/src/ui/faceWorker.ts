// Works out the faces of tile beside the screen, so that it never stops: one with veins and relief takes most of a second.
import { litSlab } from '../view/face.ts';
import type { Faced } from '../view/slab.ts';

export type FaceAsk = { key: string; m: Faced; px: number };
export type FaceAnswer = { key: string; blob: Blob; world: number };
self.onmessage = async (e: MessageEvent<FaceAsk>) => {
  const { key, m, px } = e.data, s = litSlab(m, px), canvas = new OffscreenCanvas(s.px, s.px);
  canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(s.data), s.px, s.px), 0, 0);
  self.postMessage({ key, blob: await canvas.convertToBlob(), world: s.world } satisfies FaceAnswer);
};
