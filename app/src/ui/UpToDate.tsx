// How up to date the catalog is: when each maker was last looked at, what it has changed since, and a button for each thing the app would otherwise do by itself.
import { useEffect, useState } from 'react';
import type { KeeperState, MakerState } from '../../server/readers/keeper.ts';
import { plural } from '../core/words.ts';
import { catalogState, hear, lookNow, setKeeping, takeIn } from './home.ts';

const day = (d: string) => d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { dateStyle: 'medium' }) : 'never';
const WORDS = [['fresh', 'New'], ['gone', 'Gone'], ['changed', 'Changed']] as const;

/** Null while the app was opened without its own server, where nothing can be kept up to date. */
export function useKeeper(): KeeperState | null {
  const [state, setState] = useState<KeeperState | null>(null);
  useEffect(() => {
    let on = true; const read = () => void catalogState().then(s => { if (on) setState(s); }, () => {}); read();
    const stop = hear(t => { if (t.type === 'catalog' || t.type === 'back') read(); });
    return () => { on = false; stop(); };
  }, []);
  return state;
}
export const waiting = (s: KeeperState): number => s.makers.filter(m => m.found && m.found.fresh + m.found.changed + m.found.gone > 0).length;

export function UpToDate({ state, onClose }: { state: KeeperState; onClose: () => void }) {
  const [problem, setProblem] = useState(''), run = (work: Promise<unknown>) => { setProblem(''); work.catch((e: Error) => setProblem(e.message)); }, busy = !!state.sheetsBusy || state.makers.some(m => m.busy), changed = state.others.filter(o => o.changed.length);
  return <section aria-label="Keeping the catalog up to date" className="keeping">
    <button className="bare back" onClick={onClose}>← Products</button>
    <h2>Keeping the catalog up to date</h2>
    <p>Makers change their ranges all the time. Tile looks at their sites about once a month to see what changed, and reads them again completely once a year. It asks slowly, keeps to the pages each site lets programs read, and sends nothing about you. <b>Jobs keep the products they have.</b></p>
    <div className="actions"><button className="main" disabled={busy} onClick={() => run(lookNow())}>{busy ? 'Working' : 'Check now'}</button><label className="tick"><input type="checkbox" checked={state.on} onChange={e => run(setKeeping(e.target.checked))} /> Do this by itself</label></div>
    {problem && <p className="problem" role="alert">{problem}</p>}
    <h3>Read by the app</h3>
    {state.makers.map(m => <MakerCard key={m.id} m={m} busy={busy} on={state.on} onTake={full => run(takeIn(m.id, full))} />)}
    <h3>Every other maker</h3>
    <p className="hint">The app cannot read these again by itself yet. It asks whether the page or sheet a fact was read on has been changed since. {state.sheetsBusy ? `Asking now: ${state.sheetsBusy.done} of ${state.sheetsBusy.of}.` : state.sheetsLooked ? `Last asked ${day(state.sheetsLooked)}, next about ${day(state.nextSheets)}.` : `Not asked yet; the first time is about ${day(state.nextSheets)}.`}</p>
    {changed.length > 0 && <><p className="caution">Changed since they were read, so compare before you order:</p><ul className="with">{changed.flatMap(o => o.changed.map(c => <li key={c.url}><b>{o.maker}</b> <a href={c.url} target="_blank" rel="noreferrer">{c.title}</a><small>changed {day(c.on)}</small></li>))}</ul></>}
    <table><thead><tr><th>Maker</th><th>Pages and sheets</th><th>Last read</th><th>Since then</th></tr></thead>
      <tbody>{state.others.map(o => <tr key={o.maker}><td>{o.maker}</td><td>{o.sheets}</td><td>{day(o.read)}</td><td>{[o.changed.length && `${o.changed.length} changed`, o.gone && `${o.gone} no longer there`, o.closed && `${o.closed} may not be asked: look by hand`].filter(Boolean).join(', ') || (state.sheetsLooked ? 'No change seen' : 'Not asked yet')}</td></tr>)}</tbody></table>
  </section>;
}

function MakerCard({ m, busy, on, onTake }: { m: MakerState; busy: boolean; on: boolean; onTake: (full: boolean) => void }) {
  const f = m.found, n = f ? f.fresh + f.changed + f.gone : 0;
  return <article aria-label={m.name}>
    <h4>{m.name} <small>{plural(m.items, 'item')}</small></h4>
    <dl><div><dt>Last look</dt><dd>{day(m.looked)}{on && <small> next about {day(m.nextLook)}</small>}</dd></div><div><dt>Last full reading</dt><dd>{day(m.full)}{on && <small> next about {day(m.nextFull)}</small>}</dd></div></dl>
    {m.busy && <p role="status">{m.busy.what === 'looking' ? 'Looking at what changed' : <>Reading {m.busy.done} of {m.busy.of} pages. You can go on working. <progress value={m.busy.done} max={m.busy.of} /></>}</p>}
    {m.problem && <p className="caution">{m.problem}</p>}
    {!m.busy && f && (n ? <p><b>Its site has changed:</b> {[f.fresh && plural(f.fresh, 'new page'), f.changed && `${plural(f.changed, 'page')} changed`, f.gone && `${plural(f.gone, 'page')} gone`].filter(Boolean).join(', ')}.</p> : <p>Nothing changed when it was last looked at.</p>)}
    <p className="hint">{m.terms.says} <a href={m.terms.url} target="_blank" rel="noreferrer">Its legal notice</a>, read {day(m.terms.read)}.</p>
    <div className="actions">{n > 0 && <button className="main" disabled={busy} onClick={() => onTake(false)}>Take in the changes</button>}<button disabled={busy} title="Every page, slowly: this takes an hour or more in the background" onClick={() => onTake(true)}>Read everything again</button></div>
    {m.taken && WORDS.some(([k]) => m.taken!.counts[k] > 0) && <details><summary>Taken in on {day(m.taken.on)}: {WORDS.map(([k, w]) => `${m.taken!.counts[k]} ${w.toLowerCase()}`).join(', ')}</summary>
      {WORDS.map(([k, w]) => m.taken![k].length > 0 && <div key={k}><b>{w}</b><ul>{m.taken![k].map(x => <li key={x}>{x}</li>)}</ul>{m.taken!.counts[k] > m.taken![k].length && <small>and {m.taken!.counts[k] - m.taken![k].length} more</small>}</div>)}</details>}
  </article>;
}
