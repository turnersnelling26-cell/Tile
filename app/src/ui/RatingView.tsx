// Looking through the designs one by one and saying what is good or bad about each. The ratings steer how the next batch is drawn.
import { useEffect, useState } from 'react';
import { designSize } from '../core/inlayDesign.ts';
import { REASONS, VERDICTS, writeRatings, type AllRatings, type Rating } from '../core/ratings.ts';
import { formatLength, inches, type Units } from '../core/units.ts';
import { DesignPicture, loadGroups, storedRatings, storeRatings, type Group } from './designs.tsx';
import { saveText } from './files.ts';
import { atHome, WEB } from './home.ts';
import { today } from './today.ts';

const WORDS = { keep: 'Keep', almost: 'Almost', reject: 'Reject' };

export function RatingView({ units, onClose }: { units: Units; onClose: () => void }) {
  const [groups, setGroups] = useState<Group[]>([]), [batch, setBatch] = useState(''), [at, setAt] = useState(0), [problem, setProblem] = useState(''), [said, setSaid] = useState(''), [all, setAll] = useState<AllRatings>({}), [home, setHome] = useState(false);
  useEffect(() => {
    let here = true;
    void atHome().then(h => { if (here) setHome(h); });
    storedRatings().then(a => { if (here) setAll(a); }, e => { if (here) setProblem(`The ratings kept before cannot be read, and were left as they are. ${(e as Error).message}`); });
    loadGroups().then(g => { if (here) { setGroups(g); setBatch(g[0]?.name ?? ''); } }, e => { if (here) setProblem(`The designs could not be read. ${(e as Error).message}`); });
    return () => { here = false; };
  }, []);
  const group = groups.find(g => g.name === batch), item = group?.designs[at];
  const update = (change: (g: Group) => Group, store: () => Promise<AllRatings>) => {
    setSaid('');
    // Shown at once, so that typing is not held up; what cannot be kept is said.
    setGroups(now => now.map(g => g.name === batch ? change(g) : g));
    store().then(a => { setProblem(''); setAll(a); }, e => setProblem(`That could not be kept. ${(e as Error).message}`));
  };
  const rate = (id: string, rating: Rating | null) => update(g => ({ ...g, designs: g.designs.map(d => d.design.id === id ? { ...d, rating: rating ?? d.filed ?? null } : d) }),
    () => storeRatings(batch, b => { const { [id]: _, ...rest } = b.ratings; return { ...b, ratings: rating ? { ...rest, [id]: rating } : rest }; }));
  const save = async () => {
    if (!group) return;
    try {
      const ratings = Object.fromEntries(group.designs.flatMap(d => d.rating ? [[d.design.id, d.rating]] : []));
      const done = await saveText(writeRatings({ overall: group.overall, ratings }, group.designs.map(d => d.design.id), today()), 'ratings.json');
      if (done) { setProblem(''); setSaid(done === 'downloaded' ? 'Downloaded.' : 'Saved.'); }
    } catch (e) { setProblem(`The ratings could not be saved. ${(e as Error).message}`); }
  };
  const mine = all[batch]?.ratings ?? {}, rated = group?.designs.filter(d => d.rating).length ?? 0;
  return <main className="rating">
    <header><h1>Rate the designs</h1><button onClick={onClose}>Close</button></header>
    {problem && <p className="problem" role="alert">{problem}</p>}
    {!group && !problem && <p className="hint">Reading the designs</p>}
    {group && item && <>
      <div className="bar">
        <select aria-label="Batch" value={batch} onChange={e => { setBatch(e.target.value); setAt(0); setSaid(''); }}>{groups.map(g => <option key={g.name}>{g.name}</option>)}</select>
        <button disabled={at === 0} onClick={() => setAt(at - 1)}>Previous</button>
        <span>{at + 1} of {group.designs.length}, {rated} rated</span>
        <button disabled={at + 1 >= group.designs.length} onClick={() => setAt(at + 1)}>Next</button>
      </div>
      <DesignPicture design={item.design} />
      <h2>{item.design.id}</h2>
      <p className="hint">{designSize(item.design).map(v => formatLength(inches(v), units)).join(' × ')}{item.design.request && `. ${item.design.request}`}</p>
      <div className="bar" role="group" aria-label="Your rating">
        {VERDICTS.map(v => <button key={v} aria-pressed={item.rating?.verdict === v} onClick={() => rate(item.design.id, { reasons: [], note: '', ...item.rating, verdict: v })}>{WORDS[v]}</button>)}
        {mine[item.design.id] && <button onClick={() => rate(item.design.id, null)}>{item.filed ? 'Back to the rating in the file' : 'Clear'}</button>}
      </div>
      {item.rating && <>
        <div className="bar" role="group" aria-label="What is wrong">{REASONS.map(r => <label key={r}><input type="checkbox" checked={item.rating!.reasons.includes(r)}
          onChange={e => rate(item.design.id, { ...item.rating!, reasons: e.target.checked ? [...item.rating!.reasons, r] : item.rating!.reasons.filter(x => x !== r) })} />{r}</label>)}</div>
        <textarea aria-label="Note on this design" placeholder="What should be different?" value={item.rating.note} onChange={e => rate(item.design.id, { ...item.rating!, note: e.target.value })} />
      </>}
      <h2>The whole batch</h2>
      <textarea aria-label="Note on the whole batch" placeholder="What do you think of all of them together?" value={group.overall} onChange={e => { const overall = e.target.value; update(g => ({ ...g, overall }), () => storeRatings(batch, b => ({ ...b, overall }))); }} />
      <p><button className="main" disabled={!rated && !group.overall} onClick={save}>Save the ratings of {batch}</button> <span role="status">{said}</span></p>
      <p className="hint">Your ratings are kept {home ? WEB ? 'with the jobs of your company' : 'in the jobs folder on this PC' : 'in this browser'}. Save them as ratings.json in inlay/designs/{batch}, so that the next batch can be drawn by them.</p>
    </>}
  </main>;
}
