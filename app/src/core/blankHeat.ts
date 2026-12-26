// How hot a blank may be fired, only where the page of its seller says so. The same facts stand in catalog/blanks.json: a test compares them. A blank that is not here is not known, and the app says so.
// Cones with a 0 in front run backwards (06 is cooler than 04, and 04 cooler than 1), so cones are never compared as numbers but by their place on the chart (kiln.ts).
import { coneCelsius, coneRange } from './kiln.ts';
import type { FieldLayer, Job, Material, Print } from './job.ts';
import { methodOf } from './decorPlace.ts';
import { layersOf, together } from './prints.ts';

export type BlankHeat = { product: string; /** The highest cone the page allows or names. */ most: string; /** The page forbids more. Else it only names nothing hotter. */ firm: boolean; says: string; source: string };
const at = (ids: string[], most: string, firm: boolean, says: string, source: string): BlankHeat[] => ids.map(product => ({ product, most, firm, says, source }));
export const BLANK_READ = '2026-12-26';
export const BLANK_HEAT: BlankHeat[] = [
  ...at(['krueger-bisque-tile-4'], '04', true, 'Do not fire higher than cone 04.', 'https://kruegerpottery.com/products/tile4'),
  ...at(['krueger-bisque-tile-6'], '04', true, 'Do not fire higher than cone 04.', 'https://kruegerpottery.com/products/tile6'),
  ...at(['bisque-imports-tile'], '05', true, 'compatible with low-fire temperatures and glazes (cone range 06 - 05) only', 'https://www.dickblick.com/products/bisque-import-ceramic-bisque-tiles/'),
  ...at(['chesapeake-bisque-tile-4', 'chesapeake-bisque-square-tile', 'chesapeake-bisque-smooth-tile', 'chesapeake-bisque-tile-8'], '04', false, 'Fired to cone 04, our earthenware bisque is designed for use with cone 06–04 low-fire glazes.', 'https://chesapeakeceramics.com/collections/bisque/styles_tile'),
  ...at(['alligator-bisque-tile'], '04', false, 'Unglazed ceramic tiles are temperature stable to Cone 04', 'https://www.alabamaart.com/products/bisque-tile-alligator-clay'),
  ...at(['seattle-bisque-tile-6'], '06', false, 'Earthenware (Cone 06, ~1830°F, ~999°C)', 'https://seattlepotterysupply.com/products/6-x-6-x-3-8-square-tile-earthenware-bisque'),
];
export const heatOfBlank = (m: Material): BlankHeat | null => m.clay ? null : BLANK_HEAT.find(b => b.product === m.product) ?? null;
/** The tile a print is made on, each kind once, with the layers it lies on. */
const tilesOf = (job: Job, p: Print): { m: Material; layers: FieldLayer[] }[] => [...Map.groupBy(layersOf(job, p), l => l.material)].flatMap(([id, layers]) => { const m = job.materials.find(m => m.id === id); return m ? [{ m, layers }] : []; });

export type TooHot = { surface: string; /** The page forbids it. */ firm: boolean; text: string; source: string };
/** Every planned firing that is hotter than the page of its blank allows. Of a range of cones the hottest end counts. */
export function tooHot(job: Job, p: Print): TooHot[] {
  if (!methodOf(p)?.ownKiln) return [];
  return tilesOf(job, p).flatMap(({ m, layers }) => {
    const b = heatOfBlank(m); if (!b) return []; const most = coneCelsius(b.most)!, host = new URL(b.source).hostname.replace(/^www\./, '');
    return (p.firings ?? []).flatMap(f => { const need = f.cone ? coneRange(f.cone) : null; if (!need || need[1] <= most) return [];
      const text = `${p.name}: “${f.what}” at cone ${f.cone} (about ${need[1]} °C) is hotter than ${b.firm ? 'the blank may be fired' : 'the page of the blank goes'}: cone ${b.most} (about ${most} °C). ${m.name}: “${b.says}” (${host}, read ${BLANK_READ}). ${b.firm ? 'Take another blank, or colors and glaze for a cooler cone.' : 'Ask its seller, or fire one alone first on an old shelf.'}`;
      return [...new Set(layers.map(l => l.surface))].map(surface => ({ surface, firm: b.firm, text, source: b.source })); });
  });
}
/** Blanks of which no page the app has read says how hot they may be fired. */
export const heatUnknown = (job: Job, p: Print): string[] => methodOf(p)?.ownKiln ? [...new Set(together(job, p).flatMap(q => tilesOf(job, q)).filter(({ m }) => !heatOfBlank(m)).map(({ m }) => m.clay ? `your own clay (${m.name})` : m.name))] : [];
export const unknownHeatWords = (names: string[]): string => `How hot ${names.join(' and ')} may be fired is not known here: ask ${names.length === 1 && names[0].startsWith('your own clay') ? 'the maker of the clay' : 'its seller'} before the first firing.`;
