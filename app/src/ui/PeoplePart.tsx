// Who may use Tile, for its owners: one quiet line on the start page, and behind it sign-in and the people.
import { useEffect, useState } from 'react';
import { plural } from '../core/words.ts';
import { Icon } from './icons.tsx';
import { addPerson, alterPerson, listPeople, removePerson, turnOff, turnOn, useMe, type Person, type Role } from './me.ts';

const ROLES: readonly (readonly [Role, string])[] = [['designer', 'Designer'], ['owner', 'Owner']];
const day = (at: string | null) => at ? `last signed in ${new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'has not signed in yet';

export function PeoplePart() {
  const { on, who, web } = useMe(), [open, setOpen] = useState(false), [people, setPeople] = useState<Person[]>([]), [name, setName] = useState(''), [password, setPassword] = useState(''), [role, setRole] = useState<Role>('designer'), [giving, setGiving] = useState<string | null>(null), [fresh, setFresh] = useState(''), [said, setSaid] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const owner = who?.role === 'owner', look = () => void listPeople().then(setPeople, () => {});
  useEffect(() => { if (!on || owner) look(); }, [on, owner, open]);
  if (on && !owner) return null;
  const run = (what: () => Promise<unknown>, words = '') => { setBusy(true); setError(''); setSaid(''); what().then(() => { setSaid(words); look(); }, e => setError((e as Error).message)).finally(() => setBusy(false)); };
  const clear = () => { setName(''); setPassword(''); };
  return <section aria-label="People" className="copies people">
    <p className="line"><Icon name="person" /><span>{on ? `Sign-in is on for ${people.length === 1 ? 'one person' : plural(people.length, 'person', 'people')}.` : 'Anybody at this PC can open Ceramic Studio.'}</span>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : on ? 'People' : 'Turn on sign-in'}</button></p>
    {open && <div className="copies-open">
      {!on ? <form className="fields" onSubmit={e => { e.preventDefault(); run(() => turnOn(name, password).then(clear)); }}>
        <h3>You are the owner</h3><p>Everybody then needs a name and a password to open Ceramic Studio. You add your designers afterwards.{people.length > 1 ? ` The ${people.length} people from before are still there.` : ''}</p>
        <label>Your name<input autoComplete="username" value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Your password<input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /><small>At least 10 characters. A few words are easy to remember.</small></label>
        <button className="main" disabled={busy || !name.trim() || !password}>Turn on sign-in</button></form>
      : <><ul className="persons">{people.map(p => <li key={p.id}><span><b>{p.name}</b><small>{p.id === who?.id ? 'you' : day(p.last)}</small></span>
          {p.id === who?.id ? <em>Owner</em> : <><select aria-label={`Role of ${p.name}`} value={p.role} disabled={busy} onChange={e => run(() => alterPerson(p.id, { role: e.target.value as Role }), `${p.name} is now ${e.target.value === 'owner' ? 'an owner' : 'a designer'}.`)}>{ROLES.map(([r, words]) => <option key={r} value={r}>{words}</option>)}</select>
            <button aria-expanded={giving === p.id} onClick={() => { setGiving(giving === p.id ? null : p.id); setFresh(''); }}>New password</button>
            <button className="remove" aria-label={`Remove ${p.name}`} disabled={busy} onClick={() => { if (confirm(`Remove ${p.name}? They are signed out at once. Their jobs stay.`)) run(() => removePerson(p.id), `${p.name} is removed.`); }}>Remove</button></>}
          {giving === p.id && <form onSubmit={e => { e.preventDefault(); run(() => alterPerson(p.id, { password: fresh }).then(() => setGiving(null)), `Tell ${p.name} the new password. They choose their own when they sign in.`); }}><input type="password" autoComplete="new-password" aria-label={`New password for ${p.name}`} value={fresh} onChange={e => setFresh(e.target.value)} /><button disabled={busy || !fresh}>Give it</button></form>}</li>)}</ul>
        <form className="fields" onSubmit={e => { e.preventDefault(); const n = name.trim(); run(() => addPerson(name, role, password).then(clear), `${n} can sign in now. Tell them the password; they choose their own the first time.`); }}>
          <h3>Add a person</h3><label>Name<input autoComplete="off" value={name} onChange={e => setName(e.target.value)} /></label>
          <label>Role<select value={role} onChange={e => setRole(e.target.value as Role)}>{ROLES.map(([r, words]) => <option key={r} value={r}>{words}</option>)}</select></label>
          <label>First password<input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /><small>At least 10 characters.</small></label>
          <button className="main" disabled={busy || !name.trim() || !password}>Add</button></form></>}
      {error && <p className="problem" role="alert">{error}</p>}{said && <p role="status">{said}</p>}
      <p className="hint">A designer works on all jobs, with prices and papers. Only an owner manages people, takes jobs off the list, and says where copies go or brings them back.{web ? ' Everybody connects their own Claude, under their name at the top.' : on && ' The AI assistant on this PC needs no password and works on all jobs.'}</p>
      {on && !web && <p><button className="bare" disabled={busy} onClick={() => { if (confirm('Turn sign-in off? Anybody at this PC can then open Ceramic Studio. The people are kept for the next time.')) run(turnOff); }}>Turn sign-in off</button></p>}
    </div>}
  </section>;
}
