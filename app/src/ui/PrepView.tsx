// The floor under the tile: what carries it, heights typed in mark by mark, what the makers' sheets say to it, and the self-leveler that makes it flat.
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { liveParts } from '../core/amounts.ts';
import { newId, type Job, type Prep } from '../core/job.ts';
import { JOIST_WORDS, LEVELERS, loadWords, PSF, levelersOf, pourOn, prepable, prepLine, prepsOf, prepSteps, prepSum, PREP_SOURCES, startPrep, WOOD_WORDS, withoutPour, withoutPrep, withPrep, withReading, type Check, type PourWish } from '../core/prep.ts';
import { formatCut, formatLength, inches } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { prepHtml } from '../install/package.ts';
import { prepFacts, prepKey, prepSvg } from '../install/prepSheet.ts';
import { useCatalog } from './catalog.ts';
import { Choice, DecimalInput, LengthInput, MaybeLengthInput, NumberInput, Row } from './fields.tsx';
import { download } from './files.ts';
import { print } from './print.ts';
import { todayWords } from './today.ts';

const options = <T extends string>(o: Record<T, string>) => (Object.keys(o) as T[]).map(k => [k, o[k]] as const), RANK: Record<Check['state'], number> = { fix: 0, ask: 1, ok: 2 }, SIGN = { fix: '✗', ask: '?', ok: '✓' }, SAID = { fix: 'To put right', ask: 'To look at', ok: 'Fine' };

export function PrepView({ job, onEdit, onClose }: { job: Job; onEdit: (patch: Partial<Job>) => void; onClose: () => void }) {
  const floors = prepable(job), [chosen, setChosen] = useState(floors.find(s => job.prep?.some(p => p.surface === s.id))?.id ?? floors[0]?.id), s = floors.find(f => f.id === chosen) ?? floors[0], hit = prepsOf(job).find(p => p.surface.id === s?.id), { catalog } = useCatalog();
  const x = useMemo(() => hit ? prepSum(job, hit) : null, [job, s?.id]), table = useRef<HTMLTableElement>(null), u = job.units, put = (next: Job) => onEdit({ prep: next.prep, parts: next.parts });
  const which = floors.length > 1 && <Row label="Floor"><Choice label="Which floor" value={s!.id} options={floors.map(f => [f.id, f.name] as const)} onChange={setChosen} /></Row>;
  if (!s) return <div className="empty old-start"><h2>Is the floor ready for tile?</h2><p>This job has no dry floor indoors. A shower floor is built to its slope instead, and is counted under the build-up.</p><p><button onClick={onClose}>Back to Setting</button></p></div>;
  if (!x) return <div className="empty old-start"><h2>Is the floor ready for tile?</h2><p>Enter the joists or the slab and a few heights. You see whether it is stiff and flat enough for this tile, what the makers’ sheets ask for, and how many bags of self-leveler it takes.</p>{which}<p><button className="main" onClick={() => put(withPrep(job, startPrep(job, s)))}>Look at {s.name}</button> <button onClick={onClose}>Back to Setting</button></p></div>;
  const p = x.prep, change = (patch: Partial<Prep>) => put(withPrep(job, { ...p, ...patch })), joist = (patch: Partial<Prep['joists']>) => change({ joists: { ...p.joists, ...patch } }), pour = (wish: PourWish = {}, from = job) => { if (catalog) put(pourOn(from, catalog, s.id, wish)); }, html = () => prepHtml(job, todayWords());
  /** Another base or wood changes what the leveler needs. */
  const rebase = (base: Prep['base']) => { const next = withPrep(job, { ...p, base, pour: null }); if (p.pour && catalog) pour({ product: p.pour.product }, next); else put(next); };
  const one = u === 'mm' ? PSF : 1, per = u === 'mm' ? ' kg/m²' : ' lb/sq ft';
  const g = x.grid, step = p.step / (u === 'in' ? 304.8 : 1000), parts = liveParts(job).filter(q => q.counts?.floor === s.id), bad = x.checks.filter(c => c.state === 'fix').length;
  /** Enter goes to the next mark, so that a laser that types can be walked across the floor. */
  const next = (e: KeyboardEvent) => { if (e.key !== 'Enter') return; const all = [...table.current!.querySelectorAll('input')], at = all.indexOf(e.target as HTMLInputElement); setTimeout(() => { if (all[at]?.getAttribute('aria-invalid') !== 'true') { all[at + 1]?.focus(); all[at + 1]?.select(); } }); };
  return <div className="build prep">
    <section aria-label="What carries the floor">
      <button className="bare" onClick={onClose}>← Setting</button>
      <h2>What carries it</h2>
      {which}
      <Row label="Under the floor"><Choice label="Under the floor" value={p.base} options={[['wood', 'Wood joists'], ['slab', 'Concrete slab']]} onChange={rebase} /></Row>
      {p.base === 'wood' ? <>
        <Row label="Joists"><Choice label="Joist size" value={p.joists.size} options={options(JOIST_WORDS)} onChange={size => joist({ size })} /></Row>
        {p.joists.size !== 'other' && <Row label="Wood"><Choice label="Wood of the joists" value={p.joists.wood} options={options(WOOD_WORDS)} onChange={wood => joist({ wood })} /></Row>}
        <Row label="Middle to middle"><LengthInput label="Joist spacing" units={u} min={100} max={1500} value={p.joists.spacing} onChange={spacing => joist({ spacing })} /></Row>
        <Row label="Free span"><MaybeLengthInput label="Free span of the joists" units={u} value={p.joists.span} onChange={span => { if (span === null || span >= 300) joist({ span }); }} /></Row>
        <label className="row"><span>A second one along each</span><input type="checkbox" aria-label="Joists doubled" checked={p.joists.doubled} onChange={e => joist({ doubled: e.target.checked })} /></label>
        <h2>On the joists</h2>
        <Row label="Subfloor"><Choice label="Subfloor" value={p.deck} options={[['unknown', 'Not known yet'], ['plywood', 'Plywood'], ['osb', 'OSB'], ['boards', 'Old boards']]} onChange={deck => change({ deck })} /></Row>
        {(p.deck === 'plywood' || p.deck === 'osb') && <Row label="How thick"><MaybeLengthInput label="Subfloor, thick" units={u} value={p.deckThick} onChange={deckThick => { if (deckThick === null || deckThick <= 200) change({ deckThick }); }} /></Row>}
        <Row label="Plywood on top"><LengthInput label="Second layer, thick" units={u} min={0} max={200} value={p.second} onChange={second => change({ second })} /></Row>
        <details><summary>Weight it is reckoned with</summary>
          <Row label="Floor and framing"><NumberInput label="Weight of floor and framing" unit={per} min={0} max={500 * one} value={+(p.dead * one).toFixed(1)} onChange={v => change({ dead: v / one })} /></Row>
          <Row label="People, furniture"><NumberInput label="Weight of people and furniture" unit={per} min={0} max={1000 * one} value={+(p.live * one).toFixed(1)} onChange={v => change({ live: v / one })} /></Row>
          <p className="hint">{loadWords(10, u)} and {loadWords(40, u)} are those of the code’s table. The new work, {loadWords(x.added, u, true)}, is added by itself. A stone tub or island is a load of its own.</p></details>
      </> : <>
        <Row label="Cracks"><Choice label="Cracks" value={p.cracks} options={[['unknown', 'Not looked at yet'], ['none', 'None'], ['still', 'Yes, both sides level'], ['step', 'Yes, one side higher']]} onChange={cracks => change({ cracks })} /></Row>
        <Row label="Moisture"><Choice label="Moisture" value={p.moisture} options={[['not-tested', 'Not tested'], ['tested', 'Tested']]} onChange={moisture => change({ moisture })} /></Row>
      </>}
      <h2>In this order</h2><ol className="wet-steps">{prepSteps(job, x).map(t => <li key={t}>{t}</li>)}</ol>
      <div className="put"><button className="main" onClick={() => print(html())}>Print the floor sheet</button><button onClick={() => download(html(), `${newId(job.name, [])}-floor.html`, 'text/html')}>Save as a web page</button></div>
    </section>
    <section aria-label="Is the floor ready">
      <h2 className={bad ? 'sum problem' : 'sum'}>{s.name}: {prepLine(x)}</h2>
      <div className="prep-top">
        <figure className="board-face"><div className="paper" dangerouslySetInnerHTML={{ __html: prepSvg(job, x, 1.15) }} /><p className="hint">{prepKey(x)}{x.worst && Math.abs(x.worst.off) > x.worst.limit ? ' The dashed line is where it is worst against your limit.' : ''}</p></figure>
        <ul className="checks" aria-label="What was found">{x.checks.toSorted((a, b) => RANK[a.state] - RANK[b.state]).map(c => <li key={c.id} data-check={c.id} className={c.state}><i title={SAID[c.state]} aria-label={SAID[c.state]}>{SIGN[c.state]}</i><div><b>{c.title}</b><p>{c.says}</p></div></li>)}</ul>
      </div>
      <h3>Heights</h3>
      <p className="hint">Set a laser or line anywhere over the floor and measure straight down to it at every mark, as seen from above: the far wall is the top row. Enter goes on to the next. {x.read} of {plural(x.marks, 'mark')} read.</p>
      <div className="wide"><table className="heights" ref={table} aria-label="Heights" onKeyDown={next}><thead><tr><th />{g.xs.map(v => <th key={v}>{formatCut(v - g.xs[0], u)}</th>)}</tr></thead><tbody>{g.ys.map((y, r) => ({ y, r })).reverse().map(({ y, r }) => <tr key={y}><th>{formatCut(y - g.ys[0], u)}</th>{g.xs.map((v, c) => <td key={v}>{g.there[r][c] && <MaybeLengthInput placeholder="–" label={`Down to the floor, ${formatCut(v - g.xs[0], u)} from the left, ${formatCut(y - g.ys[0], u)} up`} units={u} value={p.readings.find(q => Math.hypot(q.at[0] - v, q.at[1] - y) < 2)?.down ?? null} onChange={down => put(withPrep(job, withReading(p, [v, y], down)))} />}</td>)}</tr>)}</tbody></table></div>
      <div className="actions">{p.readings.length ? <button onClick={() => change({ readings: [] })}>Clear all heights</button> : <label>Marks every <DecimalInput label="Marks every" min={0.5} max={10} value={+step.toFixed(2)} onChange={n => { if (n) change({ step: u === 'in' ? inches(n * 12) : n * 1000 }); }} /> {u === 'in' ? 'ft' : 'm'}</label>}</div>
      <h3>Self-leveler</h3>
      {!p.pour ? <div className="actions"><button className={x.worst && Math.abs(x.worst.off) > x.worst.limit ? 'main' : ''} disabled={!catalog} onClick={() => pour()}>Level it with self-leveler</button></div> : <div className="pour">
        <Row label="Product"><Choice label="Self-leveler" value={p.pour.product} options={catalog ? levelersOf(catalog).map(l => [l.p.id, `${l.p.maker} ${l.p.name.replace(/ (Self-Leveling|Rapid Setting|Extended Setting).*/, '')}`] as const) : [[p.pour.product, p.pour.product]]} onChange={product => pour({ product })} /></Row>
        <Row label="Over the highest spot"><LengthInput label="Least thickness" units={u} min={0} max={100} value={p.pour.least} onChange={least => pour({ least })} /></Row>
        {catalog && LEVELERS[p.pour.product]?.primers.length > 1 && <Row label="Primer"><Choice label="Primer" value={p.pour.primer} options={LEVELERS[p.pour.product].primers.map(id => [id, catalog.products.find(q => q.id === id)?.name ?? id] as const)} onChange={primer => pour({ primer })} /></Row>}
        {p.base === 'wood' && <label className="row"><span>Metal lath under it</span><input type="checkbox" aria-label="Metal lath" checked={p.pour.lath} onChange={e => pour({ lath: e.target.checked })} /></label>}
        <p className="hint">{LEVELERS[p.pour.product]?.says} <a href={LEVELERS[p.pour.product]?.url} target="_blank" rel="noreferrer">Its sheet</a></p>
        {parts.length > 0 && <ul aria-label="On the buying list">{parts.map(q => <li key={q.id}><b>{plural(q.count, q.unit)}</b> {q.name}{q.sku && <em> {q.sku}</em>}</li>)}</ul>}
        <p className="hint">With {job.rules.wastePercent}% waste, and follows the heights and the drawing. It is on the buying list, in the estimate and in the work plan.</p>
        <p><button onClick={() => put(withoutPour(job, s.id))}>No self-leveler</button></p></div>}
      <details><summary>The numbers, and where they are from</summary><table className="facts"><tbody>{prepFacts(job, x).map(([a, b]) => <tr key={a}><th>{a}</th><td>{b}</td></tr>)}</tbody></table>{PREP_SOURCES.map(t => <p key={t} className="hint">{t}</p>)}</details>
      <p className="hint">This is what makers’ sheets and the table of the code say to what you entered. It is not an approval: someone qualified decides about the structure.{x.worst && x.worst.length > 0 ? ` Limits for flatness are your own, now ${formatLength(job.rules.flatGap, u)} over ${u === 'in' ? '10 ft' : '3 m'}, or ${formatLength(job.rules.flatGapLong, u)} for long tile.` : ''}</p>
      <p><button onClick={() => { put({ ...withoutPrep(job, s.id), prep: withoutPrep(job, s.id).prep }); onClose(); }}>Forget what was entered for this floor</button></p>
    </section>
  </div>;
}
