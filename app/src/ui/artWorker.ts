// Draws a design of the library beside the screen, so that the page never stops: a scrolling vine for a large wall takes many seconds.
import { madeArt } from '../core/artShelf.ts';
import type { InlayDesign } from '../core/inlayDesign.ts';

export type ArtAsk = { key: string; id: string; size: [number, number]; way: number };
/** One of the two: the design, or why it cannot be drawn. */
export type Drawn = { design: InlayDesign | null; problem: string };
export type ArtAnswer = Drawn & { key: string };
export const drawArt = ({ id, size, way }: ArtAsk): Drawn => { try { return { design: madeArt(id, ...size, way), problem: '' }; } catch (e) { return { design: null, problem: (e as Error).message }; } };
// This file is also read by the page itself, for a browser without workers.
if (typeof document === 'undefined') self.onmessage = (e: MessageEvent<ArtAsk>) => self.postMessage({ key: e.data.key, ...drawArt(e.data) } satisfies ArtAnswer);
