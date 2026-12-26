// The paper for the kiln: what goes into each load, the firings in their order, a sheet to write down how the test tiles came out, and what to mind. For tile the user decorates and fires alone.
import type { Job, Print } from '../core/job.ts';
import { methodOf } from '../core/decorPlace.ts';
import { CONE_CHART, coneCelsius, KILN_CARE, type ShelfLoad } from '../core/kiln.ts';
import { heatUnknown, tooHot, unknownHeatWords } from '../core/blankHeat.ts';
import { NEAR_SAYS, stateWords, testPlan } from '../core/fired.ts';
import { colorsOf, firingPlan, kilnLine, kilnPrints, type MyKiln } from '../core/myKiln.ts';
import { clayWords } from '../core/ownClay.ts';
import { artOf, together } from '../core/prints.ts';
import { plural } from '../core/words.ts';
import { escape as e } from '../make/cutfile.ts';
import { UNPROVEN_PRINT } from '../make/printFiles.ts';
import { page } from './package.ts';

const blank = '<span class="write"></span>', ul = (items: string[], bad = false) => items.length ? `<ul${bad ? ' class="bad"' : ''}>${items.map(t => `<li>${t}</li>`).join('')}</ul>` : '', link = (url: string) => `<a href="${e(url)}">${e(new URL(url).hostname.replace(/^www\./, ''))}</a>`;
const heat = (cone: string) => { const c = coneCelsius(cone); return c === null ? '' : `${Math.round(c * 1.8 + 32)} °F (${c} °C)`; };
/** Shelves one above the other that hold the same. */
const alike = (all: ShelfLoad[]) => { const out: [ShelfLoad, number][] = []; for (const s of all) { const last = out.at(-1); if (last && last[0].label === s.label && last[0].tiles === s.tiles) last[1]++; else out.push([s, 1]); } return out; };
const chip = (c: string) => `<svg width="8mm" height="5mm" style="vertical-align: middle" viewBox="0 0 9 6"><rect width="9" height="6" fill="${c}" stroke="#777" stroke-width=".15"/></svg> ${c}`;
/** So many lines to write on where a drawing has fewer colors. */
const LEAST = 6, MOST = 60;

export function kilnSection(job: Job, p: Print, my: MyKiln): string {
  const plan = firingPlan(job, p, my), m = methodOf(p)!, { load } = plan, colors = [...new Set(together(job, p).flatMap(q => colorsOf(artOf(job, q))))], tests = testPlan(job, p, my), clay = clayWords(job, p), done = new Set(tests.proven.map(s => s.hex)),
    // Colors that are proven need no line on the sheet; one that failed or was fired otherwise does.
    open = colors.filter(c => !done.has(c)), known = tests.states.filter(s => s.test), rows = [...open.slice(0, MOST), ...Array<null>(Math.max(0, LEAST - open.length)).fill(null)], hot = [...new Map(together(job, p).flatMap(q => tooHot(job, q)).map(h => [h.text.slice(h.text.indexOf(':')), h])).values()], unknown = plan.firings.length ? heatUnknown(job, p) : [];
  return `<section data-kiln="${e(p.id)}"><h2>${e(p.name)}: ${e(m.name.charAt(0).toLowerCase() + m.name.slice(1))}</h2><p>${e(m.short)}</p><p><b>Tile to start from:</b> ${e(m.blank)}</p>${m.hardColors ? `<p><b>Colors:</b> ${e(m.hardColors)}</p>` : ''}
${plan.missing.length ? `<h3>Still needed</h3>${ul(plan.missing.map(e), true)}` : ''}${ul([...load.problems, ...plan.warnings, ...tests.warnings].map(e), true)}${hot.length ? `<ul class="bad" data-hot="">${hot.map(h => `<li>${e(h.text)} ${link(h.source)}</li>`).join('')}</ul>` : ''}${unknown.length ? `<p>${e(unknownHeatWords(unknown))}</p>` : ''}${clay.length ? `<h3>From your own clay</h3>${ul(clay.map(e))}` : ''}
<div class="columns"><div><h3>Loads</h3>${load.loads === null ? '<p class="bad">Not worked out until the kiln is filled in.</p>' : `<table data-loads=""><tr><th>Load</th><th class="n">Tiles</th><th>Shelves, from the bottom</th><th>Done</th></tr>${load.each.map((l, i) => `<tr><td>${i + 1}</td><td class="n">${l.tiles}</td><td>${alike(l.shelves).map(([s, n]) => `${n > 1 ? `${n} shelves with ` : ''}${s.tiles} of ${e(s.label)}${n > 1 ? ' each' : ''}`).join('; ')}</td><td>☐</td></tr>`).join('')}</table><p>${load.sizes.map(s => `${s.make} of ${e(s.label)} with spares, ${s.perShelf} to a shelf`).join('; ')}.</p>${ul(load.notes.map(e))}`}</div>
<div><h3>Firings, hottest first</h3>${plan.firings.length ? `<table data-firings=""><tr><th></th><th>Firing</th><th>Cone</th><th>About</th><th>Witness cone</th></tr>${plan.firings.map((f, i) => `<tr><td>${i + 1}</td><td>${e(f.what)}</td><td>${f.cone ?? blank}</td><td>${f.cone ? heat(f.cone) : ''}</td><td>${blank}</td></tr>`).join('')}</table><p class="soft">Every load goes through every firing. ${e(CONE_CHART.words)} (${link(CONE_CHART.url)}). The cone and the schedule on the label of the color or glaze decide.</p>` : `<p>${blank} cone ${blank}</p><p>${blank} cone ${blank}</p>`}
<p>${plan.days === null ? 'Days: not worked out, the hours of a firing are not typed.' : `The kiln is busy for about ${plural(Math.ceil(plan.days), 'day')}, day and night.`}</p></div></div>
<h3>What makers say about this firing</h3>${ul(m.firing.map(f => `${e(f.words)} ${link(f.source)}`))}
<h3 style="break-before: page">Colors: tested or not</h3><p>${e(tests.line)}</p>${known.length ? `<table data-tested=""><tr><th>Color on screen</th><th>Came out</th><th>What is known</th></tr>${known.map(s => `<tr${s.state === 'bad' ? ' class="bad"' : ''}><td>${chip(s.hex)}${s.name ? ` ${e(s.name)}` : ''}</td><td>${s.test?.out && s.state !== 'other' ? chip(s.test.out) : ''}</td><td>${e(stateWords(job, p, s))}</td></tr>`).join('')}</table><p class="soft">${e(NEAR_SAYS)}</p>` : ''}${known.length && known.length < tests.states.length ? `<p>All others: ${e(stateWords(job, p, tests.states.find(s => !s.test)!).replace(/^N/, 'n'))}</p>` : ''}
<h3>Test tiles: how each color came out</h3><p>${done.size ? `Only colors that still need a good test are listed. ` : ''}${open.length > MOST ? `The first ${MOST} of ${open.length}. ` : ''}Fire one test tile before the rest, on the same blank, with the same glaze and in the same place in the kiln. Write down what was used, so that it can be done again.</p>
<table data-test=""><tr><th>Color on screen</th><th>Product and number</th><th>Coats</th><th>Cone</th><th>Place in the kiln</th><th>How it came out</th><th>Use it</th></tr>${rows.map(c => `<tr style="height: 7.5mm"><td>${c ? chip(c) : ''}</td><td></td><td></td><td></td><td></td><td></td><td>☐</td></tr>`).join('')}</table>
<h3>Also try on the test tile</h3><ol style="columns: 2"><li>Hold it against its neighbor: do the lines meet?</li><li>Look for hairline cracks in the glaze after a day and again after a week.</li><li>Scrub it, grout it and wash the grout off. ${m.under ? '' : 'The color lies on top of the glaze, so this counts here most of all. '}Look at it again.</li><li>Cut it at the saw: does the picture chip?</li></ol></section>`;
}
/** Everything for the kiln, of all prints of a job that are fired by the user. Null when there are none. */
export function kilnHtml(job: Job, my: MyKiln, day: string): string | null {
  const all = kilnPrints(job); if (!all.length) return null;
  return page(`${job.name}: for the kiln`, `<h1>${e(job.name)}</h1><p>For the kiln, ${e(day)}. ${e(kilnLine(my, job.units))}</p><p class="bad">${UNPROVEN_PRINT}</p>${all.map((p, i) => i ? kilnSection(job, p, my) : kilnSection(job, p, my).replace('<section', '<section style="break-before:auto"')).join('\n')}
<section data-care=""><h2>At the kiln</h2>${ul(KILN_CARE.map(c => `${e(c.says)} ${link(c.source)}`))}<p class="soft">Read on 2026-12-26. The manual of your kiln and the labels of what goes into it come first.</p></section>`);
}
