// After a wall is composed by hand: the rest of the room to go with it, in three ways seen as pictures. It is what the tool carry_idea does (core/roomIdea.ts). One press lays a way, as one step for Undo; another press takes another in its place.
import { useEffect, useRef, useState } from 'react';
import type { Job } from '../core/job.ts';
import { svgUrl } from '../core/prints.ts';
import { CARRIES, restOf, type Carry } from '../core/roomIdea.ts';
import { FAMILIES, FAMILY_COLORS } from '../core/fixtures.ts';
import { useCatalog } from './catalog.ts';
import { Icon } from './icons.tsx';
import type { Answer, Ask, Way } from './CarryPartWorker.ts';
import './CarryPart.css';

const WAYS = Object.keys(CARRIES) as Carry[];
/** What came back from the worker is a copy. Whatever is still the same is taken from the job, so that nothing else on the page is worked out again. */
function kin(was: Job, now: Job): Job {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b), list = <T extends { id: string }>(a: T[], b: T[]): T[] => { if (same(a, b)) return a; const by = new Map(a.map(x => [x.id, x])); return b.map(x => same(by.get(x.id), x) ? by.get(x.id)! : x); };
  const out = Object.fromEntries(Object.entries(now).map(([k, v]) => { const old = was[k as keyof Job]; return [k, same(old, v) ? old : v]; })) as Job;
  return { ...out, history: was.history, surfaces: list(was.surfaces, now.surfaces), materials: list(was.materials, now.materials), layers: list(was.layers, now.layers) };
}

export function CarryPart({ job, surfaces, focus, onTake, onClose }: { job: Job; /** The walls that speak. */ surfaces: string[]; /** It was opened from its button, so the keyboard goes on from here. */ focus: boolean; onTake: (job: Job, words: string) => void; onClose: () => void }) {
  const { catalog, problem } = useCatalog(), key = surfaces.join();
  // The three are worked out for the job as it was before one of them was laid, and anew when something else changes.
  const [base, setBase] = useState(job), [way, setWay] = useState<Carry | null>(null), taking = useRef<Carry | null>(null), laid = useRef<{ job: Job; way: Carry } | null>(null);
  useEffect(() => {
    if (taking.current) { laid.current = { job, way: taking.current }; setWay(taking.current); taking.current = null; }
    else if (job === laid.current?.job) setWay(laid.current.way); else { setWay(null); if (job !== base) { laid.current = null; setBase(job); } }
  }, [job]);
  const worker = useRef<Worker | null>(null), n = useRef(0), told = useRef<object | null>(null), [made, setMade] = useState<{ of: Job; ways: Partial<Record<Carry, Way>>; failed: string }>({ of: base, ways: {}, failed: '' });
  useEffect(() => { const w = new Worker(new URL('./CarryPartWorker.ts', import.meta.url), { type: 'module' }); worker.current = w; told.current = null; return () => w.terminate(); }, []);
  useEffect(() => {
    if (!catalog) return; const w = worker.current!, mine = ++n.current;
    w.onmessage = (e: MessageEvent<Answer>) => { const a = e.data; if (a.n !== mine) return; setMade(m => { const now = m.of === base ? m : { of: base, ways: {}, failed: '' }; return 'failed' in a ? { ...now, failed: a.failed } : { ...now, ways: { ...now.ways, [a.way]: a } }; }); };
    w.postMessage({ n: mine, job: { ...base, history: [] }, surfaces, ...told.current === catalog ? {} : { catalog } } satisfies Ask); told.current = catalog;
  }, [base, catalog, key]);
  const box = useRef<HTMLElement>(null); useEffect(() => { if (focus) box.current?.focus({ preventScroll: true }); }, []);
  const ready = made.of === base ? made : null, all = WAYS.flatMap(k => ready?.ways[k] ?? []), rest = restOf(base, surfaces), over = rest.filter(s => base.layers.some(l => l.type === 'field' && l.surface === s.id)), notes = [...new Set(all.flatMap(w => w.notes))], shared = notes.filter(x => all.length === WAYS.length && all.every(w => w.notes.includes(x)));
  const metal = all[0]?.metal; // it goes with the wall, so it is the same for all three
  const take = (w: Way) => { taking.current = w.way; onTake(kin(base, w.job), `${CARRIES[w.way][0]} is laid: ${w.lays.map(([at]) => at.toLowerCase()).join(', ').replace(/, (?!.*( and |, ))/, ' and ')}.${w.metal.said.length ? ` ${w.metal.said.join(' ')}` : ''} Undo takes it back in one step.`); };
  return <section ref={box} tabIndex={-1} className="carry" aria-label="The rest of the room">
    <header><h2>The rest of the room</h2><p>{way ? 'Laid. Press another to see it instead.' : `Real tile to go with this wall. Press one to lay it.${over.length ? ' It takes the place of the tile that lies there now.' : ''}`}</p><button className="bare" aria-label="Close the rest of the room" title="Close" onClick={onClose}>×</button></header>
    {(problem || ready?.failed) && <p className="problem" role="alert">{problem ? `The catalog could not be read. ${problem}` : ready!.failed}</p>}
    <ul>{WAYS.map(k => { const w = ready?.ways[k], [name, says] = CARRIES[k]; return <li key={k}><button aria-pressed={way === k} disabled={!w || !w.lays.length} onClick={() => { if (way !== k) take(w!); }}>
      <span className="carry-face">{w && <img src={svgUrl(w.svg)} alt="" />}</span>
      <span className="carry-words"><b>{way === k && <Icon name="good" />}{name}</b><span>{says}</span>{w?.lays.filter(([at]) => /floor/i.test(at)).map(([at, tile]) => <small key={at}>{at}: {tile}</small>)}{w && w.lays.length > 0 && <small className="carry-metal"><i style={{ background: FAMILY_COLORS[w.metal.family] }} />Metal: {FAMILIES[w.metal.family].toLowerCase()}</small>}{w?.notes.filter(x => !shared.includes(x)).map(x => <small key={x} className="carry-note"><Icon name="warn" />{x}</small>)}</span></button></li>; })}</ul>
    {metal && all.some(w => w.lays.length) && <p className="carry-note"><span>{FAMILIES[metal.family]} {/^as /.test(metal.why) ? 'it is,' : 'goes with it:'} {metal.why}. {metal.said.length ? `With any of the three: ${metal.said.map(x => x.replace(/\.$/, '')).join('; ')}.` : ''}</span></p>}
    {shared.length > 0 && <p className="carry-note">{shared.map(x => <span key={x}><Icon name="warn" />{x}</span>)}</p>}
  </section>;
}
