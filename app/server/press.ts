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

export class Press {
  #browser: Browser | null = null; #rest: NodeJS.Timeout | null = null; #line: Promise<unknown> = Promise.resolve();
  /** One at a time. */
  print(html: string): Promise<Buffer> { const mine = this.#line.then(() => this.#print(html)); this.#line = mine.catch(() => {}); return mine; }
  async #print(html: string): Promise<Buffer> {
    if (this.#rest) clearTimeout(this.#rest);
    try {
      if (!this.#browser?.isConnected()) this.#browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })).catch(() => { throw new Error('A PDF needs Edge or Chrome on this PC, and neither could be started.'); });
      // The page holds all it needs. Nothing in it runs, and it can fetch nothing.
      const own = await this.#browser.newContext({ javaScriptEnabled: false, offline: true });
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
    } catch (e) { await this.close(); throw e; }
    finally { if (this.#browser) { this.#rest = setTimeout(() => void this.close(), REST); this.#rest.unref(); } }
  }
  async close(): Promise<void> { const b = this.#browser; this.#browser = null; if (this.#rest) clearTimeout(this.#rest); await b?.close().catch(() => {}); }
}
