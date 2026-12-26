// Pictures for the cards of jobs that have none yet, or an old one because something else changed the job, such as an LLM through MCP. One at a time, once the
// page stands, and kept in the jobs folder, so each is made once.
import { useEffect, useRef, useState } from 'react';
import type { CardAnswer, CardAsk } from './cardWorker.ts';
import type { Job } from '../core/job.ts';
import { pictureUrl, readKept, sendPicture, type Listed } from './home.ts';
import { wantsPicture } from './wants.ts';

/** ms: a drawing that takes longer is given up for this visit. */
const LONGEST = 20000;
/** Since when cards show the whole space: an older picture shows one wall, and is made again. */
const RENEWED = Date.parse('2026-12-26T01:45:00Z');
const wanted = (j: Listed) => wantsPicture(j) || !j.problem && j.surfaces > 0 && Number(j.picture) < RENEWED;
const versionOf = (j: Listed) => `${j.id} ${j.at}`, tried = new Set<string>(), made = new Map<string, string>();

function draw(ask: CardAsk, worker: Worker): Promise<Blob | null> {
  return new Promise((done, fail) => {
    const wait = setTimeout(() => fail(new Error('It took too long.')), LONGEST);
    worker.onmessage = (e: MessageEvent<CardAnswer>) => { clearTimeout(wait); done(e.data.picture); };
    worker.onerror = () => { clearTimeout(wait); fail(new Error('It could not be drawn.')); };
    worker.postMessage(ask);
  });
}
/** The picture of a job that is open, for its card. */
export async function cardOf(job: Job): Promise<Blob | null> {
  const worker = new Worker(new URL('./cardWorker.ts', import.meta.url), { type: 'module' });
  try { return await draw({ id: job.id, text: job }, worker); } finally { worker.terminate(); }
}
/** What each card shows, as it comes. */
export function useCards(jobs: Listed[]): (j: Listed) => string | null {
  const [, turn] = useState(0), latest = useRef(jobs), want = jobs.filter(j => wanted(j) && !tried.has(versionOf(j))).map(versionOf).join('|');
  latest.current = jobs;
  useEffect(() => {
    if (!want) return;
    let on = true, worker: Worker | null = null;
    const stop = () => { worker?.terminate(); worker = null; };
    const work = async () => {
      for (;;) {
        const j = latest.current.find(j => wanted(j) && !tried.has(versionOf(j)));
        if (!on || !j) break;
        try {
          const { text } = await readKept(j.id); if (!on) return;
          worker ??= new Worker(new URL('./cardWorker.ts', import.meta.url), { type: 'module' });
          const picture = await draw({ id: j.id, text }, worker); if (!on) return;
          tried.add(versionOf(j));
          if (picture) { made.set(versionOf(j), URL.createObjectURL(picture)); void sendPicture(j.id, picture).catch(() => {}); }
        } catch { tried.add(versionOf(j)); stop(); }
        if (on) turn(n => n + 1);
      }
      stop();
    };
    const wait = setTimeout(() => void work(), 700);
    return () => { on = false; clearTimeout(wait); stop(); };
  }, [want === '']);
  return j => made.get(versionOf(j)) ?? (pictureUrl(j) || null);
}
