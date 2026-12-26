// Cut from stone or printed on tile: one choice for every inlay, mosaic and drawn border, there and back.
import { useRef, useState } from 'react';
import { bothWays, type BothWays } from '../core/bothWays.ts';
import type { FieldLayer, Job, Layer, Print } from '../core/job.ts';
import { askOf, BLANKS, cutAgain, NOT_STONE, printAgain, printInstead, type PrintAsk } from '../core/printed.ts';
import { formatLength, inches } from '../core/units.ts';
import { Choice, LengthInput, Row } from './fields.tsx';
import { LookRow } from './LookPick.tsx';

/** `print` is there when the design is printed now, and `layer` is then the tile it lies on. */
export function MadeAs({ job, layer, print, onJob }: { job: Job; layer: Layer; print: Print | null; onJob: (job: Job, said: string) => void }) {
  const [wrong, setWrong] = useState(''), [both, setBoth] = useState<{ job: Job; ways: BothWays } | null>(null), ask = print && askOf(job, print.id);
  const soon = useRef(0); // a color is picked by dragging, and each one is drawn anew
  const go = (make: () => { job: Job; said?: string[] }) => { try { const { job: next, said } = make(); setWrong(''); onJob(next, said?.filter(s => s !== NOT_STONE).join(' ') ?? 'It is cut from stone again, as it was.'); } catch (e) { setWrong((e as Error).message); } };
  const again = (patch: PrintAsk) => go(() => ({ ...printAgain(job, print!.id, patch), said: [] })), here = job.materials.find(m => m.id === (layer as FieldLayer).material), side = typeof ask?.tile === 'number' ? ask.tile : null;
  return <div className="made-as">
    <Row label="Made as"><Choice label="Made as" value={print ? 'printed' : 'cut'} options={[['cut', layer.type === 'mosaic' || print && job.artworks!.find(a => a.id === print.art)!.from!.layer.type === 'mosaic' ? 'Cut stone chips' : 'Cut stone'], ['printed', 'Printed tile']]} onChange={v => go(() => v === 'printed' ? printInstead(job, layer.id) : { job: cutAgain(job, print!.id) })} /></Row>
    {print && ask && <>
      <p className="hint">{NOT_STONE}</p>
      <Row label="Printed on"><Choice label="Tile it is printed on" value={side === null ? 'own' : String(side)} options={[...BLANKS.map(b => [String(inches(b)), `White tile, ${formatLength(inches(b), job.units, false)} x ${formatLength(inches(b), job.units)}`] as [string, string]), ...side === null ? [['own', here?.name ?? 'Tile of the job'] as [string, string]] : BLANKS.some(b => inches(b) === side) ? [] : [[String(side), `White tile, ${formatLength(side, job.units)}`] as [string, string]]]} onChange={v => v !== 'own' && again({ tile: Number(v) })} /></Row>
      <LookRow label="Grout" name="Grout between the printed tiles" job={job} beside={here} value={(layer as FieldLayer).grout} options={job.materials.filter(m => m.type === 'grout').map(m => [m.id, m.name] as const)} onChange={grout => again({ grout })} />
      <Row label="Shows"><Choice label="What is printed" value={ask.look ?? 'stone'} options={[['stone', 'Stone with its veins'], ['plain', 'Plain colors']]} onChange={look => again({ look })} /></Row>
      <Row label="Lines between"><Choice label="Lines between the pieces" value={ask.line ? 'on' : 'off'} options={[['on', 'Printed'], ['off', 'Left out']]} onChange={v => again({ line: v === 'on' ? {} : null })} /></Row>
      {ask.line && <><Row label="Line width"><LengthInput label="Width of the lines" units={job.units} min={0.1} max={20} value={ask.line.width!} onChange={width => again({ line: { width } })} /></Row>
        <Row label="Line color"><input type="color" aria-label="Color of the lines" key={ask.line.color} defaultValue={ask.line.color} onChange={e => { const color = e.target.value; clearTimeout(soon.current); soon.current = window.setTimeout(() => again({ line: { color } }), 500); }} /></Row></>}</>}
    {wrong && <p className="problem" role="alert">{wrong}</p>}
    <details onToggle={e => { if (e.currentTarget.open && both?.job !== job) try { setBoth({ job, ways: bothWays(job, print?.id ?? layer.id) }); } catch (x) { setWrong((x as Error).message); } }}><summary>Cut or printed, side by side</summary>
      {both && <>{both.job !== job && <p className="caution">The design has changed since. <button onClick={() => setBoth({ job, ways: bothWays(job, print?.id ?? layer.id) })}>Compare again</button></p>}<dl className="both-ways">{both.ways.rows.map(r => <div key={r.what}><dt>{r.what}</dt><dd><b>Cut:</b> {r.cut}.</dd><dd><b>Printed:</b> {r.printed}.</dd></div>)}</dl></>}</details>
  </div>;
}
