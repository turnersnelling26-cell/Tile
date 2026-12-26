// Paints printed stone beside the screen: the whole design to look at, or every tile (as sheets, or one by one as a PNG) at the resolution it is printed with.
import type { Artwork, Job, Print, StoneSource } from '../core/job.ts';
import { sheetsHtml, type SheetAsk } from '../make/printFiles.ts';
import { paintStone, type Raster } from '../make/printShop.ts';
import { paintWhole } from '../make/stonePaint.ts';

export type StoneAsk = { art: Artwork & { from: StoneSource }; most: number } | { job: Job; print: Print; ask: SheetAsk } | { stone: Raster['stone']; px: [number, number]; dpi: number };
export type StoneAnswer = { bytes?: Uint8Array; html?: string; problem?: string };
export const doStone = (a: StoneAsk): StoneAnswer => { try { return 'art' in a ? { bytes: paintWhole(a.art, a.most) } : 'stone' in a ? { bytes: paintStone(a, a.dpi) } : { html: sheetsHtml(a.job, a.print, a.ask) }; } catch (e) { return { problem: (e as Error).message }; } };
// This file is also read by the page itself, for a browser without workers.
if (typeof document === 'undefined' && typeof self !== 'undefined') self.onmessage = (e: MessageEvent<{ n: number; ask: StoneAsk }>) => self.postMessage({ n: e.data.n, ...doStone(e.data.ask) });
