// The cuts of a whole job as somebody at the saw works through them: the same lines as on the paper "At the saw", and after them every notch, hole and shape, with those that are alike on any surface together.
import { acrossDoors } from '../core/across.ts';
import type { Job, Material } from '../core/job.ts';
import { layoutSurface } from '../core/layout.ts';
import { meetings } from '../core/sides.ts';
import { crossed } from '../core/surface.ts';
import { faceWords } from '../core/tileShape.ts';
import { formatLength } from '../core/units.ts';
import { alikeShapes, miterCuts, surfaceCuts, type CutKind, type TileCut } from '../make/cutlist.ts';
import { ANGLED, angledCuts, onPanelSheet, sawCuts, type SawPiece } from './saw.ts';
import { cutNotes, short } from './sheet.ts';

export type BenchLine = {
  /** Names the line by what is cut. A line whose size, count or numbers change is another one, so that a tick never stands for a cut that is no longer the same. */ id: string;
  /** What is done, and the size that the fence or the marks are set by. */ what: string; keep: string;
  count: number; pieces: SawPiece[];
  /** For what needs a picture. */ cut?: TileCut; notes: string[];
};
export type Bench = { material: Material; size: string; lines: BenchLine[] }[];

const OTHER: Record<Exclude<CutKind, 'straight' | 'angled'>, string> = { notch: 'Notch', hole: 'Hole', round: 'Round hole', shaped: 'Shaped, by its template' };

/** All cuts of field tile, by tile: straight ones to length and to width, the largest first, then those at an angle, then the rest with a picture of each. Surfaces that cannot be laid out are left out. */
export function benchOf(job: Job): Bench {
  const across = acrossDoors(job), all = meetings(job), u = job.units;
  const own = job.surfaces.flatMap(s => {
    if (crossed(job, s) || !job.layers.some(l => l.surface === s.id)) return [];
    try { const layout = layoutSurface(job, s.id); return [{ cuts: surfaceCuts(job, s, layout, across), miters: miterCuts(job, s, layout, all) }]; } catch { return []; }
  });
  const lines = new Map<Material, BenchLine[]>(), add = (m: Material, line: Omit<BenchLine, 'id'>) => { const had = lines.get(m) ?? []; had.push({ id: [m.id, line.what, line.keep, ...line.pieces.map(p => `${p.label}x${p.count}`)].join('|'), ...line }); lines.set(m, had); };
  const straight = sawCuts(own), slanted = angledCuts(own), square = (m: Material) => Math.abs(m.size[0] - m.size[1]) < 0.05;
  for (const c of straight) add(c.material, { what: square(c.material) ? 'Straight across' : c.way === 'length' ? 'To length' : 'To width', keep: `${short(c.size, u)} ${u}`, count: c.count, pieces: c.pieces, notes: [] });
  for (const c of slanted) { const [name, one, two] = ANGLED[c.way]; add(c.material, { what: `${name}, ${+c.angle.toFixed(1)}°`, keep: `${short(c.marks[0], u)} ${u} ${one}, ${short(c.marks[1], u)} ${u} ${two}`, count: c.count, pieces: c.pieces, notes: [] }); }
  const done = new Set([...straight, ...slanted].flatMap(c => c.pieces.map(p => p.label))), rest: { cut: TileCut; pieces: SawPiece[] }[] = [];
  for (const { cuts, miters } of own) for (const c of cuts.cuts) if (!done.has(c.label) && !onPanelSheet(c)) {
    const piece = { label: c.label, count: c.pieces.length, twice: false, miters: c.pieces.filter(p => miters.some(m => m.pieces.includes(p))).length }, same = rest.find(r => r.cut.material === c.material && r.cut.kind === c.kind && r.cut.into?.join() === c.into?.join() && alikeShapes(r.cut.shape, c.shape) && r.cut.rounds.length === c.rounds.length);
    if (same) same.pieces.push(piece); else rest.push({ cut: c, pieces: [piece] });
  }
  for (const { cut: c, pieces } of rest) add(c.material, { what: c.kind === 'straight' ? 'Straight' : c.kind === 'angled' ? 'At angles' : OTHER[c.kind], keep: `${short(c.size[0], u)} × ${short(c.size[1], u)} ${u}`, count: pieces.reduce((n, p) => n + p.count, 0), pieces, cut: c, notes: [...cutNotes(c, u), ...c.narrow ? ['Has a very narrow part.'] : []] });
  return job.materials.flatMap(m => lines.has(m) ? [{ material: m, size: faceWords(m, n => formatLength(n, u)), lines: lines.get(m)! }] : []);
}
/** How many pieces a list holds. What is cut both ways stands in two lines and is one piece. */
export const benchCount = (b: Bench): number => [...new Map(b.flatMap(t => t.lines.flatMap(l => l.pieces.map(p => [p.label, p.count] as const))))].reduce((n, [, c]) => n + c, 0);
/** One line for a program, or for reading out. */
export const benchWords = (l: BenchLine): string => `${l.what}: ${l.keep}, ${l.count} ${l.count === 1 ? 'piece' : 'pieces'} (${l.pieces.map(p => `${p.label}${p.count > 1 ? ` × ${p.count}` : ''}${p.twice ? ', cut both ways' : ''}${p.miters ? `, ${p.miters === p.count ? '' : `${p.miters} with `}miter` : ''}`).join('; ')})${l.notes.length ? `. ${l.notes.join(' ')}` : ''}`;
