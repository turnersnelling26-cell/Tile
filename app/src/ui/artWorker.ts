// Draws a design of the library beside the screen, so that the page never stops: a scrolling vine for a large wall takes many seconds. A picture of the user's own is made into stone here too.
import { madeArt } from '../core/artShelf.ts';
import type { InlayDesign } from '../core/inlayDesign.ts';
import { pictureInStone, type PictureAsk, type PictureStone, type Pixels } from '../core/pictureStone.ts';

export type ArtAsk = { key: string; id: string; size: [number, number]; way: number };
/** One of the two: the design, or why it cannot be drawn. */
export type Drawn = { design: InlayDesign | null; problem: string };
export type ArtAnswer = Drawn & { key: string };
export const drawArt = ({ id, size, way }: ArtAsk): Drawn => { try { return { design: madeArt(id, ...size, way), problem: '' }; } catch (e) { return { design: null, problem: (e as Error).message }; } };
/** A picture to be made into stone, and what became of it. */
export type StoneAsk = { key: string; pixels: Pixels; ask: PictureAsk };
export type InStone = { made: PictureStone | null; problem: string };
export type StoneAnswer = InStone & { key: string };
export const drawStone = ({ pixels, ask }: StoneAsk): InStone => { try { return { made: pictureInStone(pixels, ask), problem: '' }; } catch (e) { return { made: null, problem: (e as Error).message }; } };
// This file is also read by the page itself, for a browser without workers.
if (typeof document === 'undefined') self.onmessage = (e: MessageEvent<ArtAsk | StoneAsk>) => { const a = e.data; self.postMessage('pixels' in a ? { key: a.key, ...drawStone(a) } satisfies StoneAnswer : { key: a.key, ...drawArt(a) } satisfies ArtAnswer); };
