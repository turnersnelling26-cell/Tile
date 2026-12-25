// Spaces whose sizes came from a video, and which of their three sizes nobody has checked by tape yet. install/tape.ts puts a taped one into the drawing.
import { newId, type FromScan, type Job } from './job.ts';
import type { BoxSize, BuiltScan } from './scanned.ts';
import { formatCut, formatLength } from './units.ts';

export const SIZE_WORDS: Record<BoxSize, string> = { width: 'Width', depth: 'Depth', height: 'Height' };
export const SIZES = ['width', 'depth', 'height'] as const;

/** What is kept with the job about a space built from a video. A size that was typed in from the tape counts as checked. */
export const scanRecord = (job: Job, made: BuiltScan, from: { name: string; file: string; on: string; measured: BoxSize | null }): FromScan =>
  ({ id: newId(from.name, (job.scans ?? []).map(s => s.id)), name: from.name, file: from.file, on: from.on, about: Math.min(1, made.about), at: made.at, ...made.sizes, taped: from.measured ? [from.measured] : [], surfaces: made.surfaces.map(s => s.id) });

export type Loose = { scan: FromScan; size: BoxSize; mm: number; /** It may be off by this much; null when it was taped on the old tile, and the rest worked out from what comes out of the walls. */ off: number | null };
/** Sizes of spaces that are still drawn, that nobody has taped. */
export const looseSizes = (job: Job): Loose[] => (job.scans ?? []).filter(s => s.surfaces.some(id => job.surfaces.some(x => x.id === id))).flatMap(scan => SIZES.filter(k => !scan.taped.includes(k)).map(size => ({ scan, size, mm: scan[size], off: size !== 'height' && scan.board?.taped.includes(size) ? null : scan[size] * scan.about })));
/** What to say wherever something is cut or ordered; empty when there is nothing to say. */
export function tapeFirst(job: Job): string {
  const loose = looseSizes(job); if (!loose.length) return '';
  const say = (list: Loose[]) => [...Map.groupBy(list, l => l.scan)].map(([s, own]) => `${s.name}, ${own.map(l => `${SIZE_WORDS[l.size].toLowerCase()} ${(onBoard(l) ? formatCut : formatLength)(l.mm, job.units)}${l.off === null ? '' : ` (may be off by ${formatCut(l.off, job.units)})`}`).join(', ')}`).join('; ');
  const open = loose.filter(onBoard), rest = loose.filter(l => !onBoard(l));
  return ['Check by tape before anything is cut or ordered.', rest.length ? `Only from the scan so far: ${say(rest)}.` : '', open.length ? `Worked out for the new board, to be measured when it is up: ${say(open)}.` : ''].filter(Boolean).join(' ');
}
/** Sizes that were worked out from the old tile, the wall behind it and the new board. */
export const onBoard = (l: Loose): boolean => l.size !== 'height' && l.scan.board !== undefined;
