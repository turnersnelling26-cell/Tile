// The chosen design of the library, drawn beside the screen (`artWorker.ts`). What was drawn once is kept, so that going back to it is instant.
import { useEffect, useState } from 'react';
import { drawArt, type ArtAnswer, type ArtAsk, type Drawn } from './artWorker.ts';

const MOST_KEPT = 40, kept = new Map<string, Drawn>();
const keep = (key: string, d: Drawn) => { kept.delete(key); kept.set(key, d); if (kept.size > MOST_KEPT) kept.delete(kept.keys().next().value!); };

let worker: Worker | null = null, broken = false, now: { ask: ArtAsk; done: () => void } | null = null;
/** Only the last one asked for is wanted. One that is still being drawn for an earlier choice is given up, or the new one would have to wait for it. */
function drawBeside(ask: ArtAsk, done: () => void): () => void {
  if (now) { worker?.terminate(); worker = null; }
  const mine = now = { ask, done }, here = () => now === mine, end = (d: Drawn) => { if (!here()) return; now = null; keep(ask.key, d); done(); };
  // Without a worker the page draws it itself, as it always could, once "Drawing" can be seen.
  const alone = () => { broken = true; worker?.terminate(); worker = null; setTimeout(() => { if (here()) end(drawArt(ask)); }, 50); };
  if (broken) alone();
  else try {
    worker ??= new Worker(new URL('./artWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { key, design, problem } }: MessageEvent<ArtAnswer>) => { if (key === ask.key) end({ design, problem }); };
    worker.onerror = () => { if (here()) alone(); };
    worker.postMessage(ask);
  } catch { alone(); }
  return () => { if (here()) { worker?.terminate(); worker = null; now = null; } };
}

/** The design made by rule for this size and way, or null while it is being drawn. */
export function useDrawn(id: string | null, [w, h]: [number, number], way: number): Drawn | null {
  const [, turn] = useState(0), key = id === null ? '' : [id, w, h, way].join();
  useEffect(() => {
    if (id === null || kept.has(key)) return;
    let stop = () => {};
    // Not for every step of a size that is being changed.
    const wait = setTimeout(() => { stop = drawBeside({ key, id, size: [w, h], way }, () => turn(n => n + 1)); }, 40);
    return () => { clearTimeout(wait); stop(); };
  }, [key]);
  return kept.get(key) ?? null;
}
