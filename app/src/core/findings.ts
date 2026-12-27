// Everything there is to settle on one surface, worst first. The screen, and whoever drives the app through MCP, read the same list.
import { methodFindings } from './decorPlace.ts';
import { printFindings, type PrintFinding } from './prints.ts';
import { misfitWords } from './artSize.ts';
import { capNotes } from './caps.ts';
import { hiddenWords } from './behind.ts';
import { curblessWords } from './curbless.ts';
import { materialWarnings, narrowPieces, openProblems } from './checks.ts';
import { crossesItself, type Point } from './geometry.ts';
import { openSides } from './edges.ts';
import { cornerProblems, corners, meetings, outsides } from './sides.ts';
import { isDrawing, type Job, type Material, type Surface } from './job.ts';
import { laidFrom, layoutSurface, type SurfaceLayout } from './layout.ts';
import { stripWords, twoStrips } from './lay.ts';
import { prepProblems } from './prep.ts';
import { raisedNotes, setTight } from './raised.ts';
import { drainNotes } from './floorDrain.ts';
import { heatPlans, heatProblems } from './heat.ts';
import { looseSizes, onBoard, SIZE_WORDS } from './taped.ts';
import { stairProblems } from './stairs.ts';
import { outdated, surfaceMark } from './marks.ts';
import { bases, curbOff } from './base.ts';
import { steamFindings } from './steam.ts';
import { formatCut } from './units.ts';
import { plural } from './words.ts';

/** Lays a surface out, or says why that cannot be done. Both are empty when its own outline is wrong, which `openProblems` reports. */
export function tryLayout(job: Job, surface: Surface): { layout: SurfaceLayout | null; error: string } {
  if ([surface, ...surface.openings].some(o => crossesItself(o.outline))) return { layout: null, error: '' };
  const crossed = job.layers.find(l => l.surface === surface.id && !isDrawing(l) && l.region && crossesItself(l.region));
  if (crossed) return { layout: null, error: `${crossed.name}: the outline of its area crosses itself.` };
  try { return { layout: layoutSurface(job, surface.id), error: '' }; } catch (e) { return { layout: null, error: (e as Error).message }; }
}

/** The tile, grout and sets on a surface. */
export const laidOn = (job: Job, surfaceId: string): Material[] =>
  job.materials.filter(m => job.layers.some(l => l.surface === surfaceId && (laidFrom(job, l).includes(m.id) || l.grout === m.id && !setTight(job, l) || l.type === 'field' && l.soldAs === m.id)));

/** The top of a curb that is drawn otherwise than the ready one that is bought: its tile, and that of the walls beside it, would be cut wrong. */
function curbDrawn(job: Job, surface: Surface): string[] {
  if (surface.type !== 'other' || Math.abs(surface.place.tiltDeg) > 45 || !job.parts.some(p => p.role === 'curb' && p.count > 0)) return [];
  const b = bases(job).find(b => b.curb?.id === surface.id || b.curb?.corner?.runs.some(r => r.id === surface.id)), off = b && curbOff(b); if (!off || !(off.wide || off.inside || off.outside)) return [];
  const len = (mm: number) => formatCut(mm, job.units), { bought, wide } = b.curb!;
  return [`The curb is not drawn as the one that is bought, ${len(bought!.wide)} wide and ${len(bought!.high)} high${off.wide ? `: here it is ${len(wide)} wide` : off.inside || off.outside ? ': it stands higher or lower here' : ''}. The tile that meets it would be cut wrong. “Build up behind the tile” under Setting can draw it as it is bought.`];
}

/** mm: a gap shorter than this beside a curb is a matter of drawing. */
const GAP = 100;
/** A shower floor that has a curb on one side and nothing on another: the water the curb holds back runs out there. One without any curb is meant to be open. */
function openSide(job: Job, surface: Surface): string[] {
  if (surface.type !== 'floor' || !surface.wet) return [];
  const b = bases(job).find(b => b.id === surface.id), long = (x: { a: Point; b: Point }) => Math.hypot(x.a[0] - x.b[0], x.a[1] - x.b[1]); if (!b?.sides.some(x => x.kind === 'curb')) return [];
  const open = b.sides.filter(x => x.kind === 'open' && long(x) > GAP), len = (mm: number) => formatCut(mm, job.units);
  return open.length ? [`The shower floor is open along ${open.map(x => len(long(x))).join(' and ')}, with neither a wall nor a curb there, so water runs out past the end of the curb. Let the curb run on round that side, or tile the wall that closes it.`] : [];
}

/** What an entrance without a curb leaves open: the step in the subfloor, and how far the membrane goes. */
const curblessOpen = (job: Job, surface: Surface): string[] => { const c = surface.type === 'floor' && surface.wet ? bases(job).find(b => b.id === surface.id)?.curbless : null; return !c ? [] : job.build ? curblessWords(c, mm => formatCut(mm, job.units)) : ['No curb: the subfloor of this shower has to lie lower than the floor outside. The build-up works out by how much.']; };

/** A large tile with a narrow strip at both ends, as something to choose and not as a fault. */
const narrowEnds = (job: Job, surface: Surface): string[] => job.layers.flatMap(l => l.type === 'field' && l.surface === surface.id ? twoStrips(job, l).map(x => stripWords(x, job.units, { whole: `“Full tile at the ${x.axis ? 'bottom' : 'left'}” where the tile is moved`, middle: '“Joint in the middle” there' })) : []);

/** What is open after every laying until the layers behind the tile are worked out. “Build up behind the tile” settles these: it decides each corner and puts sealant in every joint that needs it. */
export const BUILD_SETTLES = /^(Cuts do not allow for the tile on the next surface|Neither tile covers the edge|No movement joint at)/;
/** More of those in a job than this are said in one line; a few are named each, because somebody may well settle them one by one. Our own choice. */
const FEW = 4;
const counted = new WeakMap<Job, number>();
/** How many of those points a job has that has no build-up yet. */
function settledLater(job: Job): number {
  if (job.build) return 0;
  let n = counted.get(job);
  if (n === undefined) { const all = meetings(job), at = corners(job, all), out = outsides(job, all); n = job.surfaces.reduce((t, s) => t + cornerProblems(job, s, at, out).filter(x => BUILD_SETTLES.test(x)).length + (openSides(job, s, all).length && job.layers.some(l => l.surface === s.id) ? 1 : 0), 0); counted.set(job, n); }
  return n;
}

/** What spoils a picture on the tile, and not only makes it less good. */
const firm = (k: PrintFinding['kind']) => k === 'joint' || k === 'cut' || k === 'off' || k === 'apart';
export type Findings = { /** To put right. */ wrong: string[]; /** Not known yet. */ unsure: string[]; /** What the build-up settles, where that is said in one line under `unsure` instead of each by itself under `wrong`. */ later: string[] };
export function findings(job: Job, surface: Surface, { layout, error } = tryLayout(job, surface), narrow = layout ? narrowPieces(job, layout) : []): Findings {
  const suits = materialWarnings(job, surface.id), unchecked = laidOn(job, surface.id).filter(m => !m.verified);
  const warm = heatPlans(job).find(p => p.surface === surface), cold = warm ? heatProblems(job, warm) : [];
  const stale = layout && job.approvals.length ? outdated(job, surface.id, surfaceMark(job, surface, layout)) : [];
  const steam = steamFindings(job, surface), loose = looseSizes(job).filter(l => l.scan.surfaces.includes(surface.id));
  const open = openProblems(job, surface, layout, narrow), later = open.some(t => BUILD_SETTLES.test(t)) && settledLater(job) > FEW ? open.filter(t => BUILD_SETTLES.test(t)) : [];
  const drains = drainNotes(job, surface, layout);
  return {
    later,
    wrong: [...error ? [error] : [], ...layout && job.prints ? [...printFindings(job).filter(f => f.surface === surface.id && firm(f.kind)), ...methodFindings(job).filter(f => f.surface === surface.id && f.firm)].map(f => f.text) : [], ...open.filter(t => !later.includes(t)), ...suits.filter(x => x.unsuitable).map(x => x.text), ...steam.wrong, ...cold, ...prepProblems(job, surface.id), ...stairProblems(job, surface), ...drains.wrong, ...curbDrawn(job, surface), ...openSide(job, surface), ...misfitWords(job, surface), ...stale.map(a => `Changed since ${a.by} approved it on ${a.on}. See Client.`)],
    unsure: [...drains.unsure, ...later.length ? [`The layers behind the tile are not worked out yet. “Build up behind the tile” under Setting settles ${plural(later.length, 'point')} here: ${[...new Set(later.map(t => /^Cuts/.test(t) ? 'which tile runs behind in the corners' : /^Neither/.test(t) ? 'which tile laps over at the edges' : 'the movement joints'))].join(', ')}.`] : [], ...layout && job.prints ? [...printFindings(job).filter(f => f.surface === surface.id && !firm(f.kind)), ...methodFindings(job).filter(f => f.surface === surface.id && !f.firm)].map(f => f.text) : [], ...curblessOpen(job, surface), ...loose.length ? [`${loose.every(onBoard) ? 'Sizes are worked out for the new board' : 'Sizes are from a video'}. Not checked by tape: ${loose.map(l => SIZE_WORDS[l.size].toLowerCase()).join(', ')} of ${loose[0].scan.name}.`] : [], ...suits.filter(x => !x.unsuitable).map(x => x.text), ...steam.unsure, ...layout ? narrowEnds(job, surface) : [], ...raisedNotes(job, surface, layout), ...capNotes(job, surface, layout), ...hiddenWords(job, surface), ...unchecked.length ? [`Not checked against the real product: ${unchecked.map(m => m.name).join(', ')}.`] : []],
  };
}
