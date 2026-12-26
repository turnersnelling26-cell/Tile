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

/** Papers printed at the same time. More does not go faster, and each holds memory. Our own choice, measured with a house of eight papers. */
const AT_ONCE = 3;

/** One browser with the papers that are being printed in it. */
type Run = { browser: Promise<Browser>; busy: number; /** No new paper goes into it; it closes with its last one. */ over: boolean };

export class Press {
  #run: Run | null = null; #rest: NodeJS.Timeout | null = null; #free = AT_ONCE; #waiting: (() => void)[] = [];
  /** A few at a time, the rest in the order they came. */
  async print(html: string): Promise<Buffer> {
    if (this.#free) this.#free--; else await new Promise<void>(go => this.#waiting.push(go));
    try { return await this.#print(html); } finally { const next = this.#waiting.shift(); if (next) next(); else this.#free++; }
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
        await page.setContent(html, { waitUntil: 'load', timeout: 120000 });
        const print = () => page.pdf({ format: 'Letter', preferCSSPageSize: true, printBackground: true, tagged: true, outline: true }), first = await print();
        if (!html.includes('data-page-of="')) return first;
        // Contents: only the printed pages say where a heading landed, so it is printed again with those numbers. They have their room kept, so nothing moves.
        const at = await pagesOf(first);
        await page.setContent(html.replace(/(<span data-page-of="([\w-]+)">)(?=<\/span>)/g, (tag, _, id: string) => `${tag}${at.get(id) ?? ''}`), { waitUntil: 'load', timeout: 120000 });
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
