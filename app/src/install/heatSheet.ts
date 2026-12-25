// Floor warming on paper: the runs of the cable with thermostat and sensor, what it draws, the order to work in, and the readings to write down.
import { scaleFrom, scaleNote } from '../make/scale.ts';
import { bounds, type Point } from '../core/geometry.ts';
import { BOX_UP, heatPlans, heatProblems, type HeatPlan } from '../core/heat.ts';
import type { Job, Surface } from '../core/job.ts';
import { formatArea, formatCut, formatLength, formatRun, SQFT_MM2 } from '../core/units.ts';
import { escape as e, fixed as n, path } from '../make/cutfile.ts';

export const heatOf = (job: Job): HeatPlan[] => heatPlans(job);
const INK = ['#c8401b', '#1d5f8a'], say = (mm: number, job: Job) => formatCut(mm, job.units, false);

/** The runs with rounded turns, as they lie in the mat. */
function bent(line: Point[], r: number): string {
  const p = line.filter((q, i) => { const a = line[i - 1], b = line[i + 1]; return !a || !b || Math.abs((q[0] - a[0]) * (b[1] - q[1]) - (q[1] - a[1]) * (b[0] - q[0])) > 1; });
  return p.map(([x, y], i) => {
    if (!i) return `M${n(x)} ${n(-y)}`; const a = p[i - 1], b = p[i + 1]; if (!b) return `L${n(x)} ${n(-y)}`;
    const step = (q: Point): Point => { const d = Math.hypot(q[0] - x, q[1] - y), t = Math.min(r, d / 2) / d; return [x + (q[0] - x) * t, y + (q[1] - y) * t]; }, [f, g] = [step(a), step(b)];
    return `L${n(f[0])} ${n(-f[1])}Q${n(x)} ${n(-y)} ${n(g[0])} ${n(-g[1])}`;
  }).join('');
}

const heatScale = (s: Surface, job: Job): number => { const b = bounds([s.outline]); return scaleFrom(Math.max((b.x1 - b.x0) / 185, (b.y1 - b.y0) / 135, 6), job.units); };
/** A floor seen from above. `zoom` makes the lettering larger, for a small drawing on the screen. */
export function heatSvg(job: Job, plan: HeatPlan, zoom = 1): string {
  const { surface: s, zones, free, runs, box, sensor } = plan, b = bounds([s.outline]), w = b.x1 - b.x0, h = b.y1 - b.y0, k = heatScale(s, job), z = k * zoom, left = 15 * z, below = 11 * z, spare = 6 * z, out: string[] = [];
  const text = (px: number, py: number, size: number, words: string, more = '') => `<text x="${n(px)}" y="${n(-py)}" font-size="${n(size * z)}" ${more}>${e(words)}</text>`, halo = `stroke="#fff" stroke-width="${n(0.8 * z)}" stroke-linejoin="round" paint-order="stroke"`, line = (p: Point, q: Point, wide = 0.2, more = '') => `<path fill="none" stroke="#1d2224" stroke-width="${n(wide * z)}" ${more} d="${path([p, q], false)}"/>`;
  out.push(`<path data-floor="" fill="#eceeea" stroke="#1d2224" stroke-width="${n(0.6 * z)}" d="${path(s.outline)}"/>`, `<path data-free="" fill="#fdf3e9" fill-rule="evenodd" d="${free.flatMap(p => [p.outer, ...p.holes]).map(r => path(r)).join('')}"/>`);
  const clip = `floor-${s.id}`; out.push(`<defs><clipPath id="${clip}"><path d="${path(s.outline)}"/></clipPath></defs>`);
  for (const o of zones) out.push(`<path data-clear="${o.kind}" fill="#eceeea" clip-path="url(#${clip})" stroke="#8c9290" stroke-width="${n(0.2 * z)}" stroke-dasharray="${n(z)} ${n(0.7 * z)}" d="${path(o.clear)}"/>`);
  for (const o of zones) out.push(`<path data-zone="${o.kind}" fill="#cfd4d1" stroke="#4b5253" stroke-width="${n(0.3 * z)}" d="${path(o.shape)}"/>`);
  runs.forEach((r, i) => { if (r.line.length > 1) out.push(`<path data-cable="${r.cable ? e(r.cable.sku) : 'none'}" fill="none" stroke="${INK[i % 2]}" stroke-width="${n(Math.max(0.7 * k, 6))}" stroke-linejoin="round" stroke-linecap="round" ${r.cable ? '' : `stroke-dasharray="${n(2 * k)} ${n(2 * k)}"`} d="${bent(r.line, plan.rules.pitch / 2)}"/>`,
    `<path data-lead="" fill="none" stroke="#1d2224" stroke-width="${n(0.5 * z)}" stroke-dasharray="${n(1.6 * z)} ${n(z)}" d="${path([box, r.line[0]], false)}"/>`,
    `<circle data-end="" cx="${n(r.line.at(-1)![0])}" cy="${n(-r.line.at(-1)![1])}" r="${n(1.1 * z)}" fill="#fff" stroke="${INK[i % 2]}" stroke-width="${n(0.5 * z)}"/>`); });
  for (const o of zones) { const q = bounds([o.shape]), size = Math.min(2.8, 1.7 * (q.x1 - q.x0) / z / Math.max(1, o.name.length)); if (size > 1) out.push(text((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, size, o.name, `text-anchor="middle" dominant-baseline="central" ${halo}`)); }
  if (sensor) out.push(`<circle data-sensor="" cx="${n(sensor[0])}" cy="${n(-sensor[1])}" r="${n(1.3 * z)}" fill="#1f7a4d" stroke="#fff" stroke-width="${n(0.4 * z)}"/>`, text(sensor[0] + 2.2 * z, sensor[1], 2.6, 'sensor', `dominant-baseline="central" fill="#1f7a4d" font-weight="700" ${halo}`));
  const q = 2 * z; out.push(`<path data-thermostat="" fill="#1d2224" stroke="#fff" stroke-width="${n(0.4 * z)}" d="${path([[box[0] - q, box[1] - q], [box[0] + q, box[1] - q], [box[0] + q, box[1] + q], [box[0] - q, box[1] + q]])}"/>`, text(box[0], box[1], 2.8, 'T', 'text-anchor="middle" dominant-baseline="central" fill="#fff" font-weight="700"'));
  out.push(line([b.x0, b.y0 - 4 * z], [b.x1, b.y0 - 4 * z]), line([b.x0, b.y0 - 5 * z], [b.x0, b.y0 - 3 * z]), line([b.x1, b.y0 - 5 * z], [b.x1, b.y0 - 3 * z]), text((b.x0 + b.x1) / 2, b.y0 - 8 * z, 3, say(w, job), 'text-anchor="middle"'));
  out.push(line([b.x0 - 4 * z, b.y0], [b.x0 - 4 * z, b.y1]), line([b.x0 - 5 * z, b.y0], [b.x0 - 3 * z, b.y0]), line([b.x0 - 5 * z, b.y1], [b.x0 - 3 * z, b.y1]), text(b.x0 - 5.4 * z, (b.y0 + b.y1) / 2, 3, say(h, job), 'text-anchor="end" dominant-baseline="central"'));
  const W = w + left + spare, H = h + below + spare;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" data-heat="${e(s.id)}" role="img" aria-label="Floor warming of ${e(s.name)}" width="${n(W / k)}mm" height="${n(H / k)}mm" viewBox="${n(b.x0 - left)} ${n(-b.y1 - spare)} ${n(W)} ${n(H)}" font-family="Arial, sans-serif">${out.join('')}</svg>`;
}

/** Watts for each square foot or metre that is warmed. */
const dense = (p: HeatPlan, job: Job) => job.units === 'in' ? `${(p.watts / (p.warm / SQFT_MM2)).toFixed(1)} W/sq ft` : `${Math.round(p.watts / (p.warm / 1e6))} W/m²`;
/** The numbers of a floor, as pairs. */
export function heatFacts(job: Job, p: HeatPlan): [string, string][] {
  const u = job.units, cables = p.heat.cables, first = p.runs[0]?.line[0], b = bounds([p.surface.outline]);
  return [
    ...cables.map((c, i): [string, string] => [cables.length > 1 ? `Cable ${i + 1}` : 'Cable', `${c.sku}, ${formatRun(c.length, u)}, ${p.heat.volts} V`]),
    ...cables.some(c => c.ohms) ? [['A good cable measures', cables.map(c => c.ohms ? `${c.ohms[0]} to ${c.ohms[1]} ohms` : '?').join(' and ')]] as [string, string][] : [],
    ...cables.length ? [['Warmed', `${formatArea(p.warm, u)} of ${formatArea(p.floor, u)}`], ['Power', `${p.watts} W, ${p.amps} A at ${p.heat.volts} V, ${dense(p, job)}`]] as [string, string][] : [],
    ['Room for cable', `${formatRun(p.room, u)}, in runs ${formatLength(Math.round(p.rules.pitch / 25.4 * 8) * 3.175, u)} apart (3 ${p.rules.knobs})`],
    ...first ? [['First run starts', `${formatCut(first[0] - b.x0, u)} from the left, ${formatCut(first[1] - b.y0, u)} up`]] as [string, string][] : [],
    ...p.sensor ? [['Floor sensor', `${formatCut(p.sensor[0] - b.x0, u)} from the left, ${formatCut(p.sensor[1] - b.y0, u)} up, between two runs`]] as [string, string][] : [],
    ...p.modules ? [['Power modules', `${p.modules}, because more than ${p.rules.amps} A is drawn`]] as [string, string][] : [],
  ];
}
export function heatSteps(job: Job, p: HeatPlan): string[] {
  const u = job.units, len = (mm: number) => formatLength(Math.round(mm / 25.4 * 8) * 3.175, u), { rules } = p, c = rules.clear, S = p.heat.system === 'schluter', there = new Set(p.zones.map(z => z.kind)), many = p.heat.cables.length > 1;
  return [
    `Have a licensed electrician plan the circuit, the box and the connection for ${p.watts || 'the'} W at ${p.heat.volts} V before the wall is closed. The thermostat brings a ground fault breaker of 5 mA.`,
    `Measure ${many ? 'each cable' : 'the cable'} and the sensors with an ohmmeter while they are still on the spool, and write the readings below. ${S ? 'The cable has to be within 10% of the value on its silver tag, with no connection to the ground braid. Never switch it on while it is on the spool.' : `It has to lie ${p.heat.cables.map(c => c.ohms ? `between ${c.ohms[0]} and ${c.ohms[1]} ohms` : 'as on its label').join(', the second ')}. Then test the insulation at 500 V.`}`,
    `Set the ${rules.mat} over the whole tiled floor, also where no cable goes, with a 1/4 x 1/4 in square notch. ${S ? 'On wood the mortar has to be a modified one. Tile can follow at once.' : 'Leave about 1/4 in between mat and wall, and do not leave it open for more than a week.'}`,
    `Mark what stands on the floor. The cable stays ${len(c.wall)} off walls and fixed cabinets${there.has('drain') ? `, ${len(c.drain)} off ${S ? 'drains and air ducts' : 'vents and floor drains'}` : ''}${there.has('toilet') ? `, ${len(c.toilet)} off the middle of the toilet drain` : ''}${there.has('heat') ? `, ${len(c.heat)} off other heat sources` : ''}.`,
    `${S ? 'Bring the cold lead down in a conduit that begins no more than 2 in over the floor. ' : ''}Begin at the thermostat’s wall and press the cable into the mat as drawn, 3 ${rules.knobs} from run to run. ${S ? 'The splice between cold lead and cable goes into the floor, under the tile: cut the mat, and the subfloor if need be, to sink it in.' : 'Where the cold lead joins the wire goes into the mat too, at least 12 in from the wall and covered with mortar.'} The cable never crosses or touches itself, and is never cut.${many ? ' The two cables start side by side and go round the floor in opposite ways.' : ''}`,
    S ? 'Lay the tips of both floor sensors in the middle between two runs, at least 12 in into the layout. One is connected, the other is the spare.' : 'Lay the floor sensor in the middle between two runs, 12 in into the warmed part, and not across the wire. A second one as a spare is worth its price.',
    'Take photos of the whole floor with a tape in the picture, and measure again. Nobody can see the cable afterwards.',
    `${S ? 'Fill the mat with SET, ALL-SET, FAST-SET or an unmodified thin-set, comb more of it over the mat, and set the tile.' : 'Cover mat and wire with a full bed of modified thin-set at least 1/4 in thick, and set the tile.'} Lift one now and then: its whole back has to be covered. Measure a third time when the tile is down.`,
    `Leave the floor off for at least 7 days after grouting${S ? ', longer for natural stone' : '; the sheet of the wire says 72 hours, that of the mat 7 days'}.`,
  ];
}
export const heatNotes = (plans: HeatPlan[]): string[] => [...[...new Set(plans.map(p => p.rules))].map(r => `${r.maker}: lengths, power, distances and steps were read in ${r.source}.${r.open ? ` ${r.open}` : ''}`), `The path of the cable is this app’s own drawing.`, `The instructions in the box and the local code decide, and an electrician everything electrical. None of them has checked this sheet.`, `Drawn with the thermostat ${formatLength(BOX_UP, 'in')} (${Math.round(BOX_UP)} mm) up, our own starting value.`];

/** The floor warming pages of the installer's package. */
export function heatSection(job: Job): string {
  const plans = heatOf(job); if (!plans.length) return '';
  const blank = (count: number) => '<td style="height:9mm"></td>'.repeat(count);
  return plans.map(p => { const problems = heatProblems(job, p); return `<section data-heat-sheet="${e(p.surface.id)}"><h2>Floor warming, ${e(p.surface.name)}</h2>${problems.map(t => `<p class="bad">${e(t)}</p>`).join('')}
<figure>${heatSvg(job, p)}</figure>${scaleNote(heatScale(p.surface, job), job.units)}<p class="soft">T is the thermostat on the wall, the dashed line its cold lead, the ring the far end of the cable. The cable goes nowhere in the grey.</p>
<table>${heatFacts(job, p).map(([a, b]) => `<tr><th>${e(a)}</th><td>${e(b)}</td></tr>`).join('')}</table>
<h3>In this order</h3><ol>${heatSteps(job, p).map(t => `<li>${e(t)}</li>`).join('')}</ol>
<h3>Readings</h3><table data-readings=""><tr><th>When</th>${p.heat.cables.map((_, i) => `<th>Cable${p.heat.cables.length > 1 ? ` ${i + 1}` : ''}, ohms</th>`).join('')}<th>Cable to ground</th><th>Sensors, ohms</th><th>Date</th><th>Name</th></tr>${['On the label', 'On the spool', 'Laid in the mat', 'Under the tile'].map(t => `<tr><th>${t}</th>${blank(p.heat.cables.length + 4)}</tr>`).join('')}</table>
${heatNotes([p]).map(t => `<p class="soft">${e(t)}</p>`).join('')}</section>`; }).join('\n');
}
