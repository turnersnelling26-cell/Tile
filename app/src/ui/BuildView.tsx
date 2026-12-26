// The build-up behind the tile: choose what is there and whose system goes on it, see every layer with its product and amount, and put it into the job at once.
import { memo, useMemo, useState } from 'react';
import { GROUP_WORDS, workGroups } from '../core/amounts.ts';
import { hasSteam, showerSurfaces, withSteam } from '../core/steam.ts';
import { assemble, BASE_WORDS, BOARDS, fitDrain, FLOOR_WORDS, groutLines, groutOf, GROUT_WORDS, NOTCH_WORDS, PAN_WORDS, startTrowels, TROWEL_SIZES, startBuild, SYSTEM_ABOUT, type Line, type Plan } from '../core/assembly.ts';
import { bases } from '../core/base.ts';
import { FLOOR_WAYS } from '../core/curbless.ts';
import { cutFrom, SYSTEMS, type Build, type Entry, type FieldLayer, type Group, type Job } from '../core/job.ts';
import { amountOf, jobTakeoff, type JobTakeoff } from '../core/takeoff.ts';
import { formatCut, formatLength } from '../core/units.ts';
import { plural, SYSTEM_NAMES } from '../core/words.ts';
import { decideCorners } from '../core/sides.ts';
import { curbFit, curbWords, drawCurb } from '../install/curb.ts';
import { warranties, warrantyWords } from '../core/warranty.ts';
import { useCatalog } from './catalog.ts';
import { across, laidPaths } from './LaidPicture.tsx';
import { Choice, LengthInput, MaybeLengthInput, Row, TextInput } from './fields.tsx';

const options = <T extends string>(words: Record<T, string>) => Object.entries(words) as [T, string][];
/** Close to the real thing where the trade knows a product by its color; judged by eye. */
export const LAYER_COLORS: [RegExp, string][] = [[/^schluter-(kerdi|ditra)/, '#e07a35'], [/redgard/, '#b4463c'], [/hydro-ban-board/, '#8f9a92'], [/hydro-ban|hydro-barrier/, '#6d7553'], [/strata/, '#c9b44d'], [/aquadefense/, '#3c8f97'], [/mortar-bed|speedslope/, '#a8a49b'], [/backer|durock|wonder/, '#a5a8a6']];
export type Slab = { name: string; color: string; /** unknown: nobody has chosen it. */ look: 'studs' | 'wood' | 'solid' | 'combed' | 'tile' | 'mat' | 'unknown'; /** The tile as it is laid, to show its own pattern and grout. */ laid?: { job: Job; layer: FieldLayer } };

/** What lies on what, from the framing to the tile, for one kind of surface. */
function slabs(job: Job, build: Build, lines: Line[], g: Group): Slab[] {
  const floor = g === 'pan' || g === 'floors', base = g === 'dry-walls' ? build.dryWalls : build.walls, own = new Set(workGroups(job).groups.get(g)?.map(s => s.id)), on = job.layers.filter(l => own.has(l.surface)), field = on.find((l): l is FieldLayer => l.type === 'field'), tiles = on.flatMap(cutFrom).map(id => job.materials.find(m => m.id === id)!);
  const start: Slab = g === 'outdoors' ? { name: 'Concrete', color: '#b4b2ad', look: 'solid' } : floor ? { name: FLOOR_WORDS[build.floor], color: build.floor === 'wood' ? '#cdaa78' : '#b4b2ad', look: build.floor === 'wood' ? 'wood' : 'solid' } : { name: BASE_WORDS[base], color: base === 'studs' ? '#d3b283' : base === 'drywall' ? '#dcd9d1' : '#aaaca9', look: base === 'studs' ? 'studs' : 'solid' };
  const at = (l: Line) => /^(bed|tray)$/.test(l.role) ? 1 : /board$|curb$/.test(l.role) ? 2 : /membrane$|mat$/.test(l.role) ? 3 : 4;
  return [start, ...lines.filter(l => l.on.includes(g) && l.product && !l.skipped && (/(^bed|^tray|board|^curb|membrane|mat)$/.test(l.role) || l.role.startsWith('tile-mortar'))).toSorted((a, b) => at(a) - at(b)).map((l): Slab => ({ name: l.product!.name, color: l.role.startsWith('tile-mortar') ? /white/i.test(l.item!.name) ? '#ecebe7' : '#9c9d9b' : LAYER_COLORS.find(([re]) => re.test(l.product!.id))?.[1] ?? '#b9b6ae', look: l.role.startsWith('tile-mortar') ? 'combed' : /mat$/.test(l.role) ? 'mat' : 'solid' })),
    ...tiles.length ? [{ name: tiles[0].name, color: tiles[0].color, look: 'tile' as const, ...field && on[0] === field ? { laid: { job, layer: field } } : {} }] : []];
}
/** The end of the row, in the pattern the tile is laid in. */
const LaidFace = memo(function LaidFace({ job, layer, x, w, h }: { job: Job; layer: FieldLayer; x: number; w: number; h: number }) {
  const of = job.materials.find(m => m.id === layer.material), laid = useMemo(() => of && laidPaths(job, layer, across(of) * w / 160, h / w), [job.materials, layer, w, h]); if (!laid) return null;
  return <g transform={`translate(${x} ${h}) scale(${w / laid.w})`}><rect y={-laid.h} width={laid.w} height={laid.h} fill={job.materials.find(m => m.id === layer.grout)?.color ?? '#8d8a83'} />{laid.paths.map(p => <path key={p.fill} d={p.d} fill={p.fill} fillRule="evenodd" />)}</g>;
});
/** The layers cut back one behind the other, as makers and installers draw a wall. */
export function CutAway({ list, title }: { list: Slab[]; title: string }) {
  const W = 340, H = 118, step = (W - 50) / list.length, id = title.replace(/\W/g, '');
  return <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${list.map(s => s.name).join(', then ')}`}>
    {list.map((s, i) => { const x = i * step, w = W - x, d = `M${x + (i ? 9 : 0)} 0H${W}V${H}H${x}Z`; return <g key={i}>
      <clipPath id={`${id}${i}`}><path d={d} /></clipPath>
      {i > 0 && <path d={`M${x + 5} 0H${x + 9}L${x} ${H}H${x - 4}Z`} fill="#000" opacity=".22" />}
      <g clipPath={`url(#${id}${i})`}>
        <path d={d} fill={s.look === 'studs' ? 'var(--tone-k)' : s.look === 'tile' ? '#8d8a83' : s.color} opacity={s.look === 'studs' ? .55 : 1} />
        {s.look === 'studs' && Array.from({ length: Math.ceil(w / 46) + 1 }, (_, k) => <rect key={k} x={x + 6 + k * 46} width="13" height={H} fill={s.color} stroke="#8c6b3e" strokeWidth=".7" />)}
        {s.look === 'wood' && Array.from({ length: 9 }, (_, k) => <path key={k} d={`M${x} ${6 + k * 14}q${w / 4} ${k % 2 ? 6 : -5} ${w / 2} 0t${w / 2} 0`} fill="none" stroke="#a37f4c" strokeWidth=".8" />)}
        {s.look === 'unknown' && Array.from({ length: Math.ceil((w + H) / 14) }, (_, k) => <path key={k} d={`M${x + k * 14} 0l${-H} ${H}`} stroke="#fff" opacity=".45" strokeWidth="5" />)}
        {s.look === 'combed' && Array.from({ length: 18 }, (_, k) => <path key={k} d={`M${x} ${3 + k * 7}H${W}`} stroke="#000" opacity=".16" strokeWidth="2.4" />)}
        {s.look === 'mat' && Array.from({ length: Math.ceil(w / 11) * 11 }, (_, k) => <rect key={k} x={x + (k % Math.ceil(w / 11)) * 11 + 2} y={Math.floor(k / Math.ceil(w / 11)) * 11 + 2} width="7" height="7" fill="#000" opacity=".14" />)}
        {s.laid ? <LaidFace {...s.laid} x={x} w={w} h={H} /> : s.look === 'tile' && Array.from({ length: 12 }, (_, k) => { const r = Math.floor(k / 3), c = k % 3; return <rect key={k} x={x - 30 + c * 62 + (r % 2 ? 31 : 0)} y={r * 30 + 1} width="60.5" height="28.5" fill={s.color} />; })}
      </g>
      <circle cx={x + 17} cy="14" r="8.5" fill="#fff" stroke="#1b1d20" strokeWidth=".8" /><text x={x + 17} y="17.6" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#1b1d20">{i + 1}</text></g>; })}
  </svg>;
}

/** How much of it there is to buy, in the words of the buying list. */
function amount(line: Line, plan: Plan, bought: JobTakeoff): string {
  if (line.part) { const x = bought.parts.find(x => x.part.id === line.id), p = x?.part; return x?.shared ?? (p ? plural(p.count, p.unit) : ''); }
  const p = bought.items.find(x => x.material.id === line.id);
  return !p ? '' : p.shared ? p.shared : p.packs === null ? amountOf(p, 'need', plan.job.units) : plural(p.packs, p.material.pack.kind);
}

/** How a shower without a curb meets the floor of the room. It goes into the job at once, not with the build-up. */
function EntryFields({ job, onEdit }: { job: Job; onEdit: (patch: Partial<Job>) => void }) {
  const [typing, setTyping] = useState(false), entry: Entry = job.entry ?? { floor: null, note: '', membrane: null }, set = (patch: Partial<Entry>) => { const next = { ...entry, ...patch }; onEdit({ entry: next.floor || next.note || next.membrane !== null ? next : undefined }); }, far = entry.membrane === null ? typing ? 'part' : 'open' : entry.membrane === 'whole' ? 'whole' : 'part';
  return <>
    <Row label="Entrance without a curb"><Choice label="How the floors meet at the entrance" value={entry.floor ?? 'open'} options={[['open', 'Not decided yet'], ...options(FLOOR_WAYS).map(([k, t]) => [k, t[0].toUpperCase() + t.slice(1)] as const)]} onChange={v => set({ floor: v === 'open' ? null : v })} /></Row>
    {entry.floor && <Row label="Agreed"><TextInput label="What was agreed about the floor" optional placeholder="how much lower, and with whom" value={entry.note} onChange={note => set({ note })} /></Row>}
    <Row label="Membrane into the room"><Choice label="How far the membrane runs into the room" value={far} options={[['open', 'Not decided yet'], ['part', 'So far'], ['whole', 'The whole floor']]} onChange={v => { setTyping(v === 'part'); set({ membrane: v === 'whole' ? 'whole' : null }); }} /></Row>
    {far === 'part' && <Row label="How far"><MaybeLengthInput label="Membrane past the entrance" placeholder="not entered" units={job.units} value={entry.membrane as number} onChange={mm => set({ membrane: mm !== null && mm >= 1 ? mm : null })} /></Row>}
  </>;
}

export function BuildView({ job: drawn, onEdit, onClose }: { job: Job; onEdit: (patch: Partial<Job>) => void; onClose: () => void }) {
  const { catalog, problem } = useCatalog(), [build, setBuild] = useState(() => startBuild(drawn)), [steam, setSteam] = useState(() => hasSteam(drawn)), job = useMemo(() => withSteam({ ...drawn, surfaces: decideCorners(drawn) }, steam), [drawn, steam]), set = (patch: Partial<Build>) => setBuild({ ...build, ...patch });
  const made = useMemo((): { plan: Plan; bought: JobTakeoff } | string | null => { if (!catalog) return null; try { const plan = assemble(job, catalog, build); return { plan, bought: jobTakeoff(plan.job) }; } catch (e) { return (e as Error).message; } }, [catalog, job, build]);
  // Ticked for a new build-up. In a job that has one, tile may be cut by the drawing already.
  const [redraw, setRedraw] = useState(!job.build), curb = useMemo(() => { if (typeof made !== 'object' || !made) return null; const fit = curbFit(made.plan.job); return fit?.done ? null : fit; }, [made]);
  const putIn = () => { if (typeof made !== 'object' || !made) return; const next = made.plan.job; onEdit(curb && !curb.hindered && redraw && catalog ? assemble(drawCurb(next).job, catalog, build).job : next); onClose(); };
  if (problem) return <p className="problem empty" role="alert">The catalog could not be read. {problem}</p>;
  if (!made) return <p className="empty">Loading the catalog</p>;
  if (typeof made === 'string') return <p className="problem empty" role="alert">The build-up could not be worked out. {made}</p>;
  const { plan, bought } = made, promised = warranties(plan.job, catalog!), has = (...g: Group[]) => g.some(x => plan.groups.includes(x)), missing = plan.lines.filter(l => !l.product && !l.skipped);
  if (!plan.groups.length) return <p className="empty">Lay some tile, or mark a surface as wet, first. The build-up is worked out for those surfaces. <button onClick={onClose}>Back to Setting</button></p>;
  /** Lines that belong to the same surfaces stand together. */
  const parts = [...Map.groupBy(plan.lines, l => /^(tile-mortar|grout|sealant|sealer)/.test(l.role) ? 'tile' : l.on.every(g => g === 'floors') ? 'floors' : l.on.every(g => g === 'dry-walls') ? 'dry' : l.on.every(g => g === 'outdoors') ? 'out' : l.on.every(g => g === 'pan' || g === 'curb') ? 'pan' : 'wet')], names: Record<string, string> = { tile: 'Mortar, grout and sealant', floors: 'Floor', dry: 'Dry walls', out: 'Outdoors', pan: 'Shower floor', wet: has('pan') ? 'Shower walls and corners' : 'Wet walls and corners' };
  const pick = (l: Line, key: string) => { const o = l.others.find(x => `${x.product}/${x.item}` === key), rest = build.picks.filter(x => x.role !== l.role); set({ picks: o ? [...rest, { role: l.role, product: o.product, item: o.item }] : rest }); };
  const boards = Object.entries(BOARDS).map(([id, [name]]) => [id, name] as [string, string]);
  /** Another board: what was swapped in for the last one goes with it. */
  const setBoard = (key: 'wallBoard' | 'floorBoard', id: string, roles: RegExp) => { const { [key]: _, ...rest } = build; setBuild({ ...rest, ...id ? { [key]: id } : {}, picks: build.picks.filter(p => !roles.test(p.role)) }); };
  /** Another grout: the color that was swapped in for the last one goes with it. */
  const setGrout = (id: string) => { const { groutLine: _, ...rest } = build; setBuild({ ...rest, ...id === 'keep' ? { grout: 'keep' as const } : { groutLine: id }, picks: build.picks.filter(p => !/^(grout|sealant)/.test(p.role)) }); };
  return <div className="build">
    <section aria-label="What is there">
      <button className="bare" onClick={onClose}>← Setting</button>
      <h2>Whose system</h2>
      <div className="systems" role="group" aria-label="System">{SYSTEMS.map(s => <button key={s} aria-pressed={build.system === s} onClick={() => set({ system: s, picks: [], skip: [], ...build.grout !== 'keep' ? { grout: s === 'schluter' ? 'custom' : s } : {} })}><b>{SYSTEM_NAMES[s]}</b><small>{SYSTEM_ABOUT[s]}</small></button>)}</div>
      {(steam || showerSurfaces(drawn).length > 0) && <label className="tick suit steam"><input type="checkbox" checked={steam} onChange={e => setSteam(e.target.checked)} /><span><b>Steam shower</b><small>Takes a sheet or board its maker names for steam rooms, on all of the shower and its ceiling.</small></span></label>}
      <h2>What is there now</h2>
      {(drawn.entry || bases(drawn).some(b => b.curbless)) && <EntryFields job={drawn} onEdit={onEdit} />}
      {has('wet-walls', 'niches', 'seats', 'curb') && <Row label="Wet walls"><Choice label="Behind wet walls" value={build.walls} options={options(BASE_WORDS)} onChange={walls => set({ walls })} /></Row>}
      {has('dry-walls') && <Row label="Dry walls"><Choice label="Behind dry walls" value={build.dryWalls} options={options(BASE_WORDS)} onChange={dryWalls => set({ dryWalls })} /></Row>}
      {has('pan', 'floors') && <Row label="Floor"><Choice label="Under the floor" value={build.floor} options={options(FLOOR_WORDS)} onChange={floor => set({ floor })} /></Row>}
      {(build.walls === 'studs' && has('wet-walls') || build.dryWalls === 'studs' && has('dry-walls')) && <Row label="Studs, middle to middle"><LengthInput label="Studs apart" units={job.units} min={100} max={1500} value={build.studs} onChange={studs => set({ studs })} /></Row>}
      <h2>How you want it</h2>
      {(build.walls === 'studs' && has('wet-walls', 'niches', 'seats', 'curb') || build.dryWalls === 'studs' && has('dry-walls')) && <Row label="Board on the studs"><Choice label="Board on the studs" value={build.wallBoard ?? ''} options={[['', ['schluter', 'laticrete'].includes(build.system) && has('wet-walls') ? steam && build.system === 'schluter' ? 'Cement board, KERDI-DS' : `${SYSTEM_NAMES[build.system]} foam board` : 'The usual of the system'], ...boards]} onChange={id => setBoard('wallBoard', id, /^wall-board$|^wall-screws$|^dry-wall-/)} /></Row>}
      {build.floor === 'wood' && has('floors') && <Row label="On the wood floor"><Choice label="On the wood floor" value={build.floorBoard ?? ''} options={[['', build.system === 'mapei' ? 'The usual of the system' : 'Uncoupling mat'], ...boards]} onChange={id => setBoard('floorBoard', id, /^floor-/)} /></Row>}
      {plan.trays && <Row label="Shower floor"><Choice label="Shower floor" value={build.pan} options={options(PAN_WORDS)} onChange={pan => set({ pan })} /></Row>}
      <Row label="Grout"><Choice label="Grout" value={groutOf(build) ?? 'keep'} options={[['keep', GROUT_WORDS.keep], ...groutLines(catalog!).map(p => [p.id, `${p.maker}: ${p.name}`] as const)]} onChange={setGrout} /></Row>
      <details className="trowels" open={!!build.trowels}><summary>Trowels: {build.trowels ? 'my own' : 'as the app starts'}</summary>
        {TROWEL_SIZES.map((words, i) => <Row key={words} label={words}><Choice label={`Trowel, ${words.toLowerCase()}`} value={(build.trowels ?? startTrowels())[i]} options={options(NOTCH_WORDS)} onChange={n => { const next = [...build.trowels ?? startTrowels()] as NonNullable<Build['trowels']>; next[i] = n; set({ trowels: next }); }} /></Row>)}
        <p className="hint">Decides how far a bag of mortar goes. Lift a tile now and then and look at its back.</p></details>
      <p className="hint">Products and their facts are from the makers’ sheets in the catalog. Which goes where is this app’s reading of them. It does not replace the makers’ instructions, the local code or an inspection.</p>
      <div className="put"><button className="main" onClick={putIn}>{job.build ? 'Change the build-up' : 'Put it all into the job'}</button><small>{plural(plan.lines.filter(l => l.product && !l.skipped).length, 'product')}{missing.length ? `, ${missing.length} still to find` : ''}${job.surfaces.some((s, i) => s.edges !== drawn.surfaces[i].edges) ? '. Also decides which tile runs behind in the corners that are still open, as a start' : ''}. Undo takes it back.</small></div>
    </section>
    <section aria-label="Build-up">
      <div className="cutaways">{plan.groups.filter(g => g !== 'niches' && g !== 'ready-niches' && g !== 'seats' && g !== 'ready-seats' && g !== 'curb').map(g => { const list = slabs(job, build, plan.lines, g); return <figure key={g}><CutAway title={GROUP_WORDS[g]} list={list} /><figcaption><b>{GROUP_WORDS[g]}</b><ol>{list.map((s, i) => <li key={i}>{s.name}</li>)}</ol></figcaption></figure>; })}</div>
      {plan.warnings.filter(w => !(curb && !curb.hindered && w.startsWith('The curb is drawn'))).map(w => <p key={w} className="caution">{w}{curb?.hindered && w.startsWith('The curb is drawn') && ` The app cannot redraw it: ${curb.hindered}`}</p>)}
      {curb && !curb.hindered && <label className="tick suit curb"><input type="checkbox" checked={redraw} onChange={e => setRedraw(e.target.checked)} /><span><b>Draw the curb as it is bought</b><small>{curbWords(curb, mm => formatCut(mm, job.units))} Without this, the tile that meets it is cut wrong.</small></span></label>}
      {promised.map(j => <p key={j.doc.id} className={j.fits ? 'hint' : 'caution'} data-warranty={j.doc.id}><b>{j.doc.maker}, {j.doc.title}</b> ({j.doc.length}). {warrantyWords(j)} <a href={j.doc.url} target="_blank" rel="noreferrer">Read it</a></p>)}
      {plan.drain && <p className="row-of"><button onClick={() => onEdit({ surfaces: fitDrain(drawn, plan.drain!).surfaces })}>Draw the drain like this grate</button></p>}
      {['pan', 'wet', 'floors', 'dry', 'out', 'tile'].flatMap(k => { const lines = parts.find(p => p[0] === k)?.[1]; return lines ? [<div key={k} className="roles"><h3>{names[k]}</h3>{lines.map(l => <div key={l.role} className={l.skipped ? 'role off' : 'role'} data-role={l.role}>
        <input type="checkbox" aria-label={`Use: ${l.does}`} title="Untick to leave it out" checked={!l.skipped} disabled={!l.product} onChange={e => set({ skip: e.target.checked ? build.skip.filter(x => x !== l.role) : [...build.skip, l.role] })} />
        <div><small>{l.does}</small>{l.product && l.item ? <><b>{l.product.name}</b><span>{l.item.name !== l.product.name && l.item.name}{l.item.sku && <small> Item {l.item.sku}</small>}</span></> : <b className="caution">Not in the catalog yet</b>}</div>
        <div className="why">{l.product && l.why}{l.check && <small className="caution">{l.check}</small>}</div>
        <b className="number">{l.skipped ? 'Left out' : amount(l, plan, bought)}</b>
        {l.others.length > 0 && !l.skipped ? <select aria-label={`Swap: ${l.does}`} value="" onChange={e => pick(l, e.target.value)}><option value="" disabled>Swap</option>{build.picks.some(x => x.role === l.role) && <option value="*">Let the app choose</option>}{l.others.map(o => <option key={`${o.product}/${o.item}`} value={`${o.product}/${o.item}`}>{o.name}</option>)}</select> : <span />}
      </div>)}</div>] : []; })}
      <p className="hint">Amounts are for the whole job with {job.rules.wastePercent}% waste, and follow the drawing after this. A line is rounded up to whole packs by itself. Studs, joists, backing and plumbing are not counted. Boards, their screws and seams are counted from the sheets laid out under Cutting{build.walls === 'studs' ? `, on studs ${formatLength(build.studs, job.units)} apart` : ''}, without a spare sheet.</p>
    </section>
  </div>;
}
