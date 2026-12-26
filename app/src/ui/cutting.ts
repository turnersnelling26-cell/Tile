// Keeps the screen moving while stone is cut. A drawing whose pieces are not known yet is cut beside the screen (`cutWorker.ts`); until then its last pieces stay, or it is left out.
import { useEffect, useRef, useState } from 'react';
import { inlayOf, type Job, type Layer } from '../core/job.ts';
import { isCut, keepCuts } from '../core/inlay.ts';
import { areLaid, keepChips } from '../core/mosaic.ts';
import { chipsOf } from '../core/layout.ts';
import { cutPlan, keepPacks, type CutPlan } from '../make/nest.ts';
import type { OutOfDate } from '../core/assembly.ts';
import { designs as designsOf } from '../core/choices.ts';
import type { Catalog } from '../core/products.ts';
import { lateNow } from '../install/late.ts';
import type { CutAnswer, CutAsk } from './cutWorker.ts';

// Asked for once already. What comes back without pieces cannot be cut, and must not be asked for again: laying it out says why.
const tried = new Set<string>(), designs = new WeakMap<object, number>();
let last = 0;
const number = (o: object) => { let n = designs.get(o); if (!n) designs.set(o, n = ++last); return n; };
/** What the chips of a mosaic are kept by, or null where there are none to lay. Its area decides them too, so it is asked of the job. */
const chipKeys = new WeakMap<Job, Map<Layer, string | null>>();
function chipsNow(job: Job, l: Extract<Layer, { type: 'mosaic' }>): string | null {
  let of = chipKeys.get(job); if (!of) chipKeys.set(job, of = new Map());
  let own = of.get(l); if (own !== undefined) return own;
  try { own = chipsOf(job, l)?.key ?? null; } catch { own = null; /* laying it says why */ }
  of.set(l, own); return own;
}
const nameOf = (job: Job, l: Layer): string => l.type === 'inlay' ? [number(l.design), l.scale, l.joint, l.minWidth, l.maxPiece].join() : l.type === 'mosaic' ? `m${chipsNow(job, l)}`
  // The sections of a border are small. Once its drawing was cut, other lengths take no time worth waiting for.
  : l.type === 'border' && l.fill.type === 'inlay' ? ['b', number(l.fill.design)].join() : '';
const known = (job: Job, l: Layer): boolean => l.type === 'field' || l.type === 'border' && l.fill.type !== 'inlay' || (l.type === 'inlay' ? isCut(l.design, l.scale, l) : l.type === 'mosaic' ? (key => key === null || areLaid(key))(chipsNow(job, l)) : false) || tried.has(nameOf(job, l));
/** The drawings of a job whose pieces are not known. */
export const uncut = (job: Job): Layer[] => job.layers.filter(l => !known(job, l));

let worker: Worker | null = null, asked = 0;
const waiting = new Map<number, (answer?: CutAnswer) => void>();
let sent: Catalog | null = null; // the catalog the worker has
const lean = (job: Job): Job => ({ ...job, pictures: [], history: [], approvals: [], scans: [] });
/** Asks the worker, which is started when it is first needed. Without an answer to a plan, the screen has to do it itself. */
function ask(job: Job, layers: Layer[], also: Pick<CutAsk, 'plan' | 'more' | 'late'> = {}, catalog: Catalog | null = null): Promise<CutAnswer | undefined> {
  if (!worker) {
    sent = null;
    const w = worker = new Worker(new URL('./cutWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<CutAnswer>) => { keepCuts(e.data.cuts); e.data.chips.forEach(keepChips); keepPacks(e.data.packs); waiting.get(e.data.n)?.(e.data); waiting.delete(e.data.n); };
    // Without it the screen does the cutting itself, as it always could.
    w.onerror = () => { worker = null; w.terminate(); waiting.forEach(f => f()); waiting.clear(); };
  }
  const n = ++asked, done = new Promise<CutAnswer | undefined>(ok => waiting.set(n, ok));
  worker.postMessage({ n, job: lean(job), layers, ...also, ...catalog && catalog !== sent ? { catalog } : {} } satisfies CutAsk);
  if (catalog) sent = catalog;
  return done;
}
/** Cuts them beside the screen. Several asked for at once are done one after the other. */
export function cutBeside(job: Job, layers = uncut(job)): Promise<void> {
  if (!layers.length) return Promise.resolve();
  const end = () => { layers.forEach(l => tried.add(nameOf(job, l))); };
  try { return ask(job, layers).then(end);
  } catch { end(); return Promise.resolve(); }
}

/** What a plan is worked out from; other changes to a job leave it as it is. */
const PLANNED = ['surfaces', 'materials', 'layers', 'stock', 'rules'] as const;
/** All pieces of a job arranged on their stone (`cutPlan`), worked out beside the screen. `of` is the job the plan belongs to: while a change is being worked out, `busy`, the
 *  last plan stays with its own job. It is null until the first one is there. */
export function useCutPlan(job: Job): { of: Job; plan: CutPlan; busy: boolean } | null {
  const [done, setDone] = useState<{ of: Job; plan: CutPlan } | null>(null), fits = done !== null && PLANNED.every(k => done.of[k] === job[k]);
  useEffect(() => {
    if (fits) return;
    let here = true;
    const own = () => { if (here) setDone({ of: job, plan: cutPlan(job) }); };
    const wait = setTimeout(() => { try { ask(job, uncut(job), { plan: true }).then(a => { const p = a?.plan; if (here) p ? setDone({ of: job, plan: itsOwn(job, p) }) : own(); }); } catch { own(); } }, 30);
    return () => { here = false; clearTimeout(wait); };
  }, PLANNED.map(k => job[k]));
  return done && { of: fits ? job : done.of, plan: done.plan, busy: !fits };
}
const arranged = new WeakMap<Job['layers'], Job>(), /** Designs that are not open: they change only while they are, and should one not be known after all, the screen arranges it. */ others = new Set<string>();
/** What decides how pieces lie on their stone. A price, a name or the waste to add does not. */
const HOW = new Set(['price', 'name', 'verified', 'source', 'color', 'sku', 'maker']);
const sameStone = (a: Job['materials'], b: Job['materials']) => a === b || JSON.stringify(a, (k, v) => HOW.has(k) ? undefined : v) === JSON.stringify(b, (k, v) => HOW.has(k) ? undefined : v);
const isArranged = (job: Job): boolean => { if (!job.layers.some(l => inlayOf(l))) return true; const had = arranged.get(job.layers); return !!had && had.surfaces === job.surfaces && had.stock === job.stock && had.rules.cutGap === job.rules.cutGap && had.rules.cutMargin === job.rules.cutMargin && sameStone(had.materials, job.materials); };
/** Whether the stone of every design of a job is arranged, so that lists and prices can be counted at once. Until then `cutWorker.ts` arranges it beside the screen, if `wanted`; what counts
 *  from it is not to be shown meanwhile, because it would hold up the screen or be out of date. */
export function useArranged(job: Job, wanted: boolean): boolean {
  const [, turn] = useState(0), far = (job.choices ?? []).filter(c => c.id !== job.openChoice).map(c => `${job.id}/${c.id}`), ready = isArranged(job) && far.every(k => others.has(k));
  useEffect(() => {
    if (!wanted || ready) return;
    let here = true;
    const end = () => { arranged.set(job.layers, job); far.forEach(k => others.add(k)); if (here) turn(n => n + 1); };
    const wait = setTimeout(() => { try { void ask(job, uncut(job), { plan: true, more: far.every(k => others.has(k)) ? [] : designsOf(job).filter(d => !d.open).map(d => lean(d.job)) }).then(end); } catch { end(); } }, 30);
    return () => { here = false; clearTimeout(wait); };
  }, [wanted, ready, job.surfaces, job.materials, job.layers, job.stock, job.rules, job.choices]);
  return ready;
}
/** What was drawn after the build-up was worked out (`lateNow`), looked for beside the screen. */
export async function lateBeside(job: Job, catalog: Catalog): Promise<OutOfDate | null> {
  let a: CutAnswer | undefined; try { a = await ask(job, [], { late: true }, catalog); } catch { /* no worker here */ }
  return a && a.late !== undefined ? a.late : lateNow(job, catalog);
}
/** What comes from the worker is a copy; its materials, layers and stone on hand are those of the job again, which others compare them with. */
function itsOwn(job: Job, { stones, clays, maps, failed }: CutPlan): CutPlan {
  const own = <T extends { id: string }>(all: T[], x: T): T => all.find(y => y.id === x.id) ?? x;
  return { failed, clays: clays.map(c => ({ ...c, material: own(job.materials, c.material) })), maps: maps.map(m => ({ ...m, layer: own(job.layers, m.layer) })),
    stones: stones.map(s => ({ ...s, material: own(job.materials, s.material), sheets: s.sheets.map(x => ({ ...x, stock: x.stock && own(job.stock, x.stock) })) })) };
}

/** The job as it can be drawn right now. A drawing that is still being cut keeps the pieces it had, and a new one comes when it is ready. Everything else is as it is. */
export function useCut(job: Job): { job: Job; cutting: Layer[] } {
  const [, turn] = useState(0), before = useRef<{ layers: Layer[]; materials: Job['materials'] }>({ layers: [], materials: [] }), shown = useRef<{ of: Job; job: Job; missing: string } | null>(null);
  const missing = uncut(job), mark = missing.map(l => nameOf(job, l)).join('|');
  useEffect(() => {
    if (!mark) return;
    let here = true;
    // Not for every step of something that is being dragged or typed.
    const wait = setTimeout(() => void cutBeside(job, missing).then(() => { if (here) turn(n => n + 1); }), 60);
    return () => { here = false; clearTimeout(wait); };
  }, [mark]);
  if (!missing.length) { before.current = job; shown.current = null; return { job, cutting: missing }; }
  if (shown.current?.of !== job || shown.current.missing !== mark) {
    const was = before.current, layers = job.layers.flatMap(l => { if (!missing.includes(l)) return [l]; const old = was.layers.find(x => x.id === l.id && x.surface === l.surface && x.type === l.type); return !old ? [] : l.type === 'mosaic' ? [old] : [{ ...l, ...pieces(old) } as Layer]; });
    const have = new Set(job.materials.map(m => m.id));
    const now = { ...job, layers, materials: [...job.materials, ...was.materials.filter(m => !have.has(m.id))] };
    // The rows of a mosaic run round what is in the way, so it stays just as it was, and is left out where even that would have to be laid again.
    shown.current = { of: job, missing: mark, job: { ...now, layers: now.layers.filter(l => l.type !== 'mosaic' || known(now, l)) } };
  }
  return { job: shown.current.job, cutting: missing };
}
/** What decides the pieces of a layer, and the stones that go with its letters. */
function pieces(l: Layer): Partial<Layer> {
  if (l.type === 'inlay') { const { design, scale, joint, minWidth, maxPiece, stones } = l; return { design, scale, joint, minWidth, maxPiece, stones } as Partial<Layer>; }
  return l.type === 'border' ? { fill: l.fill } as Partial<Layer> : {};
}
