// The jobs kept on this PC: one folder for each, with the job file, a small picture of it, and what it was before.
//
//   jobs/<id>/job.json        the job, the same file as "Save a copy" gives
//   jobs/<id>/picture         for the start page (WebP or JPEG)
//   jobs/<id>/books/          the finished books, one folder for each approval (issues.ts)
//   jobs/<id>/sent/           the papers for the client's approval, and what they answered (issues.ts)
//   jobs/<id>/steps.json      what the AI did, step by step, for those who watch (steps.ts)
//   jobs/<id>/who.json        the names of those who changed it, last and at each earlier version, while sign-in is on
//   jobs/<id>/earlier/        earlier versions, packed; the name says when it was replaced and by whom
//   jobs/removed/<id> <when>  jobs taken off the list: nothing is deleted by the app
//   jobs/materials.json       the user's material library, for all jobs
//   jobs/ratings.json         what the user thinks of the inlay designs, until it is saved beside them
//   jobs/favorites.json       the designs of the library the user marked with a star
//   jobs/learning.json        whether the AI may learn from what customers said, and which jobs are left out
//   jobs/_people/             who may sign in (people.ts)
//   jobs/gallery.json         what the user took out of the gallery
//   jobs/usual.json           the contractor's rates and conditions
//   jobs/ways.json            how the contractor builds: system, boards, grout, trim, by name
//   jobs/kiln.json            the user's own kiln, and how they load and fire it
//   jobs/brands.json          the price lists the user brought, with their prices
//   jobs/earlier/             those as they were at the start of each day they changed
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { rename } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { JOB_ID, newId, readJob, writeJob } from '../src/core/job.ts';
import { readMaterials, writeMaterials } from '../src/core/library.ts';
import { galleryTile, readHidden, roomKind, writeHidden, type GalleryTile, type RoomKind } from '../src/core/gallery.ts';
import { picturesOf } from '../src/share/presentation.ts';
import { readFavorites, writeFavorites } from '../src/core/favorites.ts';
import { readLearning, writeLearning } from '../src/core/taste.ts';
import { readAllRatings, writeAllRatings } from '../src/core/ratings.ts';
import { readUsual, writeUsual } from '../src/core/price.ts';
import { heardOf, type Stand } from '../src/core/answers.ts';
import { openOn } from '../src/core/bills.ts';
import { comingOf, suppliersOf, type Coming } from '../src/core/supply.ts';
import { readWays, writeWays } from '../src/core/ways.ts';
import { readBrands, writeBrands } from '../src/core/brand.ts';
import { readMyKiln, writeMyKiln } from '../src/core/myKiln.ts';

export type Listed = { /** The name of the person who changed it last; empty when that is not known, or was the assistant. */ who: string; id: string; name: string; client: string; surfaces: number; units: 'in' | 'mm'; /** When it was last changed. */ at: string; /** Changes when the picture does; null without one. */ picture: string | null; /** Why it cannot be opened, or empty. */ problem: string; /** Invoices with something still open on them. */ owed: Owed[]; /** The numbers of all its invoices. */ invoices: string[]; /** Orders to suppliers of which something has not come. */ coming: Coming[]; /** Whom its orders went to. */ suppliers: string[]; /** Whether a client's answer or the end of the work is written in it. */ heard: boolean; /** Where it stands with the client: null while it is being drawn, left out while that is not worked out. */ stand?: Stand | null };
export type Owed = { invoice: string; amount: number; due: string | null; currency: string };
/** A design of the gallery: finished pictures first, those of the design as it is now before older ones. */
export type Hung = { id: string; name: string; room: RoomKind; tile: GalleryTile[]; at: string; pictures: { id: string; name: string; width: number; height: number; /** Taken before the design was changed. */ old: boolean }[]; /** The picture of its card, as in `Listed`. */ picture: string | null; /** There is no picture of the room, only the small drawing the app makes for its card. */ drawn: boolean };
export type Version = { version: string; /** When it stopped being the newest. */ at: string; /** Who changed it then: `app` or `mcp`. */ by: string; /** Names of the people who changed it from then until the next version; none without sign-in, and for the assistant. */ who: string[] };
/** Names beside a job. */
type Names = { last: string; versions: Record<string, string[]> };
export type Kept = { id: string; rev: string; text: string };
/** What is kept for all jobs together, and how it is checked before it is. */
const SHARED = { materials: (text: string) => writeMaterials(readMaterials(text)), ratings: (text: string) => writeAllRatings(readAllRatings(text)), usual: (text: string) => writeUsual(readUsual(text)), ways: (text: string) => writeWays(readWays(text)), brands: (text: string) => writeBrands(readBrands(text)), favorites: (text: string) => writeFavorites(readFavorites(text)), kiln: (text: string) => writeMyKiln(readMyKiln(text)), learning: (text: string) => writeLearning(readLearning(text)), gallery: (text: string) => writeHidden(readHidden(text)) };
/** `brands`: price lists the user brought (core/brand.ts). */
export type SharedName = keyof typeof SHARED;
export const SHARED_NAMES = Object.keys(SHARED) as SharedName[];
/** What went wrong, in words for a person, with the HTTP status that goes with it. */
export class StoreError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export const revOf = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 16);
const REMOVED = 'removed', PICTURE = 'picture', EARLIER = 'earlier', WHO = 'who.json';
/** One earlier version is kept for changes that one person makes within this time. */
const TOGETHER = 10 * 60 * 1000;
/** So many of the newest versions are kept, and beyond those the last one of each day. */
const NEWEST = 60;

/** Written beside the file and moved over it, so a power cut cannot leave half a job. Windows refuses for a moment while a virus scanner reads the file. */
export function replace(file: string, data: string | Uint8Array): void {
  const fresh = `${file}.new`;
  writeFileSync(fresh, data); moveSync(fresh, file);
}
/** Whether Windows refused only because something, mostly a virus scanner or the search index, has a file open that was just written. It lets go in a moment. */
const held = (e: unknown) => ['EPERM', 'EACCES', 'EBUSY'].includes((e as NodeJS.ErrnoException).code ?? '');
/** Renames a file or folder, waiting up to half a second for whoever has it open. */
export function moveSync(from: string, to: string): void {
  for (let tries = 0; ; tries++) try { renameSync(from, to); return; } catch (e) { if (tries > 20 || !held(e)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); }
}
/** The same without holding up the server, so it can wait longer: about ten seconds. A folder is refused as long as any one file in it is open. */
export async function move(from: string, to: string): Promise<void> {
  for (let tries = 0; ; tries++) try { await rename(from, to); return; } catch (e) { if (tries >= 40 || !held(e)) throw e; await new Promise(done => setTimeout(done, Math.min(25 * (tries + 1), 300))); }
}

/** A file as it is, or its bytes as base64. */
export type FileIn = { name: string } & ({ text: string; base64?: undefined } | { base64: string; text?: undefined });

export class Store {
  readonly folder: string;
  #seen = new Map<string, { mark: string; listed: Omit<Listed, 'picture' | 'who'> }>();
  /** Who changed a job last, and when an earlier version was last kept for each window that takes part. Two people who work at the same time so make one version each in a
   *  while, and not one with every save. */
  #last = new Map<string, { by: string; kept: Map<string, number> }>();
  #names = new Map<string, Names>();
  constructor(folder: string) { this.folder = folder; mkdirSync(folder, { recursive: true }); }

  /** The folder of a job that is there. */
  dir(id: string): string { this.#file(id); return this.#dir(id); }
  #dir(id: string): string {
    // The id becomes a folder name, so nothing else may pass.
    if (!JOB_ID.test(id) || id === REMOVED) throw new StoreError(400, `“${id}” is not the id of a job.`);
    return join(this.folder, id);
  }
  #file(id: string): string {
    const file = join(this.#dir(id), 'job.json');
    if (!existsSync(file)) throw new StoreError(404, `There is no job with the id “${id}”.`);
    return file;
  }
  /** The text of a job that can be opened again, under the id of its folder. */
  #checked(text: string, id?: string): string {
    try { const job = readJob(text); return writeJob(id === undefined ? job : { ...job, id }); }
    catch (e) { throw new StoreError(422, `Not a job that can be kept. ${(e as Error).message}`); }
  }

  ids(): string[] { return readdirSync(this.folder, { withFileTypes: true }).filter(d => d.isDirectory() && d.name !== REMOVED && JOB_ID.test(d.name) && existsSync(join(this.folder, d.name, 'job.json'))).map(d => d.name); }

  /** Newest first. */
  list(): Listed[] {
    return this.ids().map((id): Listed => {
      const file = this.#file(id), { mtimeMs, size } = statSync(file), mark = `${mtimeMs} ${size}`, had = this.#seen.get(id), shown = join(this.#dir(id), PICTURE);
      const listed = had?.mark === mark ? had.listed : this.#read(id, file, mtimeMs);
      this.#seen.set(id, { mark, listed });
      return { ...listed, who: this.#namesOf(id).last, picture: existsSync(shown) ? String(Math.round(statSync(shown).mtimeMs)) : null };
    }).sort((a, b) => b.at.localeCompare(a.at));
  }
  #hung = new Map<string, { at: string; hung: Omit<Hung, 'picture' | 'drawn'> | null }>();
  /** The jobs with tile in them, as the gallery shows them: newest first, and after them those that nobody took a picture of. */
  gallery(): Hung[] {
    return this.list().flatMap((l): Hung[] => {
      if (l.problem) return [];
      const had = this.#hung.get(l.id); let hung = had?.hung ?? null;
      if (had?.at !== l.at) {
        const job = readJob(readFileSync(this.#file(l.id), 'utf8'));
        hung = job.layers.length ? { id: l.id, name: job.name, room: roomKind(job), tile: galleryTile(job), at: l.at, pictures: picturesOf(job).sort((a, b) => Number(b.current) - Number(a.current)).map(({ picture: p, current }) => ({ id: p.id, name: p.name, width: p.width, height: p.height, old: !current })) } : null;
        this.#hung.set(l.id, { at: l.at, hung });
      }
      // The app draws its cards as WebP; a picture somebody took through the tools is a JPEG.
      const card = hung && !hung.pictures.length ? this.picture(l.id) : null;
      return hung ? [{ ...hung, picture: l.picture, drawn: !hung.pictures.length && (!card || pictureType(card) === 'image/webp') }] : [];
    }).sort((a, b) => Number(a.drawn) - Number(b.drawn));
  }
  /** One finished picture of a job. */
  finished(id: string, picture: string): Buffer {
    const found = readJob(readFileSync(this.#file(id), 'utf8')).pictures.find(p => p.id === picture);
    if (!found) throw new StoreError(404, 'This job does not have that picture any more.');
    return Buffer.from(found.jpeg.slice(found.jpeg.indexOf(',') + 1), 'base64');
  }
  #read(id: string, file: string, time: number): Omit<Listed, 'picture' | 'who'> {
    const at = new Date(time).toISOString();
    try { const job = readJob(readFileSync(file, 'utf8')), { name, client, surfaces, units, currency, bills = [] } = job; return { id, name, client, surfaces: surfaces.length, units, at, problem: '', owed: bills.filter(b => openOn(b) >= 0.005).map(b => ({ invoice: b.name, amount: openOn(b), due: b.due, currency })), invoices: bills.map(b => b.name), coming: comingOf(job), suppliers: suppliersOf([job]), heard: heardOf(job) }; }
    catch (e) { return { id, name: id, client: '', surfaces: 0, units: 'in', at, problem: (e as Error).message, owed: [], invoices: [], coming: [], suppliers: [], heard: false }; }
  }

  #namesOf(id: string): Names {
    let n = this.#names.get(id);
    if (!n) { try { const f = JSON.parse(readFileSync(join(this.#dir(id), WHO), 'utf8')) as Names; n = { last: String(f.last ?? ''), versions: f.versions && typeof f.versions === 'object' ? f.versions : {} }; } catch { n = { last: '', versions: {} }; } this.#names.set(id, n); }
    return n;
  }
  /** Writes down who made a change: with the version kept for it, or with the newest one there is. */
  #by(id: string, who: string, version: string | undefined): void {
    const n = this.#namesOf(id), at = version ?? (who ? this.versions(id)[0]?.version : undefined), had = at ? n.versions[at] ?? [] : [], news = !!who && !!at && !had.includes(who);
    if (n.last === who && !news && !version) return;
    const there = version ? new Set(this.versions(id).map(v => v.version)) : null, versions = Object.fromEntries(Object.entries(n.versions).filter(([v]) => !there || there.has(v))); if (news) versions[at] = [...had, who];
    const next = { last: who, versions }; this.#names.set(id, next);
    if (who || existsSync(join(this.#dir(id), WHO))) replace(join(this.#dir(id), WHO), JSON.stringify(next, null, 1));
  }
  /** Names are read again: files beside the job were put back. */
  forget(id: string): void { this.#names.delete(id); }
  /** The name of the person who changed a job last, or empty. */
  lastWho(id: string): string { return this.#namesOf(id).last; }
  /** Who changed a job last since the app was started, or empty. */
  lastBy(id: string): string { return this.#last.get(id)?.by ?? ''; }
  read(id: string): Kept { const text = readFileSync(this.#file(id), 'utf8'); return { id, rev: revOf(text), text }; }

  /** Keeps a new job. It gets another id when a job here has the same one. */
  create(text: string, by: string, who = ''): Kept {
    const job = readJob(this.#checked(text)), id = existsSync(join(this.folder, job.id)) || job.id === REMOVED ? newId(job.id, [...readdirSync(this.folder), REMOVED]) : job.id, kept = writeJob({ ...job, id });
    mkdirSync(this.#dir(id), { recursive: true });
    replace(join(this.#dir(id), 'job.json'), kept);
    this.#last.set(id, { by, kept: new Map([[by, Date.now()]]) }); this.#names.delete(id); this.#by(id, who, undefined);
    return { id, rev: revOf(kept), text: kept };
  }

  /** Changes a job that is still as the writer last saw it (`rev`). `keep`: how it is now is kept in any case, because something of it is written over. */
  write(id: string, text: string, rev: string, by: string, who = '', keep = false): Kept & { /** The version that holds how it was before, when one was kept. */ was?: string } {
    const file = this.#file(id), before = readFileSync(file, 'utf8');
    if (revOf(before) !== rev) throw new StoreError(409, 'The job was changed by someone else in the meantime. Read it again, then make the change.');
    const next = this.#checked(text, id);
    if (next === before) return { id, rev, text: before };
    const last = this.#last.get(id), now = Date.now(), own = by.startsWith('mcp'), kept = last && !own && !last.by.startsWith('mcp') ? last.kept : new Map<string, number>();
    let was: string | undefined;
    if (own || keep || now - (kept.get(by) ?? -Infinity) > TOGETHER) { was = this.#keep(id, before, by, now); kept.set(by, now); }
    this.#last.set(id, { by, kept });

    replace(file, next); this.#by(id, who, was);
    return { id, rev: revOf(next), text: next, ...was ? { was } : {} };
  }

  #keep(id: string, text: string, by: string, now: number): string {
    const dir = join(this.#dir(id), EARLIER), who = by.split(':')[0].replace(/[^a-z]/g, '') || 'app';
    mkdirSync(dir, { recursive: true });
    // Two changes in the same millisecond must not share a name.
    let time = now, name: string;
    do name = `${new Date(time++).toISOString().replaceAll(':', '-').replace('.', '-')}.${who}.json.gz`; while (existsSync(join(dir, name)));
    replace(join(dir, name), gzipSync(text));
    const all = this.versions(id).slice(NEWEST), days = new Set<string>();
    for (const v of all) { const day = v.at.slice(0, 10); if (days.has(day)) rmSync(join(dir, `${v.version}.json.gz`), { force: true }); days.add(day); }
    return name.replace(/\.json\.gz$/, '');
  }
  /** Newest first. */
  versions(id: string): Version[] {
    this.#file(id);
    const dir = join(this.#dir(id), EARLIER), { versions } = this.#namesOf(id);
    return (existsSync(dir) ? readdirSync(dir) : []).flatMap(f => {
      const m = /^((\d{4}-\d\d-\d\dT\d\d)-(\d\d)-(\d\d)-(\d{3}Z)\.([a-z]+))\.json\.gz$/.exec(f);
      return m ? [{ version: m[1], at: `${m[2]}:${m[3]}:${m[4]}.${m[5]}`, by: m[6], who: versions[m[1]] ?? [] }] : [];
    }).sort((a, b) => b.version.localeCompare(a.version));
  }
  version(id: string, version: string): string {
    if (!this.versions(id).some(v => v.version === version)) throw new StoreError(404, `Job “${id}” has no earlier version “${version}”.`);
    return gunzipSync(readFileSync(join(this.#dir(id), EARLIER, `${version}.json.gz`))).toString('utf8');
  }

  /** Takes a job off the list. Its folder moves to `removed`, where a person can take it back out. */
  remove(id: string): void {
    this.#file(id);
    const to = join(this.folder, REMOVED);
    mkdirSync(to, { recursive: true });
    moveSync(this.#dir(id), join(to, `${id} ${new Date().toISOString().replaceAll(':', '-').replace('.', '-')}`));
    this.#seen.delete(id); this.#last.delete(id); this.#names.delete(id);
  }

  #sharedFile(name: string): string { if (!Object.hasOwn(SHARED, name)) throw new StoreError(404, `Nothing is kept as “${name}”.`); return join(this.folder, `${name}.json`); }
  /** As it is in the folder, also when it cannot be read. Text null and an empty `rev` when there is none yet. */
  shared(name: string): { text: string | null; rev: string } { const f = this.#sharedFile(name), text = existsSync(f) ? readFileSync(f, 'utf8') : null; return { text, rev: text === null ? '' : revOf(text) }; }
  /** Changes it when it is still as the writer last saw it. */
  setShared(name: string, text: string, rev: string): { rev: string } {
    const file = this.#sharedFile(name), before = this.shared(name), check = SHARED[name as SharedName];
    if (before.rev !== rev) throw new StoreError(409, 'It was changed by someone else in the meantime. Read it again, then make the change.');
    let next: string;
    try { next = check(text); } catch (e) { throw new StoreError(422, `Not something that can be kept. ${(e as Error).message}`); }
    if (next === before.text) return { rev };
    if (before.text !== null) {
      const readable = (() => { try { check(before.text); return true; } catch { return false; } })(), now = new Date().toISOString(), dir = join(this.folder, EARLIER);
      // The first change of a day keeps what was there, and one that replaces something damaged always does.
      const old = join(dir, readable ? `${name} ${now.slice(0, 10)}.json` : `${name} ${now.replaceAll(':', '-').replace('.', '-')} unreadable.json`);
      mkdirSync(dir, { recursive: true });
      if (!existsSync(old)) replace(old, before.text);
    }
    replace(file, next);
    return { rev: revOf(next) };
  }

  picture(id: string): Buffer | null { this.#file(id); const f = join(this.#dir(id), PICTURE); return existsSync(f) ? readFileSync(f) : null; }
  setPicture(id: string, data: Uint8Array): void {
    this.#file(id);
    if (!pictureType(data)) throw new StoreError(422, 'Not a WebP, JPEG or PNG picture.');
    replace(join(this.#dir(id), PICTURE), data);
  }

  /** Writes finished files of a job, such as its package, into a folder of their own beside it. Returns where they are. */
  setFiles(id: string, folder: string, files: FileIn[]): string {
    this.#file(id);
    if (!MADE.test(folder) || OWN.includes(folder) || files.some(f => !FILE.test(f.name))) throw new StoreError(400, 'Not a name for a file here.');
    const dir = join(this.#dir(id), folder);
    mkdirSync(dir, { recursive: true });
    for (const f of files) {
      replace(join(dir, f.name), f.text ?? Buffer.from(f.base64!, 'base64'));
      // Until 2026-12-25 these papers were web pages. One beside its PDF would be an older version of the same paper.
      if (f.name.endsWith('.pdf')) rmSync(join(dir, f.name.replace(/pdf$/, 'html')), { force: true });
    }
    return dir;
  }
  /** The finished files of a job, by folder: all of them, with nothing a person has not been given to open. */
  files(id: string): { folder: string; name: string; size: number; at: string }[] {
    this.#file(id); const dir = this.#dir(id);
    return readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory() && MADE.test(d.name) && !OWN.includes(d.name)).flatMap(d => readdirSync(join(dir, d.name), { withFileTypes: true }).filter(f => f.isFile() && FILE.test(f.name)).map(f => { const s = statSync(join(dir, d.name, f.name)); return { folder: d.name, name: f.name, size: s.size, at: s.mtime.toISOString() }; })).sort((a, b) => b.at.localeCompare(a.at) || a.name.localeCompare(b.name));
  }
  file(id: string, folder: string, name: string): Buffer {
    this.#file(id); const at = join(this.#dir(id), folder, name);
    if (!MADE.test(folder) || OWN.includes(folder) || !FILE.test(name) || !existsSync(at)) throw new StoreError(404, 'There is no such file.');
    return readFileSync(at);
  }
}
/** Names of folders beside a job and of files in them; `OWN` are kept in other ways. */
const MADE = /^[a-z][a-z-]{0,30}$/, FILE = /^[a-z0-9][a-z0-9-]*\.[a-z]{2,4}$/, OWN = [EARLIER, PICTURE, 'books', 'sent'];

/** What kind of picture the first bytes say it is. */
export function pictureType(b: Uint8Array): string | null {
  const text = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  return b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : text(1, 4) === 'PNG' ? 'image/png' : text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP' ? 'image/webp' : null;
}
