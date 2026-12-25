// The books of a job. When the client's approval of the whole design is written down, the app makes the book by itself, from the job exactly as it was in that moment:
//
//   jobs/<id>/books/<number>/issue.json          who approved, when, which version, and the files with their pages
//   jobs/<id>/books/<number>/job.json            the job as it was approved, with its pictures
//   jobs/<id>/books/<number>/<job>-book-….pdf    the complete book, and the copies for client, installer and buyer
//
// A finished book is never changed. A later approval, or a change order the client agreed to, makes the next number, which says what is different since the one before.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { newId, readJob, writeJob, type Job } from '../src/core/job.ts';
import { approvalNow, COPIES, type Issue, type Shelf } from '../src/core/issue.ts';
import { agreements } from '../src/core/marks.ts';
import { dateWords } from '../src/core/orders.ts';
import { bookHtml, type Edition } from '../src/share/book.ts';
import { stamped, versionOf } from '../src/share/stamp.ts';
import { catalog } from './catalog.ts';
import { Eyes } from './eyes.ts';
import { pagesIn } from './papers.ts';
import type { Press } from './press.ts';
import { pictured } from './shown.ts';
import { replace, StoreError, type Store } from './store.ts';

/** What only a person writes down: what the client approved, what they said to a change order, and what was paid. */
const saidBy = (job: Job) => JSON.stringify([job.approvals, (job.orders ?? []).filter(o => o.state !== 'waiting').map(o => [o.id, o.state, o.settled]), (job.bills ?? []).filter(b => b.paid.length).map(b => [b.id, b.paid])]);
export const sameWord = (a: Job, b: Job): boolean => saidBy(a) === saidBy(b);
/** Whether a program would write any of it. What cannot be read is refused elsewhere, in better words. */
export function speaksFor(before: string | null, text: string): boolean { try { const now = readJob(text); return before === null ? now.approvals.length > 0 : !sameWord(readJob(before), now); } catch { return false; } }

export class Issues {
  readonly #store: Store; readonly #tell: (id: string) => void; readonly #press: Pick<Press, 'print'>; readonly #eyes: () => Eyes;
  #seen: Eyes | null = null; #line: Promise<unknown> = Promise.resolve(); #working = new Set<string>(); #ended = false;
  constructor(store: Store, tell: (id: string) => void, press: Pick<Press, 'print'>, url: () => string) { this.#store = store; this.#tell = tell; this.#press = press; this.#eyes = () => this.#seen ??= new Eyes(url()); }

  #dir = (id: string, number?: number) => join(this.#store.dir(id), 'books', ...number === undefined ? [] : [String(number)]);
  #write(id: string, i: Issue): void { replace(join(this.#dir(id, i.number), 'issue.json'), JSON.stringify(i, null, 2) + '\n'); this.#tell(id); }
  /** Newest first. */
  list(id: string): Shelf {
    const folder = this.#dir(id), issues = (existsSync(folder) ? readdirSync(folder) : []).filter(n => /^\d{1,4}$/.test(n)).flatMap((n): Issue[] => { try { return [JSON.parse(readFileSync(join(folder, n, 'issue.json'), 'utf8')) as Issue]; } catch { return []; } }).sort((a, b) => b.number - a.number);
    // One that was being made when the app stopped will not go on by itself.
    return { folder, issues: issues.map(i => i.state === 'making' && !this.#working.has(`${id}/${i.number}`) ? { ...i, state: 'failed', problem: 'Tile was stopped while it was making this book.' } : i) };
  }
  /** One of the finished files. */
  file(id: string, number: string, name: string): Buffer {
    const issue = this.list(id).issues.find(i => String(i.number) === number && i.state === 'ready');
    if (!issue?.files.some(f => f.name === name)) throw new StoreError(404, 'There is no such book.');
    return readFileSync(join(this.#dir(id, issue.number), name));
  }
  get busy(): boolean { return this.#working.size > 0; }

  /** After a job was written: a yes that is new, and that the whole design still answers to, gets its book. */
  after(id: string, before: string, text: string): void {
    let was: Job; try { was = readJob(before); } catch { return; }
    const now = readJob(text), old = new Set(agreements(was).map(a => a.id)), fresh = agreements(now).filter(a => !old.has(a.id));
    if (fresh.length && fresh.some(a => a.id === approvalNow(now)?.id)) this.make(id);
  }
  /** Makes the book of the job as it is now, which has to be approved. The same approval gets one book: a second call makes one that failed again. */
  make(id: string): Issue {
    const job = readJob(this.#store.read(id).text), yes = approvalNow(job); if (!yes) throw new StoreError(409, 'The design as it is now is not approved. Approve it first.');
    const { issues } = this.list(id), same = issues.find(i => i.agreement === yes.id);
    if (same && same.state !== 'failed') return same;
    const last = issues.find(i => i.state === 'ready') ?? null, number = same?.number ?? (issues[0]?.number ?? 0) + 1;
    const issue: Issue = { number, agreement: yes.id, by: yes.by, on: yes.on, version: versionOf(job), made: null, state: 'making', problem: '', files: [] }, key = `${id}/${number}`;
    rmSync(this.#dir(id, number), { recursive: true, force: true }); mkdirSync(this.#dir(id, number), { recursive: true });
    replace(join(this.#dir(id, number), 'job.json'), writeJob(job));
    this.#working.add(key); this.#write(id, issue);
    this.#line = this.#line.then(() => this.#print(id, issue, job, last)).catch(e => { if (this.#ended) return; try { this.#write(id, { ...issue, state: 'failed', problem: (e as Error).message }); } catch { /* the job was taken off the list meanwhile */ } }).finally(() => { this.#working.delete(key); if (!this.#ended) this.#tell(id); });
    return issue;
  }
  async #print(id: string, issue: Issue, job: Job, last: Issue | null): Promise<void> {
    const dir = this.#dir(id, issue.number), shown = await pictured(job, this.#eyes()), day = dateWords(issue.on), files: Issue['files'] = [], c = catalog();
    if (shown !== job) replace(join(dir, 'job.json'), writeJob(shown));
    const edition: Edition = { number: issue.number, before: last && { number: last.number, by: last.by, on: last.on, job: readJob(readFileSync(join(this.#dir(id, last.number), 'job.json'), 'utf8')) } };
    for (const copy of COPIES) {
      if (this.#ended) throw new Error('Tile was stopped.');
      const pdf = await this.#press.print(stamped(bookHtml(shown, day, { catalog: c, reader: copy, edition }), shown, day)), name = `${newId(job.name, []).slice(0, 60)}-book-${issue.number}${copy === 'complete' ? '' : `-${copy}`}.pdf`;
      if (this.#ended) return;
      replace(join(dir, name), pdf); files.push({ copy, name, pages: pagesIn(pdf) }); this.#write(id, { ...issue, files });
    }
    this.#working.delete(`${id}/${issue.number}`);
    this.#write(id, { ...issue, state: 'ready', files, made: new Date().toISOString() });
  }
  /** Waits for what is being made. */
  done = async (): Promise<void> => { await this.#line; };
  async close(): Promise<void> { this.#ended = true; await this.#seen?.close(); }
}
