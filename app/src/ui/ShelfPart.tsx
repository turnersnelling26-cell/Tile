// The books that were made after approvals (server/issues.ts): what is being made, the newest one, whether the job is still what it shows, and the older ones.
import { useEffect, useMemo, useState } from 'react';
import type { Job } from '../core/job.ts';
import { approvalNow, COPIES, newest, type CopyOf, type Issue, type Shelf } from '../core/issue.ts';
import { dateWords } from '../core/orders.ts';
import { plural } from '../core/words.ts';
import { bookUrl, booksOf, hear, makeBook } from './home.ts';

const COPY_WORDS: Record<CopyOf, [string, string]> = { complete: ['Complete book', 'For yourself: everything, with costs and notes'], client: ['Client’s copy', 'Design, products, days, price and care'], installer: ['Installer’s copy', 'How to build it, cut lists, what to buy. No prices'], buyer: ['Buyer’s copy', 'Products and the buying list, with your prices'] };

/** The books of a job in the folder, kept up to date while they are made; null until they are read. */
export function useShelf(id: string): Shelf | null {
  const [shelf, setShelf] = useState<Shelf | null>(null);
  useEffect(() => {
    let on = true; const read = () => void booksOf(id).then(s => { if (on) setShelf(s); }, () => {});
    read(); const heard = hear(t => { if (t.type === 'back' || t.type === 'books' && t.id === id) read(); });
    return () => { on = false; heard(); };
  }, [id]);
  return shelf;
}
const Files = ({ id, issue }: { id: string; issue: Issue }) => <ul className="copies">{issue.files.map(f => <li key={f.name}><a href={bookUrl(id, issue.number, f.name)} target="_blank" rel="noreferrer"><b>{COPY_WORDS[f.copy][0]}</b><span>{COPY_WORDS[f.copy][1]}</span><em>PDF, {plural(f.pages, 'page')}</em></a></li>)}</ul>;

export function ShelfPart({ id, job, shelf }: { id: string; job: Job; shelf: Shelf | null }) {
  const [problem, setProblem] = useState(''), yes = useMemo(() => approvalNow(job), [job]);
  if (!shelf) return null;
  const top = shelf.issues[0], last = newest(job, shelf.issues, yes), older = shelf.issues.filter(i => i.state === 'ready' && i !== last?.issue), none = yes && !shelf.issues.some(i => i.agreement === yes.id);
  const make = () => { setProblem(''); makeBook(id).catch(e => setProblem((e as Error).message)); };
  return <div className="shelf">
    {top?.state === 'making' && <div className="making" role="status"><b>Making book {top.number}</b><progress max={COPIES.length + 1} value={top.files.length + 0.5} /><span>{top.files.length ? `${top.files.length} of ${COPIES.length} copies are done.` : 'Getting the pictures ready.'} It takes less than a minute, and goes on when you close this page.</span></div>}
    {top?.state === 'failed' && <p className="problem" role="alert">Book {top.number} could not be made. {top.problem} {yes?.id === top.agreement && <button onClick={make}>Try again</button>}</p>}
    {last && <section aria-label={`Book ${last.issue.number}`} className={last.current ? 'now' : 'old'}>
      <h3>Book {last.issue.number} <small>version {last.issue.version}, approved by {last.issue.by} on {dateWords(last.issue.on)}</small></h3>
      {!last.current && <p className="caution"><b>Out of date.</b> The design changed after this book was made. It stays as it is; the next approval makes a new one that says what is different.</p>}
      <Files id={id} issue={last.issue} />
      <p className="hint">Kept in {shelf.folder}, folder {last.issue.number}.</p></section>}
    {none && <p>This approved design has no book yet. <button className="main" onClick={make}>Make the book</button></p>}
    {older.length > 0 && <details><summary>{plural(older.length, 'older book')}</summary>{older.map(i => <div key={i.number}><h3>Book {i.number} <small>version {i.version}, {dateWords(i.on)}</small></h3><Files id={id} issue={i} /></div>)}</details>}
    {problem && <p className="problem" role="alert">{problem}</p>}
  </div>;
}
