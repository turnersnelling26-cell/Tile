// How a design ended, beside the room in Watch.tsx: which one it is, the idea in a sentence, what it is made of, and the other designs of the job.
// A customer looks on: no costs, no rates, no notes of the contractor.
import { useMemo } from 'react';
import { designs, mainTile, type Design } from '../core/choices.ts';
import type { Job } from '../core/job.ts';
import type { Step } from './home.ts';
import { Icon } from './icons.tsx';
import { useShots } from './shots.ts';
import WatchMade, { shortName } from './WatchMade.tsx';
import { asksOf, ideaOf, type End } from './WatchStory.ts';

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
/** A design without a name of its own is called after its tile, as in a shop and not as in the catalog. */
const called = (d: Design, own: string | undefined) => own?.trim() || (m => m ? shortName(m).filter(Boolean).reverse().join(' in ') : d.name)(mainTile(d.job));

export default function WatchEnd({ job, steps, how, children }: { job: Job; steps: Step[]; how: End; /** What one can do from here. */ children: React.ReactNode }) {
  const all = useMemo(() => designs(job).filter(d => d.open || d.job.layers.length), [job]), open = all.find(d => d.open)!, others = all.filter(d => !d.open), shots = useShots(others);
  const name = (d: Design) => called(d, job.choices?.find(c => c.id === d.id)?.name);
  // Only a design that alone is left on the proposal was chosen. Otherwise it is the one that is open.
  const chosen = others.length > 0 && open.shown && others.every(d => !d.shown), idea = ideaOf(steps, { note: open.note, first: !job.choices || job.choices[0].id === open.id }), asks = asksOf(steps);
  return <section className={`end${others.length ? '' : ' alone'}`} aria-label="The design">
    <div className="said"><p className="kicker">{how === 'approved' ? 'Approved' : chosen ? 'The chosen design' : others.length ? `One of ${NUMBERS[all.length] ?? all.length} designs` : how === 'quiet' ? 'As it stands now' : 'The design'}</p>
      <h1>{others.length ? name(open) : job.name}</h1>
      {idea && <p className="idea">{idea}</p>}
      {asks.length > 0 && <p className="asks"><b>Changed because you asked for</b>{asks.join(', ')}</p>}</div>
    <WatchMade job={job} />
    {others.length > 0 && <div className="others"><h2>{chosen ? 'Set aside' : 'Also to choose from'}</h2><ul>{others.map(d => <li key={d.id}>{shots.of[d.id] ? <img src={shots.of[d.id]} alt="" /> : <i />}<b>{name(d)}</b></li>)}</ul></div>}
    <div className="film">{children}</div>
  </section>;
}
/** Shown while a design is played again: a few decisions, or all there is. */
export const FilmLength = ({ short, all, onShort }: { short: boolean; all: number; onShort: (on: boolean) => void }) => <div className="length" role="group" aria-label="Length of the film">
  <button aria-pressed={short} onClick={() => onShort(true)}>The decisions</button><button aria-pressed={!short} onClick={() => onShort(false)}>All {all} steps</button></div>;
export const PlayIt = ({ onPlay }: { onPlay: () => void }) => <button className="main" onClick={onPlay}><Icon name="history" />See how it was made</button>;
