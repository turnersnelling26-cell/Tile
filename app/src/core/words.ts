// Small pieces of wording that both the screens and the printed sheets use.
import type { Material } from './job.ts';

export const plural = (n: number, one: string, many = one === 'box' ? 'boxes' : one + 's') => `${n} ${n === 1 ? one : many}`;
export const money = (n: number, currency: string) => `${currency}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
/** What a price is for. */
export const perWords = (m: Material, per = m.price?.per): string => ({ piece: 'piece', pack: m.pack.kind, sqft: 'sq ft', m2: 'm²' })[per ?? 'pack'];
