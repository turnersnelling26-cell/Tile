// Makes a PDF of a printed page of a job, with the Edge or Chrome that is on this PC and without a window. Words stay words and drawings stay lines.
import { chromium, type Browser } from 'playwright-core';

/** The browser is closed when nothing was printed for this long (ms): it holds memory. */
const REST = 60 * 1000;

/** The page each linked heading of a PDF is on. */
export async function pagesOf(pdf: Uint8Array): Promise<Map<string, number>> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs'), doc = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise, out = new Map<string, number>();
  // Told to be an object, and a Map in this edition of the reader.
  try { const all: unknown = await doc.getDestinations(); for (const [id, to] of all instanceof Map ? all : Object.entries(all as object)) if (Array.isArray(to) && to[0]) out.set(id, await doc.getPageIndex(to[0]) + 1); return out; } finally { await doc.loadingTask.destroy(); }
}

/** A drawing with more than this in it (characters) is left out where only the places of things on the pages are asked for. */
const HEAVY = 3000;
/** The same pages with their large drawings empty. A drawing says its size in its own tag, so everything stays where it is. */
export function hollow(html: string): string {
  const out: string[] = []; let at = 0;
  for (let from = html.indexOf('<svg'); from >= 0; from = html.indexOf('<svg', from + 4)) {
    const open = html.indexOf('>', from) + 1, end = html.indexOf('</svg>', open), inner = html.indexOf('<svg', open);
    if (!open || end < 0) break;
    if (end - open < HEAVY || inner >= 0 && inner < end || !/ width="[^"]+"/.test(html.slice(from, open)) || !/ height="[^"]+"/.test(html.slice(from, open))) continue;
    out.push(html.slice(at, open)); at = end;
  }
  return out.join('') + html.slice(at);
}

/** Papers printed at the same time. More does not go faster, and each holds memory. Our own choice, measured with a house of eight papers. */
const AT_ONCE = 3;

/** One browser with the papers that are being printed in it. */
type Run = { browser: Promise<Browser>; busy: number; /** No new paper goes into it; it closes with its last one. */ over: boolean };

export class Press {
  #run: Run | null = null; #rest: NodeJS.Timeout | null = null; #free = AT_ONCE; #waiting: (() => void)[] = [];
  /** A few at a time, the rest in the order they came. */
  async print(html: string): Promise<Buffer> {
    if (this.#free) this.#free--; else await new Promise<void>(go => this.#waiting.push(go));
    // A page can crash when the PC is short of memory. The same paper then gets one more try, in a new browser.
    try { return await this.#print(html).catch((e: Error) => { if (!/crashed/i.test(e.message)) throw e; return this.#print(html); }); } finally { const next = this.#waiting.shift(); if (next) next(); else this.#free++; }
  }
  async #open(): Promise<Run> {
    const was = this.#run; if (was && !await was.browser.then(b => b.isConnected(), () => false) && this.#run === was) this.#run = null;
    return this.#run ??= { busy: 0, over: false, browser: chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })).catch(() => { throw new Error('A PDF needs Edge or Chrome on this PC, and neither could be started.'); }) };
  }
  async #print(html: string): Promise<Buffer> {
    if (this.#rest) clearTimeout(this.#rest);
    const run = await this.#open(); run.busy++;
    try {
      // The page holds all it needs. Nothing in it runs, and it can fetch nothing.
      const own = await (await run.browser).newContext({ javaScriptEnabled: false, offline: true });
      try {
        const page = await own.newPage();
        await page.route('**/*', r => r.abort());
        const show = (text: string) => page.setContent(text, { waitUntil: 'load', timeout: 120000 }), print = (whole = true) => page.pdf({ format: 'Letter', preferCSSPageSize: true, printBackground: true, tagged: whole, outline: whole });
        if (!html.includes('data-page-of="')) { await show(html); return await print(); }
        // Contents: only the printed pages say where a heading landed, so it is printed twice, the second time with those numbers. They have their room kept, so nothing moves.
        await show(hollow(html)); const at = await pagesOf(await print(false));
        await show(html.replace(/(<span data-page-of="([\w-]+)">)(?=<\/span>)/g, (tag, _, id: string) => `${tag}${at.get(id) ?? ''}`));
        return await print();
      } finally { await own.close(); }
    } catch (e) { run.over = true; if (this.#run === run) this.#run = null; throw e; } // The next paper gets a new browser; others that are in this one may finish.
    finally {
      run.busy--;
      if (run.over && !run.busy) await shut(run);
      if (this.#rest) clearTimeout(this.#rest);
      if (this.#run) { this.#rest = setTimeout(() => { if (!this.#run?.busy) void this.close(); }, REST); this.#rest.unref(); }
    }
  }
  async close(): Promise<void> { const run = this.#run; this.#run = null; if (this.#rest) clearTimeout(this.#rest); if (run) await shut(run); }
}
const shut = (run: Run) => run.browser.then(b => b.close()).catch(() => {});
