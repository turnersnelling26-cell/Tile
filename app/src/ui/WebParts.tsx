// What only an app at a web address has (server/server.ts, `web`): the page of the first owner, the page that lets a person's Claude in, how to connect it, and the
// files that stand beside a job, which on a PC are simply in its folder.
import { useEffect, useRef, useState } from 'react';
import { savedFiles, type Saved } from './home.ts';
import { Icon } from './icons.tsx';
import { allow, askedBy, beFirst, connected, disconnect, type Me } from './me.ts';

const day = (at: string) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** `me` is on when somebody was quicker. */
export function FirstOwner() {
  const [code, setCode] = useState(() => /^#first=([\w-]+)$/.exec(location.hash)?.[1] ?? ''), [name, setName] = useState(''), [password, setPassword] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  return <form onSubmit={e => { e.preventDefault(); setBusy(true); setError(''); beFirst(name, password, code).then(() => window.history.replaceState(null, '', '/'), x => setError((x as Error).message)).finally(() => setBusy(false)); }}>
    <h1>The first owner</h1><p>Nobody can open this Ceramic Studio yet. Choose your name and password; you add your designers afterwards.</p>
    {!/^#first=/.test(location.hash) && <label>Code from the server<input autoComplete="off" autoFocus value={code} onChange={e => setCode(e.target.value)} /></label>}
    <label>Your name<input autoComplete="username" autoFocus={!!code} value={name} onChange={e => setName(e.target.value)} /></label>
    <label>Your password<input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /><small>At least 10 characters. A few words are easy to remember.</small></label>
    {error && <p className="problem" role="alert">{error}</p>}
    <button className="main" disabled={busy || !code.trim() || !name.trim() || !password}>{busy ? 'One moment' : 'Begin'}</button></form>;
}

/** Claude has sent somebody here to be let in (`#connect=`). */
export function LetIn({ id, who, onSignOut }: { id: string; who: NonNullable<Me['who']>; onSignOut: () => void }) {
  const [asked, setAsked] = useState<{ app: string; at: string } | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { askedBy(id).then(setAsked, e => setError((e as Error).message)); }, [id]);
  const say = (yes: boolean) => { setBusy(true); allow(id, yes).then(({ to }) => { location.href = to; }, e => { setError((e as Error).message); setBusy(false); }); };
  return <main className="let-in door-page"><form onSubmit={e => { e.preventDefault(); say(true); }}>
    {asked && !error ? <><h1>Let {asked.app} work here?</h1><p>{asked.app} {asked.at === 'claude.ai' ? 'at claude.ai' : 'on this computer'} wants to work in Ceramic Studio in your name, {who.name}.</p>
      <ul><li>It sees and changes all jobs, with prices, as you can.</li><li>It cannot approve a design for a client, or write down a payment.</li><li>You can end it at any time under your name.</li></ul>
      <p className="hint">Only go on if you have just connected Claude yourself.</p>
      <button className="main" disabled={busy}>{busy ? 'One moment' : 'Allow it'}</button> <button type="button" disabled={busy} onClick={() => say(false)}>No</button> <button type="button" className="bare" onClick={onSignOut}>Not {who.name}?</button></>
      : error ? <><h1>That did not work</h1><p className="problem" role="alert">{error}</p><button type="button" onClick={() => { location.href = '/'; }}>To Ceramic Studio</button></> : <p>One moment</p>}
  </form></main>;
}

/** Under a person's name: the address for Claude, and what is connected. */
export function ConnectPart() {
  const [state, setState] = useState<Awaited<ReturnType<typeof connected>> | null>(null), [copied, setCopied] = useState(false), field = useRef<HTMLInputElement>(null), look = () => void connected().then(setState, () => {});
  useEffect(look, []);
  if (!state) return null;
  return <section className="connect"><h3>Work with Claude</h3>
    {state.list.length > 0 && <ul>{state.list.map(c => <li key={c.id}><span>{c.app}<small> since {day(c.at)}</small></span><button onClick={() => void disconnect(c.id).then(look, look)}>Disconnect</button></li>)}</ul>}
    <p>In Claude, open Settings, then Connectors, and add a custom connector with this address. Claude brings you back here to allow it.</p>
    <p className="row-in"><input ref={field} readOnly aria-label="Address for Claude" value={state.address} onFocus={e => e.target.select()} /><button onClick={() => { field.current?.select(); void navigator.clipboard?.writeText(state.address).then(() => setCopied(true), () => {}); }}>{copied ? 'Copied' : 'Copy'}</button></p></section>;
}

const FOLDERS: Record<string, string> = { package: 'Job package', 'printed-tile': 'Printed tile' };
const large = (n: number) => n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(1)} MB`;
/** The finished files of a job (`#files=`). */
export function FilesView({ id, onJob }: { id: string; onJob: () => void }) {
  const [files, setFiles] = useState<Saved[] | null>(null), [error, setError] = useState('');
  useEffect(() => { savedFiles(id).then(setFiles, e => setError((e as Error).message)); }, [id]);
  return <main className="let-in door-page"><section><h1>Files of this job</h1>
    {error && <p className="problem" role="alert">{error}</p>}{files && !files.length && <p>Nothing has been saved yet.</p>}
    {files && [...new Set(files.map(f => f.folder))].map(folder => <div key={folder}><h2>{FOLDERS[folder] ?? folder}</h2><ul className="filed">{files.filter(f => f.folder === folder).map(f => <li key={f.name}><a href={`/api/jobs/${id}/files/${folder}/${f.name}`} target="_blank" rel="noreferrer"><Icon name="file" />{f.name}</a><small>{large(f.size)}, {day(f.at)}</small></li>)}</ul></div>)}
    <button className="main" onClick={onJob}>Open the job</button></section></main>;
}
