// Several designs of the space side by side, as the client will compare them: picture, price, and what differs in each.
import { useEffect, useMemo, useState } from 'react';
import { addChoice, changeChoice, designs, openChoice, openName, removeChoice, settleOn, sizesApart, takeSizes, traits, type Design } from '../core/choices.ts';
import type { Job } from '../core/job.ts';
import { priceOf } from '../core/price.ts';
import { ABOUT, ANSWERS } from '../core/said.ts';
import { money, plural } from '../core/words.ts';
import { TextInput, Words } from './fields.tsx';
import { Icon } from './icons.tsx';
import { RoundView } from './RoundView.tsx';
import { useShots } from './shots.ts';

export function ChoicesView({ job, onEdit, onWork, onEstimate, onIdeas, show = false, onShown }: { job: Job; /** Opens with the page for the customer, once: `onShown` says whether it is there. */ show?: boolean; onShown?: (is: boolean) => void; onEdit: (next: Job, words: string) => void; /** To the drawing, to change the design that is open. */ onWork: () => void; onEstimate: () => void; /** To the designs the app suggests. */ onIdeas: () => void }) {
  const list = useMemo(() => designs(job), [job]), shots = useShots(list), one = !job.choices, open = list.find(d => d.open)!, [showing, setShowing] = useState(show); useEffect(() => onShown?.(showing), [showing]);
  const facts = useMemo(() => list.map(d => ({ price: priceOf(d.job), traits: traits(d.job), apart: d.open ? [] : sizesApart(job, d.job) })), [list]);
  const what = [...new Set(facts.flatMap(f => f.traits.map(t => t.what)))], is = (i: number, w: string) => facts[i].traits.find(t => t.what === w)?.is ?? '';
  const called = (d: Design) => `${d.letter}. ${d.name}`, cash = (n: number) => money(n, job.currency), first = facts[0].price.total;
  const add = (from?: string) => { const next = addChoice(job, '', from); onEdit(next, `Design ${openName(next)!.letter} is open, a copy so far. Change its tile, system or fixtures.`); onWork(); };
  return <div className="choices-page">{showing && <RoundView job={job} onEdit={onEdit} onClose={() => setShowing(false)} />}
    <div className="top"><h1>{one ? 'Give the client a choice' : 'Designs to choose from'}</h1><div className="actions"><button disabled={!job.surfaces.length} title="Four designs for this space, from real tile, to choose from" onClick={onIdeas}><Icon name="ideas" />Suggest designs</button>{!one && <button onClick={() => add()}><Icon name="plus" />Add a design</button>}{list.filter(d => d.job.layers.length).length > 1 && <button title="Pictures without prices, for the customer to say what they like" onClick={() => setShowing(true)}>Show the customer</button>}<button className={one ? '' : 'main'} onClick={onEstimate}>To the proposal</button></div></div>
    <p>{one ? 'The same space with another tile, layout, system or fixtures. Each design gets its own price and picture, and the client marks one on the proposal.' : 'All of them share the client, your rates and conditions, and the prices of products. The one that is open is the one you see and change in every other step.'}</p>
    {shots.failed && <p className="caution">No pictures from the 3D view: {shots.failed}</p>}
    <div className="side-by-side" style={{ '--n': list.length + (one ? 1 : 0), '--rows': what.length + 5 } as React.CSSProperties}>
      {list.map((d, i) => { const { price, apart } = facts[i], more = price.total - first; return <article key={d.id} className={d.open ? 'open' : ''} aria-label={called(d)}>
        <button className="shown-as" aria-label={d.open ? `Work on ${called(d)}` : `Open ${called(d)}`} onClick={() => { if (!d.open) onEdit(openChoice(job, d.id), `${called(d)} is open.`); onWork(); }}>
          {shots.of[d.id] ? <img src={shots.of[d.id]} alt="" /> : <span>{d.job.layers.length ? 'Making a picture' : 'Nothing laid yet'}</span>}<b>{d.letter}</b>{d.open && !one && <em>Open</em>}</button>
        <div className="named">{one ? <h2>{d.name}</h2> : <TextInput label={`Name of ${d.letter}`} value={job.choices![i].name || d.name} onChange={name => onEdit(changeChoice(job, d.id, { name: name === d.name && !job.choices![i].name ? '' : name }), '')} />}
          <p className="sum">{price.total ? cash(price.total) : 'No price yet'}{i > 0 && more !== 0 && price.total > 0 && first > 0 && <small>{cash(Math.abs(more))} {more > 0 ? 'more' : 'less'} than A</small>}</p>
          {price.missing.length > 0 && <small className="caution" title={price.missing.join(', ')}>{plural(price.missing.length, 'thing')} without a price</small>}</div>
        {what.map(w => <div key={w} className={list.length > 1 && list.every((_, k) => is(k, w) === is(0, w)) ? 'trait alike' : 'trait'}><small>{w}</small>{is(i, w) || 'None'}</div>)}
        <div>{!one && <label className="long">For the client<Words label={`For the client, ${d.letter}`} value={d.note} placeholder="What speaks for this one" onChange={note => onEdit(changeChoice(job, d.id, { note }), '')} /></label>}{(s => s && <p className="hint">The customer said: <b>{ANSWERS[s.answer]}</b>{s.about.length > 0 && ` (${s.about.map(x => ABOUT[x].toLowerCase()).join(', ')})`}{s.note && ` “${s.note}”`}</p>)(job.choices?.[i]?.said)}</div>
        <div>{apart.length > 0 && <p className="hint">Drawn in another size than {open.letter}: {apart.slice(0, 3).join(', ')}{apart.length > 3 ? ` and ${apart.length - 3} more` : ''}. <button className="bare link" onClick={() => onEdit(takeSizes(job, d.id), `${called(d)} has the sizes of ${open.letter} now. Its tile starts where it did, so look at its cuts.`)}>Use the sizes of {open.letter}</button></p>}</div>
        <div className="actions">{!one && <><label className="tick"><input type="checkbox" aria-label={`${d.letter} on the proposal`} checked={d.shown} onChange={e => onEdit(changeChoice(job, d.id, { shown: e.target.checked }), '')} /> On the proposal</label>
          <button onClick={() => onEdit(settleOn(job, d.id), `The client chose ${called(d)}. It is open, and the only one on the proposal. The others are kept here.`)}>Client chose this</button>
          <button className="bare" title="Start another design from this one" onClick={() => add(d.id)}>Copy</button><button className="bare remove" aria-label={`Remove ${called(d)}`} onClick={() => onEdit(removeChoice(job, d.id), `${called(d)} was removed. Undo brings it back.`)}>Remove</button></>}</div>
      </article>; })}
      {one && <button className="another" onClick={() => add()} disabled={!job.surfaces.length}><Icon name="plus" /><b>Add a second design</b><span>It starts as a copy of this one. Then change its tile, pattern, system or fixtures.</span></button>}
    </div>
  </div>;
}
