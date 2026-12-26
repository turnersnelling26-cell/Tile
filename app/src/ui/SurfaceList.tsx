import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { inlayOf, cutFrom, type Job, type Surface } from '../core/job.ts';
import { bounds } from '../core/geometry.ts';
import { findings } from '../core/findings.ts';
import { MM_PER_IN, type Units } from '../core/units.ts';
import { grouped, plural } from '../core/words.ts';
import { Icon } from './icons.tsx';
import { Choice } from './fields.tsx';
import { mainColor, Outline } from './Outline.tsx';

/** To the nearest half inch or millimetre, short enough to stand in a list; the drawing has the exact sizes. */
const near = (mm: number, units: Units) => { if (units === 'mm') return String(Math.round(mm)); const n = Math.round(mm / MM_PER_IN * 2), whole = Math.floor(n / 2); return n ? `${whole || (n % 2 ? '' : 0)}${n % 2 ? '½' : ''}` : '<½'; };
const sizeOf = (s: Surface, units: Units) => { const b = bounds([s.outline]); return `${near(b.x1 - b.x0, units)} × ${near(b.y1 - b.y0, units)}`; };
/** The tile a surface wears, and how much else is laid on it. */
function wears(job: Job, s: Surface): string {
  const layers = job.layers.filter(l => l.surface === s.id), [first] = layers, name = first && job.materials.find(m => m.id === (inlayOf(first)?.stones[0]?.material ?? cutFrom(first)[0]))?.name;
  return !first ? 'No tile yet' : `${first.type === 'field' && name ? name : first.name}${layers.length > 1 ? ` + ${layers.length - 1} more` : ''}`;
}

/** How many problems each surface has. They are counted one after the other while nothing else is going on, so typing and dragging hardly wait for them; until then the last count
 *  stands. That of the chosen one is known already, and is kept when another is chosen. */
function useProblems(job: Job, chosen: Surface | undefined, here: number): (s: Surface) => number {
  const known = useRef<Record<string, number>>({}), waiting = useRef(new Set<Surface>()), [, show] = useState(0);
  const { surfaces, layers, materials, rules, approvals, parts, site, units } = job, own = surfaces.find(s => s.id === chosen?.id);
  if (chosen) known.current[chosen.id] = here;
  useEffect(() => { waiting.current = new Set(surfaces); }, [surfaces, layers, materials, rules, approvals, parts, site, units]);
  useEffect(() => {
    if (own) waiting.current.delete(own);
    let wait = setTimeout(step, 500);
    function step() {
      const [s] = waiting.current; if (!s) { show(n => n + 1); return; }
      waiting.current.delete(s);
      try { known.current[s.id] = findings(job, s).wrong.length; } catch { known.current[s.id] = 0; /* its own drawing says why */ }
      wait = setTimeout(step, 15);
    }
    return () => clearTimeout(wait);
  }, [surfaces, layers, materials, rules, approvals, parts, site, units, own]);
  return s => known.current[s.id] ?? 0;
}
const Flag = ({ n }: { n: number }) => n ? <em className="flag" title={plural(n, 'problem')}><Icon name="warn" />{n}</em> : null;

/** The surfaces of the job: shape, name, size and what is wrong. The tile is named where it changes from the surface above, as in a finish schedule. Those of one space,
 *  which have its name in front, are under one heading that can be closed. */
export function SurfaceList({ job, seen, chosen, wrong, onChoose }: { job: Job; /** The job as it is laid out now. */ seen: Job; chosen?: Surface; /** Problems of the chosen one. */ wrong: number; onChoose: (s: Surface) => void }) {
  const problems = useProblems(seen, chosen, wrong), id = useId(); let above = '';
  const one = (s: Surface, short: string) => {
    const tile = wears(job, s), told = tile !== above, n = problems(s), size = sizeOf(s, job.units); above = tile;
    return <li key={s.id}><button aria-pressed={s === chosen} aria-label={s.name} aria-describedby={`${id}${s.id}`} title={`${s.name}, ${size} ${job.units}. ${tile}`} onClick={() => onChoose(s)}>
      <Outline surface={s} color={mainColor(job, s)} /><span>{short}{told && <small>{tile}</small>}</span><Flag n={n} /><i>{size}</i></button>
      <span id={`${id}${s.id}`} hidden>{`${size} ${job.units}. ${tile}${n ? `. ${plural(n, 'problem')}` : ''}`}</span></li>;
  };
  return <div className="surfaces">{grouped(job.surfaces).map(g => g.title
    ? <details key={g.items[0].item.id} open><summary>{g.title}<small>{g.items.length}</small><Flag n={g.items.reduce((t, x) => t + problems(x.item), 0)} /></summary><ul>{g.items.map(x => one(x.item, x.short))}</ul></details>
    : <ul key={g.items[0].item.id}>{one(g.items[0].item, g.items[0].short)}</ul>)}</div>;
}

/** On a phone, where a step is about one surface but not about its tile: which one it is, in one line above the page. */
export const SurfaceLine = ({ job, chosen, onChoose }: { job: Job; chosen: Surface; onChoose: (s: Surface) => void }) =>
  <label className="which-surface"><span>Surface</span><Choice label="Surface" value={chosen.id} options={job.surfaces.map(s => [s.id, s.name] as const)} onChange={id => onChoose(job.surfaces.find(s => s.id === id)!)} /></label>;

/** The heading of the list, with everything that can be added behind one word. In an empty job there is nothing else to do, so it stands open. */
export function SurfacesHead({ empty, busy, whole, single }: { empty: boolean; /** One of them is going on, so it stays in sight. */ busy: boolean; whole: ReactNode; single: ReactNode }) {
  const [open, setOpen] = useState(false), shown = open || busy || empty;
  return <><div className="surfaces-head"><h2>Surfaces</h2>{!empty && <button aria-expanded={shown} aria-label="Add a surface or space" disabled={busy} onClick={() => setOpen(!open)}><Icon name={shown ? 'up' : 'plus'} />Add</button>}</div>
    {shown && <div className="add-menu" role="group" aria-label="What to add" onClick={e => { if ((e.target as HTMLElement).closest('button')) setOpen(false); }}
      onKeyDown={e => { if (e.key === 'Escape' && !empty && !busy) { setOpen(false); (e.currentTarget.previousElementSibling?.querySelector('button') as HTMLElement | null)?.focus(); } }}>
      <h3>A whole space</h3>{whole}<h3>One wall or floor</h3>{single}</div>}</>;
}
