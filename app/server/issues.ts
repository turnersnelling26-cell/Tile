// The books of a job. When the client's approval of the whole design is written down, the app makes the book by itself, from the job exactly as it was in that moment:
//
//   jobs/<id>/books/<number>/issue.json          who approved, when, which version, and the files with their pages
//   jobs/<id>/books/<number>/job.json            the job as it was approved, with its pictures
//   jobs/<id>/books/<number>/<job>-book-….pdf    the complete book, and the copies for client, installer and buyer
//
// Before that, “For your approval”: a short paper the client answers at home, with the job that was on it, so that a yes is a yes to exactly that:
//
//   jobs/<id>/sent/<number>/paper.json           which version, when, its pages, and the answer once a person wrote it down
//   jobs/<id>/sent/<number>/job.json             the job as it was on the paper
//   jobs/<id>/sent/<number>/<job>-….pdf          the paper. The app sends it to nobody
//
// A finished book is never changed. A later approval, or a change order the client agreed to, makes the next number, which says what is different since the one before.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { newId, readJob, writeJob, type Job } from '../src/core/job.ts';
import { standOf, type Stand } from '../src/core/answers.ts';
import { recordSave } from '../src/core/approve.ts';
import { answered, approvalNow, askedPrice, COPIES, noPaper, readAnswer, saidYes, sincePaper, type Issue, type Paper, type Shelf } from '../src/core/issue.ts';
import { agreements } from '../src/core/marks.ts';
import { dateWords } from '../src/core/orders.ts';
import { FormatError } from '../src/core/schema.ts';
import { bookHtml, type Edition } from '../src/share/book.ts';
import { forApprovalHtml } from '../src/share/forApproval.ts';
import { stamped, versionOf } from '../src/share/stamp.ts';
import { catalog } from './catalog.ts';
import { Eyes } from './eyes.ts';
import { pagesIn } from './papers.ts';
import type { Press } from './press.ts';
import { pictured } from './shown.ts';
import { replace, StoreError, type Kept, type Listed, type Store } from './store.ts';

/** Today on this PC: 2026-12-25. */
const today = () => new Date().toLocaleDateString('sv');

/** What only a person writes down: what the client approved, what they said to a change order, and what was paid. */
const saidBy = (job: Job) => JSON.stringify([job.approvals, (job.orders ?? []).filter(o => o.state !== 'waiting').map(o => [o.id, o.state, o.settled]), (job.bills ?? []).filter(b => b.paid.length).map(b => [b.id, b.paid])]);
export const sameWord = (a: Job, b: Job): boolean => saidBy(a) === saidBy(b);
/** Whether a program would write any of it. What cannot be read is refused elsewhere, in better words. */
export function speaksFor(before: string | null, text: string): boolean { try { const now = readJob(text); return before === null ? now.approvals.length > 0 : !sameWord(readJob(before), now); } catch { return false; } }

/** The papers of a job, asked for by a program that drives the app. There is nothing in here to answer one with: that is for a person. */
export function papersOf({ url, by }: { url: string; by: string }, id: string) {
  const ask = async (path: string, options: RequestInit = {}) => { const a = await fetch(new URL(`api/jobs/${encodeURIComponent(id)}/sent${path}`, url), { ...options, headers: { 'X-Tile-By': by } }); if (!a.ok) throw new StoreError(a.status, ((await a.json().catch(() => null)) as { error?: string } | null)?.error ?? `The app answered ${a.status}.`); return a; };
  return { make: async () => await (await ask('', { method: 'POST' })).json() as Paper, since: async (n: number) => await (await ask(`/${n}/since`)).json() as string[], file: async (p: Paper) => Buffer.from(await (await ask(`/${p.number}/${encodeURIComponent(p.file)}`)).arrayBuffer()) };
}

export class Issues {
  readonly #store: Store; readonly #tell: (id: string) => void; readonly #press: Pick<Press, 'print'>; readonly #eyes: () => Eyes;
  #seen: Eyes | null = null; #line: Promise<unknown> = Promise.resolve(); #working = new Set<string>(); #ended = false;
  constructor(store: Store, tell: (id: string) => void, press: Pick<Press, 'print'>, url: () => string, key: () => string | null = () => null) { this.#store = store; this.#tell = tell; this.#press = press; this.#eyes = () => this.#seen ??= new Eyes(url(), key); }

  #dir = (id: string, number?: number) => join(this.#store.dir(id), 'books', ...number === undefined ? [] : [String(number)]);
  #write(id: string, i: Issue): void { replace(join(this.#dir(id, i.number), 'issue.json'), JSON.stringify(i, null, 2) + '\n'); this.#tell(id); }
  /** Newest first. */
  list(id: string): Shelf {
    const folder = this.#dir(id), issues = (existsSync(folder) ? readdirSync(folder) : []).filter(n => /^\d{1,4}$/.test(n)).flatMap((n): Issue[] => { try { return [JSON.parse(readFileSync(join(folder, n, 'issue.json'), 'utf8')) as Issue]; } catch { return []; } }).sort((a, b) => b.number - a.number);
    // One that was being made when the app stopped will not go on by itself.
    return { folder, papers: this.#papers(id), sent: this.#paperDir(id), issues: issues.map(i => i.state === 'making' && !this.#working.has(`${id}/${i.number}`) ? { ...i, state: 'failed', problem: 'Ceramic Studio was stopped while it was making this book.' } : i) };
  }
  /** One of the finished files. */
  file(id: string, number: string, name: string): Buffer {
    const issue = this.list(id).issues.find(i => String(i.number) === number && i.state === 'ready');
    if (!issue?.files.some(f => f.name === name)) throw new StoreError(404, 'There is no such book.');
    return readFileSync(join(this.#dir(id, issue.number), name));
  }
  #stands = new Map<string, { mark: string; stand: Stand | null }>();
  /** The jobs of the list, each with where it stands with the client as far as that is known. An approved job is laid out for it, so the list leaves those open that were not asked for yet. */
  stood(jobs: Listed[]): Listed[] { return jobs.map(j => { if (j.problem) return j; const mark = this.#standMark(j.id), had = this.#stands.get(j.id); return had?.mark === mark ? { ...j, stand: had.stand } : !j.heard && !this.#papers(j.id).length ? { ...j, stand: null } : j; }); }
  /** Where one job stands with the client. */
  stand(id: string): Stand | null {
    const mark = this.#standMark(id), had = this.#stands.get(id); if (had?.mark === mark) return had.stand;
    const stand = standOf(readJob(this.#store.read(id).text), this.#papers(id)); this.#stands.set(id, { mark, stand }); return stand;
  }
  #standMark(id: string): string { const s = statSync(join(this.#store.dir(id), 'job.json')); return JSON.stringify([s.mtimeMs, s.size, this.#papers(id).map(p => [p.number, p.state, p.answer?.said])]); }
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
      if (this.#ended) throw new Error('Ceramic Studio was stopped.');
      const pdf = await this.#press.print(stamped(bookHtml(shown, day, { catalog: c, reader: copy, edition }), shown, day)), name = `${newId(job.name, []).slice(0, 60)}-book-${issue.number}${copy === 'complete' ? '' : `-${copy}`}.pdf`;
      if (this.#ended) return;
      replace(join(dir, name), pdf); files.push({ copy, name, pages: pagesIn(pdf) }); this.#write(id, { ...issue, files });
    }
    this.#working.delete(`${id}/${issue.number}`);
    this.#write(id, { ...issue, state: 'ready', files, made: new Date().toISOString() });
  }
  #paperDir = (id: string, number?: number) => join(this.#store.dir(id), 'sent', ...number === undefined ? [] : [String(number)]);
  #papers(id: string): Paper[] {
    const folder = this.#paperDir(id), all = (existsSync(folder) ? readdirSync(folder) : []).filter(n => /^\d{1,4}$/.test(n)).flatMap((n): Paper[] => { try { return [JSON.parse(readFileSync(join(folder, n, 'paper.json'), 'utf8')) as Paper]; } catch { return []; } }).sort((a, b) => b.number - a.number);
    return all.map(p => p.state === 'making' && !this.#working.has(`${id}/paper ${p.number}`) ? { ...p, state: 'failed', problem: 'Ceramic Studio was stopped while it was making this paper.' } : p);
  }
  #writePaper(id: string, p: Paper): void { replace(join(this.#paperDir(id, p.number), 'paper.json'), JSON.stringify(p, null, 2) + '\n'); this.#tell(id); }
  #paper(id: string, number: string): { paper: Paper; job: Job } {
    const paper = this.#papers(id).find(p => String(p.number) === number && p.state === 'ready'); if (!paper) throw new StoreError(404, 'There is no such paper.');
    return { paper, job: readJob(readFileSync(join(this.#paperDir(id, paper.number), 'job.json'), 'utf8')) };
  }
  paperFile(id: string, number: string, name: string): Buffer { const { paper } = this.#paper(id, number); if (paper.file !== name) throw new StoreError(404, 'There is no such paper.'); return readFileSync(join(this.#paperDir(id, paper.number), name)); }
  /** What the job has different from the paper by now. */
  sincePaper(id: string, number: string): string[] { return sincePaper(this.#paper(id, number).job, readJob(this.#store.read(id).text)); }

  /** Makes “For your approval” of the job as it is now. A second call while one is being made gives that one. */
  ask(id: string): Paper {
    const job = readJob(this.#store.read(id).text), no = noPaper(job), old = this.#papers(id); if (no) throw new StoreError(409, no);
    if (old[0]?.state === 'making') return old[0];
    // One that went wrong was never seen by anybody, so its number is used again.
    const number = old[0]?.state === 'failed' ? old[0].number : (old[0]?.number ?? 0) + 1, dir = this.#paperDir(id, number), key = `${id}/paper ${number}`;
    const paper: Paper = { number, version: versionOf(job), on: today(), made: null, state: 'making', problem: '', file: `${newId(job.name, []).slice(0, 60)}-for-approval-${number}.pdf`, pages: 0, total: askedPrice(job), answer: null };
    rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); this.#working.add(key); this.#writePaper(id, paper);
    const make = async () => {
      const shown = await pictured(job, this.#eyes()), day = dateWords(paper.on), pdf = await this.#press.print(stamped(forApprovalHtml(shown, day), shown, day)); if (this.#ended) return;
      replace(join(dir, 'job.json'), writeJob(shown)); replace(join(dir, paper.file), pdf); this.#working.delete(key);
      this.#writePaper(id, { ...paper, state: 'ready', pages: pagesIn(pdf), made: new Date().toISOString() });
    };
    this.#line = this.#line.then(make).catch(e => { if (this.#ended) return; try { this.#writePaper(id, { ...paper, state: 'failed', problem: (e as Error).message }); } catch { /* the job was taken off the list meanwhile */ } }).finally(() => { this.#working.delete(key); if (!this.#ended) this.#tell(id); });
    return paper;
  }
  /** Writes down what the client said to a paper. The caller has made sure that a person is doing it. Returns the job before and after. */
  answer(id: string, number: string, said: unknown, by: string, who = ''): { before: string; kept: Kept } {
    const { paper, job: was } = this.#paper(id, number), { text: before, rev } = this.#store.read(id), now = readJob(before);
    if (saidYes(now, paper)) throw new StoreError(409, 'Their yes to this paper is written down already.');
    try {
      const { job, answer } = answered(now, was, paper, readAnswer(said, today()));
      const kept = this.#store.write(id, writeJob({ ...job, history: recordSave(now.history, now, job, new Date().toISOString()) }), rev, by, who);
      this.#writePaper(id, { ...paper, answer }); return { before, kept };
    } catch (e) { throw e instanceof FormatError ? new StoreError(422, e.message) : e; }
  }
  /** Waits for what is being made. */
  done = async (): Promise<void> => { await this.#line; };
  async close(): Promise<void> { this.#ended = true; await this.#seen?.close(); }
}
