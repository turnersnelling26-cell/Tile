// “Tile with a raised face” on the sheet of a surface: its two thicknesses, which way it runs, and what to do at corners, trim, glass, plates and with the grout.
import type { Job } from '../core/job.ts';
import { cutFrom } from '../core/job.ts';
import type { SurfaceLayout } from '../core/layout.ts';
import { flatPlaces, raisedAt, raisedOn, RAISED_SOURCES, RAISED_WORDS, setTight, thickWords, trimWords, wayOf } from '../core/raised.ts';
import type { Surface } from '../core/job.ts';
import type { Meeting } from '../core/sides.ts';
import { escape as e } from '../make/cutfile.ts';

const WAYS = { level: 'level, from side to side', upright: 'straight up and down', both: 'both ways, as the pattern lies', slanted: 'on the slant, as drawn' };
const link = (s: { title: string; url: string }) => `${s.title}: ${s.url}`;

/** What to know and do, line by line. Empty for flat tile. Without a source named, it is our own judgment, and the sheet says so. */
export function raisedLines(job: Job, s: Surface, layout: SurfaceLayout | null, all: Meeting[]): string[] {
  const tiles = raisedOn(job, s); if (!layout || !tiles.length) return [];
  const { mitered, trims, glass, plates } = raisedAt(job, s, layout, all), ledger = tiles.filter(m => m.bumps === 'ledger'), out: string[] = [], turns = (corner: Meeting['corner']) => all.some(m => m.corner === corner && (m.one.surface === s || m.other.surface === s) && [m.one, m.other].every(x => Math.abs(x.surface.place.tiltDeg) >= 45));
  for (const m of tiles) {
    const way = Math.abs(s.place.tiltDeg) < 45 ? null : wayOf(m, layout);
    out.push(`${m.name}: ${thickWords(job, m)}.${way ? ` Its ${RAISED_WORDS[m.bumps!]} run ${WAYS[way]}.` : ''}`);
  }
  if (tiles.some(m => m.bumps === 'flutes' || m.bumps === 'waves')) out.push('Lay a few tiles out dry first and line the relief up from tile to tile. Turn every tile the same way.');
  if (ledger.length && turns('outside')) out.push('Outside corners: start each row with the maker’s corner piece, and turn every other one round so that no seam runs up the corner.');
  if (mitered.length) out.push('Mitered corners: the two faces meet only where high points meet high points. Cut one pair and hold it up before you cut the rest.');
  if (turns('inside')) out.push('Inside corners: set the wall with the raised face first where you can choose, and scribe the tile that stops against it, or the low points stay open.');
  for (const t of trims) out.push(`Trim: ${trimWords(job, t.trim, t.tile)}`);
  if (glass || plates.length) out.push(`${flatPlaces(glass, plates)} on the raised face. Settle before setting whether flat tile goes there or the relief is ground down.`);
  out.push(ledger.length === tiles.length ? 'The stones stand out by different amounts, so a straight edge over the face tells nothing: keep the rows level and the ends tight.' : 'Judge how even the tile lies at the edges, and high point against high point, not across the relief.');
  const field = job.layers.filter(l => l.surface === s.id && cutFrom(l).some(id => tiles.some(m => m.id === id)));
  if (field.some(l => setTight(job, l))) out.push('Set tight together, without grout. Take off mortar that comes through the joints before it dries.');
  if (field.some(l => !setTight(job, l))) out.push('Grout stays in the relief: try it on a spare tile, grout small areas and wash at once with a brush. A grout release goes on before; that of Custom has to cover the whole face and dry at least 30 minutes, and can discolor some light tile and stone.');
  out.push(`Allow more time and more spare tile than for flat tile. The buying list counts ${job.rules.wastePercent}% waste.`);
  return out;
}
export function raisedHtml(job: Job, s: Surface, layout: SurfaceLayout | null, all: Meeting[]): string {
  const lines = raisedLines(job, s, layout, all); if (!lines.length) return '';
  const from = [...lines.some(l => l.startsWith('Outside corners')) ? [RAISED_SOURCES.ledger] : [], ...lines.some(l => l.includes('grout release')) ? [RAISED_SOURCES.release] : []];
  return `<div data-raised="" style="break-inside:avoid"><h3>Tile with a raised face</h3><ul>${lines.map(l => `<li>${e(l)}</li>`).join('')}</ul><p class="soft">Our own judgment, except where a source is named. The instructions of the tile’s maker come first.</p>${from.map(f => `<p class="soft">Read in: ${e(link(f))}</p>`).join('')}</div>`;
}
