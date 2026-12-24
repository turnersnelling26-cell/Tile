// What the user thinks of the designs in inlay/designs, in the form of the ratings.json files there. New batches are drawn after reading them.
import { FormatError, list, obj, oneOf, record, str, type Infer } from './schema.ts';

export const VERDICTS = ['keep', 'almost', 'reject'] as const;
export const REASONS = ['Clumsy shapes', 'Too plain', 'Too busy', 'Colors clash', 'Hard to read', 'Pieces too fussy', 'Does not match'] as const;
const rating = obj({ verdict: oneOf(...VERDICTS), reasons: list(str()), note: str() });
export type Rating = Infer<typeof rating>;
export type Ratings = Record<string, Rating>;
/** The ratings of a batch, by the name of the design, and what is said of all of them. */
export type BatchRatings = { overall: string; ratings: Ratings };

/** Reads a ratings.json, also the older ones that leave out reasons or notes. Fields that are not known are ignored: they are never written back. */
export function readRatings(text: string): BatchRatings {
  let d: any;
  try { d = JSON.parse(text); } catch { throw new FormatError('This file holds no ratings: it is not valid JSON.'); }
  if (!d || typeof d !== 'object' || !d.ratings || typeof d.ratings !== 'object') throw new FormatError('This file holds no ratings.');
  const full = Object.fromEntries(Object.entries(d.ratings as Record<string, any>).map(([k, r]) => [k, { verdict: r?.verdict, reasons: r?.reasons ?? [], note: r?.note ?? '' }]));
  return { overall: typeof d.overall_note === 'string' ? d.overall_note : '', ratings: record(/^.{1,200}$/, rating)(full, 'ratings') as Ratings };
}
/** The text of a ratings.json, designs in the order of the batch. */
export const writeRatings = ({ overall, ratings }: BatchRatings, order: string[], day: string): string =>
  JSON.stringify({ exported: day, source: 'Tile app', ...overall && { overall_note: overall }, ratings: Object.fromEntries(order.filter(id => ratings[id]).map(id => [id, ratings[id]])) }, null, 2) + '\n';
