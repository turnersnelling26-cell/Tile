// Printed stone as a picture for the drawing and for 3D, painted beside the screen (stoneWorker.ts) and kept.
import type { Artwork, StoneSource } from '../core/job.ts';
import { artMark, fingerprint } from '../core/marks.ts';
import { doStone, type StoneAnswer, type StoneAsk } from './stoneWorker.ts';

let worker: Worker | null | undefined, count = 0; const waiting = new Map<number, { ask: StoneAsk; done: (a: StoneAnswer) => void }>();
const onPage = () => { worker?.terminate(); worker = null; const all = [...waiting.values()]; waiting.clear(); for (const w of all) setTimeout(() => w.done(doStone(w.ask)), 20); };
/** Does it in the worker, or on the page where there can be none. */
export const stoneBeside = (ask: StoneAsk): Promise<StoneAnswer> => new Promise(done => {
  const n = ++count; waiting.set(n, { ask, done }); if (worker === null) return onPage();
  try { if (!worker) { worker = new Worker(new URL('./stoneWorker.ts', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }: MessageEvent<StoneAnswer & { n: number }>) => { waiting.get(data.n)?.done(data); waiting.delete(data.n); }; worker.onerror = onPage; } worker.postMessage({ n, ask }); } catch { onPage(); }
});
export const hasStone = (a: Artwork): a is Artwork & { from: StoneSource } => a.from?.look === 'stone';
/** Pixels of the longer side: as many as 3D shows of a wall at most. */
const MOST = 2400, KEEP = 6, kept = new Map<string, Promise<Uint8Array | null>>();
/** The picture as a JPEG; null where it could not be painted. */
export function stonePicture(a: Artwork & { from: StoneSource }): Promise<Uint8Array | null> {
  const key = fingerprint(artMark(a) + JSON.stringify(a.from.stones)), had = kept.get(key); if (had) { kept.delete(key); kept.set(key, had); return had; }
  const made = stoneBeside({ art: a, most: MOST }).then(r => r.bytes ?? null); kept.set(key, made); for (const old of [...kept.keys()].slice(0, -KEEP)) kept.delete(old); return made;
}
