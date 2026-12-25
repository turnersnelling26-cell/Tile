// Whether anybody has compared a material with the real product, and how many nobody has.
import type { Material } from '../core/job.ts';
import { hasSource } from '../core/library.ts';

export type Open = 'own' | 'catalog' | 'stand-in';
export const OPEN_WORDS: Record<Open, string> = { own: 'Not checked against the real product', catalog: 'From the catalog, not yet compared with the real product', 'stand-in': 'Stand-in, not a product you can order. Choose one under Materials' };
/** What is still open about a material; null once a person has compared it with the real thing. */
export const openOf = (m: Material): Open | null => m.verified ? null : m.product ? 'catalog' : hasSource(m) ? 'own' : 'stand-in';
/** Each material once, though a list may name it twice. */
export function countOpen(list: Material[]): Record<Open, number> & { all: number; of: number } {
  const once = [...new Map(list.map(m => [m.id, m])).values()], n = (k: Open) => once.filter(m => openOf(m) === k).length, own = n('own'), catalog = n('catalog'), standIn = n('stand-in');
  return { own, catalog, 'stand-in': standIn, all: own + catalog + standIn, of: once.length };
}
