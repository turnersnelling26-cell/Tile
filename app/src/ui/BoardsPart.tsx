// Backer board under Cutting: how the sheets lie on each wall and floor, which way they run, where the studs are, and the list to cut from.
import { useMemo } from 'react';
import { workGroups } from '../core/amounts.ts';
import { boardPlans, boardProblems, type BoardPlan, type BoardSurface, type Way } from '../core/boards.ts';
import { newId, type Build, type Job } from '../core/job.ts';
import { formatCut, formatLength, inches } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { BOARD_NOTES, boardSvg, isDrawn, pieceRows, planLine, sheetsApart, sheetSvg } from '../install/boardSheet.ts';
import { boardHtml } from '../install/package.ts';
import { Choice, LengthInput, Row } from './fields.tsx';
import { download } from './files.ts';
import { print } from './print.ts';

type Wish = NonNullable<Build['boards']>[number];
const WAYS: [Way | 'best', string][] = [['best', 'Best for the sheets'], ['across', 'Lying'], ['up', 'Standing']];

export const useBoards = (job: Job): BoardPlan[] => useMemo(() => boardPlans(job, workGroups(job)), [job.surfaces, job.parts, job.build, job.layers]);

export function BoardsPart({ job, plans, onEdit }: { job: Job; plans: BoardPlan[]; onEdit: (patch: Partial<Job>) => void }) {
  const build = job.build!, studs = build?.studs ?? inches(16), units = job.units, len = (mm: number) => formatCut(mm, units, false);
  const wishFor = (id: string): Wish => build.boards?.find(b => b.surface === id) ?? { surface: id };
  const ask = (id: string, patch: Partial<Wish>) => {
    const next = { ...wishFor(id), ...patch }, own = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)) as Wish, rest = (build.boards ?? []).filter(b => b.surface !== id && job.surfaces.some(s => s.id === b.surface)), boards = Object.keys(own).length > 1 ? [...rest, own] : rest, { boards: _, ...kept } = build;
    onEdit({ build: boards.length ? { ...kept, boards } : kept });
  };
  const html = () => boardHtml(job, new Date().toLocaleDateString('en-US', { dateStyle: 'long' }));
  const card = (x: BoardSurface) => { const wish = wishFor(x.surface.id); return <figure key={x.surface.id} className="board-face" data-face={x.surface.id}>
    <figcaption><b>{x.surface.name}</b> <span>{plural(x.pieces.length, 'piece')}</span></figcaption>
    <div className="paper" dangerouslySetInnerHTML={{ __html: boardSvg(job, x, 1.5) }} />
    <div className="board-set"><Row label="Sheets"><Choice label={`Sheets on ${x.surface.name}`} value={wish.way ?? 'best'} options={WAYS} onChange={w => ask(x.surface.id, { way: w === 'best' ? undefined : w })} /></Row>
      {x.surface.type === 'wall' && !x.floor && <Row label="First stud from the left"><LengthInput label={`First stud on ${x.surface.name}`} units={units} min={0} max={1500} value={wish.first ?? studs} onChange={first => ask(x.surface.id, { first })} /></Row>}</div>
  </figure>; };
  return <section className="boards" aria-label="Backer board">
    <div className="lead"><div><h2>Backer board</h2><p>{plans.map(p => planLine(job, p)).join('. ')}.</p></div>
      <div className="actions"><button className="main" onClick={() => print(html())}>Print the board sheets</button><button onClick={() => download(html(), `${newId(job.name, [])}-backer-board.html`, 'text/html')}>Save as a web page</button></div></div>
    {plans.map(plan => { const problems = boardProblems(plan, studs), { whole, cut } = sheetsApart(plan), rows = pieceRows(job, plan); return <div key={plan.part.id}>
      <h3>{plan.part.name}</h3>
      {problems.map(p => <p key={p} className="caution">{p}</p>)}
      <div className="board-faces">{plan.surfaces.filter(isDrawn).map(card)}</div>
      {plan.surfaces.some(x => x.studs.length) && <Row label="Studs, middle to middle"><LengthInput label="Studs apart for the boards" units={units} min={100} max={1500} value={studs} onChange={n => onEdit({ build: { ...build, studs: n } })} /></Row>}
      <h3>How to cut the sheets</h3>
      {whole.length > 0 && <p>{plural(whole.length, 'sheet')} without a cut: {whole.join(', ')}.</p>}
      <div className="board-sheets">{cut.map(c => <figure key={c.number}><figcaption>Sheet {c.number}</figcaption><div className="paper" dangerouslySetInnerHTML={{ __html: sheetSvg(job, plan, c.sheet, c.number) }} /></figure>)}</div>
      <table aria-label="Board pieces"><thead><tr><th>Piece</th><th>Goes on</th><th>Width × height, {units}</th><th>Sheet</th><th>Cut out of it</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.piece.label}><td><b>{r.piece.label}</b></td><td>{r.piece.surface.name}</td><td className="number">{len(r.piece.size[0])} × {len(r.piece.size[1])}</td><td className="number">{r.sheet}</td><td>{r.about}</td></tr>)}</tbody></table>
      <p className="hint">Screws every {plan.rule.wall} in on walls{plan.surfaces.some(x => x.floor) ? ` and ${plan.rule.floor} in on floors` : ''}. {plan.rule.says} {plan.rule.layout}</p>
    </div>; })}
    <p className="hint">{BOARD_NOTES.join(' ')} Studs are drawn {formatLength(studs, units)} apart: find the real ones and enter where the first one is.</p>
  </section>;
}
