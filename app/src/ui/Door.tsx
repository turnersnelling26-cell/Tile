// The door of the app: nothing when sign-in is off, and otherwise a page to sign in on. When somebody is signed out while they work, it comes over
// their work, which stays as it is behind it and is saved once they are back.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { atHome, hearAgain, SIGNED_OUT } from './home.ts';
import { Icon } from './icons.tsx';
import { leave, lookAgain, ownPassword, signIn, signOut, useMe } from './me.ts';
import { ConnectPart, FirstOwner, LetIn } from './WebParts.tsx';
import './door.css';

export function Door({ children }: { children: ReactNode }) {
  const me = useMe(), [ready, setReady] = useState(false), [inside, setInside] = useState<string | null>(null), closed = me.on ? !me.who || me.who.fresh : !!me.web, asks = /^#connect=([\w-]+)$/.exec(location.hash)?.[1];
  useEffect(() => {
    void atHome().then(is => is ? lookAgain() : null).catch(() => {}).then(() => setReady(true));
    const look = () => void lookAgain().catch(() => {});
    addEventListener(SIGNED_OUT, look); return () => removeEventListener(SIGNED_OUT, look);
  }, []);
  useEffect(() => {
    if (!ready || closed) return;
    const who = me.who?.id ?? '';
    // Somebody else than before: they begin on a page of their own.
    if (inside && who && inside !== who) { location.href = '/'; return; }
    setInside(who); hearAgain();
  }, [ready, closed, me.who?.id]);
  if (!ready) return null;
  return <>{inside !== null && (asks && me.who ? <LetIn id={asks} who={me.who} onSignOut={() => void leave()} /> : children)}{closed && <SignIn over={inside !== null} />}</>;
}

/** Nothing of the work behind it shows: somebody else may be standing there. */
function SignIn({ over }: { over: boolean }) {
  const { who, on } = useMe(), [name, setName] = useState(''), [password, setPassword] = useState(''), [given, setGiven] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), field = useRef<HTMLInputElement>(null), box = useRef<HTMLDialogElement>(null);
  // Modal, so that it also lies over a large picture or any other box that is open, and nothing behind it can be reached.
  const shut = () => { if (box.current && !box.current.open) box.current.showModal(); }; useEffect(() => {
    shut();
    // A second Escape closes such a box whatever it says, and for a moment what is behind it would show.
    const stay = (e: KeyboardEvent) => { if (e.key === 'Escape') e.preventDefault(); };
    addEventListener('keydown', stay, true); return () => removeEventListener('keydown', stay, true);
  }, []);
  const run = (what: () => Promise<unknown>) => { setBusy(true); setError(''); what().then(() => setPassword(''), e => { setError((e as Error).message); field.current?.select(); }).finally(() => setBusy(false)); };
  return <dialog ref={box} className="door" onCancel={e => e.preventDefault()} onClose={shut} aria-label={!on ? 'The first owner' : who ? 'Choose your password' : 'Sign in'}>
    {!on ? <FirstOwner /> : who ? <form key="own" onSubmit={e => { e.preventDefault(); const given2 = given; run(() => ownPassword(given2, password).then(() => setGiven(''))); }}>
      <h1>Welcome, {who.name}</h1><p>Choose a password of your own. Nobody else will know it.</p>
      <input className="hide" autoComplete="username" value={who.name} readOnly tabIndex={-1} aria-hidden="true" />
      <label>The password you were given<input type="password" autoComplete="current-password" autoFocus={!given} value={given} onChange={e => setGiven(e.target.value)} /></label>
      <label>Your new password<input ref={field} type="password" autoComplete="new-password" autoFocus={!!given} value={password} onChange={e => setPassword(e.target.value)} /><small>At least 10 characters. A few words are easy to remember.</small></label>
      {error && <p className="problem" role="alert">{error}</p>}
      <button className="main" disabled={busy || !given || !password}>{busy ? 'One moment' : 'Save and go on'}</button> <button type="button" className="bare" onClick={() => void signOut()}>Not {who.name}?</button></form>
    : <form key="in" onSubmit={e => { e.preventDefault(); run(() => signIn(name, password)); setGiven(password); }}>
      <h1>{over ? 'Sign in again' : 'Sign in to Ceramic Studio'}</h1>{over && <p>Your work is still here and is saved when you are back.</p>}
      <label>Name<input autoComplete="username" autoFocus value={name} onChange={e => setName(e.target.value)} /></label>
      <label>Password<input ref={field} type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
      {error && <p className="problem" role="alert">{error}</p>}
      <button className="main" disabled={busy || !name.trim() || !password}>{busy ? 'One moment' : 'Sign in'}</button>
      <p className="hint">Forgot it? An owner can give you a new one.</p></form>}
  </dialog>;
}

/** Who is signed in, in the head of the start page: their own password, and out. */
export function MePart() {
  const { who, web } = useMe(), box = useRef<HTMLDialogElement>(null), [now, setNow] = useState(''), [next, setNext] = useState(''), [said, setSaid] = useState(''), [error, setError] = useState('');
  if (!who) return null;
  return <><button onClick={() => { setSaid(''); setError(''); box.current?.showModal(); }}><Icon name="person" />{who.name}</button>
    {createPortal(<dialog ref={box} className="me" aria-label="Your sign-in" onClick={e => { if (e.target === box.current) box.current.close(); }}><div>
      <h2>{who.name}</h2><p>Signed in as {who.role === 'owner' ? 'an owner' : 'a designer'}.</p>
      <form onSubmit={e => { e.preventDefault(); setError(''); setSaid(''); ownPassword(now, next).then(() => { setNow(''); setNext(''); setSaid(`Your password is changed. You are signed out everywhere else${web ? ', and Claude has to be connected again' : ''}.`); }, x => setError((x as Error).message)); }}>
        <h3>Change your password</h3><input className="hide" autoComplete="username" value={who.name} readOnly tabIndex={-1} aria-hidden="true" />
        <label>Password now<input type="password" autoComplete="current-password" value={now} onChange={e => setNow(e.target.value)} /></label><label>New password<input type="password" autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} /></label>
        {error && <p className="problem" role="alert">{error}</p>}{said && <p role="status">{said}</p>}<button disabled={!now || !next}>Change it</button></form>
      {web && <ConnectPart />}
      <p className="row"><button className="main" onClick={() => void signOut()}>Sign out</button><button onClick={() => box.current?.close()}>Close</button></p></div></dialog>, document.body)}</>;
}
