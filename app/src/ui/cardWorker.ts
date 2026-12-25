// Draws the picture for the card of a job beside the screen, so that the start page never waits for it.
import { readJob } from '../core/job.ts';
import { cardPicture } from './recents.ts';

export type CardAsk = { id: string; text: string };
export type CardAnswer = { id: string; picture: Blob | null };
self.onmessage = async (e: MessageEvent<CardAsk>) => {
  const { id, text } = e.data;
  let picture: Blob | null = null;
  try { picture = await cardPicture(readJob(text)); } catch { /* the card keeps the mark of the app */ }
  self.postMessage({ id, picture } satisfies CardAnswer);
};
