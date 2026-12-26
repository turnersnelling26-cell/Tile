import { useEffect, useState } from 'react';
import type { Job } from '../core/job.ts';
import { newId } from '../core/job.ts';
import { stamped } from '../share/stamp.ts';
import { download } from './files.ts';
import { atHome, makePdf } from './home.ts';
import { print } from './print.ts';
import { todayWords } from './today.ts';

/** Whether the app has its own server, which makes the PDFs. Without it a paper can be printed or saved as a web page. */
export function useAtHome(): boolean {
  const [home, setHome] = useState(false);
  useEffect(() => { let on = true; void atHome().then(h => { if (on) setHome(h); }); return () => { on = false; }; }, []);
  return home;
}
/** Makes a PDF of a page and saves it. `html` is asked for when it is pressed. */
export function PdfButton({ html, name, text = 'Save as PDF', label, main = false, disabled = false }: { html: () => string | Promise<string>; /** Of the file, without its ending. */ name: string; text?: string; /** For a screen reader, where several stand side by side. */ label?: string; main?: boolean; disabled?: boolean }) {
  const [state, setState] = useState<'ready' | 'making' | { problem: string }>('ready'), home = useAtHome();
  if (!home) return null;
  const make = async () => { setState('making'); try { download(new Uint8Array(await (await makePdf(await html())).arrayBuffer()), `${name}.pdf`, 'application/pdf'); setState('ready'); } catch (e) { setState({ problem: (e as Error).message }); } };
  return <><button className={main ? 'main' : undefined} aria-label={label} disabled={disabled || state === 'making'} aria-busy={state === 'making'} onClick={() => void make()}>{state === 'making' ? 'Making the PDF' : text}</button>{typeof state === 'object' && <span className="problem" role="alert">No PDF was made. {state.problem}</span>}</>;
}

/** Saves a paper of the job as a PDF, or prints it. */
export function PaperActions({ job, html, pdf = html, what, file, disabled = false, printText = `Print the ${what}`, saveText = 'Save it as a web page' }: { job: Job; html: () => string; /** Where the PDF differs from the printed page. */ pdf?: () => string; /** As in “Print the presentation”. */ what: string; /** Added to the name of the job. */ file: string; disabled?: boolean; printText?: string; saveText?: string }) {
  const home = useAtHome(), name = `${newId(job.name, [])}-${file}`;
  return <><PdfButton main name={name} disabled={disabled} html={() => stamped(pdf(), job, todayWords())} /><button className={home ? undefined : 'main'} disabled={disabled} onClick={() => print(html())}>{printText}</button>{!home && <button disabled={disabled} onClick={() => download(html(), `${name}.html`, 'text/html')}>{saveText}</button>}</>;
}
