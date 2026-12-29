// Copies of the jobs in a second place, made by themselves, and the way back from them. The user chooses the place, such as another disk or a synced folder. Until then they
// go into a folder beside the jobs: that helps when a job is spoiled, not when the disk fails, and the start page says so.
//
//   <folder>/Tile copies/<this PC>/<day>/<job>/job.json, picture     every job as it was, a plain job file that the app opens by itself
//   <folder>/Tile copies/<this PC>/<day>/<job>/books, sent, who.json the finished books, the papers with what clients answered, and who changed it
//   <folder>/Tile copies/<this PC>/<day>/materials.json ...          the user's library, ratings, rates and ways
//   <folder>/Tile copies/<this PC>/<day>/tile-copy.json              what is in it, with a sum of each file
//
// Left out: videos of scans, and the earlier versions of jobs, which are many and large. A copy is written beside its place and read back before it takes it, so
// a disk pulled out half way leaves the last good one. Nothing in the jobs folder is ever overwritten from a copy: a job that is brought back becomes a job of its own.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { dirname, isAbsolute, join, parse, resolve, sep } from 'node:path';
import { JOB_ID, readJob, writeJob } from '../src/core/job.ts';
import { move, replace, SHARED_NAMES, StoreError, type SharedName, type Store } from './store.ts';

const FOLDER = 'Tile copies', LIST = 'tile-copy.json', DAY = /^\d{4}-\d\d-\d\d$/, PC = /^[A-Za-z0-9][\w-]{0,62}$/;
/** So many days are kept, and beyond those the newest of each month. */
const DAYS = 14;
/** After a change, a new copy is made when the last one is at least this old. */
const HOUR = 60 * 60 * 1000;
type Listing = { kind: 'tile-copy'; at: string; /** Changes when anything does that belongs in it. */ mark: string; jobs: { id: string; name: string; client: string }[]; files: Record<string, string> };
export type CopyPlace = { path: string; words: string };
export type CopyState = { /** Where they go; null until the user has chosen. */ to: string | null; /** When the last one was made. */ last: string | null; jobs: number; /** Whether something changed since. */ behind: boolean;
  /** Why the last try failed, for a person. */ problem: string; busy: boolean; /** On the disk the jobs are on, and in no folder that is known to be synced. */ sameDisk: boolean; /** Nobody has chosen a place, so they go beside the jobs. */ beside: boolean; /** Places on this PC that would do. */ places: CopyPlace[] };
export type CopyListed = { /** To ask for it by. */ copy: string; pc: string; day: string; at: string; /** Of this PC. */ here: boolean; jobs: Listing['jobs']; shared: string[] };
export type BroughtBack = { jobs: { id: string; name: string }[]; shared: string[]; /** What was not taken, and why. */ left: string[] };

/** What is kept beside a job for good: finished books, and the papers a client answered. */
const PAPERS = ['books', 'sent'], PAPER = /^[a-z0-9][a-z0-9-]*\.(json|pdf)$/, BESIDE_JOB = /^(who\.json|(books|sent)\/\d{1,4}\/[a-z0-9][a-z0-9-]*\.(json|pdf))$/;
const sum = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
const dayOf = (t: Date) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
const within = (inner: string, outer: string) => { const [a, b] = [inner, outer].map(p => resolve(p).toLowerCase() + sep); return a.startsWith(b); };
const synced = (): string[] => [...new Set(['OneDrive', 'OneDriveConsumer', 'OneDriveCommercial'].flatMap(k => process.env[k] ?? []))].filter(p => existsSync(p));
/** Which copies stay: the newest days, and before them the newest of each month. */
export function staying(days: string[]): Set<string> {
  const all = days.toSorted().reverse(), months = new Map<string, string>();
  for (const d of all.slice(DAYS)) if (!months.has(d.slice(0, 7))) months.set(d.slice(0, 7), d);
  return new Set([...all.slice(0, DAYS), ...months.values()]);
}

export class Copies {
  readonly #store: Store; readonly #tell: () => void; readonly #now: () => Date; readonly #pc: string; readonly #settings: string;
  readonly #beside: string | null; #to: string | null = null; #version = ''; #last: { at: string; mark: string; jobs: number } | null = null; #problem = ''; #work: Promise<void> | null = null; #timers: NodeJS.Timeout[] = [];
  constructor(store: Store, tell: () => void = () => {}, { now = () => new Date(), pc = hostname(), beside = null }: { now?: () => Date; pc?: string; /** Where they go until the user has said something. */ beside?: string | null } = {}) {
    this.#beside = beside; this.#to = beside;
    this.#store = store; this.#tell = tell; this.#now = now; this.#pc = pc.replace(/[^\w-]/g, '-').replace(/^[^A-Za-z0-9]+/, '').slice(0, 63) || 'PC'; this.#settings = join(store.folder, '_copies.json');
    try { const s = JSON.parse(readFileSync(this.#settings, 'utf8')); if (typeof s.to === 'string' || s.to === null) this.#to = s.to; if (typeof s.version === 'string') this.#version = s.version; if (typeof s.last?.at === 'string' && typeof s.last.mark === 'string') this.#last = { at: s.last.at, mark: s.last.mark, jobs: Number(s.last.jobs) || 0 }; } catch { /* nothing chosen yet */ }
  }
  #save() { replace(this.#settings, JSON.stringify({ kind: 'tile-copies', to: this.#to, last: this.#last, version: this.#version }, null, 2) + '\n'); }
  #own = (to = this.#to!) => join(to, FOLDER, this.#pc);

  /** What belongs in a copy, by its place in it. */
  #files(): string[] {
    const { folder } = this.#store;
    return [...this.#store.ids().flatMap(id => [`${id}/job.json`, `${id}/picture`, `${id}/who.json`, ...PAPERS.flatMap(p => { const at = join(folder, id, p); return (existsSync(at) ? readdirSync(at) : []).filter(n => /^\d{1,4}$/.test(n)).flatMap(n => readdirSync(join(at, n)).filter(f => PAPER.test(f)).map(f => `${id}/${p}/${n}/${f}`)); })]), ...SHARED_NAMES.map(n => `${n}.json`)].filter(f => existsSync(join(folder, f)));
  }
  #mark(): string { return sum(Buffer.from(this.#files().sort().map(f => { const { mtimeMs, size } = statSync(join(this.#store.folder, f)); return `${f} ${mtimeMs} ${size}`; }).join('\n'))); }
  #behind(): boolean { try { return this.#files().length > 0 && this.#mark() !== this.#last?.mark; } catch { return true; } }

  state(): CopyState {
    const to = this.#to, home = resolve(this.#store.folder), sync = synced(), disk = parse(home).root.toLowerCase(), places: CopyPlace[] = sync.map(path => ({ path, words: 'OneDrive: also kept online with Microsoft' }));
    if (process.platform === 'win32') for (const l of 'DEFGHIJKLMNOPQRSTUVWXYZ') { const path = `${l}:\\`; if (path.toLowerCase() !== disk && existsSync(path)) places.push({ path, words: `Disk ${l}:` }); }
    return { to, last: this.#last?.at ?? null, jobs: this.#last?.jobs ?? 0, behind: this.#behind(), problem: this.#problem, busy: this.#work !== null, sameDisk: to !== null && parse(resolve(to)).root.toLowerCase() === disk && !sync.some(s => within(to, s)), beside: to !== null && to === this.#beside, places };
  }

  /** Chooses the place, or none. Copies made before stay where they are. */
  set(to: string | null): void {
    if (to !== null) {
      to = to.trim().replace(/^"(.*)"$/, '$1');
      if (!isAbsolute(to) || process.platform === 'win32' && !/^([a-z]:[\\/]|\\\\)/i.test(to)) throw new StoreError(422, 'Give the whole path of the folder, such as D:\\Backup.');
      to = resolve(to);
      if (within(to, this.#store.folder)) throw new StoreError(422, 'That is inside the jobs folder itself. Choose a place on another disk or in a synced folder.');
      if (!existsSync(to) || !statSync(to).isDirectory()) throw new StoreError(422, `There is no folder ${to}. Make it first, or choose another.`);
    }
    if (to !== this.#to) this.#last = null;
    this.#to = to; this.#problem = ''; this.#save(); this.#tell();
  }

  /** Makes a copy now. A second call while one is being made waits for that one. Fails in words; `state` then says why too. */
  run(): Promise<void> {
    if (this.#to === null) return Promise.reject(new StoreError(409, 'No folder for copies is chosen yet.'));
    return this.#work ??= (async () => {
      this.#tell();
      try { await this.#copy(); this.#problem = ''; }
      catch (e) { this.#problem = e instanceof StoreError ? e.message : `The copy could not be made. ${(e as Error).message}`; throw new StoreError(507, this.#problem); }
      finally { this.#work = null; this.#tell(); }
    })();
  }
  async #copy(): Promise<void> {
    const to = this.#to!, own = this.#own(to), from = this.#store.folder, now = this.#now(), mark = this.#mark(), files = this.#files();
    if (to === this.#beside) await mkdir(to, { recursive: true });
    if (!existsSync(to)) throw new StoreError(507, `${to} cannot be reached. Plug the disk in, or choose another place.`);
    if (!files.length) throw new StoreError(409, 'There are no jobs to copy yet.');
    const day = dayOf(now), fresh = join(own, `${day}.new`), place = join(own, day), list: Listing = { kind: 'tile-copy', at: now.toISOString(), mark, jobs: [], files: {} };
    await rm(fresh, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); await mkdir(fresh, { recursive: true });
    for (const f of files) {
      let data: Buffer;
      try { data = await readFile(join(from, f)); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') continue; throw e; } // taken off the list a moment ago
      const at = join(fresh, f); await mkdir(resolve(at, '..'), { recursive: true }); await writeFile(at, data);
      if (sum(await readFile(at)) !== sum(data)) throw new StoreError(507, `${at} did not come out as it was written. The disk may be failing.`);
      list.files[f] = sum(data);
      // A job that cannot be opened is copied all the same: a later version of the app may be able to.
      if (/^[^/]+\/job\.json$/.test(f)) { const id = f.split('/')[0]; try { const { name, client } = readJob(data.toString('utf8')); list.jobs.push({ id, name, client }); } catch { list.jobs.push({ id, name: id, client: '' }); } }
    }
    await writeFile(join(fresh, LIST), JSON.stringify(list, null, 2) + '\n');
    const old = join(own, `${day}.old`); await rm(old, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    if (existsSync(place)) await move(place, old);
    try { await move(fresh, place); } catch (e) { if (existsSync(old)) await move(old, place); throw e; }
    await rm(old, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    this.#last = { at: list.at, mark, jobs: list.jobs.length }; this.#save();
    // Only folders that this app made and that have its list in them are ever deleted.
    const days = (await readdir(own, { withFileTypes: true })).filter(d => d.isDirectory() && DAY.test(d.name) && existsSync(join(own, d.name, LIST))).map(d => d.name), keep = staying(days);
    for (const d of days) if (!keep.has(d) && d !== day) await rm(join(own, d), { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }

  async #listing(pc: string, day: string): Promise<Listing | null> {
    try { const l = JSON.parse(await readFile(join(this.#to!, FOLDER, pc, day, LIST), 'utf8')) as Listing; return l.kind === 'tile-copy' && Array.isArray(l.jobs) && typeof l.files === 'object' && l.files ? l : null; } catch { return null; }
  }
  /** All copies in the chosen place, newest first, those of other PCs too. */
  async list(): Promise<CopyListed[]> {
    if (this.#to === null) return [];
    const root = join(this.#to, FOLDER), out: CopyListed[] = [];
    if (this.#to === this.#beside) mkdirSync(this.#to, { recursive: true });
    if (!existsSync(this.#to)) throw new StoreError(507, `${this.#to} cannot be reached. Plug the disk in, or choose another place.`);
    if (!existsSync(root)) return [];
    for (const pc of await readdir(root)) if (PC.test(pc) && (await stat(join(root, pc))).isDirectory()) for (const day of await readdir(join(root, pc))) if (DAY.test(day)) {
      const l = await this.#listing(pc, day);
      if (l) out.push({ copy: `${pc}/${day}`, pc, day, at: String(l.at), here: pc === this.#pc, jobs: l.jobs.filter(j => JOB_ID.test(j.id)).map(({ id, name, client }) => ({ id, name: String(name), client: String(client) })), shared: SHARED_NAMES.filter(n => l.files[`${n}.json`]) });
    }
    return out.sort((a, b) => b.at.localeCompare(a.at));
  }

  /** Brings jobs back, or everything. A job that is here already is left alone, and the one from the copy stands beside it under a name that says so. The library, rates and
   *  ways only come back where there are none. */
  async bringBack(copy: string, jobs: string[] | null, by: string, who = ''): Promise<BroughtBack> {
    const [pc = '', day = '', more] = copy.split('/'), l = this.#to !== null && more === undefined && PC.test(pc) && DAY.test(day) ? await this.#listing(pc, day) : null;
    if (!l) throw new StoreError(404, `There is no copy “${copy}”.`);
    const from = join(this.#to!, FOLDER, pc, day), out: BroughtBack = { jobs: [], shared: [], left: [] }, wanted = jobs ?? l.jobs.map(j => j.id), none = wanted.find(id => !JOB_ID.test(id) || !l.files[`${id}/job.json`]);
    if (none !== undefined) throw new StoreError(404, `There is no job “${none}” in the copy of ${day}.`);
    for (const id of wanted) {
      try {
        const data = await readFile(join(from, id, 'job.json')); if (sum(data) !== l.files[`${id}/job.json`]) { out.left.push(`${id}: the file in the copy was changed or damaged after it was made.`); continue; }
        const job = readJob(data.toString('utf8')), text = writeJob(job), same = existsSync(join(this.#store.folder, id, 'job.json'));
        if (same && this.#store.read(id).text === text) { out.left.push(`${job.name}: it is here already, exactly like this.`); continue; }
        const made = this.#store.create(writeJob(same ? { ...job, name: `${job.name} (copy of ${day})` } : job), by, who), picture = join(from, id, 'picture');
        if (l.files[`${id}/picture`]) try { this.#store.setPicture(made.id, await readFile(picture)); } catch { /* the app makes a new one */ }
        // Books and answers belong to the job they were made from, so they only come back with that one.
        if (!same && made.id === id) for (const [f, was] of Object.entries(l.files)) if (f.startsWith(`${id}/`) && BESIDE_JOB.test(f.slice(id.length + 1))) try {
          const paper = await readFile(join(from, f)); if (sum(paper) !== was) { out.left.push(`${job.name}: ${f.slice(id.length + 1)} in the copy was changed or damaged after it was made.`); continue; }
          const at = join(this.#store.folder, f); await mkdir(dirname(at), { recursive: true }); replace(at, paper);
        } catch (e) { out.left.push(`${job.name}: ${f.slice(id.length + 1)}. ${(e as Error).message}`); }
        this.#store.forget(made.id);
        out.jobs.push({ id: made.id, name: same ? `${job.name} (copy of ${day})` : job.name });
      } catch (e) { out.left.push(`${id}: ${(e as Error).message}`); }
    }
    if (jobs === null) for (const n of SHARED_NAMES) if (l.files[`${n}.json`]) {
      try {
        const data = await readFile(join(from, `${n}.json`)); if (sum(data) !== l.files[`${n}.json`]) { out.left.push(`${n}: the file in the copy was changed or damaged after it was made.`); continue; }
        const { text, rev } = this.#store.shared(n), words = SHARED_WORDS[n];
        if (text === data.toString('utf8')) continue;
        if (text !== null) { out.left.push(`${words}: there is one here already, so it was left alone.`); continue; }
        this.#store.setShared(n, data.toString('utf8'), rev); out.shared.push(n);
      } catch (e) { out.left.push(`${SHARED_WORDS[n]}: ${(e as Error).message}`); }
    }
    return out;
  }

  /** Makes one when something changed and the last is an hour old. A place that cannot be reached is tried again the next time. */
  async due(): Promise<void> { if (this.#to !== null && this.#behind() && (!this.#last || this.#now().getTime() - Date.parse(this.#last.at) >= HOUR)) await this.run().catch(() => {}); }
  /** Before a newer version of the app touches the jobs, they are copied as they are. Waits for that a few seconds at most. */
  async before(version: string): Promise<void> {
    if (version === this.#version) return;
    if (this.#to !== null && this.#behind()) await Promise.race([this.run().catch(() => {}), new Promise<void>(done => setTimeout(done, 5000).unref())]);
    if (existsSync(this.#settings)) { this.#version = version; this.#save(); }
  }
  start(): void { this.#timers = [setTimeout(() => void this.due(), 20_000), setInterval(() => void this.due(), 10 * 60_000)]; for (const t of this.#timers) t.unref(); }
  /** The last changes go along when the app stops, if that does not take long. */
  async stop(): Promise<void> {
    this.#timers.forEach(t => { clearTimeout(t); clearInterval(t); });
    if (!this.#timers.length) return;
    this.#timers = [];
    if (this.#to !== null && this.#behind()) await Promise.race([this.run().catch(() => {}), new Promise<void>(done => setTimeout(done, 8000).unref())]);
  }
}
export const SHARED_WORDS: Record<SharedName, string> = { materials: 'Your material library', ratings: 'Your ratings of designs', usual: 'Your rates and conditions', ways: 'Your usual ways', brands: 'Your price lists', favorites: 'Your favorite designs', kiln: 'Your kiln', learning: 'What the AI may learn from', gallery: 'What your gallery shows' };
