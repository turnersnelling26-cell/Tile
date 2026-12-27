// Finds patterned tile by the pattern on its face, for a designer who wants stripes or arcs and does not know which series has them.
import { tileLookOf } from './looks.ts';
import { isMotif, MOTIFS, suitsOf, type MotifKind } from './motifs.ts';
import { lengthMm } from './catalog.ts';
import type { Found } from './products.ts';

export type Patterned = Found & { kind: MotifKind; /** Its name says this pattern; otherwise the kind is our own choice for a name that says nothing. */ named: boolean; /** What its arrangements make, best first. */ makes: string[] };
/** Of what was found, the tile that is drawn with this pattern (`any`: with some pattern), those whose name says so first. Items of one product may bear different ones, and are then listed apart. */
export function patterned(found: Found[], want: MotifKind | 'any'): Patterned[] {
  const out: Patterned[] = [];
  for (const { product, items } of found) {
    if (product.kind !== 'tile') continue;
    const kinds = new Map<string, Patterned>();
    for (const i of items) {
      const l = tileLookOf(product, i), k = l?.motif?.kind; if (!l?.motif || !k || !isMotif(k) || want !== 'any' && k !== want) continue;
      const named = !l.from.some(f => f.gave.startsWith('a kind its name does not say')), key = `${k}/${named}`, had = kinds.get(key);
      if (had) { had.items.push(i); continue; }
      const [a, b] = (i.size ?? [null, null]).map(s => s ? lengthMm(s) : 200), m = { shape: product.shape === 'hexagon' ? 'hexagon' as const : 'rectangle' as const, size: [a, b ?? a] as [number, number], motif: l.motif };
      kinds.set(key, { product, items: [i], kind: k, named, makes: suitsOf(m).map(([way, says]) => `${way}: ${says}`) });
    }
    out.push(...kinds.values());
  }
  return out.sort((a, b) => Number(b.named) - Number(a.named));
}
export const PATTERN_KINDS = Object.keys(MOTIFS) as MotifKind[];
