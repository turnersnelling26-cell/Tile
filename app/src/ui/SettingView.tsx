import { useMemo } from 'react';
import { newId, type Edge, type Job, type Material, type MovementJoint, type Surface } from '../core/job.ts';
import { bounds, signedArea } from '../core/geometry.ts';
import { keptDry } from '../core/amounts.ts';
import { dealtWith, movementProblems, needsJoint, sealAll } from '../core/edges.ts';
import { openJoints, seated, WIDTHS, widthFor } from '../core/movement.ts';
import { levelled, levelProblems } from '../core/level.ts';
import { MendPart } from './MendPart.tsx';
import { cornerProblems, corners, decideCorners, freeEnds, openLap, outsides, sameSide, setCorner, setLap, edgeAt, meetings, metBy, sidesOf, withEdge, type Side } from '../core/sides.ts';
import type { SurfaceLayout } from '../core/layout.ts';
import { newMaterial } from '../core/starter.ts';
import { formatLength, formatRun, formatSpan, tidy } from '../core/units.ts';
import { SYSTEM_NAMES } from '../core/words.ts';
import { tearoutOf } from '../core/tearout.ts';
import { prepable, prepLine, prepSums } from '../core/prep.ts';
import { tearoutLine } from '../install/tearoutSheet.ts';
import { doorsOf } from '../core/doorways.ts';
import { DoorMark, DoorwaysPart } from './DoorwaysPart.tsx';
import { Fold, useFolds } from './Fold.tsx';
import { SettingStanding, Under } from './Standing.tsx';
import { JointsPart } from './JointsPart.tsx';
import { AccessPart } from './AccessPart.tsx';
import { StairsPart } from './StairsPart.tsx';
import { WaysPart, type Used } from './WaysPart.tsx';
import { Choice, LengthInput, NumberInput, Row, TextInput } from './fields.tsx';
import { LookRow } from './LookPick.tsx';
import { trimHeight } from '../core/trimFits.ts';

type Kind = 'mortar' | 'waterproofing' | 'sealant' | 'strip';
const NEW = 'add-new-one', NONE = '';

/** The surface in outline, with the corner numbers the list goes by. */
export function SidesPicture({ s, open = [] }: { s: Surface; open?: Side[] }) {
  const b = bounds([s.outline]), w = b.x1 - b.x0 || 1, h = b.y1 - b.y0 || 1, k = Math.max(w / 300, h / 170), at = (p: readonly [number, number]) => `${p[0]},${-p[1]}`, turn = signedArea(s.outline) < 0 ? -1 : 1;
  const line = (x: Side, color: string, key: string) => <line key={key} x1={x.a[0]} y1={-x.a[1]} x2={x.b[0]} y2={-x.b[1]} stroke={color} strokeWidth={4 * k} />;
  return <svg className="sides" role="img" aria-label={`Sides of ${s.name}`} viewBox={`${b.x0 - 18 * k} ${-b.y1 - 18 * k} ${w + 36 * k} ${h + 36 * k}`} style={{ width: w / k + 36, height: h / k + 36 }}>
    <polygon points={s.outline.map(at).join(' ')} className="face-of" strokeWidth={1.2 * k} />
    {s.openings.map(o => <polygon key={o.id} points={o.outline.map(at).join(' ')} className="hole-in" strokeWidth={k} />)}
    {s.movementJoints.map(j => <line key={j.id} {...(j.runs === 'across' ? { x1: b.x0, x2: b.x1, y1: -j.at, y2: -j.at } : { x1: j.at, x2: j.at, y1: -b.y0, y2: -b.y1 })} stroke="#3b7fc4" strokeWidth={2 * k} />)}
    {open.map(x => line(x, '#d9482b', `open ${x.name} ${x.side}`))}
    {sidesOf(s).filter(x => edgeAt(x).sealant).map(x => line(x, '#3b7fc4', `${x.name} ${x.side}`))}
    {doorsOf(s).map(x => <DoorMark key={x.door.id} x={x} px={k} title={x.door.name} />)}
    {s.outline.map((p, i) => { // outside the corner
      const n = s.outline.length, u = ([x, y]: readonly [number, number], [x1, y1]: readonly [number, number]) => { const d = Math.hypot(x1 - x, y1 - y) || 1; return [(y1 - y) / d * turn, (x - x1) / d * turn]; };
      const [ax, ay] = u(s.outline[(i + n - 1) % n], p), [bx, by] = u(p, s.outline[(i + 1) % n]), d = Math.hypot(ax + bx, ay + by) || 1;
      return <text key={i} x={p[0] + (ax + bx) / d * 11 * k} y={-(p[1] + (ay + by) / d * 11 * k)} fontSize={11 * k} textAnchor="middle" dominantBaseline="central">{i + 1}</text>;
    })}
  </svg>;
}

/** What holds the tile, keeps water out, and fills or covers its edges: for the job at once, then for the chosen surface. */
export function SettingView({ job, surface: s, layout, listed, onEdit, onSystem, onOld, onFloor, used, onWay, onSurface }: { /** Opens another surface. */ onSurface: (id: string) => void; /** What came of the usual way that was just used. */ used: Used | null; onWay: Parameters<typeof WaysPart>[0]['onUse']; /** Opens the build-up behind the tile. */ onSystem: () => void; /** Opens the floor under the tile. */ onFloor: () => void; /** Opens the list of what comes out. */ onOld: () => void;
  job: Job; surface: Surface; layout: SurfaceLayout | null; listed: (m: Material) => readonly [string, string]; onEdit: (patch: Partial<Job>) => void;
}) {
  const units = job.units, all = useMemo(() => meetings(job), [job.surfaces]), sides = sidesOf(s), layers = job.layers.filter(l => l.surface === s.id);
  const open = sides.filter(x => needsJoint(job, x, all) && !dealtWith(x, all)), inside = useMemo(() => corners(job, all), [job, all]), outside = useMemo(() => outsides(job, all), [job, all]), problems = useMemo(() => [...cornerProblems(job, s, inside, outside), ...movementProblems(job, s, layout, all), ...(layout ? levelProblems(job, layout) : [])], [job, s, layout, all, inside, outside]);
  const of = (kind: Kind) => job.materials.filter(m => m.type === kind);
  /** Runs an edit with the chosen material, which is made first if the user asked for a new one. */
  const using = (kind: Kind, id: string, patch: (id: string | null, job: Job) => Partial<Job>) => {
    const made = id === NEW ? newMaterial(kind) : null;
    onEdit({ ...patch(made?.id ?? (id || null), made ? { ...job, materials: [...job.materials, made] } : job), ...(made ? { materials: [...job.materials, made] } : {}) });
  };
  const thick = useMemo(() => trimHeight(job, s), [job.layers, job.materials, s]), trim = { thick, floor: s.type === 'floor' };
  const pick = (kind: Kind, label: string, value: string | null, none: string, onChange: (id: string) => void, onTake?: (id: string, added: Material[]) => void) =>
    <LookRow inTable label={label} job={job} value={value ?? NONE} options={[[NONE, none], ...of(kind).map(listed), [NEW, 'Add a new one']]} onChange={onChange} {...onTake ? { trim, onTake } : {}} />;
  const setSurface = (patch: Partial<Surface>, base = job.surfaces): Surface[] => base.map(x => x.id === s.id ? { ...x, ...patch } : x);
  const setEdge = (x: Side, patch: Partial<Edge>) => onEdit({ surfaces: setSurface({ edges: withEdge(x, patch) }) });
  const setJoint = (id: string, patch: Partial<MovementJoint>) => onEdit({ surfaces: setSurface({ movementJoints: s.movementJoints.map(j => j.id === id ? { ...j, ...patch } : j) }) });
  const addJoint = (runs: MovementJoint['runs']) => {
    const b = bounds([s.outline]), middle = runs === 'up' ? (b.x0 + b.x1) / 2 : (b.y0 + b.y1) / 2, width = Math.max(layers[0]?.joint ?? 3, widthFor(s, s.outdoors ? WIDTHS.near * 1.5 : 0)), id = newId(runs, s.movementJoints.map(j => j.id));
    onEdit({ surfaces: setSurface({ movementJoints: seated(job, s, [...s.movementJoints, { id, runs, width, sealant: of('sealant')[0]?.id ?? null, at: tidy(middle) }], j => j.id === id) }) });
  };
  const stops = useMemo(() => layers.flatMap(l => { const ends = freeEnds(job, l); return l.type === 'field' && ends.length ? [{ l, ends }] : []; }), [job, s]);
  const wet = job.surfaces.filter(x => x.wet), exposed = s.wet || s.outdoors, rule = exposed ? 'jointSpacingExposed' : 'jointSpacing';
  const old = useMemo(() => tearoutOf(job), [job]), floors = useMemo(() => prepSums(job), [job]);
  const tight = useMemo(() => keptDry(job).get(s), [job, s]);
  const [folds, fold] = useFolds(), limitsSay = `At most ${formatSpan(job.rules[rule], units)} of tile without a joint, a step of ${formatLength(job.rules.maxStep, units)}, out of flat ${formatLength(job.rules.flatGap, units)} in 10 ft`;
  return <div className="setting">
    <MendPart key={job.id} job={job} onEdit={onEdit} />
    <SettingStanding job={job} surface={s} onSurface={onSurface} />
    <div className="three">
    <div className="lead"><div><h2>Taking out the old</h2><p>{old ? tearoutLine(job, old) : 'For a renovation: old tile, board and fixtures by area and weight, with bags, dangers to think of, and lines for the estimate and the work plan.'}</p></div>
      <button onClick={onOld}>{old ? 'Look at it or change it' : 'List what comes out'}</button></div>
    {prepable(job).length > 0 && <div className="lead"><div><h2>Is the floor ready for tile?</h2><p>{floors.length ? floors.map(f => `${f.surface.name}: ${prepLine(f)}.`).join(' ') : 'Joists stiff enough for this tile, subfloor or slab, how flat it is, and self-leveler counted from a few heights.'}</p></div>
      <button onClick={onFloor}>{floors.length ? 'Look at it or change it' : 'Check the floor'}</button></div>}
    <div className="lead"><div><h2>{job.build ? `Built up with ${SYSTEM_NAMES[job.build.system]}` : 'Everything behind the tile, from one system'}</h2><p>{job.build ? 'Boards, membranes, mortar, drain, seals, grout and sealant are in the job, and their amounts follow the drawing.' : 'Say what is there now and whose system you use. Boards, screws, membranes, mortar, drain, seals, grout and sealant are filled in with real products, in the amounts the drawing asks for.'}</p></div>
      <button className={job.build ? '' : 'main'} onClick={onSystem}>{job.build ? 'Look at it or change it' : 'Choose a system'}</button></div>
    </div>
    <section data-part="surface" className="one-surface"><h2 className="big">{s.name}</h2>
    <div className="beside"><div>
    {problems.map(p => <p key={p} className="problem">{p}</p>)}
    <Row label="Tile is set on"><TextInput label="Tile is set on" optional placeholder="for example: cement board on studs" value={s.substrate} onChange={substrate => onEdit({ surfaces: setSurface({ substrate }) })} /></Row>
    <Row label="Waterproofing">{pick('waterproofing', 'Waterproofing', s.waterproofing, tight ? `None needed: ${tight.name.split(',')[0]} is tight` : s.wet ? 'Not chosen' : 'None', id => using('waterproofing', id, waterproofing => ({ surfaces: setSurface({ waterproofing }) })))}</Row>
    {layers.map(l => <Row key={l.id} label={`Mortar: ${l.name}`}>{pick('mortar', `Mortar for ${l.name}`, l.mortar, 'Not chosen', id => using('mortar', id, mortar => ({ layers: job.layers.map(x => x === l ? { ...x, mortar } : x) })))}</Row>)}
    {layers.map(l => <Row key={l.id} label={`Mortar thickness: ${l.name}`}><LengthInput label={`Mortar thickness for ${l.name}`} units={units} min={0} max={100} value={l.bed} onChange={bed => onEdit({ layers: job.layers.map(x => x === l ? { ...x, bed } : x) })} /></Row>)}
    {layers.length > 0 && <p className="hint">Thickness once the tile is pressed in. It decides how far tile on the next surface stops from the corner, or runs past it.</p>}
    {layers.length > 1 && <div className="row"><span>Faces of the layers</span><button disabled={levelled(job, s).every((l, i) => Math.abs(l.bed - job.layers[i].bed) < 0.01)} onClick={() => onEdit({ layers: levelled(job, s) })}>Bed them all level</button></div>}
    {layers.length > 1 && <p className="hint">This makes the mortar behind thinner tile thicker, until its face is level with the thickest. Check that your mortar may be laid that thick.</p>}
    {!layers.length && <p className="hint">Nothing is laid on this surface yet.</p>}

    </div><Under job={job} surface={s} /></div>

    <h3 data-part="edges">Edges</h3>
    <div className="sided"><SidesPicture s={s} open={open} />
    <p className="hint">Red: a movement joint is missing. Blue: sealant. In a corner, choose the sealant on one of the two surfaces; it counts for both. The gap it fills is the edge gap of the tile.</p></div>
    <table aria-label="Edges" className="by-row"><thead><tr><th>Side</th><th>Length</th><th>Meets</th><th>Its tile in the corner</th><th>Sealant</th><th>Trim or band</th><th>No sealant needed</th></tr></thead>
      <tbody>{sides.map(x => {
        const corner = inside.filter(c => sameSide(c.one, x)), turn = outside.filter(c => (c.square || c.blunt) && sameSide(c.one, x)), blunt = turn.length > 0 && turn.every(c => c.blunt), e = edgeAt(x), met = metBy(x, all), shared = !e.sealant && met.map(m => m.other).find(o => edgeAt(o).sealant), key = `${x.opening?.id ?? ''}/${x.side}`;
        return <tr key={key} className={open.includes(x) ? 'open' : undefined}>
          <td>{x.name}</td><td>{formatLength(x.length, units)}</td>
          <td data-label="Meets">{met.map((m, i) => <small key={i}>{m.other.surface.name}{m.corner === 'flat' ? '' : `, ${m.corner} corner`}</small>)}</td>
          <td data-label="Its tile in the corner">{corner.length > 0 && <><Choice label={`Corner, ${x.name}`} value={e.against ? 'stops' : corner.every(c => edgeAt(c.other).against) ? 'behind' : 'open'} options={[['open', 'Not decided'], ['behind', 'Runs behind'], ['stops', 'Stops at the other tile']]}
            onChange={does => onEdit({ surfaces: setCorner(job, x, does, inside) })} />{e.against && <small>{formatLength(Math.max(...corner.map(c => c.clear)), units)} from the corner, and the edge gap</small>}</>}
            {turn.length > 0 && <><Choice label={`Outside corner, ${x.name}`} value={e.laps === 'miter' ? 'miter' : e.laps !== null ? 'over' : turn.every(c => typeof edgeAt(c.other).laps === 'number') ? 'under' : 'open'} options={blunt ? [['open', 'Not decided'], ['miter', 'Mitered with the other']] : [['open', 'Not decided'], ['over', 'Laps over'], ['under', 'Stops behind'], ['miter', 'Mitered with the other']]}
              onChange={does => onEdit({ surfaces: setLap(job, x, does, 0, outside) })} />{e.laps === 'miter' && <small>Runs {formatLength(Math.max(...turn.map(c => c.over)), units)} past the corner, less half the edge gap. Its back is beveled</small>}{typeof e.laps === 'number' && <><small>Runs {formatLength(Math.max(...turn.map(c => c.over)) - e.laps, units)} past the corner{e.laps ? ', less the edge gap' : '. Its end shows'}</small>
              <label className="lap">Trim shows <LengthInput label={`Trim shows, ${x.name}`} units={units} min={0} max={100} value={e.laps} onChange={laps => onEdit({ surfaces: setLap(job, x, 'over', laps, outside) })} /></label></>}</>}</td>
          <td data-label="Sealant">{pick('sealant', `Sealant, ${x.name}`, e.sealant, 'None', id => using('sealant', id, sealant => ({ surfaces: setSurface({ edges: withEdge(x, { sealant, free: false }) }) })))}{shared && <small>Done with {shared.surface.name}</small>}</td>
          <td data-label="Trim or band">{e.strips.map(id => <span key={id} className="strip">{job.materials.find(m => m.id === id)!.name} <button aria-label={`Remove ${job.materials.find(m => m.id === id)!.name} from ${x.name}`} onClick={() => setEdge(x, { strips: e.strips.filter(y => y !== id) })}>×</button></span>)}
            <LookRow inTable label={`Trim or band, ${x.name}`} job={job} value={NONE} options={[[NONE, e.strips.length ? 'Add another' : 'None'], ...of('strip').filter(m => !e.strips.includes(m.id)).map(listed), [NEW, 'Add a new one']]}
              onChange={id => { if (id) using('strip', id, strip => ({ surfaces: setSurface({ edges: withEdge(x, { strips: [...e.strips, strip!] }) }) })); }}
              trim={trim} onTake={(id, added) => onEdit({ materials: [...job.materials, ...added], surfaces: setSurface({ edges: withEdge(x, { strips: [...e.strips, id] }) }) })} /></td>
          <td><label className="ticked"><input type="checkbox" aria-label={`No sealant needed, ${x.name}`} checked={e.free} disabled={e.sealant !== null} onChange={v => setEdge(x, { free: v.target.checked })} /><span>No sealant needed</span></label></td></tr>;
      })}</tbody></table>

    <div data-part="doors"><DoorwaysPart job={job} surface={s} onEdit={onEdit} /></div>
    {stops.length > 0 && <><h3>Where the tile stops</h3>
      {stops.map(({ l, ends }) => <div key={l.id} className="row"><span>{l.name}: {ends.length === 1 ? 'one end' : `${ends.length} ends`} in the middle of the surface, {formatRun(ends.reduce((n, e) => n + e.to - e.from, 0), units)}</span>
        <span>{pick('strip', `Trim where ${l.name} stops`, l.trim?.strip ?? null, 'No trim: the edge of the tile shows', id => using('strip', id, strip => ({ layers: job.layers.map(x => x === l ? { ...l, trim: strip ? { strip, shows: l.trim?.shows ?? (units === 'in' ? 3.175 : 3) } : null } : x) })),
          (strip, added) => onEdit({ materials: [...job.materials, ...added], layers: job.layers.map(x => x === l ? { ...l, trim: { strip, shows: l.trim?.shows ?? (units === 'in' ? 3.175 : 3) } } : x) }))}
          {l.trim && <label className="lap">Trim shows <LengthInput label={`Trim shows, ${l.name}`} units={units} min={0} max={100} value={l.trim.shows} onChange={shows => onEdit({ layers: job.layers.map(x => x === l ? { ...l, trim: { ...l.trim!, shows } } : x) })} /></label>}</span></div>)}
      <p className="hint">The outside of the trim is where the area of the tile ends. The tile stops short of it by what shows of the trim and the edge gap.</p></>}

    <h3>Movement joints through the tile, one by one</h3>
    {s.movementJoints.map((j, i) => { const b = bounds([s.outline]), zero = j.runs === 'across' ? b.y0 : b.x0, there = seated(job, s, s.movementJoints, y => y === j)[i]; return <div key={j.id} className="joint">
      <Choice label={`Joint ${i + 1} runs`} value={j.runs} options={[['across', 'Across, this far up'], ['up', 'Up, this far from the left']]} onChange={runs => setJoint(j.id, { runs })} />
      <LengthInput label={`Joint ${i + 1} at`} units={units} value={tidy(j.at - zero)} onChange={at => setJoint(j.id, { at: tidy(at + zero) })} />
      <span>wide</span><LengthInput label={`Joint ${i + 1} width`} units={units} min={0.5} max={100} value={j.width} onChange={width => { const was = openJoints(job, s).has(j.id), next = s.movementJoints.map(y => y === j ? { ...j, width } : y); onEdit({ surfaces: setSurface({ movementJoints: was ? seated(job, { ...s, movementJoints: next }, next, y => y.id === j.id) : next }) }); }} />
      {j.profile ? <span>{job.materials.find(m => m.id === j.profile)?.name}</span> : pick('sealant', `Joint ${i + 1} sealant`, j.sealant, 'No sealant chosen', id => using('sealant', id, sealant => ({ surfaces: setSurface({ movementJoints: s.movementJoints.map(y => y === j ? { ...y, sealant } : y) }) })))}
      {Math.abs(there.at - j.at) > 0.01 && <button onClick={() => setJoint(j.id, { at: there.at })}>Move to the nearest grout joint</button>}
      <button aria-label={`Remove joint ${i + 1}`} onClick={() => onEdit({ surfaces: setSurface({ movementJoints: s.movementJoints.filter(y => y !== j) }) })}>×</button></div>; })}
    <div className="actions"><button onClick={() => addJoint('up')}>Add one up</button><button onClick={() => addJoint('across')}>Add one across</button></div>
    <p className="hint">At a grout joint the tile moves apart to leave them open, and nothing is cut; the joint goes along when the tile is moved. Anywhere else they are cut through the tile, which the drawing and the cut list show.</p>

    </section>
    <section data-part="whole"><h2 className="big">For the whole job</h2>
    <div>
      <Row label="Mortar for all tile">{pick('mortar', 'Mortar for all tile', null, 'Choose to set them all', id => { if (id) using('mortar', id, mortar => ({ layers: job.layers.map(l => ({ ...l, mortar })) })); })}</Row>
      <Row label={`Waterproofing, all ${wet.length} wet surfaces`}>{pick('waterproofing', 'Waterproofing for all wet surfaces', null, wet.length ? 'Choose to set them all' : 'No surface is marked as wet', id => { if (id) using('waterproofing', id, waterproofing => ({ surfaces: job.surfaces.map(x => x.wet ? { ...x, waterproofing } : x) })); })}</Row>
      <Row label="Sealant where joints are missing">{pick('sealant', 'Sealant where joints are missing', null, 'Choose to fill them all', id => { if (id) using('sealant', id, (sealant, now) => ({ surfaces: sealAll(now, sealant!) })); })}</Row>
      <div className="row"><span>Tile in corners</span><button disabled={!inside.some(c => !edgeAt(c.one).against && !edgeAt(c.other).against) && !outside.some(c => openLap(c) || c.blunt && !c.square)} onClick={() => onEdit({ surfaces: decideCorners(job) })}>Decide the corners that are still open</button></div>
    </div>
    <p className="hint">Inside corners: the button lets the tile of the surface higher in the list go first and run behind; the other stops against it, so its cuts get smaller. Outside corners: tile that faces up, such as a sill or a seat, laps over; otherwise the surface higher in the list does. A miter is for solid tile and stone that is the same all through, and is never chosen for you. That is a start of ours, not a trade rule.</p>
    <p className="hint">The sealant choice puts sealant in every inside corner, once, and all round the floors, wherever nothing was decided yet. Then change what does not fit the job.</p>
    </section>
    <StairsPart job={job} onEdit={onEdit} />
    <div data-part="access"><AccessPart job={job} onEdit={onEdit} /></div>
    <div data-part="joints"><JointsPart job={job} onEdit={onEdit} /></div>
    <WaysPart job={job} used={used} onUse={onWay} />
    <Fold title="Your limits" says={limitsSay} open={folds.includes('limits')} onOpen={on => fold('limits', on)}>
    <Row label={exposed ? 'Most tile without a joint, wet or outdoors' : 'Most tile without a joint, dry and indoors'}><LengthInput label="Joint spacing" units={units} min={100} value={job.rules[rule]} onChange={n => onEdit({ rules: { ...job.rules, [rule]: n } })} /></Row>
    <Row label="Least wet DCOF, wet floors"><NumberInput label="Least DCOF" min={0} max={2} value={job.rules.minDcof} onChange={minDcof => onEdit({ rules: { ...job.rules, minDcof } })} /></Row>
    <Row label="Least joint, times the difference in size"><NumberInput label="Joint per difference" min={0} max={20} value={job.rules.jointPerSpread} onChange={jointPerSpread => onEdit({ rules: { ...job.rules, jointPerSpread } })} /></Row>
    <Row label="Tile is long over"><LengthInput label="Long tile" units={units} min={10} value={job.rules.longTile} onChange={longTile => onEdit({ rules: { ...job.rules, longTile } })} /></Row>
    <Row label="Most row offset of long tile"><NumberInput label="Long tile offset" unit="%" min={0} max={50} value={job.rules.longOffset * 100} onChange={n => onEdit({ rules: { ...job.rules, longOffset: n / 100 } })} /></Row>
    <Row label="Most step between tile edges"><LengthInput label="Most step" units={units} min={0} max={50} value={job.rules.maxStep} onChange={maxStep => onEdit({ rules: { ...job.rules, maxStep } })} /></Row>
    <Row label="Most out of flat in 10 ft"><LengthInput label="Out of flat" units={units} min={0} max={100} value={job.rules.flatGap} onChange={flatGap => onEdit({ rules: { ...job.rules, flatGap } })} /></Row>
    <Row label="The same, under long tile"><LengthInput label="Out of flat, long tile" units={units} min={0} max={100} value={job.rules.flatGapLong} onChange={flatGapLong => onEdit({ rules: { ...job.rules, flatGapLong } })} /></Row>
    <Row label="Most within 12 in (24 in under long tile)"><LengthInput label="Out of flat, close by" units={units} min={0} max={100} value={job.rules.flatNear} onChange={flatNear => onEdit({ rules: { ...job.rules, flatNear } })} /></Row>
    <p className="hint">The limits for flatness are about the bare wall or floor, measured under On site. Trade articles quote them from ANSI A108.02 (Floor Trends, August 2024; Stone World, “Out of flat floors”; Construction Canada, “What lurks beneath”, for the 24 in).</p>
    <p className="hint">Trade articles quote ANSI A108.02 as limiting tile over 15 in (one says 18) to an offset of 33% unless its maker says otherwise, and a step of 1/32 in plus the bow of the tile at joints from 1/16 to under 1/4 in.
      A joint of three times the difference in size comes from a trade presentation only. Confirm them all with the standard and the tile’s maker.</p>
    <p className="hint">Starting values to confirm, not checked against the standards themselves. Trade articles quote section EJ171 of the TCNA Handbook as about 24 to 25 ft for dry indoor tile, 12 ft in sun or where it gets wet, and 8 to 12 ft outdoors.
      A wet DCOF of 0.42 is quoted from ANSI A137.1 and A326.3 for level indoor floors walked on when wet; ramps, outdoor floors and bare feet need more thought.</p>
    </Fold>
  </div>;
}
