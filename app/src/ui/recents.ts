// The jobs opened or saved last, for the start page. Only a link to each file, its name and a small picture are kept, in this browser: the file itself
// stays where the user put it. A link lets the browser ask for the file again; nobody else can use it.
import type { Job } from '../core/job.ts';
import type { SurfaceLayout } from '../core/layout.ts';
import { bounds } from '../core/geometry.ts';
import { shapes } from './SurfaceView.tsx';

export type Recent = { key: string; name: string; file: string; /** When it was last opened or saved. */ at: string; handle: FileSystemFileHandle; picture: Blob | null };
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

export async function rememberJob(handle: FileSystemFileHandle, job: Job, layout: SurfaceLayout | null): Promise<void> {
  const all = await recentJobs(), same = await Promise.all(all.map(r => r.handle.isSameEntry(handle))), was = all.find((_, i) => same[i]);
  const picture = await pictureOf(job, layout) ?? was?.picture ?? null;
  await run('readwrite', s => s.put({ key: was?.key ?? crypto.randomUUID(), name: job.name, file: handle.name, at: new Date().toISOString(), handle, picture } satisfies Recent));
  for (const old of all.filter(r => r !== was).slice(MOST - 1)) await forgetJob(old.key);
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
      for (const [m, own] of Map.groupBy(l.pieces, p => p.material)) { c.fillStyle = m.color; c.fill(new Path2D(shapes(own.map(p => p.shape))), 'evenodd'); }
    }
  } else return null;
  return canvas.convertToBlob({ type: 'image/webp', quality: 0.8 });
}
