// Glass made to measure, under the fixtures: each opening of the shower, and the rim of a tub, as it is seen from outside, with the few sizes a person types and the sheet for the glass shop.
import { useMemo, useState } from 'react';
import { glassOpenings, glassPrice, LEVEL, readyDoor, TUB_FIRST, undrawn, withGlass, withGlassPrice, type EndName, type GlassOpening, type GlassPatch } from '../core/glassOrder.ts';
import type { Job } from '../core/job.ts';
import { formatCut } from '../core/units.ts';
import { GLASS_FIRST, glassRows, glassSvg, HOW_WORDS, TOP_WORDS, USE_WORDS, woodWords } from '../install/glassSheet.ts';
import { glassHtml } from '../install/package.ts';
import { Choice, MaybeLengthInput, MoneyInput, Row, TextInput } from './fields.tsx';
import { SheetButtons } from './SpeechChoice.tsx';
import './glass.css';

const SIDES: EndName[] = ['left', 'right'], given = <K extends string>(words: Record<K, string>, open: string) => [['', open], ...Object.entries(words)] as [K | '', string][];

/** How far out of plumb: a length and which way, so that nobody has to think about plus and minus. */
function LeanField({ job, o, side, onEdit }: { job: Job; o: GlassOpening; side: EndName; onEdit: (p: GlassPatch) => void }) {
  const own = o.typed?.lean?.[side], [away, setAway] = useState(own !== undefined && own < 0), label = `${o.name}: ${side} wall out of plumb`, x = o.ends[side], read = own === undefined && x.lean.how === 'taped';
  return <Row label={side === 'left' ? 'Left wall' : 'Right wall'}><span className="lean"><MaybeLengthInput label={label} units={job.units} value={own === undefined ? null : Math.abs(own)} placeholder={read ? `${formatCut(Math.abs(x.lean.mm!), job.units)}, on site` : 'not measured'} onChange={v => onEdit({ lean: { [side]: v === null ? null : away ? -v : v } })} />
    <Choice label={`${label}, which way`} value={away ? 'away' : 'over'} options={[['over', 'top leans in'], ['away', 'top leans out']]} onChange={w => { setAway(w === 'away'); if (own) onEdit({ lean: { [side]: Math.abs(own) * (w === 'away' ? -1 : 1) } }); }} /></span></Row>;
}

/** Out of level: how much, and which way it falls or rises. */
function LevelField({ label, name, value, drawn, ways, job, onEdit }: { label: string; name: string; value: number | undefined; drawn: string; /** What more than zero means, and less. */ ways: [string, string]; job: Job; onEdit: (v: number | null) => void }) {
  const [less, setLess] = useState(value !== undefined && value < 0);
  return <Row label={label}><span className="lean"><MaybeLengthInput label={name} units={job.units} value={value === undefined ? null : Math.abs(value)} placeholder={drawn} onChange={v => onEdit(v === null ? null : less ? -v : v)} />
    <Choice label={`${name}, which way`} value={less ? 'less' : 'more'} options={[['more', ways[0]], ['less', ways[1]]]} onChange={w => { setLess(w === 'less'); if (value) onEdit(Math.abs(value) * (w === 'less' ? -1 : 1)); }} /></span></Row>;
}

function OpeningCard({ job, o, onEdit }: { job: Job; o: GlassOpening; onEdit: (p: GlassPatch) => void }) {
  const len = (n: number) => formatCut(n, job.units), t = o.typed, field = (words: string, label: string, value: number | null | undefined, put: (v: number | null) => GlassPatch, placeholder: string) => <Row label={words}><MaybeLengthInput label={`${o.name}: ${label}`} units={job.units} value={value ?? null} placeholder={placeholder} onChange={v => onEdit(put(v))} /></Row>;
  const was = (s: GlassOpening['height']) => s.mm === null ? 'needs the height' : `${len(s.mm)}, ${s.how === 'worked out' ? 'worked out' : 'drawn'}`, walls = SIDES.filter(s => o.ends[s].kind === 'wall'), none = o.use === 'none', drawnLevel = (n: number, how: string) => how === 'unknown' ? 'not measured' : Math.abs(n) < 0.4 ? 'level, drawn' : `${len(Math.abs(n))}, drawn`, door = o.use === 'door' || o.use === 'slider';
  return <article className="glass-card" aria-label={o.name}>
    <figure><figcaption><b>{o.name}</b> <span>seen from outside</span></figcaption><div className="paper" dangerouslySetInnerHTML={{ __html: glassSvg(job, o) }} /></figure>
    <div className="glass-fields">
      <Row label="What stands here"><Choice label={`${o.name}: what stands here`} value={t?.use ?? ''} options={given(USE_WORDS, o.useDrawn && o.use ? `${USE_WORDS[o.use]}, as drawn` : 'Not decided')} onChange={v => onEdit({ use: v || null })} /></Row>
      {!none && <>
        {field('Height of the glass', 'height', t?.height, v => ({ height: v }), 'not decided')}
        {o.use === 'door' && <Row label="Hinges"><Choice label={`${o.name}: hinges`} value={t?.hinge ?? ''} options={[['', 'Not decided'], ['left', 'At the left'], ['right', 'At the right']]} onChange={v => onEdit({ hinge: v || null })} /></Row>}
        {(door || o.use === 'fixed') && field(door ? 'Width of the door' : 'Width of the glass', 'width of the glass', t?.pane, v => ({ pane: v }), !door || o.pane ? was(o.pane?.width ?? o.width.bottom) : 'not decided')}
        {o.pane && o.pane.width.mm! < o.all - 10 && field('Starts from the left', 'from the left', t?.from, v => ({ from: v }), o.pane.from === null ? 'not decided' : `${len(o.pane.from)}, as shown`)}
        <Row label="Top"><Choice label={`${o.name}: top`} value={t?.top ?? ''} options={given(TOP_WORDS, 'Not decided')} onChange={v => onEdit({ top: v || null })} /></Row>
        <fieldset><legend>Taped between the finished walls</legend>
          {field('At the bottom', 'width at the bottom', t?.widths?.bottom, v => ({ widths: { bottom: v } }), was(o.width.bottom))}
          {field('At half height', 'width at half height', t?.widths?.middle, v => ({ widths: { middle: v } }), was(o.width.middle))}
          {field('At the top', 'width at the top', t?.widths?.top, v => ({ widths: { top: v } }), was(o.width.top))}</fieldset>
        {walls.length > 0 && <fieldset><legend>Out of plumb</legend>{walls.map(s => <LeanField key={s} job={job} o={o} side={s} onEdit={onEdit} />)}
          {field('On a level of', 'length of the level', t?.level, v => ({ level: v }), len(LEVEL))}</fieldset>}
        <fieldset><legend>{o.tub ? 'Rim of the tub' : o.curb ? 'Curb out of level' : 'Floor out of level'}</legend>
          {o.tub && field('Width of the rim', 'width of the rim', t?.rim, v => ({ rim: v }), 'not measured')}
          <LevelField job={job} label="End to end" name={`${o.name}: out of level, end to end`} value={t?.rise} drawn={drawnLevel(o.slope.along, o.slope.how.along)} ways={['right higher', 'left higher']} onEdit={v => onEdit({ rise: v })} />
          <LevelField job={job} label="Front to back" name={`${o.name}: out of level, front to back`} value={t?.fall} drawn={drawnLevel(o.slope.across, o.slope.how.across)} ways={[o.tub ? 'falls into tub' : 'falls inward', 'falls to room']} onEdit={v => onEdit({ fall: v })} /></fieldset>
        {o.tub && <Row label="Shower head"><Choice label={`${o.name}: shower head`} value={t?.head ?? ''} options={given({ left: 'At the left end', right: 'At the right end', back: 'On the wall behind' }, o.tub.head.how === 'drawn' ? `${{ left: 'Left end', right: 'Right end', back: 'Wall behind' }[o.tub.head.at!]}, as drawn` : 'Not known')} onChange={v => onEdit({ head: v || null })} /></Row>}
        <Row label="Goes round"><TextInput label={`${o.name}: goes round`} optional placeholder="a sill, a pipe, a half wall" value={t?.around ?? ''} onChange={v => onEdit({ around: v })} /></Row>
        <Row label="Metal"><TextInput label={`${o.name}: metal`} optional placeholder={o.metal || 'finish of the hinges'} value={t?.metal ?? ''} onChange={v => onEdit({ metal: v })} /></Row></>}
    </div>
    {!none && <details className="glass-more"><summary>All sizes, and where each comes from</summary><table><tbody>{glassRows(job, o).map(r => <tr key={r.what}><td>{r.what}</td><td>{r.size || <span className="caution">to fill in</span>}</td><td><small>{r.how ? HOW_WORDS[r.how] : ''}</small></td></tr>)}</tbody></table>{woodWords(job, o).map(x => <p key={x} className="hint">{x}</p>)}</details>}
    {!none && o.wanted && !o.there.length && undrawn(o) && <p className="hint">Not seen in 3D and pictures yet. Still open: {undrawn(o)}.</p>}
    {!none && o.points.length > 0 && <ul className="glass-points">{o.points.map(p => <li key={p} className="caution">{p}</li>)}</ul>}
  </article>;
}

export function GlassPart({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const all = useMemo(() => { try { return glassOpenings(job); } catch (e) { return (e as Error).message; } }, [job]), [asked, setAsked] = useState(false);
  if (all === TUB_FIRST) return <section className="glass-part" aria-label="Glass made to measure"><h2>Glass made to measure</h2><p className="hint">{TUB_FIRST}</p></section>;
  if (typeof all === 'string') return null; // no shower, or none with an open side
  const ready = readyDoor(job), wanted = all.filter(o => o.wanted), show = asked || wanted.length > 0 || !!job.glass?.length;
  return <section className="glass-part" aria-label="Glass made to measure">
    <div className="lead"><div><h2>Glass made to measure</h2><p>{wanted.length ? GLASS_FIRST : ready ? `A ready door is chosen: ${ready.name}. This is only for glass that a shop makes.` : 'No glass is asked for yet. Say what stands in each opening, and the sheet for the glass shop is made from the drawing. Once its width, height and place are known, it is seen in 3D and in pictures.'}</p></div>
      <div className="actions">{wanted.length > 0 ? <SheetButtons job={job} html={() => glassHtml(job, new Date().toLocaleDateString('en-US', { dateStyle: 'long' }))} what="glass sheet" file="glass-order" /> : !show && <button onClick={() => setAsked(true)}>Have glass made</button>}</div></div>
    {wanted.length > 0 && ready && <p className="caution">A ready door is on the buying list too: {ready.name}. Leave it out above if the glass shop makes the door.</p>}
    {show && all.map(o => <OpeningCard key={o.id} job={job} o={o} onEdit={p => onEdit(withGlass(job, o, p, all))} />)}
    {wanted.length > 0 && <div className="glass-price"><Row label="Price to the client, fitted"><MoneyInput label="Price of the glass" currency={job.currency} value={glassPrice(job)} onChange={v => onEdit(withGlassPrice(job, v || null))} /></Row><p className="hint">Goes into the estimate as its own line, as it stands here. Ask the glass shop for theirs with the sheet, and add your part.</p></div>}
  </section>;
}
