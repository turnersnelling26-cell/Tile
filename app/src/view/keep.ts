// Turns a finished picture into one small enough to keep in the job file, for the client presentation.
import type { Job, Picture } from '../core/job.ts';
import { sceneMark } from '../core/marks.ts';
import type { Look } from './camera.ts';
import { renderStill } from './still.ts';

/** Pixels along the long side: sharp across a printed page, and usually well under 1 MB. The full-size PNG can be saved apart. */
const LONG = 1920;

export async function keptPicture(job: Job, png: Blob, { id, name, look, surroundings }: { id: string; name: string; look: Look; surroundings: boolean }): Promise<Picture> {
  const image = await createImageBitmap(png), k = Math.min(1, LONG / Math.max(image.width, image.height)), width = Math.max(1, Math.round(image.width * k)), height = Math.max(1, Math.round(image.height * k));
  const canvas = Object.assign(document.createElement('canvas'), { width, height }), pen = canvas.getContext('2d')!;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, 0, 0, width, height);
  image.close();
  const { from, to, fovDeg } = look;
  return { id, name, from: { ...from }, to: { ...to }, fovDeg, width, height, surroundings, made: sceneMark(job), jpeg: canvas.toDataURL('image/jpeg', 0.9) };
}

/** Makes a picture for the presentation from start to end. Null when stopped. */
export async function makePicture(job: Job, what: { id: string; name: string; look: Look; surroundings: boolean; width: number; height: number; samples: number; smooth: boolean }, onProgress: (part: number) => void, signal: AbortSignal): Promise<Picture | null> {
  const png = await renderStill(job, what.look, what, what.surroundings, document.createElement('canvas'), onProgress, signal);
  return png && keptPicture(job, png, what);
}
