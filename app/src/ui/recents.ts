// The jobs opened or saved last, for the start page. Only a link to each file, its name and a small picture are kept, in this browser: the file itself
// stays where the user put it. A link lets the browser ask for the file again; nobody else can use it.
import type { Job } from '../core/job.ts';
import type { SurfaceLayout } from '../core/layout.ts';
import { cutFrom } from '../core/job.ts';
import { bounds, ringArea } from '../core/geometry.ts';
import { layoutSurface } from '../core/layout.ts';
import { path, shapes } from './paths.ts';

export type Recent = { key: string; name: string; file: string; /** When it was last opened or saved. */ at: string; handle: FileSystemFileHandle; picture: Blob | null };
/** Told to the window when a job is kept, and once more when its card has got the picture of the whole space. */
export const RENEWED = 'tile-recent-picture';
const STORE = 'jobs', MOST = 8, WIDTH = 480, HEIGHT = 320;

function run<T>(mode: IDBTransactionMode, ask: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((done, fail) => {
    const open = indexedDB.open('tile-recent', 1);
    open.onupgradeneeded = () => { open.result.createObjectStore(STORE, { keyPath: 'key' }); };
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const db = open.result, work = db.transaction(STORE, mode), asked = ask(work.objectStore(STORE));
      work.oncomplete = () => { db.close(); done(asked.result); };
      work.onabort = work.onerror = () => { db.close(); fail(work.error); };
    };
  });
}
/** Newest first. */
export const recentJobs = async (): Promise<Recent[]> => (await run<Recent[]>('readonly', s => s.getAll())).sort((a, b) => b.at.localeCompare(a.at));
export const forgetJob = (key: string) => run('readwrite', s => s.delete(key));

let before: Promise<unknown> = Promise.resolve();
export async function rememberJob(handle: FileSystemFileHandle, job: Job, layout: SurfaceLayout | null, card: Promise<Blob | null> = Promise.resolve(null)): Promise<void> {
  // One after the other: a job that is opened and saved at once has two cards on the way, and the older one must not come last.
  const kept = before.then(() => putCard(handle, job, layout)); before = kept.catch(() => {});
  const now = await kept;
  // The whole space takes a moment longer. It goes on the card unless the job was saved again, or taken off, meanwhile.
  const whole = await card;
  if (!whole) return;
  // Looked at and written in one transaction: a save between the two would be overwritten by the older card.
  await run<Recent | undefined>('readwrite', s => { const there = s.get(now.key); there.onsuccess = () => { if (there.result?.at === now.at) s.put({ ...now, picture: whole }); }; return there; });
  dispatchEvent(new Event(RENEWED));
}

async function putCard(handle: FileSystemFileHandle, job: Job, layout: SurfaceLayout | null): Promise<Recent> {
  const all = await recentJobs(), same = await Promise.all(all.map(r => r.handle.isSameEntry(handle))), was = all.find((_, i) => same[i]);
  const picture = await pictureOf(job, layout) ?? was?.picture ?? null, now = { key: was?.key ?? crypto.randomUUID(), name: job.name, file: handle.name, at: new Date().toISOString(), handle, picture } satisfies Recent;
  await run('readwrite', s => s.put(now)); dispatchEvent(new Event(RENEWED)); // the start page may be open by now
  for (const old of all.filter(r => r !== was).slice(MOST - 1)) await forgetJob(old.key);
  return now;
}

const TONES = [0, 0.05, -0.045, 0.02];
/** The surfaces that show best what a job looks like, best first: large, and with more than one material. */
export function tellingSurfaces(job: Job): Job['surfaces'] {
  const worth = (s: Job['surfaces'][number]) => { const own = job.layers.filter(l => l.surface === s.id); return own.length ? ringArea(s.outline) * (1 + 0.6 * Math.min(4, new Set(own.flatMap(cutFrom)).size - 1)) * (own.some(l => l.type !== 'field') ? 2 : 1) : 0; };
  return job.surfaces.map(s => ({ s, n: worth(s) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n).map(x => x.s);
}
/** The picture of a job that nobody has open: its most telling surface that can be laid. */
export async function cardPicture(job: Job): Promise<Blob | null> {
  if (!job.pictures.length) for (const s of tellingSurfaces(job).slice(0, 3)) { try { return await pictureOf(job, layoutSurface(job, s.id)); } catch { /* the next one */ } }
  return pictureOf(job, null);
}

/** The client's first picture when there is one, or else the drawing of the surface being worked on. */
export async function pictureOf(job: Job, layout: SurfaceLayout | null): Promise<Blob | null> {
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT), c = canvas.getContext('2d')!;
  const made = job.pictures[0], surface = layout && job.surfaces.find(s => layout.layers.some(l => l.layer.surface === s.id));
  if (made) {
    const image = await createImageBitmap(await (await fetch(made.jpeg)).blob()), by = Math.max(WIDTH / image.width, HEIGHT / image.height);
    c.drawImage(image, (WIDTH - image.width * by) / 2, (HEIGHT - image.height * by) / 2, image.width * by, image.height * by);
  } else if (layout && surface) {
    // Fills the card: tile that runs off its edges looks like tile, a small wall in a grey field does not.
    const b = bounds([surface.outline]), by = Math.max(WIDTH / (b.x1 - b.x0), HEIGHT / (b.y1 - b.y0));
    c.fillStyle = surface.color; c.fillRect(0, 0, WIDTH, HEIGHT);
    c.translate(WIDTH / 2, HEIGHT / 2); c.scale(by, by); c.translate(-(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
    for (const l of layout.layers) {
      c.fillStyle = job.materials.find(m => m.id === l.layer.grout)?.color ?? surface.color;
      c.fill(new Path2D(shapes(l.grouted)));
      for (const [m, own] of Map.groupBy(l.pieces, p => p.material)) {
        c.fillStyle = m.color; c.fill(new Path2D(shapes(own.map(p => p.shape))), 'evenodd');
        // No two tiles of a batch are quite alike, and flat color looks printed.
        TONES.forEach((tone, t) => { const some = own.filter((_, i) => (i * 7 + (i >> 2)) % 4 === t); if (tone && some.length) { c.fillStyle = tone > 0 ? `rgb(255 255 255 / ${tone})` : `rgb(0 0 0 / ${-tone})`; c.fill(new Path2D(shapes(some.map(p => p.shape))), 'evenodd'); } });
      }
    }
    // Niches, windows and outlets are holes in the tile.
    c.fillStyle = 'rgb(28 30 34 / .34)'; if (surface.openings.length) c.fill(new Path2D(path(surface.openings.map(o => o.outline))));
  } else if (job.surfaces.length) {
    // Nothing is tiled yet: the largest surface as it was measured.
    const s = job.surfaces.toSorted((a, b) => ringArea(b.outline) - ringArea(a.outline))[0], b = bounds([s.outline]), by = Math.min(WIDTH * 0.74 / (b.x1 - b.x0), HEIGHT * 0.66 / (b.y1 - b.y0));
    c.fillStyle = '#d3d5d8'; c.fillRect(0, 0, WIDTH, HEIGHT);
    c.translate(WIDTH / 2, HEIGHT / 2); c.scale(by, by); c.translate(-(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
    c.fillStyle = '#f4f4f3'; c.strokeStyle = '#5b6066'; c.lineWidth = 3 / by; const wall = new Path2D(path([s.outline])); c.fill(wall); c.stroke(wall);
    if (s.openings.length) { const holes = new Path2D(path(s.openings.map(o => o.outline))); c.fillStyle = '#d3d5d8'; c.fill(holes); c.lineWidth = 2 / by; c.stroke(holes); }
  } else return null;
  return canvas.convertToBlob({ type: 'image/webp', quality: 0.8 });
}
