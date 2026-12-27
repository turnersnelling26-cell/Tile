// A picture of a job in a second or two, from the live 3D view without showing it: for comparing designs and for a proposal that has no realistic picture yet.
import type { Job } from '../core/job.ts';
import { sceneMark } from '../core/marks.ts';
import { wholeRoom } from './camera.ts';
import { LiveView } from './live.ts';

/** Waits until a live view has drawn with all its stone, and then not again for a while: textures come after the first frame. */
export async function settled(canvas: HTMLCanvasElement): Promise<void> {
  for (let last = '', still = 0, i = 0; i < 600 && still < 5; i++) { if (canvas.dataset.painting) i = 0; await new Promise(d => setTimeout(d, 60)); const now = canvas.dataset.drawn ?? ''; still = now && now === last ? still + 1 : 0; last = now; }
  if (!canvas.dataset.drawn) throw new Error('The 3D view did not start in this browser.');
}

const SIZE = [1080, 720], MOST = 12, made = new Map<string, Promise<string>>();
let line: Promise<unknown> = Promise.resolve();
/** A JPEG as a data URL, seen as in the first saved view, so that designs of one job are seen from the same place. One at a time; the last ones are kept. */
export function quickPicture(job: Job): Promise<string> {
  const view = job.views[0], key = `${sceneMark(job)}/${view ? JSON.stringify([view.from, view.to, view.fovDeg]) : ''}`, had = made.get(key);
  if (had) return had;
  const next = line.then(() => take(job));
  line = next.catch(() => made.delete(key));
  made.set(key, next);
  for (const old of [...made.keys()].slice(0, -MOST)) made.delete(old);
  return next;
}
async function take(job: Job): Promise<string> {
  const box = document.createElement('div'), canvas = document.createElement('canvas');
  Object.assign(box.style, { position: 'fixed', left: '-9999px', top: '0' }); Object.assign(canvas.style, { width: `${SIZE[0] / devicePixelRatio}px`, height: `${SIZE[1] / devicePixelRatio}px`, display: 'block' });
  box.append(canvas); document.body.append(box);
  let wrong: Error | null = null;
  const live = new LiveView(canvas, e => { wrong = e; }, true);
  try {
    live.look(job.views[0] ?? wholeRoom(job, SIZE[0] / SIZE[1])); await live.show(job, true); if (wrong) throw wrong;
    await settled(canvas);
    if (wrong) throw wrong;
    return live.capture();
  } finally { live.close(); box.remove(); }
}
