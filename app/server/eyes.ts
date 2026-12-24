// Pictures of a job for a program that cannot open the app itself. A browser without a window shows the app's own page for it (src/ui/Shot.tsx).
import { chromium, type Browser, type Page } from 'playwright-core';
import type { Answer, Ask } from '../src/ui/Shot.tsx';

/** The browser is closed when nothing was looked at for this long (ms): it holds memory. */
const REST = 3 * 60 * 1000;
export type Seen = Omit<Answer, 'jpeg'> & { jpeg: Buffer };

export class Eyes {
  readonly url: string;
  #browser: Browser | null = null; #page: Page | null = null; #rest: NodeJS.Timeout | null = null; #line: Promise<unknown> = Promise.resolve();
  constructor(url: string) { this.url = url; }

  /** One picture at a time. */
  look(job: string, ask: Ask): Promise<Seen> { const mine = this.#line.then(() => this.#look(job, ask)); this.#line = mine.catch(() => {}); return mine; }
  async #look(job: string, ask: Ask): Promise<Seen> {
    if (this.#rest) clearTimeout(this.#rest);
    try {
      const page = await this.#open(), size = { width: ask.width, height: ask.height };
      await page.setViewportSize(size);
      const { jpeg, ...rest } = await page.evaluate(([j, a]) => window.shot!(j as string, a as Ask), [job, ask] as const);
      return { ...rest, jpeg: jpeg ? Buffer.from(jpeg.slice(jpeg.indexOf(',') + 1), 'base64') : await page.screenshot({ type: 'jpeg', quality: 88, clip: { x: 0, y: 0, ...size } }) };
    } catch (e) { await this.close(); throw new Error((e as Error).message.replace(/^page\.evaluate: (Error: )?/, '').split('\n')[0]); }
    finally { this.#rest = setTimeout(() => void this.close(), REST); this.#rest.unref(); }
  }
  async #open(): Promise<Page> {
    if (this.#page && this.#browser?.isConnected()) return this.#page;
    this.#browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })).catch(() => { throw new Error('Pictures need Edge or Chrome on this PC, and neither could be started.'); });
    this.#page = await this.#browser.newPage();
    await this.#page.goto(new URL('#shot', this.url).href);
    await this.#page.waitForFunction(() => window.shot !== undefined, undefined, { timeout: 30000 });
    return this.#page;
  }
  async close(): Promise<void> { const b = this.#browser; this.#browser = this.#page = null; if (this.#rest) clearTimeout(this.#rest); await b?.close().catch(() => {}); }
}
