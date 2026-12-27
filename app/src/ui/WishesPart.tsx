import { useState } from 'react';
import type { Picked } from '../core/job.ts';
import { calledPick, type Wishes } from '../core/picks.ts';
import { plural } from '../core/words.ts';
import { Words } from './fields.tsx';
import './wishes.css';

/** Finish and shape are named only where they tell two of them apart. */
const short = (p: Picked, t: Picked['tiles'][number]) => { const said = (n: string) => /\((.*?)\)/.exec(n)?.[1]; return p.tiles.some(x => said(x.name) !== said(t.name)) ? t.name : t.name.replace(/ \(.*?\)/, ''); };
const NOTHING = (w: Wishes) => !w.picks.length && !w.likes.length && !w.words.trim();
/** What the customer brought: tile they picked, what they like and their own words, as start_session wrote them down. Every design is made with it in view; a person can put it right here. */
export function WishesPart({ wishes: w, bare, onEdit }: { wishes: Wishes; /** Nothing is laid yet, so it stands open. */ bare: boolean; onEdit: (wishes: Wishes | undefined, words: string) => void }) {
  const [open, setOpen] = useState(bare), put = (next: Wishes, words: string) => onEdit(NOTHING(next) ? undefined : next, words), sure = w.picks.filter(p => p.state === 'sure').length, unsure = w.picks.length - sure;
  const pick = (p: Picked, t: Picked['tiles'][number]) => put({ ...w, picks: w.picks.map(x => x === p ? { ...p, state: 'sure', tiles: [t], note: 'Chosen on screen.' } : x) }, `“${p.said}” is ${t.name} now.`);
  const says = [w.picks.length && `${plural(w.picks.length, 'tile')} picked${unsure ? `, ${unsure} not settled` : ''}`, w.likes.length && plural(w.likes.length, 'like'), w.words && 'their words'].filter(Boolean).join(', ');
  return <details className="fine wishes" open={open} onToggle={e => { if (e.currentTarget === e.target) setOpen(e.currentTarget.open); }}>
    <summary><span>What the customer wants</span><small title={says}>{says}</small></summary>
    {w.picks.length > 0 && <ul aria-label="Tile they picked">{w.picks.map(p => <li key={p.id} data-state={p.state}>
      <div><b>{p.state === 'sure' ? calledPick(p) : `“${p.said}”`}</b><small title={p.note || undefined}>{p.state === 'sure' ? p.said.toLowerCase() === calledPick(p).toLowerCase() ? p.note : `Said as “${p.said}”` : p.state === 'missing' ? 'Not in the catalog' : p.tiles.length ? 'Which one is it?' : 'Describes a tile, names none'}</small></div>
      <button className="bare remove" aria-label={`Remove the pick ${p.said}`} onClick={() => put({ ...w, picks: w.picks.filter(x => x !== p) }, `“${p.said}” is off the list. The designs stay as they are.`)}>Remove</button>
      {p.state === 'open' && p.tiles.map(t => <button key={`${t.product}/${t.item}`} title={t.name} onClick={() => pick(p, t)}>{short(p, t)}</button>)}</li>)}</ul>}
    {w.likes.length > 0 && <ul aria-label="What they like">{w.likes.map(l => <li key={l}><div>{l}</div><button className="bare remove" aria-label={`Remove the like ${l}`} onClick={() => put({ ...w, likes: w.likes.filter(x => x !== l) }, `“${l}” is off the list.`)}>Remove</button></li>)}</ul>}
    <Words label="In their words" rows={3} value={w.words} placeholder="In their own words" onChange={words => put({ ...w, words }, 'Written down.')} />
  </details>;
}
