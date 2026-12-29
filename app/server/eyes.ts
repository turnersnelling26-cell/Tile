// Pictures of a job for a program that cannot open the app itself. A browser without a window shows the app's own page for it (src/ui/Shot.tsx).
import { hiddenBrowser } from './browser.ts';
import { cookieName } from './people.ts';
import type { Browser, Page } from 'playwright-core';
import type { Answer, Ask, ModelMade } from '../src/ui/Shot.tsx';

/** The browser is closed when nothing was looked at for this long (ms): it holds memory. */
const REST = 3 * 60 * 1000;
export type Seen = Omit<Answer, 'jpeg'> & { jpeg: Buffer };

export class Eyes {
  readonly url: string;
  #browser: Browser | null = null; #page: Page | null = null; #rest: NodeJS.Timeout | null = null; #line: Promise<unknown> = Promise.resolve();
  readonly #key: () => string | null;
  /** `key`: of this PC (people.ts), for when the app asks who is there. */
  constructor(url: string, key: () => string | null = () => null) { this.url = url; this.#key = key; }

  /** One picture at a time. */
  look(job: string, ask: Ask): Promise<Seen> { const mine = this.#line.then(() => this.#look(job, ask)); this.#line = mine.catch(() => {}); return mine; }
  async #look(job: string, ask: Ask): Promise<Seen> {
    if (process.env.TILE_SITE && ask.what === 'picture') throw new Error('Realistic pictures are made in the app, on a computer with a graphics card: this server has none. Look with the quick 3D view, and let the user make the realistic one in the job.');
    if (this.#rest) clearTimeout(this.#rest);
    try {
      const page = await this.#open(), size = { width: ask.width, height: ask.height };
      await page.setViewportSize(size);
      const { jpeg, ...rest } = await page.evaluate(([j, a]) => window.shot!(j as string, a as Ask), [job, ask] as const);
      return { ...rest, jpeg: jpeg ? Buffer.from(jpeg.slice(jpeg.indexOf(',') + 1), 'base64') : await page.screenshot({ type: 'jpeg', quality: 88, clip: { x: 0, y: 0, ...size } }) };
    } catch (e) { await this.close(); throw new Error((e as Error).message.replace(/^page\.evaluate: (Error: )?/, '').split('\n')[0]); }
    finally { this.#rest = setTimeout(() => void this.close(), REST); this.#rest.unref(); }
  }
  /** The room of a job as a GLB file. */
  model(job: string): Promise<Omit<ModelMade, 'data'> & { data: Buffer }> {
    const mine = this.#line.then(async () => { const { data, ...rest } = await (await this.#open()).evaluate(j => window.model!(j), job); return { ...rest, data: Buffer.from(data, 'base64') }; });
    this.#line = mine.catch(() => {}); return mine;
  }
  /** Pictures of the same size set beside one another, each with its letter and a few words, as one. */
  sheet(cells: { jpeg: Buffer; title: string; /** Its own letter; by its place where it has none. */ letter?: string }[], size: { width: number; height: number }, across: number): Promise<Buffer> { const mine = this.#line.then(() => this.#sheet(cells, size, across)); this.#line = mine.catch(() => {}); return mine; }
  async #sheet(cells: { jpeg: Buffer; title: string; letter?: string }[], { width, height }: { width: number; height: number }, across: number): Promise<Buffer> {
    const page = await this.#open(), made = await page.evaluate(async ([list, w, h, wide]) => {
      const down = Math.ceil(list.length / wide), bar = Math.round(Math.max(26, h * 0.055)), gap = 8, canvas = document.createElement('canvas');
      canvas.width = wide * w + (wide - 1) * gap; canvas.height = down * (h + bar) + (down - 1) * gap;
      const g = canvas.getContext('2d')!; g.fillStyle = '#ffffff'; g.fillRect(0, 0, canvas.width, canvas.height); g.textBaseline = 'middle';
      for (const [n, c] of list.entries()) {
        const image = new Image(); image.src = `data:image/jpeg;base64,${c.jpeg}`; await image.decode();
        const x = (n % wide) * (w + gap), y = Math.floor(n / wide) * (h + bar + gap), letter = c.letter ?? String.fromCharCode(65 + n);
        g.fillStyle = '#1b1d20'; g.fillRect(x, y, w, bar); g.fillStyle = '#ffffff'; g.font = `600 ${Math.round(bar * 0.6)}px system-ui, sans-serif`; g.fillText(letter, x + 10, y + bar / 2);
        g.font = `${Math.round(bar * 0.5)}px system-ui, sans-serif`; let text = c.title; while (text.length > 4 && g.measureText(text).width > w - bar - 24) text = `${text.slice(0, -2).trimEnd()}…`; g.fillText(text, x + bar + 12, y + bar / 2);
        g.drawImage(image, x, y + bar, w, h);
      }
      return canvas.toDataURL('image/jpeg', 0.88);
    }, [cells.map(c => ({ jpeg: c.jpeg.toString('base64'), title: c.title, letter: c.letter })), width, height, across] as const);
    return Buffer.from(made.slice(made.indexOf(',') + 1), 'base64');
  }
  async #open(): Promise<Page> {
    // Asked each time: sign-in may have been turned on since.
    const key = this.#key(), at = new URL(this.url), show = async (page: Page) => { if (key) await page.context().addCookies([{ name: cookieName(Number(at.port)), value: key, url: at.origin, httpOnly: true, sameSite: 'Strict' }]); };
    if (this.#page && this.#browser?.isConnected()) { await show(this.#page); return this.#page; }
    this.#browser = await hiddenBrowser('Pictures need');
    this.#page = await this.#browser.newPage(); await show(this.#page);
    await this.#page.goto(new URL('#shot', this.url).href);
    await this.#page.waitForFunction(() => window.shot !== undefined, undefined, { timeout: 30000 });
    return this.#page;
  }
  async close(): Promise<void> { const b = this.#browser; this.#browser = this.#page = null; if (this.#rest) clearTimeout(this.#rest); await b?.close().catch(() => {}); }
}
