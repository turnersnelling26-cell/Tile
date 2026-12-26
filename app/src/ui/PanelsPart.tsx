// Beside the tile of a surface, when it is a large porcelain panel: where the seams go, how the veins meet, and what is cut from which whole panel.
import { useMemo } from 'react';
import type { FieldLayer, Job } from '../core/job.ts';
import { endAtPanel, firstOf, fromLeft, isPanel, LEAST_STRIP, PANEL_RULES, PANEL_SOURCES, panelPlans, panelWeight, peopleFor, planLine, planSeams, pounds, SEAM_WAYS, VEIN_NOTES, VEIN_WAYS, veinNotes, veinsOf, type SeamWay, type VeinWay } from '../core/panels.ts';
import { seamsOn } from '../core/panelWords.ts';
import { formatLength } from '../core/units.ts';
import { panelSvg } from '../install/panelSheet.ts';
import { onePanelHigh } from '../view/panelTop.ts';
import { uncut } from './cutting.ts';
import { Choice, Row } from './fields.tsx';

const WAYS = Object.entries(VEIN_WAYS) as [VeinWay, string][];
export function PanelsPart({ layer: l, job, onChange, onJob }: { layer: FieldLayer; job: Job; onChange: (patch: Partial<FieldLayer>) => void; /** For what changes several walls at once. */ onJob: (job: Job, said: string) => void }) {
  const m = job.materials.find(x => x.id === l.material)!, large = isPanel(m), niche = job.surfaces.find(s => s.id === l.surface)!.openings.some(o => o.type === 'niche'), waits = large && uncut(job).length > 0; // the plan lays out every wall, and stone still being cut would be cut here
  const found = useMemo(() => { if (!large || waits) return null; const plan = panelPlans(job).find(p => p.material === m); const walls = job.layers.filter(x => x.type === 'field' && x.material === m.id).map(x => x.id), high = endAtPanel(job, walls); return { walls, high, plan, corner: fromLeft(job, l) !== null, seams: seamsOn(job, l) }; }, [large, waits, job.surfaces, job.layers, job.materials, job.rules]);
  if (!found) return waits ? <section className="slab-panels" aria-label="Large panels"><h4>Large panels</h4><p className="hint">Shown as soon as the stone of this job is cut.</p></section> : null;
  const { plan, corner, seams, walls, high } = found, len = (n: number) => formatLength(n, job.units), go = (way: SeamWay) => { const s = planSeams(job, l, way); if (s) onChange(s.patch); };
  const ways = (Object.keys(SEAM_WAYS) as SeamWay[]).filter(w => w === 'niche' ? niche : w === 'corner' ? corner : true), note = plan && veinsOf(l) === 'book' ? veinNotes({ ...plan, ways: ['book'] }).join(' ') : VEIN_NOTES[veinsOf(l)], mine = plan?.panels.filter(p => p.pieces.some(x => x.layer.id === l.id)) ?? [];
  return <section className="slab-panels" aria-label="Large panels">
    <h4>Large panels</h4>
    <p className="hint">Seams here: {seams}.</p>
    <span className="order">{ways.map(w => <button key={w} onClick={() => go(w)}>{SEAM_WAYS[w]}</button>)}</span>
    <p className="hint">Each keeps strips of at least {len(LEAST_STRIP)} and stays off niches and valves where it can.</p>
    {high.down > 1.6 && <p><button onClick={() => { const made = onePanelHigh(job, walls); if (!made.problem) onJob(made.job, made.said.join(' ')); }}>End the tile where one panel ends</button> <span className="hint">No level seams: on every wall in this panel the tile ends at one height, up to {len(high.down)} lower. The wall above stays without tile.</span></p>}
    <Row label="Veins"><Choice label="Veins from panel to panel" value={veinsOf(l)} options={WAYS} onChange={veins => onChange({ panels: { veins, first: firstOf(job, l) } })} /></Row>
    {note && <p className="hint">{note}</p>}
    {plan && <>
      <p><b>{planLine(job, plan)}</b> One weighs about {pounds(panelWeight(m, m.size[0] * m.size[1]), job.units)}: at least {peopleFor(m)} people to lift it.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{mine.map(p => <figure key={p.number} style={{ margin: 0, flex: '1 1 220px', maxWidth: 280, background: '#fff', borderRadius: 4, padding: 4 }}><div className="panel-drawn" role="img" aria-label={`Panel ${p.number}, what is cut from it`} dangerouslySetInnerHTML={{ __html: panelSvg(job, plan, p, 1.9).replace(/style="[^"]*"/, 'style="width:100%;height:auto;display:block"') }} /><figcaption style={{ color: '#1d2224', fontSize: 12 }}>Panel {p.number}{p.face ? `, face ${p.face}` : ''}</figcaption></figure>)}</div>
      <p className="hint">Drawn: the whole panels this surface is cut from, with pieces for other surfaces. All of them, with the order of setting, are in the installer’s package.</p></>}
    <details><summary>What makers ask for</summary><ul>{PANEL_RULES.map(r => <li key={r.what}><b>{r.what}.</b> {r.says} <a href={PANEL_SOURCES[r.from].url} target="_blank" rel="noreferrer">{PANEL_SOURCES[r.from].name.split(',')[0]}</a></li>)}</ul></details>
  </section>;
}
