// Before and after a change that was asked for: the room as it was lies over the room as it is, seen from the same place, and is drawn aside once. A press brings it back.
import { useEffect, useState } from 'react';
import { Icon } from './icons.tsx';

export type Before = { /** The step that changed it. */ n: number; picture: string };
/** How long the old room stands and is then drawn aside (ms). The same as in watch.css. */
export const ASIDE = 3400;
export function useBefore(before: Before | null) {
  const [shows, setShows] = useState<'aside' | 'held' | null>(null), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => { setShows(before && !still ? 'aside' : null); if (!before || still) return; const t = setTimeout(() => setShows(s => s === 'aside' ? null : s), ASIDE); return () => clearTimeout(t); }, [before]);
  return {
    over: before && shows && <div className={`before ${shows}`}><img src={before.picture} alt="The room before the change" /><b>Before</b>{shows === 'aside' && <b className="after">After</b>}</div>,
    button: before && <button aria-pressed={shows === 'held'} onClick={() => setShows(shows === 'held' ? null : 'held')}><Icon name="history" />{shows === 'held' ? 'Back to after' : 'See before'}</button>,
  };
}
