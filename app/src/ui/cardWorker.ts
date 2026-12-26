// Draws the picture for the card of a job beside the screen, so that no page ever waits for it: the client's own first picture where there is one, or else
// the whole space with its tile.
import { readJob, type Job } from '../core/job.ts';
import { cardPicture } from './recents.ts';
import { drawSpace } from './spacePicture.ts';

export type CardAsk = { id: string; /** The job file, or the job itself. */ text: string | Job };
export type CardAnswer = { id: string; picture: Blob | null };
self.onmessage = async (e: MessageEvent<CardAsk>) => {
  const { id, text } = e.data;
  let picture: Blob | null = null;
  try {
    const job = typeof text === 'string' ? readJob(text) : text;
    if (!job.pictures.length) try { picture = await drawSpace(job)?.convertToBlob({ type: 'image/webp', quality: 0.86 }) ?? null; } catch { /* one surface of it, as below */ }
    picture ??= await cardPicture(job);
  } catch { /* the card keeps the mark of the app */ }
  self.postMessage({ id, picture } satisfies CardAnswer);
};
