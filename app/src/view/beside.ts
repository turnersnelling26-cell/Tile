// Builds a scene without holding up the screen: its shapes in short steps, and the slabs of its stone in workers. A live view shows stand-ins meanwhile; a picture waits.
import type { Job } from '../core/job.ts';
import { paintPrints } from './printed.ts';
import { sceneSteps, type Built, type Later } from './scene.ts';
import { keepSlab, keptSlab, paintSlab, slabKey, type Faced, type Slab } from './slab.ts';
import type { SlabAsk } from './slabWorker.ts';

type Order = { m: Faced; px: number; tell: Set<(slab: Slab) => void> };
const orders = new Map<string, Order>(), painting = new Set<string>(), idle: Worker[] = [];
/** A slab takes about half a second of one core. The screen and the graphics card want some of the others. */
const HANDS = Math.max(1, Math.min(4, Math.floor(((typeof navigator === 'undefined' ? 0 : navigator.hardwareConcurrency) || 4) / 2)));
let hands = 0, none = false; // no workers here: the screen then paints itself, one slab at a time
const pause = (): Promise<void> => new Promise(go => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); go(); }; port2.postMessage(null); });

function finish(key: string, slab: Slab): void {
  const order = orders.get(key); orders.delete(key); painting.delete(key);
  if (order) { keepSlab(order.m, order.px, slab); for (const f of order.tell) f(slab); }
}
function next(): void {
  for (const [key, { m, px }] of orders) {
    if (painting.has(key)) continue;
    if (none) { if (painting.size) return; painting.add(key); void pause().then(() => { finish(key, paintSlab(m, px)); next(); }); return; }
    let w = idle.pop();
    if (!w) {
      if (hands >= HANDS) return;
      try { w = new Worker(new URL('./slabWorker.ts', import.meta.url), { type: 'module' }); hands++; } catch { none = true; return next(); }
    }
    const hand = w; painting.add(key);
    hand.onmessage = (e: MessageEvent<Slab>) => { idle.push(hand); finish(key, e.data); next(); };
    hand.onerror = () => { hand.terminate(); hands--; none = true; painting.delete(key); next(); };
    hand.postMessage({ m, px } satisfies SlabAsk);
  }
}
/** Has a slab painted beside the screen. The answer takes the order back, if nobody else waits for it and no one has begun. */
function order(m: Faced, px: number, tell: (slab: Slab) => void): () => void {
  const key = slabKey(m, px), o = orders.get(key) ?? { m, px, tell: new Set() };
  orders.set(key, o); o.tell.add(tell); next();
  return () => { o.tell.delete(tell); if (!o.tell.size && !painting.has(key)) orders.delete(key); };
}

/** How long the screen may be held up at a time (ms). One step can take longer. */
const TURN = 24;
/** The scene of a job, the same as from `buildScene`. `onRough` gets it as soon as it can be shown, with stand-ins for stone that is still being painted, and `onBetter` is told of each
 *  slab that has taken its place. Mostly the answer is that same scene; the one before is the caller's to put away if it is not. Null once `stopped` says that nobody wants it. */
export async function buildBeside(job: Job, surroundings: boolean, px: number, stopped: () => boolean, onRough?: (built: Built) => void, onBetter?: () => void): Promise<Built | null> {
  // Kept for as long as this takes: fine slabs of many stones are more than is remembered.
  const mine = new Map<string, Slab>(), wanted = new Map<string, { m: Faced; puts: ((slab: Slab) => boolean)[] }>();
  const later: Later = {
    had: (m, px) => mine.get(slabKey(m, px)) ?? keptSlab(m, px),
    need: (m, px, put) => { const key = slabKey(m, px), w = wanted.get(key); if (w) w.puts.push(put); else wanted.set(key, { m, puts: [put] }); },
  };
  const build = async (): Promise<Built | null> => {
    for (let steps = sceneSteps(job, surroundings, px, later), since = performance.now();;) {
      const { done, value } = steps.next(); if (done) return value;
      if (performance.now() - since > TURN) { await pause(); if (stopped()) return null; since = performance.now(); }
    }
  };
  await paintPrints(job); if (stopped()) return null;
  const built = await build(); if (!built || !wanted.size) return built;
  onRough?.(built);
  let same = true;
  await new Promise<void>(ready => {
    const back: (() => void)[] = []; let left = wanted.size;
    for (const [key, { m, puts }] of wanted) back.push(order(m, px, slab => {
      if (stopped()) { back.forEach(f => f()); ready(); return; }
      mine.set(key, slab); for (const put of puts) if (!put(slab)) same = false;
      onBetter?.(); if (!--left) ready();
    }));
  });
  if (stopped()) return null;
  // Seldom: a glazed edge is lightened by what its slab can show, and that was not known.
  if (same) return built;
  wanted.clear(); return build();
}
