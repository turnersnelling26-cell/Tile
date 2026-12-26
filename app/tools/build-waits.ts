// Writes src/core/waits.ts: the waiting times that the makers' sheets in the catalog name, so that a job can be planned without the catalog at hand.
// Run it after changing `facts` of a setting material: node tools/build-waits.ts
import { writeFileSync } from 'node:fs';
import { catalog } from '../server/catalog.ts';
import type { Product } from '../src/core/catalog.ts';

type Kind = 'groutWall' | 'groutFloor' | 'before' | 'cover' | 'coverLiquid' | 'flood' | 'walk' | 'sealer' | 'water' | 'steam';
/** What each kind is called on the sheets, the closest name first. */
const NAMES: [Kind, RegExp[], RegExp][] = [
  ['groutWall', [/^Grout after, walls$/, /^Grout after$/, /^Time to grout$/], /^(epoxy-)?mortar$/], ['groutFloor', [/^Grout after, floors$/, /^Grout after$/, /^Time to grout$/], /^(epoxy-)?mortar$/],
  ['before', [/^Wait after setting/, /^Mortar cure before grouting$/], /grout$/],
  ['cover', [/^Tile after$/, /^Open to foot traffic$/, /^Open to traffic$/], /^leveler$/], ['coverLiquid', [/^Liquid waterproofing after$/, /^Tile after$/, /^Open to foot traffic$/, /^Open to traffic$/], /^leveler$/],
  ['flood', [/^Flood test after$/], /^(waterproof|tray)/],
  ['walk', [/^Open to foot traffic$/, /^Light foot traffic after$/, /^Light traffic after$/, /^Stay off for$/, /^Keep foot traffic off for$/, /^Open to traffic$/], /grout$/],
  ['sealer', [/^Seal new work after$/, /^Seal new grout after$/], /^sealer$/],
  ['water', [/^Water exposure \(shower\) after$/, /^Residential shower use after$/, /^Use of shower floors after$/, /^Water exposure after$/, /^Water exposure \(intermittent\) after$/, /^Keep water( and rain)? off for$/, /^Open to (light )?traffic and water after$/, /^Keep dry$/], /grout$|^sealant$|^sealer$/],
  ['steam', [/^Steam shower use after$/, /^Fill pool or use steam room after$/], /grout$|^sealant$|^sealer$/],
];
/** The longest time in the words of a sheet, in hours: "16 to 24 hours" is 24. */
export function hoursIn(text: string): number | null {
  const all = [...text.matchAll(/(\d+(?:\.\d+)?)(?:\s*(?:-|to)\s*(\d+(?:\.\d+)?))?\s*(minute|hour|day)/g)].map(([, a, b, unit]) => +(b ?? a) * { minute: 1 / 60, hour: 1, day: 24 }[unit]!);
  return all.length ? +Math.max(...all).toFixed(3) : null;
}
export function waitsOf(p: Product): Partial<Record<Kind, [number, string]>> {
  return Object.fromEntries(NAMES.flatMap(([kind, names, of]) => { if (!of.test(p.kind)) return []; for (const n of names) for (const f of p.facts) { const h = n.test(f.label) ? hoursIn(f.value) : null; if (h !== null) return [[kind, [h, `${f.label.replace(/ (after|for)(, (walls|floors))?$/, (_, w, on = '') => `${on.replace(',', '')} ${w}`)} ${f.value}`]]]; } return []; }));
}
export function waitsFile(): string {
  const rows = catalog().products.map(p => [p.id, waitsOf(p)] as const).filter(([, w]) => Object.keys(w).length).sort(([a], [b]) => a < b ? -1 : 1);
  return `// Made by tools/build-waits.ts from the makers' data sheets in the catalog. Do not edit: change the catalog, and run it again.
/** Hours, the longest a sheet names, with its own words. Before grouting on walls and on floors; what a grout asks for before it goes in; before a bed or patch is
 *  covered, or coated with a liquid; before a water test; before anyone walks on it; before the stone and its grout are sealed, before water, and before steam. */
export type Waits = { [K in 'groutWall' | 'groutFloor' | 'before' | 'cover' | 'coverLiquid' | 'flood' | 'walk' | 'sealer' | 'water' | 'steam']?: [hours: number, words: string] };
export const WAITS: Record<string, Waits> = {
${rows.map(([id, w]) => `  ${JSON.stringify(id)}: ${JSON.stringify(w)},`).join('\n')}
};
`;
}
if (import.meta.main) { writeFileSync(new URL('../src/core/waits.ts', import.meta.url), waitsFile()); console.log('src/core/waits.ts is written.'); }
