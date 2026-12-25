// Steps on paper and on the screen: the flight from the side with the height of each step before and after tile, the nosing, and the order of work.
import { scaleFrom, scaleNote } from '../make/scale.ts';
import { cutFrom, type Job } from '../core/job.ts';
import { edgeAt } from '../core/sides.ts';
import { evenOut, flightLine, flightProblems, flightsOf, risesOf, STAIR_LIMITS, STAIR_SOURCE, STAIR_SPREAD, startStairs, type Flight } from '../core/stairs.ts';
import { formatCut, formatLength } from '../core/units.ts';
import { escape as e, fixed as n } from '../make/cutfile.ts';

/** The rises, how deep each step is drawn (of a landing only a part), and the scale. */
function roomOf(job: Job, f: Flight) {
  const r = risesOf(job, f, startStairs(job)), deep = [...r.treads], last = f.steps.at(-1)!, mean = deep.length ? deep.reduce((a, b) => a + b, 0) / deep.length : 280, sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  if (last.tread) deep.push(Math.min(mean * 1.8, Math.max(...last.tread.surface.outline.map(p => p[1])) - Math.min(...last.tread.surface.outline.map(p => p[1])))); else deep.push(mean * 0.8);
  return { r, deep, W: sum(deep), k: scaleFrom(Math.max(sum(deep) / 150, sum(r.now) / 75, 4), job.units) };
}
/** The flight from its right side. Steps that are off are red. */
export function stairSvg(job: Job, f: Flight): string {
  const say = startStairs(job), { r, deep, W, k } = roomOf(job, f), H = r.now.reduce((a, b) => a + b, 0), mid = [...r.now].sort((a, b) => a - b)[Math.floor(r.now.length / 2)], uneven = flightProblems(job, f, say).length > 0, left = 26 * k, out: string[] = [], text = (x: number, y: number, words: string, more = '') => `<text x="${n(x)}" y="${n(-y)}" font-size="${n(3.1 * k)}" ${more}>${e(words)}</text>`;
  let x = 0, z = 0; const line = [`M ${n(-left + 2 * k)} 0 L 0 0`];
  r.now.forEach((rise, i) => {
    const bad = uneven && Math.abs(rise - mid) > STAIR_SPREAD / 2 || rise > STAIR_LIMITS[say.use].most + 0.05, up = z + rise;
    line.push(`L ${n(x)} ${n(-up)} L ${n(x + deep[i])} ${n(-up)}`);
    out.push(`<path data-rise="${bad ? 'off' : 'even'}" d="M ${n(x)} ${n(-z)} L ${n(x)} ${n(-up)}" stroke="${bad ? '#c8401b' : '#1d2224'}" stroke-width="${n((bad ? 1.3 : 0.7) * k)}" fill="none"/>`, text(x - 1.6 * k, (z + up) / 2, formatCut(rise, job.units), `text-anchor="end" dominant-baseline="central" fill="${bad ? '#c8401b' : '#1d2224'}"${bad ? ' font-weight="700"' : ''}`));
    const t = f.steps[i].tread, nose = t && edgeAt(t.front).strips.length;
    if (nose) out.push(`<path data-nosing="" d="M ${n(x - 0.6 * k)} ${n(-up + 2 * k)} L ${n(x - 0.6 * k)} ${n(-up)} L ${n(x + 4 * k)} ${n(-up)}" stroke="#8b6b2e" stroke-width="${n(1.4 * k)}" fill="none"/>`);
    if (i < r.treads.length) out.push(text(x + deep[i] / 2 + k, up + 1.6 * k, formatCut(r.treads[i], job.units), 'text-anchor="middle" fill="#5b6466"')); else if (!t) out.push(text(x + deep[i], up + 1.6 * k, 'floor on top', 'text-anchor="end" fill="#5b6466"'));
    x += deep[i]; z = up;
  });
  const body = `${line.join(' ')} L ${n(W)} ${n(4 * k)} L ${n(-left + 2 * k)} ${n(4 * k)} Z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="stairs" data-stairs="${e(f.steps[0].riser.id)}" role="img" aria-label="Steps from the side" width="${n((W + left + 6 * k) / k)}mm" height="${n((H + 12 * k) / k)}mm" viewBox="${n(-left)} ${n(-H - 7 * k)} ${n(W + left + 6 * k)} ${n(H + 12 * k)}" font-family="Arial, Helvetica, sans-serif"><path d="${body}" fill="#e4dccb"/>${out.join('')}</svg>`;
}
/** The nosing on each tread, or null. */
const nosingsOn = (job: Job, f: Flight) => f.steps.map(s => s.tread ? edgeAt(s.tread.front).strips.map(id => job.materials.find(m => m.id === id)?.name ?? '').join(', ') : null);

export function stairSteps(job: Job, f: Flight): string[] {
  const nosing = nosingsOn(job, f).some(Boolean), tiled = f.steps.some(s => s.tread && job.layers.some(l => l.surface === s.tread!.surface.id && cutFrom(l).length));
  return [
    'Measure every step from edge to edge, left and right, and write the heights beside those above.',
    ...evenOut(job, f).length ? ['Even out the steps first, with patch or mortar that its maker allows on this base, and let it cure.'] : [],
    ...tiled ? ['Lay a tread and a riser dry, with the nosing, and check the height to the next step.'] : [],
    'Start at the top or keep people off: a tread that is stepped on early comes loose.',
    ...nosing ? ['Cut each nosing to the width of the step and press it into fresh mortar, level and in line with the riser tile, then set the tread tile against it with a joint between.'] : [],
    'Leave a joint for sealant where a tread meets the riser behind it.',
    'Measure the finished steps again before grouting.',
  ];
}

/** The pages of the installer's package. */
export const stairSection = (job: Job): string => flightsOf(job).map(f => {
  const r = risesOf(job, f), names = nosingsOn(job, f), wrong = flightProblems(job, f), rule = STAIR_LIMITS[startStairs(job).use], len = (v: number) => formatLength(v, job.units);
  return `<section data-stair-sheet="${e(f.steps[0].riser.id)}"><h2>Steps, ${e(f.steps[0].riser.name)}</h2><p><b>${e(flightLine(job, f))}.</b></p><figure>${stairSvg(job, f)}</figure>${scaleNote(roomOf(job, f).k, job.units)}
${wrong.map(w => `<p class="bad">${e(w)}</p>`).join('')}${evenOut(job, f).map(t => `<p>${e(t)}</p>`).join('')}
<table><tr><th>Step</th><th class="n">Before tile</th><th class="n">With the tile on</th><th>Measured</th><th>Nosing</th></tr>${r.now.map((v, i) => `<tr><td>${i + 1}</td><td class="n">${len(r.bare[i])}</td><td class="n">${len(v)}</td><td><span class="write"></span></td><td>${e(names[i] ?? '')}</td></tr>`).join('')}</table>
<p>${e(`Limits taken here: a step at most ${len(rule.most)} high, treads at least ${len(rule.tread)} deep, ${len(STAIR_SPREAD)} between the highest and the lowest.`)}</p>
<h3>In this order</h3><ol>${stairSteps(job, f).map(t => `<li>☐ ${e(t)}</li>`).join('')}</ol><p class="soft">${e(STAIR_SOURCE)}</p></section>`;
}).join('');
