// Small pieces of wording that both the screens and the printed sheets use.
import type { Material } from './job.ts';

export const plural = (n: number, one: string, many = one === 'box' ? 'boxes' : one + 's') => `${n} ${n === 1 ? one : many}`;
export const money = (n: number, currency: string) => `${currency}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
/** What a price is for. */
export const perWords = (m: Material, per = m.price?.per): string => ({ piece: m.sheet ? 'sheet' : 'piece', pack: m.pack.kind, sqft: 'sq ft', m2: 'm²', ft: 'ft', m: 'm' })[per ?? 'pack'];
/** What each kind of material is called. */
export const KIND_WORDS: Record<Material['type'], string> = { tile: 'Tile', stone: 'Stone', glass: 'Glass', set: 'Tile set or sheet', grout: 'Grout', mortar: 'Mortar', sealant: 'Sealant', waterproofing: 'Waterproofing', strip: 'Trim or band' };
