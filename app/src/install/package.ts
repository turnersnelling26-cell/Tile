// The job package: one page to print or save, with everything the installer and the buyer need. Made from the job alone, so it
// always agrees with the drawings; the day it was made is handed in.
import { acrossDoors, type Across } from '../core/across.ts';
import { runsOnFrom } from '../core/through.ts';
import { boxNote } from '../core/boxes.ts';
import { materialWarnings, narrowPieces, openProblems } from '../core/checks.ts';
import { cutFrom, hasMap, inlayOf, isDrawing, isTile, settingOf, type Job, type Material, type Surface, type WorkPlan } from '../core/job.ts';
import { keptDry, workGroups } from '../core/amounts.ts';
import { jobTakeoff } from '../core/takeoff.ts';
import { basePoints, bases, curbOff } from '../core/base.ts';
import { fixtureProblems, guards, schedule } from '../core/fixtures.ts';
import { spacingFor, undecidedEdge } from '../core/edges.ts';
import { doorsOf, doorWords } from '../core/doorways.ts';
import { layerWords, riseOf } from '../core/prep.ts';
import { corners, edgeAt, endOf, freeEnds, lengthOf, outsides, sameSide, meetings, metBy, sidesOf, type Meeting, type Side } from '../core/sides.ts';
import { flightsOf, isNosing, nosedPart } from '../core/stairs.ts';
import { inlayOutline } from '../core/inlay.ts';
import { area, bounds } from '../core/geometry.ts';
import { roundOf } from '../core/round.ts';
import { layoutSurface, type LayerPieces, type Piece, type SurfaceLayout } from '../core/layout.ts';
import { isWall } from '../core/courses.ts';
import { lookingUp } from '../core/ceiling.ts';
import { overheadOf } from '../core/boards.ts';
import { crossed, isCeiling, tileable } from '../core/surface.ts';
import { evenness } from '../core/level.ts';
import { perSheet, sheetCuts, sheetSize } from '../core/sheets.ts';
import { formatCut, formatArea, formatLength, formatRun, inches } from '../core/units.ts';
import { KIND_WORDS, madeBy, plural } from '../core/words.ts';
import { escape as e } from '../make/cutfile.ts';
import { miterCuts, SAME, surfaceCuts, type MiterCuts, type SurfaceCuts, type TileCut } from '../make/cutlist.ts';
import { letterOf } from '../make/nest.ts';
import { patterns } from '../make/sections.ts';
import { panelSection } from './panelSheet.ts';
import { mapSections, needsMap } from './tileMap.ts';
import { isPanel, panelLabels } from '../core/panels.ts';
import { byMiddle, faceWords } from '../core/tileShape.ts';
import { buyingTable } from './buying.ts';
import { lateHtml } from './late.ts';
import type { OutOfDate } from '../core/assembly.ts';
import { baseSection, frameSection } from './baseSheet.ts';
import { accessSection } from './accessSheet.ts';
import { glassSection } from './glassSheet.ts';
import { boardSection, boardsOf, span } from './boardSheet.ts';
import { wetOf, wetSection } from './wetSheet.ts';
import { orderSection } from './orderSheet.ts';
import { collarSeals } from '../core/wet.ts';
import { isHeatMat } from '../core/heat.ts';
import { heatOf, heatSection } from './heatSheet.ts';
import { drainNotes } from '../core/floorDrain.ts';
import { floorDrainSection } from './floorDrainSheet.ts';
import { prepSection } from './prepSheet.ts';
import { stairSection } from './stairSheet.ts';
import { raisedOn, setTight } from '../core/raised.ts';
import { raisedHtml } from './raisedSheet.ts';
import { lockHtml } from './lockPage.ts';
import { printHtml } from './printPage.ts';
import { tapeHtml, tearoutSection } from './tearoutSheet.ts';
import { clientPlan, planSection } from './daySheet.ts';
import { flatLimit, longOn } from '../core/flat.ts';
import { leanOf } from './plumb.ts';
import { levelLines, type LevelLine } from './levelLine.ts';
import { placed, setOut, siteChecks, type Mark } from './setout.ts';
import { agreedHtml, isRecorded, recordHtml } from './record.ts';
import { ANGLED, angledCuts, onPanelSheet, sawCuts, type SawPiece } from './saw.ts';
import { cutNotes, cutSvg, hatched, hatchKey, LARGE, partScale, partsOf, partSvg, scaleOf, short, surfaceSvg, USUAL } from './sheet.ts';
import { scaleNote } from '../make/scale.ts';

export type Sheet = { surface: Surface; /** Its place in the job, from 1. */ number: number; layout: SurfaceLayout | null; cuts: SurfaceCuts; problems: string[] };

/** Every surface with something laid on it. */
export function sheets(job: Job): Sheet[] {
  const across = acrossDoors(job), all = job.surfaces.flatMap((surface, i): Sheet[] => {
    if (!job.layers.some(l => l.surface === surface.id)) return [];
    let layout: SurfaceLayout | null = null, error = '';
    if (crossed(job, surface)) error = 'An outline crosses itself, so this surface could not be laid out.';
    else try { layout = layoutSurface(job, surface.id); } catch (x) { error = (x as Error).message; }
    const problems = [...(error ? [error] : []), ...openProblems(job, surface, layout, layout ? narrowPieces(job, layout) : []), ...drainNotes(job, surface, layout).wrong, ...materialWarnings(job, surface.id).map(w => w.text)];
    return [{ surface, number: i + 1, layout, problems, cuts: layout ? surfaceCuts(job, surface, layout, across) : { cuts: [], whole: new Map() } }];
  });
  if (across.size) for (const s of all) s.cuts.rest = restOf(s, all, across);
  return all;
}
/** The parts of tiles on this floor that are numbered on the sheet of the next one, or belong to a whole tile. */
const restOf = ({ surface, layout }: Sheet, all: Sheet[], across: Map<Piece, Across>): SurfaceCuts['rest'] => (layout?.layers ?? []).flatMap(l => l.pieces.flatMap(piece => {
  const x = across.get(piece); if (!x || x.on === surface && x.whole.cut) return [];
  return [{ piece, on: x.on, label: all.find(s => s.surface === x.on)?.cuts.cuts.find(c => c.pieces.includes(x.own))?.label ?? null }];
}));

const STYLE = `@page { size: landscape; margin: 10mm } * { box-sizing: border-box } body { font: 10.5pt/1.4 "Segoe UI", Arial, sans-serif; color: #1d2224; max-width: 257mm; margin: 0 auto; padding: 4mm 0; background: #fff }
h1 { font-size: 20pt; margin: 0 0 2mm } h2 { font-size: 15pt; margin: 0 0 1mm; break-after: avoid } h3 { font-size: 11pt; margin: 5mm 0 1.5mm; break-after: avoid } p { margin: 0 0 2mm } .soft { color: #5d676b } .bad { color: #a3341f } .kind { display: inline-block; margin-right: 5mm } .kind svg { vertical-align: middle }
section { break-before: page; border-top: 1px solid #d5dadb; padding-top: 5mm; margin-top: 8mm } @media screen { body { padding: 4mm 6mm } } @media print { section { border: 0; padding: 0; margin: 0 } body { padding: 0 } }
table { border-collapse: collapse; width: 100%; font-size: 9.5pt } th, td { text-align: left; vertical-align: top; padding: 1mm 2mm 1mm 0; border-bottom: 1px solid #d5dadb } th { font-weight: 600 } tr { break-inside: avoid } .n { text-align: right; white-space: nowrap }
.write { border-bottom: 1px solid #1d2224; display: inline-block; min-width: 24mm; height: 5mm } ol, ul { margin: 0 0 2mm; padding-left: 6mm } li { margin-bottom: 1mm; break-inside: avoid } svg.surface { display: block; max-width: 100%; height: auto } .scale { display: flex; flex-wrap: wrap; align-items: center; gap: 0 2mm; margin: 1mm 0 } .bar { display: flex; align-items: center; gap: 2mm; white-space: nowrap } .scale svg, .cut .scale svg { flex: none; margin: 0 } table + p { margin-top: 2mm } td.wide { min-width: 62mm } thead { break-inside: avoid; break-after: avoid }
.faces { display: flex; flex-wrap: wrap; gap: 4mm 9mm; align-items: flex-start } .faces > * { width: min-content; min-width: 74mm; max-width: 100%; break-before: auto; break-inside: avoid } .faces svg.surface { max-width: none; margin: 0 }
.part { break-before: page } .columns { display: grid; grid-template-columns: 1fr 1fr; gap: 0 10mm; align-items: start } .flow { columns: 2; column-gap: 10mm; margin-bottom: 3mm } .flow > h3:first-child { margin-top: 0 } .follows > section { break-before: auto; border-top: 1px solid #1d2224; padding-top: 4mm; margin-top: 6mm } .cuts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm } .cut { border: 1px solid #c9cfd0; border-radius: 1mm; padding: 1.5mm; break-inside: avoid; font-size: 8.5pt } .cut svg { display: block; margin: 0 auto; max-width: 100% } .cut b { font-size: 12pt }
.photos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm } .photos figure { margin: 0; break-inside: avoid } .photos img { display: block; max-width: 100%; max-height: 80mm } .photos figcaption { font-size: 8.5pt }
.labels { display: flex; flex-wrap: wrap } .label { width: 50mm; height: 25mm; border: 1px dashed #aaa; padding: 2mm; font-size: 8pt; line-height: 1.25; overflow: hidden; break-inside: avoid } .label b { font-size: 17pt; line-height: 1.1 }`;
/** The first line of a table says what its columns are, again on every page the table runs on to. */
export const headed = (body: string) => body.replace(/(<table[^>]*>)(<tr>(?:<th[^>]*>(?:(?!<\/?t[hdr]\b).)*<\/th>)+<\/tr>)(?=<tr)/g, '$1<thead>$2</thead>');
export const page = (title: string, body: string) => `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>${e(title)}</title><style>${STYLE}</style></head><body>\n${headed(body)}\n</body></html>\n`;

const KINDS = { straight: 'Straight cut', angled: 'Angled cut', notch: 'Notch', hole: 'Hole', round: 'Round hole', shaped: 'Shaped: use the full-size template' };
const sizeOf = (m: Material, job: Job) => `${tileSize(m, job)}${m.sheet ? `, on sheets of ${perSheet(m)}, ${sheetSize(m).map(n => formatLength(n, job.units)).join(' × ')}` : ''}${evenness(m, job.units) ? `; ${evenness(m, job.units)}` : ''}`;
const tileSize = (m: Material, job: Job) => faceWords(m, n => formatLength(n, job.units));
const INSIDE = 'Sizes are to the bare surface. In an inside corner, tile that stops against the next surface’s tile is cut to clear it, and in an outside corner tile that laps over or is mitered runs on to its face, both with the mortar thickness entered. Where a corner is not decided, cuts go to the bare surface. Measure the last tile at each corner in place before cutting it.';
const blank = '<span class="write"></span>';

function cutCard(c: TileCut, job: Job, named = true): string {
  const u = job.units, notes = cutNotes(c, u);
  return `<div class="cut">${cutSvg(c, u)}<b>${c.number}</b> &nbsp;cut ${c.pieces.length}<br>${KINDS[c.kind]}, ${short(c.size[0], u)} × ${short(c.size[1], u)}${named ? `<br><span class="soft">${e(c.material.name)}</span>` : ''}${notes.map(t => `<br>${e(t)}`).join('')}${c.narrow ? '<br><span class="bad">Has a very narrow part</span>' : ''}</div>`;
}

export const markWords = (m: Mark, job: Job) => m.distance < 0.5 ? `corner ${m.from}` : `${short(m.distance, job.units)} ${job.units} from corner ${m.from} towards corner ${m.towards}`;

/** What to do on site, in an order to start from. Every number comes from the job; nothing here is a rule of the trade. */
function steps(job: Job, { surface, layout, cuts }: Sheet, level: LevelLine | null): string[] {
  if (!layout) return [];
  const len = (mm: number) => `${short(mm, job.units)} ${job.units}`, wall = Math.abs(surface.place.tiltDeg) >= 45, out = ['Measure the surface and fill in the sizes on this sheet. If one is off, enter them all under On site, correct the drawing there and print again: the cuts change with it.'];
  const behind = job.materials.find(m => m.id === surface.waterproofing);
  if (layout.layers.some(l => l.pieces.length)) { const long = longOn(job, surface.id); out.push(`Check the bare surface with a straightedge in several directions. Your limits for this tile: no gap wider than ${len(flatLimit(job, surface.id, 3048))} in ${job.units === 'in' ? '10 ft' : '3 m'}, or ${len(job.rules.flatNear)} in ${job.units === 'in' ? long ? '24 in' : '12 in' : long ? '600 mm' : '300 mm'}. Level it first where it is worse.`); }
  const lean = isWall(surface) ? leanOf(surface, 1) : 0, b = bounds([surface.outline]), high = b.y1 - b.y0;
  if (Math.abs(lean * high) >= 0.5) out.push(`This wall is drawn as it was found, out of plumb: its top leans ${len(Math.abs(lean * high))} ${lean > 0 ? 'into the room' : 'away from the room'} over ${len(high)}. Its cuts and those beside it are made for that. Check it with a level, and do not make it plumb after cutting.`);
  const boards = boardsOf(job).flatMap(p => p.surfaces.filter(x => x.surface.id === surface.id).map(x => ({ p, x })));
  for (const { p, x } of boards) out.push(`Put up the backer board, ${p.part.name}: ${x.pieces.length > 1 ? `${x.pieces[0].label} to ${x.pieces.at(-1)!.label}` : x.pieces[0].label} on the board sheets, with screws every ${x.floor ? p.rule.floor : x.joists ? overheadOf(p.rule).every : p.rule.wall} in.`);
  const strips = wetOf(job).sheets.flatMap(s => s.strips).filter(s => s.face.surfaces.some(x => x.id === surface.id)).map(s => s.label);
  const warm = heatOf(job).find(p => p.surface.id === surface.id);
  if (behind && !surface.wet && (isHeatMat(behind.product) || /^schluter-ditra/.test(behind.product ?? ''))) out.push(`Set the ${behind.name} mat over the whole floor, by its maker’s instructions.`);
  else if (behind) out.push(`Waterproof the surface with ${behind.name}${strips.length ? `, strip${strips.length > 1 ? 's' : ''} ${span(strips)}` : ''}, ${wetOf(job).faces.some(f => f.face.surfaces.some(x => x.id === surface.id)) ? 'in the order of the waterproofing sheets' : 'by its maker’s instructions'}, and test it before any tile.`);
  else if (surface.wet && keptDry(job).has(surface)) out.push(`The ${keptDry(job).get(surface)!.name} is waterproof itself. Set it and seal its joints as on the waterproofing sheets, and test it before any tile.`);
  else if (surface.wet) out.push('This surface gets wet, and no waterproofing is chosen for it. That has to be settled and in place before any tile.');
  if (warm) out.push('Lay and test the heating cable and both sensors as on the floor warming sheet, before any mortar goes over them.');
  const low = bounds([surface.outline]);
  for (const j of surface.movementJoints) out.push(`Keep a movement joint ${len(j.width)} wide free of mortar and grout, ${j.runs === 'across' ? 'level across' : 'straight up'} the sheet, with its middle ${j.runs === 'across' ? `${len(j.at - low.y0)} up from the lowest` : `${len(j.at - low.x0)} from the leftmost`} point of the surface. ${j.profile ? `Set the profile there, ${job.materials.find(m => m.id === j.profile)!.name}, into the mortar with the tile.` : 'Fill it with sealant at the end.'}`);
  if (surface.movementJoints.some(j => !j.profile)) out.push(surface.outdoors ? `Rake the mortar out of the movement joints. Sealant goes over a backer rod: ${len(6.35)} deep in joints up to ${len(12.7)} wide, half as deep as wide in wider ones, unless its maker says otherwise.` : `Rake the mortar out of the movement joints. Sealant goes over a backer rod, ${len(6.35)} to ${len(9.525)} deep where the tile is thick enough, unless its maker says otherwise.`);
  for (const j of surface.movementJoints) if (j.slab) out.push(Math.abs(j.slab.at - j.at) <= j.width / 2 + 0.5 ? `The movement joint ${j.runs === 'across' ? `${len(j.at - low.y0)} up` : `${len(j.at - low.x0)} from the left`} lies over a joint of the slab. Measure that joint again before you snap the first line: the tile follows it.` : `A joint of the slab lies ${len(Math.abs(j.slab.at - j.at))} beside the movement joint. Cover the whole floor with a crack isolation membrane that its maker approves for this.`);
  if (level) out.push(`Mark one level line at the same height on this wall and on ${level.others.join(', ')}, with a laser or a long level. Here it runs from ${markWords(level.line.a, job)}, to ${markWords(level.line.b, job)}. ${level.rows.map(r => r.above ? `${r.name}: the next row starts ${len(r.above)} above it.` : `${r.name}: a row starts on it, with the bottom edge of its tiles.`).join(' ')} If the floor or counter is off level, trust this line and check the cuts below it.`);
  for (const l of layout.layers) if (l.about && l.pieces.length) out.push(`${l.layer.name}: ${l.about}`);
  for (const t of runsOnFrom(job, surface)) out.push(`The rows run on from ${t.a.name} through the doorway: carry its lines on into this room, and check the red lines here against them before any tile is set.`);
  if (cuts.rest?.length || cuts.cuts.some(c => c.into)) out.push('A tile that lies across a doorway is one piece. It is cut and numbered on the sheet of the room with the larger part of it; the part on the other sheet is gray, with the same number. Gray without a number is a whole tile.');
  // Tile that ends along its own outlines goes on before the tile that is cut round it, though that lies behind it in the drawing.
  const figures = layout.layers.filter((l, i) => l.layer.type === 'field' && l.layer.kept && layout.layers.slice(0, i).some(x => x.layer.type === 'field')), fills = layout.layers.filter(l => l.layer.type === 'field' && !figures.includes(l));
  for (const l of figures.length ? [...figures, ...layout.layers.filter(l => !figures.includes(l))] : layout.layers) if (l.layer.type === 'field') {
    if (figures.length && l === fills[0]) out.push(`${figures.map(f => f.layer.name).join(', ')}: set all of it first. ${l.layer.name}: hold each tile that meets it in its place, mark the outline one joint away, and cut it with a wet saw, inside corners with a grinder.`);
    const s = setOut(surface, l);
    if (!s) continue;
    if (!s.at) { out.push(`${l.layer.name}: every tile loses its corners here, so there are no lines to snap. Lay it by the sizes of the cuts.`); continue; }
    const hex = byMiddle(s.first.whole), turned = l.layer.rotationDeg % 90 !== 0, names = turned ? ['one', 'the other'] : wall ? ['the level one', 'the upright one'] : ['the line across the sheet', 'the line up the sheet'];
    const lines = s.lines.map((g, i) => g ? `${names[i]} from ${markWords(g.a, job)}, to ${markWords(g.b, job)}` : `${names[i]} is the edge of the surface`);
    out.push(`${l.layer.name}: snap the red lines: ${lines.join('; ')}.`,
      `${l.layer.name}: lay the ${s.sheet ? 'sheet' : 'tile'} outlined in red first, ${s.sheet ? `with the ${hex ? 'middle' : 'marked corner'} of its ${s.lowerLeft || (hex && !l.layer.rotationDeg) ? 'lowest left' : 'marked'} tile` : hex ? 'with its middle' : `with ${s.lowerLeft ? 'its lower left' : 'the marked'} corner`} where the lines cross.${s.sheet ? ' Keep the joint between sheets the same as inside them.' : ''}${s.lowest && !s.sheet && l.pieces.some(p => p.cut && bounds([p.whole]).y0 < bounds([s.first.whole]).y0 - 1) ? ' It is in the lowest row of whole tiles; the cut tiles below that row can follow.' : ''}`);
  }
  for (const { layer, pieces } of layout.layers) if (inlayOf(layer) && pieces.length) out.push(`${layer.name}: lay all ${pieces.length} pieces out dry on map ${letterOf(job, layer)} before setting any. The full-size map is under Cutting.${pieces.some(p => p.material.grain !== 'any') ? ' Its arrows show which way the veins run in each piece.' : ''}`);
  for (const { layer, pieces } of layout.layers) if (layer.type === 'mosaic' && pieces.length) out.push(`${layer.name}: make the sections on pattern ${letterOf(job, layer)}, face up on mesh or face down on the mirrored pattern. Lay all of them out dry in the order of their numbers, then set them with the same joint between sections as inside them. The full-size pattern is under Cutting.`);
  for (const { layer } of layout.layers) {
    const g = job.materials.find(m => m.id === layer.grout)!;
    const bed = job.materials.find(m => m.id === layer.mortar);
    out.push(`${layer.name}: ${bed ? `set in ${bed.name}. The drawings count on ${len(layer.bed)} of mortar behind the tile once it is pressed in${ridge(bed.packFor, layer.bed, len)}: check yours before you cut at a corner. ` : ''}${setTight(job, layer) ? 'Set tight together, without grout.' : `${len(layer.joint)} joints, ${g.name}.`}${layer.edgeJoint && layer.type === 'field' ? ` Leave ${len(layer.edgeJoint)} open at the edges of the surface and around openings, for sealant or trim${cuts.rest?.length ? ', but not in the doorway where the tile goes on' : ''}.` : ''}`);
  }
  const raised = raisedOn(job, surface), pipes = surface.openings.filter(o => roundOf(o));
  if (pipes.length && layout.layers.some(l => l.pieces.length)) out.push(`Holes for pipes (${pipes.map(o => o.name).join(', ')}): before drilling, hold each fitting to the wall and check that its plate covers the hole and that the tile face is within the depth its maker allows. Seal round the pipe before the plate goes on.`);
  // Stacked stone has no even edges to check.
  if (layout.layers.some(l => l.pieces.length && !cutFrom(l.layer).every(id => raised.some(m => m.id === id && m.bumps === 'ledger')))) out.push(`Before the mortar sets, check with a straight edge that no tile edge stands more than your limit of ${len(job.rules.maxStep)} above the next one${layout.layers.some(l => cutFrom(l.layer).some(id => job.materials.find(m => m.id === id)!.spread.bow)) ? ', beyond what the bow of the tile itself makes' : ''}.`);
  return out;
}

/** Which pieces get a bevel at one side: the cuts by their label, and tiles that are whole otherwise. */
function miterCount({ pieces }: MiterCuts, { cuts }: SurfaceCuts): string {
  const cut = cuts.map(c => [c.label, c.pieces.filter(p => pieces.includes(p)).length] as const).filter(([, n]) => n), whole = pieces.length - cut.reduce((n, [, k]) => n + k, 0);
  return `${plural(pieces.length, 'piece')}: ${[...cut.map(([label, n]) => `${n} of ${label}`), ...(whole ? [`${whole} that ${whole === 1 ? 'is' : 'are'} whole otherwise`] : [])].join(', ')}`;
}

const sideWords = ({ inward: [x, y] }: Side): string => y < -0.9 ? 'at the top' : y > 0.9 ? 'at the bottom' : x > 0.9 ? 'on the left' : x < -0.9 ? 'on the right' : 'on a slope';
const CURB_BESIDE = 'The curb that is bought differs from this drawing: see the sheet of the shower base. Cut the tile that meets the curb when the curb stands.', CURB_OFF = 'The curb that is bought differs from this drawing: see the sheet of the shower base. Cut this tile when the curb stands.', CURB_SAW = 'The curb that is bought differs from the drawing: cut its tile when it stands.';
/** Surfaces of a curb that is not drawn in the size it is bought in. */
const offCurb = (job: Job): Set<string> => bases(job).some(b => Object.values(curbOff(b)).some(Boolean)) ? new Set(workGroups(job).groups.get('curb')?.map(s => s.id)) : new Set();
const GRATE = 'The channel that is bought sits a little beside where it is drawn: see the sheet of the shower base. Cut the tile that meets the grate when the grate lies in the channel.', GRATE_SAW = 'Leave the cuts beside the grate of the shower floor too, until it lies in the channel.';
/** Floors of showers whose bought grate lies elsewhere than drawn, so that the cuts beside it are not final. */
const besideGrate = (job: Job): Set<string> => bases(job).some(b => basePoints(b, String).some(t => /The middle of the grate is drawn/.test(t))) ? new Set(workGroups(job).groups.get('pan')?.map(s => s.id)) : new Set();
/** Walls and the floor of the room, where their tile meets such a curb. */
const besideCurb = (job: Job): Set<string> => { const curb = offCurb(job), { all, groups } = workGroups(job), pan = groups.get('pan') ?? []; return new Set(all.flatMap(m => m.corner !== 'inside' ? [] : [[m.one, m.other], [m.other, m.one]].flatMap(([x, y]) => curb.has(y.surface.id) && !curb.has(x.surface.id) && !pan.includes(x.surface) ? [x.surface.id] : []))); };
/** What is behind the tile and along its edges, as the user entered it. */
/** What the trowel leaves behind the tile when that is not what is drawn. A square notch leaves half its depth when the trowel stands upright, and its ridges get lower as it leans: at 45 degrees
 *  that is 3/16 in for 1/2 x 1/2 in, 1/8 in for 1/4 x 3/8 in and 3/32 in for 1/4 x 1/4 in. */
export function ridge(packFor: string | undefined, bed: number, len: (mm: number) => string): string {
  const m = /^(\d)\/(\d) x (\d)\/(\d) in\b/.exec(packFor ?? ''); if (!m) return '';
  const left = Math.round(inches(+m[3] / +m[4]) / 2 * Math.SQRT1_2 / inches(1 / 32)) * inches(1 / 32);
  return Math.abs(left - bed) < inches(3 / 64) ? '' : `, and a ${m[1]}/${m[2]} x ${m[3]}/${m[4]} in trowel usually leaves about ${len(left)} (half its notch, held at 45 degrees; our own figure)`;
}
/** How high the finished floor comes over the old one, where it meets others in a doorway. */
const overBare = (job: Job, s: Surface): [string, string][] => { const r = doorsOf(s).length ? riseOf(job, s) : null; return r ? [['New floor over the bare one', `${formatCut(r.over, job.units)}${r.raised ? ' where it is highest' : ''}: ${e(layerWords(job, r.layers))}`]] : []; };
function behindTile(job: Job, { surface: s, layout, cuts }: Sheet, all: ReturnType<typeof meetings>): [behind: string, edges: string] {
  const bevels = layout ? miterCuts(job, s, layout, all) : [];
  const find = (id: string) => e(job.materials.find(m => m.id === id)!.name), len = (mm: number) => formatLength(mm, job.units), none = '<span class="bad">not chosen</span>', low = bounds([s.outline]);
  // The buying list counts bags for one trowel; whoever sets the tile should know which.
  const trowel = (id: string) => { const said = job.materials.find(m => m.id === id)!.packFor?.split(',')[0] ?? ''; return /trowel/i.test(said) ? `<br><span class="soft">Counted for: ${e(said)}. Lift a tile to see that its back is covered.</span>` : ''; };
  const facts = [['Tile is set on', s.substrate ? e(s.substrate) : '<span class="bad">not entered</span>'], ['Waterproofing', s.waterproofing ? find(s.waterproofing) : keptDry(job).has(s) ? `none: ${e(keptDry(job).get(s)!.name)} is waterproof by itself` : s.wet ? none : 'none'],
    ...job.layers.filter(l => l.surface === s.id).map(l => [`Mortar, ${e(l.name)}`, l.mortar ? `${find(l.mortar)}${trowel(l.mortar)}` : none]), ['Your limit without a movement joint', len(spacingFor(job, s))], ...overBare(job, s)];
  // A nosing on the side of a patio goes as far as its steps do, as on the buying list.
  const wide = (id: string, x: Side): string => { const part = isNosing(job.materials.find(m => m.id === id)!) ? nosedPart(flightsOf(job, all), x) : null; return part ? `, only in front of the steps, ${len(part.reduce((n, [a, b]) => n + b - a, 0))} of it` : ''; };
  const inside = corners(job, all), out = outsides(job, all), rows = sidesOf(s).flatMap(x => {
    const own = edgeAt(x), met = metBy(x, all).filter(m => m.corner === 'inside'), there = met.map(m => ({ m, sealant: edgeAt(m.other).sealant })).find(o => o.sealant);
    const corner = inside.filter(c => sameSide(c.one, x)), turn = out.filter(c => c.square && sameSide(c.one, x)), under = turn.filter(c => endOf(c) === 'under'), miter = bevels.find(m => sameSide(m.side, x));
    const open = undecidedEdge(job, x, all);
    const long = lengthOf(x); if (long < 1) return []; // the top of a door that ends where the tile does
    if (open) return [`<tr><td>${e(x.name)}</td><td class="n">${len(long)}</td><td class="bad">${open}</td></tr>`];
    if (!own.sealant && !own.strips.length && !own.free && !own.against && !there && !corner.length && own.laps === null && !under.length) return [];
    const what = [...(own.sealant ? [find(own.sealant)] : there ? [`${find(there.sealant!)}, with ${e(there.m.other.surface.name)}`] : []), ...own.strips.map(id => `${find(id)}${/^schluter-kerdi-band/.test(job.materials.find(m => m.id === id)?.product ?? '') && all.some(m => (sameSide(m.one, x) || sameSide(m.other, x)) && collarSeals(m)) ? ', only beside the channel: its collar seals along it' : ''}${wide(id, x)}`), ...(own.free || !own.sealant && !there && own.laps !== 'miter' && turn.length ? ['no sealant needed'] : []), ...(own.against ? ['tile stops at the tile of the next surface'] : corner.some(c => edgeAt(c.other).against) ? ['tile runs behind the next surface’s'] : []),
      ...(own.laps === 'miter' && turn.length ? [`tile is mitered with the next surface’s: ${miter ? `bevel the back of this end by ${miter.angle.toFixed(0)}° from square, the face stays as long as the cut list says. ${miterCount(miter, cuts)}` : 'not worked out'}`] : typeof own.laps === 'number' && turn.length ? [`tile laps over the next surface’s: ${own.laps ? `a trim showing ${len(own.laps)} ends flush with its face` : 'its end is flush with that face and shows, so it needs a finished edge'}`] : under.length ? ['tile stops behind the next surface’s, which laps over it'] : [])];
    return [`<tr><td>${e(x.name)}</td><td class="n">${len(long)}</td><td>${what.join('; ')}</td></tr>`];
  });
  const joints = s.movementJoints.map(j => `<tr><td>Movement joint ${j.runs === 'across' ? `across, middle ${len(j.at - low.y0)} up` : `up, middle ${len(j.at - low.x0)} from the left`}</td><td class="n">${len(j.width)} wide</td><td>${j.profile ? find(j.profile) : j.sealant ? find(j.sealant) : none}</td></tr>`);
  const doors = doorsOf(s).map(x => { const w = doorWords(job, x); return `<tr data-door="${x.door.id}"><td>${e(x.door.name)}, in ${e(x.side.name.replace(/^Side/, 'side'))}</td><td class="n">${len(x.door.width)}</td><td${w.chosen ? '' : ' class="bad"'}>${e(w.text)}</td></tr>`; });
  const stops = job.layers.flatMap(l => l.type !== 'field' || l.surface !== s.id ? [] : freeEnds(job, l).map(x => `<tr><td>${e(l.name)}, where it stops ${sideWords(x.side)}</td><td class="n">${len(x.to - x.from)}</td><td>${l.trim ? `${find(l.trim.strip)}, showing ${len(l.trim.shows)}` : 'its edge shows, so it needs a finished edge'}</td></tr>`));
  return [`<h3>Behind the tile</h3><table>${facts.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`, `<h3>Along the edges</h3>${rows.length + doors.length + stops.length + joints.length ? `<table>${rows.join('')}${doors.join('')}${stops.join('')}${joints.join('')}</table>` : '<p>Nothing entered yet.</p>'}`];
}

/** Tile on sheets: how many go on whole, and what the others are trimmed to. */
function sheetsHtml(job: Job, { layer, sheets }: LayerPieces): string {
  if (!sheets?.length || layer.type !== 'field') return '';
  const cut = sheetCuts(layer, sheets), whole = sheets.filter(s => s.whole).length, { sheet } = job.materials.find(m => m.id === layer.material)!;
  return `<h3>${e(layer.name)}: ${plural(whole, 'whole sheet')}${cut.length ? `, ${sheets.length - whole} cut` : ''}</h3><p class="soft">Black lines: the sheets, each ${sheet!.across} tiles across and ${sheet!.up} up. ${cut.length ? 'Trim the others in place, after the whole ones are set out dry. Sizes are what is left of the tile, at its widest, as the pattern lies.' : ''}</p>${cut.length ? `<table data-cut-sheets=""><tr><th class="n">Sheets</th><th class="n">Left of each</th><th>Cut at</th></tr>${cut.map(c => `<tr><td class="n">${c.count}</td><td class="n">${short(c.size[0], job.units)} × ${short(c.size[1], job.units)}</td><td>${[c.sides.length ? c.sides.join(', ') : '', c.notched ? 'a piece out of it, for what is in the way' : ''].filter(Boolean).join('; ') || 'tips of tiles only'}</td></tr>`).join('')}</table>` : ''}`;
}

/** Steps that read the same on many sheets, and how each is said there once it is written out in one place. */
const EVERYWHERE: [RegExp, string][] = [[/^Measure the surface and fill in/, 'Measure the surface and fill in the sizes on this sheet.'], [/^Check the bare surface with a straightedge/, 'Check the bare surface with a straightedge, and level it where it is worse than your limit.'], [/^Before the mortar sets, check/, 'Before the mortar sets, check the edges of the tile with a straight edge.']];
/** From this many sheets on, such a step is written out once. A surface up to this wide or high (mm), such as a side of a niche or a face of a curb, follows on the page of the one before. Our own choices. */
const MANY = 4, SMALL = 310;
/** mm: a column of `.flow` on the usual paper. */
const COLUMN = 123;
/** What the package says once for all its surfaces: each text that is the same on many sheets, with its letter. The book says everything on every sheet and has none of this. */
type Once = Map<string, string>;
function saidOnce(job: Job, list: Sheet[], levels: Map<string, LevelLine>): Once {
  const count = new Map<string, number>(); for (const s of list) for (const t of steps(job, s, levels.get(s.surface.id) ?? null)) if (EVERYWHERE.some(([is]) => is.test(t))) count.set(t, (count.get(t) ?? 0) + 1);
  return new Map([...count].filter(([, n]) => n >= MANY).map(([t], i) => [t, String.fromCharCode(65 + i)]));
}
const onceSection = (once: Once): string => once.size ? `<section data-once="" style="break-before: auto; margin-top: 8mm"><h2>On every surface</h2><p class="soft">The sheets of the surfaces name these by their letter.</p>${[...once].map(([t, letter]) => `<p style="break-inside: avoid"><b>${letter}</b> <span>${e(t)}</span></p>`).join('')}</section>` : '';
const isSmall = (s: Surface): boolean => { const b = bounds([s.outline]); return Math.min(b.x1 - b.x0, b.y1 - b.y0) <= SMALL; };

/** What only some tile has on its sheet: what stands out of a wall, chips for each section, sheets to trim, tile that locks together, and pictures on it. */
export function extrasHtml(job: Job, { surface: s, layout }: Sheet, all: Meeting[]): string {
  const chips = layout?.layers.some(l => l.layer.type === 'mosaic') ? patterns(job, s.id).patterns : [];
  return `${raisedHtml(job, s, layout, all)}
${chips.map(p => `<h3>${e(p.layer.name)}, pattern ${p.letter}: chips for each section</h3><p class="soft">Nipped chips are counted too. Sections are numbered from the upper left, row by row.</p><table><tr><th>Section</th>${[...p.keys].map(([m, k]) => `<th class="n">${k}: ${e(m.name)}</th>`).join('')}</tr>${p.sections.map(x => `<tr><td>${x.label}</td>${[...p.keys].map(([m]) => `<td class="n">${x.counts.get(m) ?? ''}</td>`).join('')}</tr>`).join('')}</table>`).join('')}
${(layout?.layers ?? []).map(l => sheetsHtml(job, l)).join('')}
${(layout?.layers ?? []).filter(l => l.pieces.length).map(l => lockHtml(job, l.layer)).join('')}
${job.prints ? (layout?.layers ?? []).map(l => printHtml(job, l.layer)).join('') : ''}`;
}
/** What has to wait on site at one surface, because a part that is bought lies a little beside where it is drawn, or a plate has to cover its hole. */
export const siteNotes = (job: Job, s: Surface, cut: boolean): string[] => [...offCurb(job).has(s.id) ? [CURB_OFF] : besideCurb(job).has(s.id) ? [CURB_BESIDE] : [], ...besideGrate(job).has(s.id) && cut ? [GRATE] : [], ...guards(job).filter(g => g.surface === s).map(g => g.text)];

/** With `large`, a drawing whose numbers would be too small gets a large sheet of its own, and what belongs to it follows on the usual paper. */
function surfaceSection(job: Job, sheet: Sheet, all: ReturnType<typeof meetings>, level: LevelLine | null, large: boolean, once: Once | null = null): string {
  const { surface: s, number, layout, cuts, problems } = sheet, u = job.units, len = (mm: number) => formatLength(mm, u);
  const measured = (check: string) => { const m = job.site.sizes.find(x => x.surface === s.id && x.check === check); return m ? short(m.measured, u) : null; };
  const whole = (id: string) => { const all = ['left', 'bottom', 'width', 'height'].map(k => [k, measured(`${id} ${k}`)] as const).filter(([, v]) => v !== null); return all.length ? all.map(([k, v]) => `${k} ${v}`).join(', ') : blank; };
  const spot = (what: string, r: Parameters<typeof placed>[1], id: string | null = null) => { const p = placed(s, r), round = !Array.isArray(r) && roundOf(r); return `<tr><td>${e(what)}${round ? ', to its middle' : ''}</td><td class="n">${p.left === null ? 'at the edge' : short(p.left, u)}</td><td class="n">${p.bottom === null ? 'at the edge' : short(p.bottom, u)}</td><td class="n">${round ? round.square ? `${short(p.width, u)} square` : `${short(p.width, u)} across` : `${short(p.width, u)} × ${short(p.height, u)}`}</td><td>${id === null ? '' : whole(id)}</td></tr>`; };
  const areas = (layout?.layers ?? []).flatMap(({ layer: l, pieces, plan }) => l.type === 'border' && l.strip && plan ? [spot(l.name, plan.band.outer)] : isDrawing(l) && pieces.length ? [spot(`${l.name} (map ${letterOf(job, l)})`, inlayOutline(l))] : l.type === 'field' && l.region ? [spot(l.name, l.region)] : []);
  const bands = (layout?.layers ?? []).flatMap(({ layer: l }) => l.type === 'border' ? [`${l.name}${inlayOf(l) ? ` (map ${letterOf(job, l)})` : ''}: ${l.strip ? `a straight ${l.strip.upright ? 'upright' : 'level'} strip ${len(l.width)} wide. Its place is under Places.` : `a band ${len(l.width)} wide, ${l.inset ? `${len(l.inset)} inside` : 'just inside'} ${l.region ? 'an outline of its own' : 'the edge of the surface'}.`}`] : []);
  const places = [...s.openings.map(o => spot(o.name, o, o.id)), ...areas];
  const slabs = !!layout?.layers.some(l => l.pieces.some(p => isPanel(p.material))), sawn = cuts.cuts.filter(c => !onPanelSheet(c)), cut = sawn.reduce((n, c) => n + c.pieces.length, 0), leaf = large && layout && partsOf(s, cuts, u).length ? LARGE : USUAL, parts = layout ? partsOf(s, cuts, u, leaf) : [], low = bounds([s.outline]);
  // In the package all of it runs on in two columns, so no room is left under the shorter one; in the book these are a block of their own.
  const [behind, edges] = behindTile(job, sheet, all), alike = once && new Set(sawn.map(c => c.material)).size === 1, plain = once && sawn.every(c => c.kind === 'straight' || c.kind === 'angled');
  // A drawing that is no wider than a column stands at the head of the first one, with the tables beside it.
  const drawn = layout ? surfaceSvg(job, s, layout, cuts, level, parts, leaf) : '', beside = !!once && leaf !== LARGE && +(/ width="([\d.]+)mm"/.exec(drawn)?.[1] ?? 999) <= COLUMN, kept = beside || !!once && isSmall(s) && leaf !== LARGE;
  return `${once && isSmall(s) && leaf !== LARGE ? '<div class="follows">' : ''}<section data-surface="${e(s.id)}">${leaf === LARGE ? '<div class="large">' : kept ? `${beside ? '<div class="flow">' : ''}<div style="break-inside: avoid">` : ''}<h2>${number}. ${e(s.name)}</h2>
<p class="soft">${layout ? `${formatArea(layout.net, u)} to tile. ` : ''}${isCeiling(s) ? e(lookingUp(job, s)) : `Seen from ${Math.abs(s.place.tiltDeg) < 45 ? 'above' : 'the front'}.`} Sizes in ${u === 'in' ? 'inches, to the nearest 1/32' : 'millimetres, to the nearest 0.1'}. Go by the numbers, not by measuring the drawing.</p>
${problems.length ? `<ul class="bad">${problems.map(p => `<li>${e(p)}</li>`).join('')}</ul>` : ''}
${offCurb(job).has(s.id) ? `<p class="bad">${CURB_OFF}</p>` : besideCurb(job).has(s.id) ? `<p class="bad">${CURB_BESIDE}</p>` : ''}${besideGrate(job).has(s.id) && cuts?.cuts.length ? `<p class="bad">${GRATE}</p>` : ''}
${layout ? drawn + scaleNote(scaleOf(s, u, leaf), u) : ''}${beside ? '</div>' : ''}
${parts.length ? `<p data-parts=""><b>The numbers of the cuts are too small to read here.</b> The dotted parts ${parts.map(p => p.name).join(', ')} follow at the end of this sheet, larger. Where no part is marked, there are no numbered cuts.</p>` : ''}
${layout && hatched(layout).length ? `<p data-key="">${hatchKey(layout, `s${number}`)}</p>` : ''}${layout?.layers.some(needsMap) ? `<p data-to-map=""><b>Which color goes where, tile by tile, is on the page “${number}. ${e(s.name)}: tile map”.</b> It comes after the sheets of all surfaces.</p>` : ''}
<p class="soft">Yellow: cut tiles${slabs && !sawn.length ? '' : ', with the number of the cut'}. ${slabs ? 'Large panels have the number they have under Large panels. ' : ''}Pink: cuts with a very narrow part.${cuts.rest?.length ? ' Gray: part of a tile that lies across a doorway.' : ''} Red dashes: layout lines. Red outline: the first tile${layout?.layers.some(l => l.sheets) ? ' or sheet. Tile on sheets has no numbers: see the list of sheets' : ''}. Numbers in circles: corners.${level ? ' Purple: the level line of the room.' : ''}${s.movementJoints.length || s.edges.some(x => x.sealant) ? ' Blue: sealant, no grout.' : ''}${s.edges.some(x => x.strips.length) || layout?.layers.some(({ layer: l }) => l.type === 'field' && l.trim && freeEnds(job, l).length) ? ' Green: trim or band.' : ''}</p>${leaf === LARGE || kept && !beside ? '</div>' : ''}
${beside ? '' : once ? '<div class="flow">' : '<div class="columns"><div>'}<h3>Check on site first</h3><table><tr><th>Size</th><th class="n">In the drawing</th><th>Measured</th></tr>${siteChecks(s).map(c => `<tr><td>${c.what}</td><td class="n">${short(c.size, u)}</td><td>${measured(c.check) ?? blank}</td></tr>`).join('')}</table>
${places.length ? `<h3>Places</h3><table><tr><th></th><th class="n">From the left</th><th class="n">From the bottom</th><th class="n">Size</th><th>Measured</th></tr>${places.join('')}</table><p class="soft">From the left and from the bottom: straight across and straight down to the edge of this surface, before tile.</p>` : ''}${s.openings.some(o => o.type === 'outlet') ? `<p>${e(boxNote(u))}</p>` : ''}${guards(job).filter(g => g.surface === s).map(g => `<p class="bad" data-guard="">${e(g.text)}</p>`).join('')}${bands.map(b => `<p>${e(b)}</p>`).join('')}${once ? behind + edges : '</div>\n<div>'}<h3>Setting out, in an order to start from</h3><ol>${steps(job, sheet, level).map(t => { const letter = once?.get(t); return letter ? `<li><b>${letter}</b> <span>${e(EVERYWHERE.find(([is]) => is.test(t))![1])}</span></li>` : `<li>${e(t)}</li>`; }).join('')}</ol></div>${once ? '' : '</div>'}
${once ? '' : `<div class="columns"><div>${behind}</div><div>${edges}</div></div>`}
${extrasHtml(job, sheet, all)}
${slabs ? '<h3>Large panels</h3><p data-to-panels="">Sizes, cut-outs and the place of every piece in its whole panel are under Large panels. Cut each from the place where it is drawn.</p>' : ''}
${sawn.length ? `<h3>Cuts: ${plural(cut, 'piece')} in ${plural(sawn.length, 'kind')}</h3><p class="soft">Face up, on the outline of the whole tile. ${sawn.some(c => c.material.motif) ? 'Patterned tile lies here with its pattern as shown: look which end is cut off. ' : ''}Some are used turned round. Cuts that differ by less than ${u === 'in' ? 'about 1/64 in' : `${SAME} mm`} share a number. ${once ? 'What the sizes in corners count on is on the first page: measure the last tile at each corner in place before cutting it.' : INSIDE} Whole tiles: ${[...cuts.whole].map(([l, n]) => `${e(l.name)} ${n}`).join(', ')}.${alike ? ` All cuts are of ${e(sawn[0].material.name)}.` : ''}</p><div class="cuts"${plain ? ' style="grid-template-columns: repeat(5, 1fr)"' : ''}>${sawn.map(c => cutCard(c, job, !alike)).join('')}</div>` : ''}
${parts.map(p => `<div class="part${leaf === LARGE ? ' large' : ''}"><h3>${number}. ${e(s.name)}, part ${p.name}</h3><p class="soft">From ${len(p.from[0] - low.x0)} to ${len(p.to[0] - low.x0)} from the left, and from ${len(p.from[1] - low.y0)} to ${len(p.to[1] - low.y0)} from the bottom.</p>${partSvg(job, s, p, leaf)}${scaleNote(partScale(p, u, leaf), u)}</div>`).join('\n')}</section>${once && isSmall(s) && leaf !== LARGE ? '</div>' : ''}`;
}

const numbers = (pieces: SawPiece[]): string => pieces.map(p => `<span class="kind">${p.label}${p.count > 1 ? ` × ${p.count}` : ''}${p.twice ? ' †' : ''}${p.miters ? ` (${p.miters === p.count ? '' : `${p.miters} `}miter)` : ''}</span>`).join(' ');
/** All straight cuts of the job by size, so that the saw is set once for each. Nothing when there are none. */
function sawSection(job: Job, list: Sheet[], all: Meeting[]): string {
  const own = list.map(s => ({ cuts: s.cuts, miters: s.layout ? miterCuts(job, s.surface, s.layout, all) : [] })), rows = sawCuts(own), slanted = angledCuts(own), u = job.units, sawn = list.flatMap(s => s.cuts.cuts), slabs = sawn.some(onPanelSheet), others = sawn.filter(c => !onPanelSheet(c)).reduce((n, c) => n + c.pieces.length, 0);
  if (!rows.length && !slanted.length) return '';
  const straight = new Set([...rows, ...slanted].flatMap(r => r.pieces)), left = others - [...straight].reduce((n, p) => n + p.count, 0), square = (m: Material) => Math.abs(m.size[0] - m.size[1]) < 0.05;
  return `<section data-saw=""><h2>At the saw</h2><p>${rows.length ? 'Every straight cut of the job, by size: set the fence once and cut all pieces of a line. The size is the part that is kept. ' : ''}Write the number on each piece; it is on the drawing of its surface, with the surface first (2-7 is cut 7 on surface 2).${slabs ? ' Large panels are not in these lists: see Large panels, where they have numbers of their own.' : ''}</p><p class="bad">Measure on site first. Leave the cuts along the last wall${list.some(s => s.surface.openings.some(o => o.type === 'niche')) ? ' and round the niche' : ''} until the tile beside them is set.${list.some(s => offCurb(job).has(s.surface.id)) ? ` ${CURB_SAW}` : ''}${list.some(s => besideGrate(job).has(s.surface.id)) ? ` ${GRATE_SAW}` : ''}</p>
${[...Map.groupBy(rows, r => r.material)].map(([m, own]) => `<h3>${e(m.name)}, ${tileSize(m, job)}</h3><table><tr><th>Cut</th><th class="n">Keep</th><th class="n">Pieces</th><th>Numbers</th><th>Done</th></tr>${own.map(r => `<tr><td>${square(m) ? 'Straight across' : r.way === 'length' ? 'To length' : 'To width'}</td><td class="n"><b>${short(r.size, u)} ${u}</b></td><td class="n">${r.count}</td><td>${numbers(r.pieces)}</td><td>☐</td></tr>`).join('')}</table>`).join('')}
${slanted.length ? `<h3>Cuts at an angle</h3><p>Lay the tile face up with its long side across and the part you keep at the left, or at the bottom for a lengthwise cut; for a corner, as named in the line. Mark both sides, then set the guide by the marks: the angle, from straight across or for a lengthwise cut from the long side, is there to check it.</p>${[...Map.groupBy(slanted, r => r.material)].map(([m, own]) => `<h3>${e(m.name)}, ${tileSize(m, job)}</h3><table data-angled=""><tr><th>Cut</th><th class="n">Angle</th><th>Marks</th><th class="n">Pieces</th><th>Numbers</th><th>Done</th></tr>${own.map(r => `<tr><td>${ANGLED[r.way][0]}</td><td class="n">${+r.angle.toFixed(1)}°</td><td>${short(r.marks[0], u)} ${u} ${ANGLED[r.way][1]}, ${short(r.marks[1], u)} ${u} ${ANGLED[r.way][2]}</td><td class="n">${r.count}</td><td>${numbers(r.pieces)}</td><td>☐</td></tr>`).join('')}</table>`).join('')}` : ''}
<p class="soft">${rows.some(r => r.pieces.some(p => p.twice)) ? '† is cut both ways, so it stands in two lines. ' : ''}Pieces in one line differ by less than ${u === 'in' ? 'about 1/32 in' : `${2 * SAME} mm`}.${left ? ` ${left === 1 ? 'One other piece needs' : `${left} other pieces need`} a notch, a hole, an angle or a template: see the sheet of each surface.` : ''}</p></section>`;
}

/** What the installer needs, piece by piece: the package and the complete book put it together. `brief`: what is the same on many sheets is written once, in `every`, and small surfaces follow each other on a page. `large`: drawings may use 11 x 17 in or A3 where they need it.
 * No price is in it: what things cost is not for the installer's copy. */
export function packageParts(job: Job, list = sheets(job), large = false, brief = false) {
  const layers = job.layers.filter(l => list.some(s => s.surface.id === l.surface)), find = (id: string) => job.materials.find(m => m.id === id)!;
  const setting = new Set(list.flatMap(s => settingOf(job, s.surface))), used = job.materials.filter(m => setting.has(m.id) || layers.some(l => l.grout === m.id && !setTight(job, l) || cutFrom(l).includes(m.id) || (l.type === 'field' && l.soldAs === m.id)));
  const all = meetings(job), levels = levelLines(job, list, all), troubled = list.filter(s => s.problems.length), once = brief ? saidOnce(job, list, levels) : null;
  const start = `${tapeHtml(job)}
<p class="bad">Unproven until checked on site: measure every surface before cutting, and cut one test tile of each kind.</p>
<div class="columns"><div><h3>Surfaces</h3><table><tr><th></th><th>Surface</th><th class="n">To tile</th><th class="n">Cut pieces</th></tr>${list.map(s => `<tr><td>${s.number}</td><td>${e(s.surface.name)}</td><td class="n">${s.layout ? formatArea(area(tileable(s.surface)), job.units) : ''}</td><td class="n">${s.cuts.cuts.reduce((n, c) => n + c.pieces.length, 0)}</td></tr>`).join('')}</table></div>
<div><h3>To settle before work starts</h3>${troubled.length ? `<ul>${troubled.map(s => `<li>${e(s.surface.name)}: ${plural(s.problems.length, 'point')}, listed on its sheet.</li>`).join('')}</ul>` : ''}<p>Mortar, waterproofing, sealant, trim and movement joints are listed as they were entered. The app does not judge whether they suit the wall or floor behind the tile, or each other: the installer has to settle that, by the local code and the makers’ instructions. Heat near a fireplace or cooktop, and handrails, are not checked either.</p><p class="bad">${INSIDE}</p>`, sign = `
<h3>Agreed</h3>${agreedHtml(job)}<p>Client ${blank} &nbsp; Date ${blank}</p><p>Installer ${blank} &nbsp; Date ${blank}</p>`;
  const frame = frameSection(job), behind = jobTakeoff(job).parts.filter(x => (x.part.count > 0 || x.shared) && !x.part.fixture), fixtures = schedule(job), loose = fixtureProblems(job);
  const products = `<table><tr><th>Material</th><th>Size</th><th class="n">Thickness</th><th>Checked against the real product</th></tr>${used.map(m => `<tr><td class="wide">${e(m.name)}${madeBy(m) ? `, ${e(madeBy(m))}` : ''}</td><td>${isTile(m) ? sizeOf(m, job) : m.type === 'strip' ? `${KIND_WORDS.strip}, ${formatRun(m.size[0], job.units)} long` : KIND_WORDS[m.type]}</td><td class="n">${isTile(m) ? formatLength(m.thickness, job.units) : ''}</td><td>${m.verified ? `Yes: ${e(m.source)}` : `<span class="bad">No. ${isTile(m) ? 'Measure it before ordering or cutting.' : 'Check its data sheet before ordering.'}</span>${m.product ? `<br><span class="soft">Read in: ${e(m.source)}</span>` : ''}`}</td></tr>`).join('')}</table>`;
  const parts = `${behind.length ? `<h3>Behind the tile</h3><table data-behind=""><tr><th>Part</th><th class="n">How many</th><th>Where</th></tr>${behind.map(({ part: p, shared }) => `<tr><td>${e(p.name)}${madeBy(p) ? `, ${e(madeBy(p))}` : ''}</td><td class="n">${shared ? e(shared) : plural(p.count, p.unit)}</td><td>${e(p.note)}</td></tr>`).join('')}</table>` : ''}
${fixtures.length ? `<h3>Fixtures and glass</h3>${[...loose, ...guards(job)].map(x => `<p class="bad">${e(x.text)}</p>`).join('')}<table data-fixtures=""><tr><th>Place</th><th>Product</th><th>Finish</th><th class="n">How many</th><th>Where, measured to the finished wall</th><th>Hole in the wall</th><th>Depth from the finished tile</th></tr>${fixtures.map(r => `<tr><td>${e(r.slot)}</td><td>${e(r.part.name)}${madeBy(r.part) ? `, ${e(madeBy(r.part))}` : ''}${r.notes ? `<br><span class="soft">${e(r.notes)}</span>` : ''}</td><td>${e(r.finish)}</td><td class="n">${r.part.count}</td><td>${e(r.where)}</td><td>${e(r.hole)}</td><td>${e(r.depth)}</td></tr>`).join('')}</table><p class="soft">Holes and depths are from the makers’ sheets named on the buying list. Heights are from the drawing, over the floor line of the room; the sheet of a wall measures from the bottom edge of that wall, so its numbers can differ. Hold the real parts against them before the wall is closed.${frame ? ' For the pipes in the wall go by the framing sheet: it counts from the subfloor.' : ''}</p>` : ''}`;
  const where = `<h3>Where it goes</h3><table><tr><th>Surface</th><th>Layer</th><th>Tile</th><th class="n">Joint</th><th>Grout</th></tr>${layers.map(l => `<tr><td>${e(list.find(s => s.surface.id === l.surface)!.surface.name)}</td><td>${e(l.name)}</td><td>${hasMap(l) ? `${inlayOf(l) ? 'Inlay, map' : 'Mosaic, pattern'} ${letterOf(job, l)}` : e(cutFrom(l).map(id => find(id).name).join(', '))}</td><td class="n">${formatLength(l.joint, job.units)}</td><td>${setTight(job, l) ? 'none, set tight' : e(find(l.grout).name)}</td></tr>`).join('')}</table>`;
  return { start, sign, products, parts, where, plan: job.plan ? planSection(job, job.plan) : '', tearout: tearoutSection(job), prep: prepSection(job) + floorDrainSection(job), stairs: stairSection(job), frame, boards: boardSection(job), base: baseSection(job), glass: glassSection(job), access: accessSection(job), wet: wetSection(job), heat: heatSection(job), order: orderSection(job, list), saw: sawSection(job, list, all), panels: panelSection(job),
    every: once ? onceSection(once) : '', surfaces: [...list.map(s => surfaceSection(job, s, all, levels.get(s.surface.id) ?? null, large, once)), ...mapSections(job, list)] };
}
/** Everything on paper for the installer. `day` is written on the front. */
export function packageHtml(job: Job, day: string, list = sheets(job), large = false, late: OutOfDate | null = null): string {
  // Most of these have a paper of their own too, so here each follows on the page of the one before.
  const p = packageParts(job, list, large, true), on = (html: string) => html && `<div class="follows">${html}</div>`, front = `<h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}Job package, ${e(day)}.</p>
${lateHtml(late)}${p.start}${p.sign}</div></div>`;
  return page(`${job.name}: job package`, [front, `<section><h2>Materials</h2>${p.products}\n${p.parts}\n${p.where}${buyingTable(job, false, false)}</section>`, p.plan, p.tearout, p.prep, p.stairs, p.frame, ...[p.boards, p.base].map(on), p.glass, p.access, ...[p.wet, p.heat, p.order, p.saw].map(on), p.panels, p.every, ...p.surfaces, ...(isRecorded(job) ? [`<section><h2>As built</h2>${recordHtml(job)}</section>`] : [])].join('\n'));
}

/** One label for every cut tile, to print, cut apart and stick on. */
export function labelsHtml(job: Job, list = sheets(job)): string {
  const all = meetings(job), slab = panelLabels(job), labels = list.flatMap(s => { const bevels = s.layout ? miterCuts(job, s.surface, s.layout, all) : [], ends = (p: Piece) => bevels.filter(m => m.pieces.includes(p)).map(m => m.side.name).join(', '); return s.cuts.cuts.flatMap(c => c.pieces.map((p, i) => `<div class="label">${(n => n ? `<b>Panel ${n}</b><br>` : `<b>${c.label}</b> &nbsp;${i + 1} of ${c.pieces.length}<br>`)(slab(s.surface.id, p))}${e(s.surface.name)}<br>${short(c.size[0], job.units)} × ${short(c.size[1], job.units)} ${job.units}${c.into ? `<br>Across to: ${e(c.into.join(', '))}` : ''}${ends(p) ? `<br>Miter: ${e(ends(p))}` : ''}<br>${e(c.material.name)}</div>`)); });
  return page(`${job.name}: labels`, `<div class="labels">${labels.join('')}</div>`);
}

/** The waterproofing sheets alone, for whoever sets the membrane. */
export const wetHtml = (job: Job, day: string): string => page(`${job.name}: waterproofing`, `<h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}Waterproofing, ${e(day)}.</p>${tapeHtml(job)}${wetSection(job).replace("<section", "<section style=\"break-before:auto\"")}`);
/** The glass sheet alone, for the glass shop. */
export const glassHtml = (job: Job, day: string): string => page(`${job.name}: glass`, `<h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}Glass made to measure, ${e(day)}.</p>${tapeHtml(job)}${glassSection(job).replace('<section', '<section style="break-before:auto"')}`);
/** Taking out the old alone, for whoever does it. */
export const prepHtml = (job: Job, day: string): string => page(`${job.name}: the floor under the tile`, `<h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}The floor under the tile, ${e(day)}.</p>${prepSection(job).replace('<section', '<section style="break-before:auto"')}`);
export const tearoutHtml = (job: Job, day: string): string => page(`${job.name}: taking out the old`, `<h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}Taking out the old, ${e(day)}.</p>${tearoutSection(job).replace('<section', '<section style="break-before:auto"')}`);
/** The floor warming alone, for whoever lays the cable and for the electrician. */
export const heatHtml = (job: Job, day: string): string => page(`${job.name}: floor warming`, `<h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}Floor warming, ${e(day)}.</p>${tapeHtml(job)}${heatSection(job).replace("<section", "<section style=\"break-before:auto\"")}`);
/** The board sheets alone, for whoever cuts and hangs them. */
export const boardHtml = (job: Job, day: string): string => page(`${job.name}: backer board`, `<h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}Backer board, ${e(day)}.</p>${tapeHtml(job)}${boardSection(job).replace("<section", "<section style=\"break-before:auto\"")}`);

/** The work plan alone, for the crew. */
export const planHtml = (job: Job, plan: WorkPlan, day: string): string => page(`${job.name}: work plan`, `<h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}Work plan, ${e(day)}.</p>${planSection(job, plan).replace("<section", "<section style=\"break-before:auto\"")}`);
/** When what happens, for the client: no speeds, no products to bring. */
export const clientPlanHtml = (job: Job, plan: WorkPlan, day: string): string => page(`${job.name}: when we work`, `<h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}${e(day)}.</p>${clientPlan(job, plan)}`);

/** What was measured, done and used, and what is still open, to print or hand over. */
export const siteHtml = (job: Job, day: string): string => page(`${job.name}: as-built record`, `<h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}As-built record and punch list, ${e(day)}.</p><h3>Agreed</h3>${agreedHtml(job) || '<p>No approval is recorded.</p>'}${recordHtml(job)}<p>Handed over by ${blank} &nbsp; Received by ${blank} &nbsp; Date ${blank}</p>`);

/** The buying list alone, to print or send to a shop. */
export const buyingHtml = (job: Job, day: string, late: OutOfDate | null = null): string => page(`${job.name}: buying list`, `<h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}Buying list, ${e(day)}.</p>${lateHtml(late)}${tapeHtml(job)}<p class="bad">Counted from the drawings. Check it against the measured surfaces and the makers’ data sheets before ordering.</p>${buyingTable(job, true)}`);
