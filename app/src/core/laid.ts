// Remembers how surfaces were laid out. The papers, lists and checks of one page all ask for the same pieces, and an edit elsewhere in the job does not change them.
import type { Job, Layer, Material } from './job.ts';
import type { SurfaceLayout } from './layout.ts';

/** What of a job no layout depends on: pictures and papers, which are large or change often. */
const OTHER = new Set(['pictures', 'history', 'approvals', 'scans', 'choices', 'views', 'lighting', 'orders', 'bills', 'supply', 'room', 'offer', 'site', 'spent', 'onHand', 'stock', 'plan', 'artworks', 'prints' /* a picture on the tile moves none of it */]);
const numbers = new WeakMap<object, number>(); let last = 0;
/** A drawing counts as the same while it is the same object, as it does for its cuts. */
const numberOf = (o: object): number => { let n = numbers.get(o); if (n === undefined) numbers.set(o, n = ++last); return n; };
const textOf = (job: Job): string => JSON.stringify(job, function (key, value) { return this === job && OTHER.has(key) ? undefined : key === 'design' && value && typeof value === 'object' ? numberOf(value) : value; });

type Laid = { of: SurfaceLayout; layers: Layer[]; materials: Material[]; pieces: number };
const kept = new Map<string, Laid>(), MOST = 60_000; let pieces = 0;
const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const drop = (key: string) => { pieces -= kept.get(key)?.pieces ?? 0; kept.delete(key); };
/** The layout of a surface, worked out by `lay` unless it is known. It is known by what the job says and not by which object it is, because some callers change a job in place; and the
 *  layers and materials must be the very same, because pieces point to them. */
export function laidOnce(job: Job, surface: string, lay: () => SurfaceLayout): SurfaceLayout {
  const key = `${surface}/${textOf(job)}`, had = kept.get(key);
  if (had && same(had.layers, job.layers) && same(had.materials, job.materials)) { kept.delete(key); kept.set(key, had); return had.of; } // the one used last is dropped last
  const of = lay(), n = of.layers.reduce((t, l) => t + l.pieces.length, 1);
  drop(key); kept.set(key, { of, layers: [...job.layers], materials: [...job.materials], pieces: n }); pieces += n;
  for (const k of kept.keys()) { if (pieces <= MOST || k === key) break; drop(k); }
  return of;
}
