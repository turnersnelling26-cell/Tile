// Writes a catalog file the way they are all laid out: one source, proof and item a line, so that a change of one item is a change of one line.
import type { CatalogFile } from '../../src/core/catalog.ts';

export function catalogText(f: CatalogFile): string {
  const line = JSON.stringify, block = (list: unknown[], pad: string) => list.map(x => `${pad}${line(x)}`).join(',\n');
  const product = (p: object) => `  {${Object.entries(p).map(([k, v]) => `\n   ${line(k)}: ${Array.isArray(v) && v.length && typeof v[0] === 'object' ? `[\n${block(v, '    ')}\n   ]` : line(v)}`).join(',')}\n  }`;
  return `{\n "kind": "tile-catalog",\n "sources": [\n${block(f.sources, '  ')}\n ],\n "products": [\n${f.products.map(product).join(',\n')}\n ]\n}\n`;
}
