// Keeps the catalog up to date by itself: a light look about once a month at what the makers changed, and a full reading once a year. What it reads goes into the
// owner's folder (jobs/_catalog), never into the app, so an update of the app and an update of the catalog cannot overwrite each other. A reading that fails, finds a
// site laid out in a new way or suddenly loses many products changes nothing: the last good catalog stays. Jobs keep their own copies whatever happens here.
//
//   _catalog/state.json            when each maker was looked at, and what was found
//   _catalog/<maker>.json          its products as last read; used instead of the file that came with the app when it is newer
//   _catalog/<maker>.known.gz      what was read of each page, so that only changed pages are asked for again
//   _catalog/<maker>.part.gz       a reading that is not finished; the next one goes on from it
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { faults, readCatalog, type CatalogFile } from '../../src/core/catalog.ts';
import { difference, type Difference } from '../../src/core/news.ts';
import { middleColor } from './daltile.ts';
import type { Known, Maker } from './makers.ts';
import { politePages, readSitemap, Refused, Unreachable, webGet, type Get, type Pages } from './polite.ts';
import { catalogText } from './write.ts';

/** Days from one light look to the next, and from one full reading to the next. */
export const LIGHT = 30, FULL = 365;
/** So many names of what changed are kept to show. */
const NAMES = 60;

export type Found = { /** Pages the site has added, changed or taken away since they were read. */ fresh: number; changed: number; gone: number };
type Kept = {
  /** Days, empty for never. */ looked: string; full: string; found: Found | null; /** The last change that was taken in. */ taken: ({ on: string; counts: { fresh: number; gone: number; changed: number } } & Difference) | null;
  /** Why the last try changed nothing, in words. */ problem: string;
};
type Sheet = { /** The day the file was changed on its site after it was read, or empty. */ changed: string; mark: string; /** The site does not let a program ask. */ closed?: true; gone?: true };
type State = { on: boolean; makers: Record<string, Kept>; sheets: Record<string, Sheet>; /** When the sheets and pages of all the other makers were asked about. */ sheetsLooked: string };
export type MakerState = Kept & { id: string; name: string; items: number; read: string; nextLook: string; nextFull: string; /** What is being done now. */ busy: { what: 'looking' | 'reading'; done: number; of: number } | null };
export type OtherState = { maker: string; sheets: number; read: string; /** Titles and addresses of what changed on the maker's or seller's site since. */ changed: { title: string; url: string; on: string }[]; gone: number; closed: number };
export type KeeperState = { on: boolean; makers: MakerState[]; others: OtherState[]; sheetsLooked: string; nextSheets: string; sheetsBusy: { done: number; of: number } | null };
export type Files = { name: string; file: CatalogFile }[];

const SHIPPED = fileURLToPath(new URL('known/', import.meta.url));
const later = (day: string, days: number) => day && new Date(Date.parse(`${day}T12:00:00Z`) + days * 864e5).toISOString().slice(0, 10), newest = (f: CatalogFile) => f.sources.reduce((d, s) => s.read > d ? s.read : d, '');
const count = (f: CatalogFile) => f.products.reduce((n, p) => n + p.items.length, 0);
const put = (file: string, data: string | Uint8Array) => { writeFileSync(`${file}.new`, data); renameSync(`${file}.new`, file); };
const pack = (known: Record<string, Known>) => gzipSync(JSON.stringify(known)), unpack = (file: string) => JSON.parse(gunzipSync(readFileSync(file)).toString('utf8')) as Record<string, Known>;

/** The newer of what came with the app and what the owner's app has read since. An unreadable file of the owner's folder is passed over. */
export function currentFile(folder: string | null, name: string, bundled: CatalogFile | null): CatalogFile | null {
  const at = folder && join(folder, name); if (!at || !existsSync(at)) return bundled;
  try { const own = readCatalog(JSON.parse(readFileSync(at, 'utf8'))); return !bundled || newest(own) >= newest(bundled) ? own : bundled; } catch { return bundled; }
}

export class Keeper {
  readonly folder: string; #makers: Maker[]; #get: Get; #now: () => string; #pause: number; #sleep?: (ms: number) => Promise<void>; #tell: () => void; #bundled: () => Files; #shipped: string;
  #state: State; #busy = new Map<string, MakerState['busy']>(); #sheets: { done: number; of: number } | null = null; #stopped = false; #line: Promise<unknown> = Promise.resolve(); #timers: NodeJS.Timeout[] = [];
  constructor({ folder, makers, bundled, get = webGet, now = () => new Date().toISOString().slice(0, 10), pause = 1500, sleep, tell = () => {}, shipped = SHIPPED }: {
    folder: string; makers: Maker[]; /** The files that came with the app. */ bundled: () => Files; get?: Get; now?: () => string; pause?: number; sleep?: (ms: number) => Promise<void>; /** Something changed that a window shows. */ tell?: () => void; shipped?: string;
  }) {
    this.folder = folder; this.#makers = makers; this.#bundled = bundled; this.#get = get; this.#now = now; this.#pause = pause; this.#sleep = sleep; this.#tell = tell; this.#shipped = shipped;
    let state: Partial<State> = {}; try { state = JSON.parse(readFileSync(join(folder, 'state.json'), 'utf8')); } catch { /* the first time, or a file somebody damaged: it only holds dates */ }
    this.#state = { on: state.on ?? true, makers: state.makers ?? {}, sheets: state.sheets ?? {}, sheetsLooked: state.sheetsLooked ?? '' };
  }
  #save(): void { mkdirSync(this.folder, { recursive: true }); put(join(this.folder, 'state.json'), `${JSON.stringify(this.#state, null, 1)}\n`); this.#tell(); }
  #maker(id: string): Maker { const m = this.#makers.find(m => m.id === id); if (!m) throw new Error(`There is no reader for “${id}”. There are: ${this.#makers.map(m => m.id).join(', ')}.`); return m; }
  file(id: string): CatalogFile | null { return currentFile(this.folder, `${id}.json`, this.#bundled().find(f => f.name === `${id}.json`)?.file ?? null); }
  #known(id: string): Record<string, Known> { for (const at of [join(this.folder, `${id}.known.gz`), join(this.#shipped, `${id}.json.gz`)]) if (existsSync(at)) try { return unpack(at); } catch { /* the next one */ } return {}; }
  /** What came with the app counts as read on the day it was. */
  #kept(id: string): Kept { const file = this.file(id), read = file ? newest(file) : ''; return this.#state.makers[id] ?? { looked: read, full: read, found: null, taken: null, problem: '' }; }

  state(): KeeperState {
    const makers = this.#makers.map((m): MakerState => { const k = this.#kept(m.id), f = this.file(m.id); return { ...k, id: m.id, name: m.name, items: f ? count(f) : 0, read: f ? newest(f) : '', nextLook: later(k.looked, LIGHT), nextFull: later(k.full, FULL), busy: this.#busy.get(m.id) ?? null }; });
    const by = new Map<string, OtherState>();
    for (const { maker, source } of this.#others()) {
      const o = by.get(maker) ?? by.set(maker, { maker, sheets: 0, read: '', changed: [], gone: 0, closed: 0 }).get(maker)!, s = this.#state.sheets[source.url]; o.sheets++; if (source.read > o.read) o.read = source.read;
      if (s?.changed && s.changed > source.read) o.changed.push({ title: source.title, url: source.url, on: s.changed }); if (s?.gone) o.gone++; if (s?.closed) o.closed++;
    }
    const looked = this.#state.sheetsLooked || [...by.values()].reduce((d, o) => o.read > d ? o.read : d, '');
    return { on: this.#state.on, makers, others: [...by.values()].sort((a, b) => b.changed.length - a.changed.length || a.maker.localeCompare(b.maker)), sheetsLooked: this.#state.sheetsLooked, nextSheets: later(looked, LIGHT), sheetsBusy: this.#sheets };
  }
  /** Every page and sheet of the makers without a reader, once, under the maker whose products it tells about. */
  #others(): { maker: string; source: CatalogFile['sources'][number] }[] {
    const seen = new Set<string>();
    return this.#bundled().filter(f => !this.#makers.some(m => `${m.id}.json` === f.name)).flatMap(({ file }) => { const maker = new Map(file.products.flatMap(p => p.proof.map(x => [x.source, p.maker] as const))); return file.sources.flatMap(source => maker.has(source.id) && !seen.has(source.url) && seen.add(source.url) ? [{ maker: maker.get(source.id)!, source }] : []); });
  }
  set on(on: boolean) { this.#state.on = on; this.#save(); }

  /** One thing after another, so that no site is asked twice at once. */
  #next<T>(work: () => Promise<T>): Promise<T> { const mine = this.#line.then(work, work); this.#line = mine.catch(() => {}); return mine; }
  #site() { return politePages({ folder: '', get: async (url, only) => { if (this.#stopped) throw new Refused('The app was closed, so the reading stopped. It goes on the next time.'); return this.#get(url, only); }, pause: this.#pause, today: this.#now(), ...this.#sleep ? { sleep: this.#sleep } : {} }); }

  async #listed(m: Maker, site: Pages) {
    const body = await site.bytes(m.sitemap), listed = body ? m.pages(readSitemap(Buffer.from(body).toString('utf8'))) : [], known = this.#known(m.id), had = Object.keys(known).length;
    if (!listed.length || listed.length < had * 0.7) throw new Error(`${m.name}’s site lists ${listed.length} products where it had ${had}. It may be laid out in a new way, so nothing was changed.`);
    return { listed, known };
  }
  /** Asks only for the list of pages: what is new, changed or gone. */
  look = (id: string): Promise<void> => this.#next(async () => {
    const m = this.#maker(id), was = this.#kept(id); this.#busy.set(id, { what: 'looking', done: 0, of: 1 }); this.#tell();
    try {
      const { listed, known } = await this.#listed(m, this.#site()), now = new Set(listed.map(x => x.url));
      this.#state.makers[id] = { ...was, looked: this.#now(), problem: '', found: { fresh: listed.filter(x => !known[x.url]).length, changed: listed.filter(x => known[x.url] && x.changed > known[x.url].changed).length, gone: Object.keys(known).filter(u => !now.has(u)).length } };
    } catch (e) { this.#state.makers[id] = { ...was, problem: (e as Error).message, ...e instanceof Refused && !this.#stopped ? { looked: this.#now() } : {} }; }
    finally { this.#busy.delete(id); this.#save(); }
  });

  /** Reads what changed, or everything, and takes it in when it holds together. */
  take = (id: string, full = false): Promise<void> => this.#next(async () => {
    const m = this.#maker(id), was = this.#kept(id), partFile = join(this.folder, `${id}.part.gz`), today = this.#now(); mkdirSync(this.folder, { recursive: true });
    this.#busy.set(id, { what: 'reading', done: 0, of: 1 }); this.#tell();
    try {
      const site = this.#site(), { listed, known } = await this.#listed(m, site), before = this.file(id); let part: Record<string, Known> = {}; try { part = unpack(partFile); } catch { /* none, or half written */ }
      // What an unfinished reading of the last two weeks has already read is not asked for again.
      const recent = later(today, -14), done = (x: { url: string; changed: string }) => part[x.url] && part[x.url].read >= recent && part[x.url].changed === x.changed ? part[x.url] : !full && known[x.url] && known[x.url].changed >= x.changed ? known[x.url] : null;
      const next: Record<string, Known> = {}, todo = listed.filter(x => { const k = done(x); if (k) next[x.url] = k; return !k; }), colors = new Map(Object.values({ ...known, ...part }).flatMap(k => k.page?.rows.length && k.color ? [[m.colorKey(k.page), k.color] as const] : [])); let odd = 0, lost = 0, down = 0, inRow = 0;
      for (const [n, { url, changed }] of todo.entries()) {
        let body: Uint8Array | null;
        // One page that answers with an error (there is always one) stays as it was known; several after each other mean that the site is down.
        try { body = await site.bytes(url); inRow = 0; } catch (e) { if (!(e instanceof Unreachable) || ++inRow >= 5) throw e; down++; if (known[url]) next[url] = known[url]; continue; }
        const page = body && m.read(url, Buffer.from(body).toString('utf8')) || null; if (!body) { lost++; continue; }
        if (!page) odd++;
        if (page?.rows.length && page.picture && !colors.has(m.colorKey(page))) { let color: string | null = null; try { const png = await site.bytes(page.picture); color = png && middleColor(png); } catch (e) { if (this.#stopped) throw e; } if (color) colors.set(m.colorKey(page), color); }
        next[url] = part[url] = { changed, read: today, page, color: page?.rows.length ? colors.get(m.colorKey(page)) ?? null : null };
        this.#busy.set(id, { what: 'reading', done: n + 1, of: todo.length });
        if (n % 25 === 24) { put(partFile, pack(part)); this.#tell(); }
        // A site that was built anew answers every page, only not in the way it is read here.
        if (n >= 19 && odd > (n + 1) * 0.3) throw new Error(`${m.name}’s pages are laid out in a new way: ${odd} of ${n + 1} could not be read. The catalog stays as it was until the app learns the new way.`);
      }
      const file = readCatalog(m.build(next)), wrong = faults(file); if (wrong.length) throw new Error(`What was read of ${m.name} does not hold together (${wrong[0]}), so nothing was changed.`);
      if (before && count(file) < count(before) * 0.85) throw new Error(`The new reading of ${m.name} has ${count(file)} items where there were ${count(before)}. That is more than a maker takes off in a year, so nothing was changed.`);
      const d = before ? difference(before, file) : { fresh: [], gone: [], changed: [] }, cut = (l: string[]) => l.slice(0, NAMES);
      put(join(this.folder, `${id}.json`), catalogText(file)); put(join(this.folder, `${id}.known.gz`), pack(next)); rmSync(partFile, { force: true });
      this.#state.makers[id] = { looked: today, full: full ? today : was.full, found: null, problem: [lost && `Pages the site lists that are not there: ${lost}.`, down && `Pages that answered with an error and stay as they were: ${down}.`].filter(Boolean).join(' '), taken: { on: today, counts: { fresh: d.fresh.length, gone: d.gone.length, changed: d.changed.length }, fresh: cut(d.fresh), gone: cut(d.gone), changed: cut(d.changed) } };
    } catch (e) { this.#state.makers[id] = { ...was, problem: (e as Error).message }; }
    finally { this.#busy.delete(id); this.#save(); }
  });

  /** Asks of every page and sheet of the other makers whether it was changed since it was read. It cannot read them again by itself, so it only says so. */
  lookSheets = (): Promise<void> => this.#next(async () => {
    const all = this.#others(), closed = new Set<string>(), site = this.#site(); this.#sheets = { done: 0, of: all.length }; this.#tell();
    try {
      for (const { source } of all) {
        const { url } = source, host = new URL(url).host, had = this.#state.sheets[url]; let now: Sheet = had ?? { changed: '', mark: '' };
        if (closed.has(host)) now = { ...now, closed: true };
        else try {
          const { closed: _, gone: __, ...open } = now, a = await site.about(url), moved = !!open.mark && !!a.mark && a.mark !== open.mark;
          now = a.status === 404 || a.status === 410 ? { ...open, gone: true } : a.status !== 200 ? { ...open, closed: true } : { changed: a.changed && a.changed > source.read ? a.changed : moved && !a.changed ? this.#now() : open.changed, mark: a.mark ?? '' };
        } catch (e) { if (this.#stopped) return; if (e instanceof Refused) { closed.add(host); now = { ...now, closed: true }; } /* a site that is down keeps what was known of it */ }
        this.#state.sheets[url] = now; this.#sheets.done++; if (this.#sheets.done % 20 === 0) this.#tell();
      }
      this.#state.sheetsLooked = this.#now();
    } finally { this.#sheets = null; this.#save(); }
  });

  /** Does what is due, and nothing when it is switched off. */
  async due(): Promise<void> {
    if (!this.#state.on || this.#stopped) return;
    const today = this.#now(), s = this.state();
    for (const m of s.makers) if (m.nextFull <= today) await this.take(m.id, true); else if (m.nextLook <= today) await this.look(m.id);
    if (s.nextSheets && s.nextSheets <= today) await this.lookSheets();
  }
  /** Looks a little after the app was opened, so that opening stays quick, and then every few hours while it stays open. A failed try waits for the next one. */
  start(): void { const go = () => void this.due().catch(() => {}); this.#timers = [setTimeout(go, 60_000), setInterval(go, 6 * 3600_000)]; for (const t of this.#timers) t.unref(); }
  stop(): void { this.#stopped = true; for (const t of this.#timers) clearInterval(t); }
}
