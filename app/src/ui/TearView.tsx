// Taking out the old: each wall and floor drawn as it is cut through, with what comes out of it, and beside it the area, weight, bags and order of work.
import { useMemo, useState } from 'react';
import { newId, type Job, type Tearout } from '../core/job.ts';
import { ADD_THINGS, BEHIND_WORDS, changeFace, COVER_WORDS, faceFrom, HAUL_WORDS, leaveFace, startTearout, TEAROUT_NOTES, tearoutAsks, tearoutOf, tearoutSteps, typedFace, weightWords, type Behind, type Cover, type OldRow } from '../core/tearout.ts';
import { formatArea, formatCut, formatLength } from '../core/units.ts';
import { tearoutHtml } from '../install/package.ts';
import { boardPlans, spaceOf, toBoard } from '../install/tape.ts';
import { BOARD_WORDS, GAIN_HEAD, gainRow, tearoutLine } from '../install/tearoutSheet.ts';
import { AreaInput, Choice, DecimalInput, LengthInput, NumberInput, Row, TextInput } from './fields.tsx';
import { todayWords } from './today.ts';
import { SheetButtons } from './SpeechChoice.tsx';

const LB = 0.45359237;
const COVER_LOOK: Record<Cover, string> = { tile: '#c8d3d6', stone: '#c9b99f', panel: '#eceae4', vinyl: '#a98f77', none: 'none' }, BEHIND_LOOK: Record<Behind, string> = { drywall: '#e3ded2', 'cement-board': '#a9abaa', mortar: '#b7aa98', plaster: '#d8cdb9', plywood: '#d2ab74', stays: 'none' };
const options = <T extends string>(o: Record<T, { name: string }>) => (Object.keys(o) as T[]).map(k => [k, o[k].name] as const);

/** A cut through the wall or floor: what stays is grey, what comes out has its color and a red line where the work stops. Thickness is to scale, as far as it fits. */
function CutThrough({ r }: { r: OldRow }) {
  const W = 150, H = 86, k = 40 / 25.4, wall = r.kind === 'wall', a = r.behind === 'stays' ? 0 : r.behindThick * k, b = r.cover === 'none' ? 0 : r.coverThick * k, base = 34, joints = r.cover === 'tile' || r.cover === 'stone' ? [28, 57] : [];
  const g = <><rect x="0" y="0" width={base} height="150" fill="var(--tone-m)" />{wall ? [8, 66, 124].map(y => <path key={y} d={`M2 ${y}h${base - 4}v14h${-(base - 4)}Zl${base - 4} 14m0 -14l${-(base - 4)} 14`} fill="#d3b283" stroke="#8c6b3e" strokeWidth=".8" />) : [12, 40, 68, 96, 124].map(y => <path key={y} d={`M4 ${y}l${base - 8} 9`} stroke="var(--tone-d)" />)}
    <rect x={base} y="0" width={a} height="150" fill={BEHIND_LOOK[r.behind]} />{r.behind === 'mortar' && Array.from({ length: 24 }, (_, i) => <circle key={i} cx={base + 3 + (i * 7.3) % Math.max(1, a - 5)} cy={(i * 29) % 148 + 2} r=".9" fill="#7d7061" />)}
    <rect x={base + a} y="0" width={b} height="150" fill={COVER_LOOK[r.cover]} stroke="#1b1d2055" strokeWidth=".6" />{[...joints, 86, 115].slice(0, joints.length ? 4 : 0).map(y => <rect key={y} x={base + a} y={y} width={Math.max(0, b - .6)} height="2" fill="#8b8d8e" />)}
    <path d={`M${base} -2v154`} stroke="var(--bad)" strokeWidth="2" strokeDasharray="5 3" /></>;
  return <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Cut through ${r.name}`}>{wall ? g : <g transform={`translate(0 ${H}) rotate(-90)`}>{g}</g>}</svg>;
}

/** Takes a scanned space from the old tile to the new board, and back. */
function NewBoard({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const [said, setSaid] = useState<string[]>([]), plans = useMemo(() => boardPlans(job), [job]), u = job.units;
  const go = (id: string, back = false) => { try { const { job: next, notes } = toBoard(job, id, back); onEdit(spaceOf(next)); setSaid(notes); } catch (e) { setSaid([(e as Error).message]); } };
  return <div className="new-board" role="group" aria-label="The drawing and the new board">{plans.map(p => { const b = p.scan.board, sizes = `${formatCut(p.width, u)} wide and ${formatCut(p.depth, u)} deep`; return <p key={p.scan.id}>
    {plans.length > 1 && <b>{p.scan.name}</b>}<span className="says">{p.done ? `The drawing is at the new board: ${sizes}.` : b ? `The walls were changed here since the drawing was taken to the new board. By the new thicknesses it is ${sizes}.` : `The drawing still ends at the old tile. At the new board it is ${sizes}; walls, floor and cuts follow, and the height stays.`}</span>
    <span>{!p.done && <button className="main" onClick={() => go(p.scan.id)}>{b ? 'Bring the drawing up to date' : 'Redraw to the new board'}</button>}{b && <button onClick={() => go(p.scan.id, true)}>Back to the old tile</button>}</span></p>; })}
    {said.map(x => <p key={x} className="caution" role="status">{x}</p>)}</div>;
}

export function TearView({ job, onEdit, onClose }: { job: Job; onEdit: (patch: Partial<Job>) => void; onClose: () => void }) {
  const s = useMemo(() => tearoutOf(job), [job]), t = job.tearout, u = job.units;
  if (!t || !s) return <div className="empty old-start"><h2>Taking out the old</h2><p>For a renovation: what comes out of each wall and floor, how heavy it is, how many bags, which dangers to think of, and lines for the estimate and the work plan.</p><p><button className="main" onClick={() => onEdit({ tearout: startTearout(job) })}>List what comes out</button> <button onClick={onClose}>Back to Setting</button></p></div>;
  const set = (patch: Partial<Tearout>) => onEdit({ tearout: { ...t, ...patch } }), change = (id: string, patch: Parameters<typeof changeFace>[2]) => onEdit({ tearout: changeFace(t, id, patch) }), html = () => tearoutHtml(job, todayWords());
  const setThing = (id: string, patch: Partial<Tearout['things'][number]>) => set({ things: t.things.map(x => x.id === id ? { ...x, ...patch } : x) }), left = job.surfaces.filter(x => x.type !== 'other' && !t.faces.some(f => f.surface === x.id)), kg = u === 'mm', per = kg ? 1 : LB;
  return <div className="build old">
    <section aria-label="The house and the debris">
      <button className="bare" onClick={onClose}>← Setting</button>
      <h2>The house</h2>
      <Row label="Built before 1978"><Choice label="Built before 1978" value={t.before1978} options={[['unknown', 'Not known yet'], ['yes', 'Yes'], ['no', 'No']]} onChange={before1978 => set({ before1978 })} /></Row>
      <h2>The debris</h2>
      <Row label="How it leaves"><Choice label="How the debris leaves" value={t.haul} options={(Object.keys(HAUL_WORDS) as Tearout['haul'][]).map(k => [k, HAUL_WORDS[k]] as const)} onChange={haul => set({ haul })} /></Row>
      {t.haul === 'bags' && <Row label="In one bag"><NumberInput label="Weight in one bag" unit={kg ? ' kg' : ' lb'} min={3} max={kg ? 200 : 440} value={+(t.bag / per).toFixed(1)} onChange={n => set({ bag: n * per })} /></Row>}
      {s.gains.length > 0 && <><h2>The new wall</h2><Row label="New board"><LengthInput label="Thickness of the new board" units={u} min={0} max={100} value={t.board} onChange={board => set({ board })} /></Row></>}
      <h2>In this order</h2><ol className="wet-steps">{tearoutSteps(t, s).map(x => <li key={x}>{x}</li>)}</ol>
      <div className="put"><SheetButtons job={job} html={html} what="tear-out sheet" file="tear-out" /></div>
    </section>
    <section aria-label="What comes out">
      <h2 className="sum">{tearoutLine(job, s)}</h2>
      {s.unweighed.length > 0 && <p className="hint">Not in the weight, because it is not known: {s.unweighed.join(', ')}.</p>}
      {tearoutAsks(job, t).map(x => <p key={x} className="caution" data-ask="">{x}</p>)}
      {s.warnings.map(w => <p key={w.text} className="caution">{w.text} <span className="hint">{w.source.split(' and ').map((x, i) => <span key={x}>{i ? ', ' : ''}<a href={x} target="_blank" rel="noreferrer">{i ? 'and there' : 'Read it there'}</a></span>)}</span></p>)}
      <h3>Walls and floors</h3>
      <p className="hint">Left of the red line stays, right of it comes out. Open a small spot first: thicknesses are usual ones until you have looked.</p>
      <ul className="olds" aria-label="Walls and floors that come out">{s.rows.map(r => <li key={r.id} data-old={r.id}><CutThrough r={r} /><div>
        <div className="top"><TextInput label={`Name of ${r.name}`} value={r.name} onChange={name => change(r.id, { name })} /><button aria-label={`Leave ${r.name} as it is`} title="Nothing is taken out here" onClick={() => onEdit({ tearout: leaveFace(job, t, r.id) })}>×</button></div>
        <label>On it<Choice label={`On ${r.name}`} value={r.cover} options={options(COVER_WORDS)} onChange={cover => change(r.id, { cover })} /></label>{r.cover === 'none' ? <span /> : <label>Thick<LengthInput label={`Covering of ${r.name}, thick`} units={u} min={0} max={200} value={r.coverThick} onChange={coverThick => change(r.id, { coverThick })} /></label>}
        <label>Behind it<Choice label={`Behind ${r.name}`} value={r.behind} options={options(BEHIND_WORDS)} onChange={behind => change(r.id, { behind })} /></label>{r.behind === 'stays' ? <span /> : <label>Thick<LengthInput label={`Behind ${r.name}, thick`} units={u} min={0} max={300} value={r.behindThick} onChange={behindThick => change(r.id, { behindThick })} /></label>}
        <label>Area<AreaInput label={`Area of ${r.name}`} units={u} value={r.now || null} onChange={v => { if (v) change(r.id, { area: v }); }} /></label><span className="weigh"><small>{r.surface ? 'as drawn' : <>typed {job.surfaces.some(x => x.id === r.id) && <button className="bare link" onClick={() => set({ faces: t.faces.map(f => f.id === r.id ? { ...f, surface: r.id } : f) })}>as drawn</button>}</>}</small><b>{r.kg === null ? 'Weight not known' : weightWords(r.kg, u)}</b></span></div></li>)}</ul>
      <p className="old-adds">{left.map(x => <button key={x.id} onClick={() => set({ faces: [...t.faces, { ...faceFrom(x, 'drywall'), id: newId(x.id, t.faces.map(f => f.id)) }] })}>+ {x.name}</button>)}<button onClick={() => set({ faces: [...t.faces, typedFace(t, 'wall')] })}>+ Another wall</button><button onClick={() => set({ faces: [...t.faces, typedFace(t, 'floor')] })}>+ Another floor</button></p>
      <h3>Fixtures and the rest</h3>
      {t.things.length > 0 && <table aria-label="Fixtures that come out"><thead><tr><th>What</th><th>How many</th><th>What happens to it</th><th>Weight of one, {kg ? 'kg' : 'lb'}</th><th /></tr></thead><tbody>{t.things.map(x => <tr key={x.id}><td><TextInput label={`Name of ${x.name}`} value={x.name} onChange={name => setThing(x.id, { name })} /></td><td><NumberInput label={`How many: ${x.name}`} min={0} max={10000} value={x.count} onChange={count => setThing(x.id, { count })} /></td>
        <td><Choice label={`What happens to ${x.name}`} value={x.keep ? 'keep' : 'out'} options={[['out', 'Goes out'], ['keep', 'Set aside and put back']]} onChange={v => setThing(x.id, { keep: v === 'keep' })} /></td><td>{!x.keep && <DecimalInput label={`Weight of ${x.name}`} min={0} max={10000} value={x.weight === null ? null : +(x.weight / per).toFixed(1)} onChange={n => setThing(x.id, { weight: n === null ? null : n * per })} />}</td><td><button aria-label={`Remove ${x.name}`} onClick={() => set({ things: t.things.filter(y => y !== x) })}>×</button></td></tr>)}</tbody></table>}
      <p className="old-adds">{ADD_THINGS.map(([name, keep]) => <button key={name} onClick={() => set({ things: [...t.things, { id: newId(name, t.things.map(x => x.id)), name, count: 1, keep, weight: null }] })}>+ {name}</button>)}</p>
      {s.gains.length > 0 && <><h3>How the room changes</h3><table aria-label="How the room changes"><thead><tr>{GAIN_HEAD.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{s.gains.map(g => <tr key={g.name}>{gainRow(job, g).map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody></table><p className="hint">Because the video was measured to the face of the old tile. Reckoned with a new board of {formatLength(t.board, u)}. {BOARD_WORDS}</p><NewBoard job={job} onEdit={onEdit} /></>}
      {TEAROUT_NOTES.map(n => <p key={n} className="hint">{n}</p>)}
      <p><button onClick={() => { onEdit({ tearout: undefined }); onClose(); }}>Nothing is taken out on this job</button></p>
      <p className="hint">{formatArea(s.walls + s.floors, u)} in all goes into the estimate and the work plan at your own rates and speed.</p>
    </section>
  </div>;
}
