import { useCallback, useSyncExternalStore } from 'react';
import { newId, type Job } from '../core/job.ts';
import { speak, SPEECH_WORDS, type Speech } from '../install/spanish.ts';
import { download } from './files.ts';
import { print } from './print.ts';

// The language of the sheets belongs to the person at this PC and their crew, not to the job, so it is kept in the browser.
const KEY = 'tile-sheet-language', heard = new Set<() => void>();
let now: Speech | null = null;
const read = (): Speech => { if (!now) { try { const s = localStorage.getItem(KEY); now = s === 'es' || s === 'both' ? s : 'en'; } catch { now = 'en'; } } return now; };
const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
const choose = (s: Speech) => { now = s; try { localStorage.setItem(KEY, s); } catch { /* it still holds until the page is closed */ } heard.forEach(f => f()); };

/** Added to the name of a saved file. */
export const FILE: Record<Speech, string> = { en: '', es: '-es', both: '-es-en' };

/** The language chosen, and a printed page of the job in it. */
export function useSpeech(job: Job): { speech: Speech; say: (html: string) => string; hear: (html: string) => ReturnType<typeof speak> } {
  const speech = useSyncExternalStore(listen, read), hear = useCallback((html: string) => speak(html, job, speech), [job, speech]);
  return { speech, hear, say: html => hear(html).html };
}
export function SpeechChoice() {
  const speech = useSyncExternalStore(listen, read);
  return <label>Language of the sheets <select aria-label="Language of the sheets" value={speech} onChange={e => choose(e.target.value as Speech)}>{(Object.keys(SPEECH_WORDS) as Speech[]).map(s => <option key={s} value={s}>{SPEECH_WORDS[s]}</option>)}</select></label>;
}
/** Prints or saves one of the sheets, in the language chosen. */
export function SheetButtons({ job, html, what, file }: { job: Job; html: () => string; /** As in “Print the board sheets”. */ what: string; file: string }) {
  const { say, speech } = useSpeech(job);
  return <><button className="main" onClick={() => print(say(html()))}>Print the {what}</button><button onClick={() => download(say(html()), `${newId(job.name, [])}-${file}${FILE[speech]}.html`, 'text/html')}>Save as a web page</button><SpeechChoice /></>;
}
