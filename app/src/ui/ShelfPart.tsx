// The books that were made after approvals (server/issues.ts): what is being made, the newest one, whether the job is still what it shows, and the older ones. Before that,
// the paper a client answers at home, and one press to write down what they said to it.
import { useEffect, useMemo, useState } from 'react';
import type { Job } from '../core/job.ts';
import { approvalNow, askedPrice, COPIES, HOWS, newest, noPaper, saidYes, showsPrice, type CopyOf, type How, type Issue, type Paper, type Shelf } from '../core/issue.ts';
import { dateWords } from '../core/orders.ts';
import { plural } from '../core/words.ts';
import { DayInput } from './fields.tsx';
import { bookUrl, booksOf, hear, HomeError, makeBook } from './home.ts';
import { today } from './today.ts';
import './forHome.css';

const COPY_WORDS: Record<CopyOf, [string, string]> = { complete: ['Complete book', 'For yourself: everything, with costs and notes'], client: ['Client’s copy', 'Design, drawings with sizes, materials and price'], installer: ['Installer’s copy', 'Drawings, order of setting, cuts, materials. No prices'], buyer: ['Buyer’s copy', 'The bill of materials, with your prices'] };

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

/** Asks the server about the papers of a job. It answers a person at the screen only where it is about what the client said. */
async function papers<T>(id: string, path = '', body?: unknown): Promise<T> {
  let answer: Response; try { answer = await fetch(`/api/jobs/${id}/sent${path}`, path.endsWith('/since') ? {} : { method: 'POST', headers: { 'X-Tile-By': 'app:paper' }, body: body === undefined ? undefined : JSON.stringify(body) }); } catch { throw new HomeError(0, 'Tile was stopped. Double-click Tile to start it again.'); }
  const said = await answer.json().catch(() => null); if (!answer.ok) throw new HomeError(answer.status, said?.error ?? `The app answered ${answer.status}.`); return said as T;
}
const paperUrl = (id: string, p: Paper) => `/api/jobs/${id}/sent/${p.number}/${p.file}`;

/** What the client answered to one paper. When the job went on meanwhile, it says how, and that a yes is one to the version on the paper. */
function AnswerForm({ id, job, paper, again }: { id: string; job: Job; paper: Paper; /** Whether a new paper can be made. */ again: boolean }) {
  const [said, setSaid] = useState<'yes' | 'changes' | null>(null), [by, setBy] = useState(job.client), [on, setOn] = useState(today), [how, setHow] = useState<How>('message'), [words, setWords] = useState(''), [since, setSince] = useState<string[]>([]), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  // The server compares with the job in the folder, where a change arrives a moment after it was made.
  useEffect(() => { let live = true; const t = setTimeout(() => void papers<string[]>(id, `/${paper.number}/since`).then(s => { if (live) setSince(s); }, () => {}), 700); return () => { live = false; clearTimeout(t); }; }, [id, paper.number, job]);
  const write = async () => { setBusy(true); setProblem(''); try { await papers(id, `/${paper.number}/answer`, { said, by, on, how, words }); } catch (e) { setProblem((e as Error).message); setBusy(false); } };
  return <>
    {since.length > 0 && <div className="differs"><b>The job has changed since this paper.</b><ul className="changes">{since.slice(0, 8).map(c => <li key={c}>{c}</li>)}{since.length > 8 && <li>and {since.length - 8} more</li>}</ul>A yes to this paper approves version {paper.version}, as they saw it. The design as it is now then shows as changed since the approval.{again && ' Or make a new paper below, and ask them again.'}</div>}
    <div className="said" role="group" aria-label={`Answer to paper ${paper.number}`}><button aria-pressed={said === 'yes'} onClick={() => setSaid(said === 'yes' ? null : 'yes')}>They said yes</button><button aria-pressed={said === 'changes'} onClick={() => setSaid(said === 'changes' ? null : 'changes')}>They want changes</button></div>
    {said && <form onSubmit={e => { e.preventDefault(); void write(); }}>
      <label>Who answered<input value={by} onChange={e => setBy(e.target.value)} autoComplete="off" /></label>
      <div className="pair"><label>Day<DayInput label="Day they answered" value={on} onChange={setOn} /></label><label>How<select aria-label="How they answered" value={how} onChange={e => setHow(e.target.value as How)}>{(Object.keys(HOWS) as How[]).map(h => <option key={h} value={h}>{HOWS[h]}</option>)}</select></label></div>
      <label>{said === 'yes' ? 'Their words, if you want to keep them' : 'What they want changed, in their words'}<textarea value={words} onChange={e => setWords(e.target.value)} /></label>
      <button className="main" disabled={busy || !by.trim() || !on || said === 'changes' && !words.trim()}>{busy ? 'One moment' : said === 'yes' ? `Write down their yes to version ${paper.version}` : 'Keep what they want changed'}</button>
      <p className="hint">{said === 'yes' ? `${paper.total === null ? 'This approves the design. The price was not part of the paper.' : 'This approves the design and its price.'} Extras they ticked are not in it: write them above, then add them to the job.` : 'It is kept with this paper, and added to the notes of the job.'}</p>
      {problem && <p className="problem" role="alert">{problem}</p>}
    </form>}
  </>;
}

/** The paper for the client's own kitchen table: made here, sent by the contractor, answered here. */
function AtHome({ id, job, shelf }: { id: string; job: Job; shelf: Shelf }) {
  const [problem, setProblem] = useState(''), [picked, setPicked] = useState<number | null>(null), [copied, setCopied] = useState(false), all = shelf.papers, no = useMemo(() => noPaper(job), [job]), ready = all.filter(p => p.state === 'ready'), top = all[0], paper = ready.find(p => p.number === picked) ?? ready[0], older = ready.filter(p => p !== paper), done = !!paper && saidYes(job, paper);
  if (!all.length && no) return null;
  const make = () => { setProblem(''); setPicked(null); papers(id).catch(e => setProblem((e as Error).message)); }, making = top?.state === 'making', firm = job.offer.from.trim().split('\n')[0];
  const lacks = [!showsPrice(job) ? 'no price (it is not worked out, or not shown to the client)' : askedPrice(job) === null ? 'a price that is not complete, so it is not part of their yes' : '', firm ? '' : 'nothing about who you are', job.offer.excludes.trim() ? '' : 'nothing about what is not included'].filter(Boolean);
  const letter = paper && `Hello${job.client ? ` ${job.client}` : ''},\n\nhere is the design for ${job.name}, version ${paper.version}. Please look through it at home and answer on the last page, or write back “Yes to version ${paper.version}” or what you would like to change.${firm ? `\n\n${firm}` : ''}`;
  return <section className="at-home" aria-label="For the client at home">
    <h3>They decide at home?{paper && <small>Paper {paper.number}, version {paper.version}, {dateWords(paper.on)}</small>}</h3>
    {!all.length && <p>Give them a short PDF to read on their own: pictures, tile, price, what is still open, and a page to answer on. None of your costs or notes are in it.</p>}
    {making && <div className="making" role="status"><b>Making the paper</b><progress /><span>Pictures first, then the pages. It takes less than a minute.</span></div>}
    {top?.state === 'failed' && <p className="problem" role="alert">The paper could not be made. {top.problem}</p>}
    {paper && !making && <>
      <div className="file"><a href={paperUrl(id, paper)} target="_blank" rel="noreferrer">Open the PDF, {plural(paper.pages, 'page')}</a><a href={paperUrl(id, paper)} download={paper.file}>Save it to send</a><button onClick={() => { void navigator.clipboard.writeText(letter!).then(() => setCopied(true), () => setProblem('The words could not be copied.')); }}>{copied ? 'Copied' : 'Copy words to send with it'}</button></div>
      {!paper.answer && <p className="hint">Tile sends nothing by itself. Attach the PDF to a text or an email, or print it. It is kept in {shelf.sent}, folder {paper.number}.</p>}
      {paper.answer && (paper.answer.said === 'yes' ? <p>{done ? <><b>{paper.answer.by} said yes</b> {HOWS[paper.answer.how]} on {dateWords(paper.answer.on)}. It is kept as their approval of version {paper.version}.</> : <>A yes was written down here, and its approval was taken out of the job again.</>}</p> : <><p><b>{paper.answer.by} wants changes</b>, {HOWS[paper.answer.how]} on {dateWords(paper.answer.on)}:</p><blockquote>{paper.answer.words}</blockquote><p className="hint">Also in the notes of the job. Make the changes, then make a new paper.</p></>)}
      {!done && (!no || !paper.answer) && <AnswerForm key={`${paper.number} ${paper.answer?.said ?? ''}`} id={id} job={job} paper={paper} again={!no} />}
    </>}
    {!no && !making && <><button className={paper ? undefined : 'main'} onClick={make}>{paper ? 'Make a new paper' : 'Make the paper to send'}</button>{lacks.length > 0 && <p className="hint">As the job is now, the paper has {lacks.join('; ')}.</p>}</>}
    {older.length > 0 && <details><summary>{plural(older.length, 'other paper')}</summary><ul>{older.map(p => <li key={p.number}><a href={paperUrl(id, p)} target="_blank" rel="noreferrer">Paper {p.number}, version {p.version}</a> {p.answer ? p.answer.said === 'yes' ? 'They said yes.' : 'They wanted changes.' : 'No answer.'} <button className="bare" onClick={() => setPicked(p.number)}>Show this one</button></li>)}</ul></details>}
    {problem && <p className="problem" role="alert">{problem}</p>}
  </section>;
}

export function ShelfPart({ id, job, shelf }: { id: string; job: Job; shelf: Shelf | null }) {
  const [problem, setProblem] = useState(''), yes = useMemo(() => approvalNow(job), [job]);
  if (!shelf) return null;
  const top = shelf.issues[0], last = newest(job, shelf.issues, yes), older = shelf.issues.filter(i => i.state === 'ready' && i !== last?.issue), none = yes && !shelf.issues.some(i => i.agreement === yes.id);
  const make = () => { setProblem(''); makeBook(id).catch(e => setProblem((e as Error).message)); };
  return <div className="shelf">
    <AtHome id={id} job={job} shelf={shelf} />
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
