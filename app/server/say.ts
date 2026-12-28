// A job in few words, for an LLM: sizes in the job's own units, and the id of everything it can change.
import { wishLine } from '../src/core/picks.ts';
import { resultOf } from '../src/core/result.ts';
import { dated, daysLine, dayWords, hourWords, planDays, speedOf, TASK_WORDS, taskName, tasksOf, unitOf, workWords } from '../src/core/days.ts';
import { offWords, PLAN_NOTES, planGaps, waitWords, workshopRow } from '../src/install/daySheet.ts';
import { makingInEstimate, makingOf } from '../src/core/making.ts';
import { together } from '../src/core/prints.ts';
import { orderLines } from '../src/install/orderSheet.ts';
import { doorsOf, doorWords } from '../src/core/doorways.ts';
import type { WorkPlan } from '../src/core/job.ts';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { decideCorners } from '../src/core/sides.ts';
import { catalog } from './catalog.ts';
import { GROUP_WORDS, liveParts } from '../src/core/amounts.ts';
import { bounds, type Ring } from '../src/core/geometry.ts';
import { jointNotes, wallTileUnderfoot, narrowPieces } from '../src/core/checks.ts';
import { BUILD_SETTLES, findings, tryLayout } from '../src/core/findings.ts';
import { isCap, NO_COLOR } from '../src/core/caps.ts';
import { glassOpenings, readyDoor, undrawn, type GlassOpening } from '../src/core/glassOrder.ts';
import { GLASS_FIRST, GLASS_LAST, glassRows, HOW_WORDS, RIM_ASK, WOOD_NOTE, woodWords } from '../src/install/glassSheet.ts';
import { FAMILIES, familyOf, fixtureProblems, schedule, SLOTS, type FixturePlan } from '../src/core/fixtures.ts';
import { designs, openName, sizesApart, traits } from '../src/core/choices.ts';
import { saidWords } from '../src/core/said.ts';
import { needsOf, notHere } from '../src/core/supply.ts';
import { account, billState, depositOf, openOn, unbilledOrders } from '../src/core/bills.ts';
import { dayOf } from '../src/ui/today.ts';
import { agreedOf, dayWordsOf, draft, isBehind, signed } from '../src/core/orders.ts';
import { testsOf, type Closing } from '../src/core/closing.ts';
import { usedIn, warrantyWords, type Judged } from '../src/core/warranty.ts';
import { SURFACES } from '../src/core/finishes.ts';
import { newest, sinceYes, type Issue, type Need, type Shelf } from '../src/core/issue.ts';
import { BUMP_WORDS } from '../src/core/looks.ts';
import { raisedNotes, raisedOn, raisedSaid, setTight } from '../src/core/raised.ts';
import { cutFrom, isShaped, isTile, type FieldLayer, type Job, type Layer, type Material, type Order, type Part, type Recipe, type Surface } from '../src/core/job.ts';
import { stripWords, twoStrips } from '../src/core/lay.ts';
import { cutsLine, edgeCuts } from '../src/core/place.ts';
import { COUNTED, middle, placeOf, stepsWords } from '../src/core/compose.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { amountOfWork, PER_WORDS, priceOf, usualUnit, workIn } from '../src/core/price.ts';
import { tiledUnder } from '../src/core/inWay.ts';
import { roundOf } from '../src/core/round.ts';
import { amountOf, jobTakeoff, sumOf } from '../src/core/takeoff.ts';
import { formatArea, formatCut, formatLength, formatRun, inches } from '../src/core/units.ts';
import { KIND_WORDS, madeBy, money, perWords, plural, SYSTEM_NAMES } from '../src/core/words.ts';
import { workGroups } from '../src/core/amounts.ts';
import { boardProblems } from '../src/core/boards.ts';
import { boardNotes, boardsOf, pieceRows, planLine, sheetsApart } from '../src/install/boardSheet.ts';
import { SIZES, tapeFirst } from '../src/core/taped.ts';
import { HAUL_WORDS, TEAROUT_NOTES, tearoutOf, tearoutSteps, weightWords } from '../src/core/tearout.ts';
import { boardPlans } from '../src/install/tape.ts';
import { GAIN_HEAD, gainRow, oldWords, tearoutLine } from '../src/install/tearoutSheet.ts';
import { prepable, prepLine, lowSpotOf, prepSources, spotBags, prepSteps, prepSums } from '../src/core/prep.ts';
import { prepFacts } from '../src/install/prepSheet.ts';
import { heatProblems, warmable } from '../src/core/heat.ts';
import { heatFacts, heatNotes, heatOf, heatSteps } from '../src/install/heatSheet.ts';
import { hasWet, runRows } from '../src/core/wet.ts';
import { pailWords, runWords, stripRows, WET_NOTES, wetLines, wetOf, wetSteps } from '../src/install/wetSheet.ts';
import { spacingGaps, spacingLines, spacingOf, spacingRules, startSpacing } from '../src/core/spacing.ts';
import { leftOut } from '../src/install/buying.ts';
import { repeatOf } from '../src/core/rows.ts';
import { printsOn } from '../src/core/prints.ts';
import { methodOf } from '../src/core/decorPlace.ts';
import { baseGaps } from '../src/core/wallBase.ts';

const boxOf = (job: Job, r: Ring) => { const b = bounds([r]), len = (n: number) => formatLength(n, job.units, false); return `${len(b.x1 - b.x0)} x ${len(b.y1 - b.y0)} ${job.units}`; };
const at = (job: Job, r: Ring) => { const b = bounds([r]); return `${formatLength(b.x0, job.units)} from the left, ${formatLength(b.y0, job.units)} up`; };
const nameOf = (job: Job, id: string | null) => id === null ? 'none' : job.materials.find(m => m.id === id)?.name ?? id;

function layerLine(job: Job, l: Layer): string {
  const joint = `${formatLength(l.joint, job.units)} joints`, grout = nameOf(job, l.grout), mortar = l.mortar ? `, set in ${nameOf(job, l.mortar)}` : '';
  const what = l.type === 'field' ? `${nameOf(job, l.material)}, ${l.pattern.type}${'offset' in l.pattern ? ` ${Math.round(l.pattern.offset * 100)}%` : ''}${l.rotationDeg ? `, turned ${l.rotationDeg}°` : ''}${l.mix ? `, mixed (${l.mix.type})` : ''}${l.turns?.length ? `, ${plural(l.turns.length, 'tile')} turned` : ''}${l.kept ? `, ends along its own tiles where “${l.kept.where}” (${plural(l.kept.omit.length, 'tile')} left out; change with drift_tile)` : ''}`
    : l.type === 'border' ? `${l.strip ? 'strip' : 'border'} ${formatLength(l.width, job.units)} wide of ${cutFrom(l).map(id => nameOf(job, id)).join(', ')}` : `design “${l.name}” in ${cutFrom(l).map(id => nameOf(job, id)).join(', ')}`;
  return `${l.id} (${l.type}): ${what}, ${setTight(job, l) ? 'set tight, without grout' : `${joint}, ${grout}`}${mortar}${'region' in l && l.region ? `; only ${boxOf(job, l.region)}, ${at(job, l.region)}` : ''}`;
}
export function materialLine(job: Job, m: Material): string {
  const size = m.size[0] ? ` ${formatLength(m.size[0], job.units, false)} x ${formatLength(m.size[1], job.units, false)} x ${isCap(m) && !m.thickness ? 'thickness not known' : formatLength(m.thickness, job.units)}${isCap(m) ? `, takes the place of ${formatLength(m.covers, job.units)} of tile along a free edge` : ''}` : '';
  return `${m.id} (${m.type}): ${m.name}${madeBy(m) ? `, ${madeBy(m)}` : ''}${isTile(m) ? `, ${m.shape}${size}, ${m.finish}${m.surface && m.surface !== m.finish ? ` (${SURFACES[m.surface].name.toLowerCase()})` : ''}${m.edge ? `, ${m.edge}` : ''}${isShaped(m) ? `, not flat: ${BUMP_WORDS[m.bumps!]}, ${formatLength(m.relief.height, job.units)} deep` : ''}` : size}, ${isCap(m) && m.color === NO_COLOR ? 'no color given: ordered by the color of the tile, and drawn in it' : m.color}${m.price ? `, ${money(m.price.amount, job.currency)} per ${perWords(m)}` : ', no price'}${m.verified ? '' : ', not checked'}`;
}

export const partLine = (p: Part): string => `${p.id}: ${plural(p.count, p.unit)} of ${p.name}${madeBy(p) ? `, ${madeBy(p)}` : ''}${p.note ? ` (${p.note})` : ''}${p.counts ? ', counted from the drawing' : ''}`;

/** Leaves out what an answer has said before: a sentence of some length that comes again, word for word. */
function onceOnly(): (words: string) => string {
  const said = new Set<string>();
  return words => words.split(/(?<=[.!?]) (?=[A-Z“])/).filter(x => x.length < 45 || !said.has(x) && said.add(x)).join(' ');
}
/** Every line of a build-up with its reason, amount and what could be swapped in. */
/** The first words of a reason, and what in it was the user's own choice; the rest is there when asked for in full. */
const inShort = (words: string): string => { const all = words.match(/.+?[.!?](?=\s+[A-Z“]|$)|.+$/gs)?.map(s => s.trim()) ?? []; let n = 0; return all.filter((s, i) => { n += s.length; return i === 0 || n < 110 || /\byour own\b|\byou asked\b/.test(s); }).join(' '); };
export function builtUp({ job, lines, warnings }: ReturnType<typeof assemble>, full = false): string {
  const t = jobTakeoff(job), amount = (id: string, part: boolean) => { if (part) { const x = t.parts.find(x => x.part.id === id)!; return x.shared ?? plural(x.part.count, x.part.unit); } const p = t.items.find(x => x.material.id === id); return !p ? 'nothing to buy' : p.shared ? p.shared : p.packs === null ? amountOf(p, 'need', job.units) : plural(p.packs, p.material.pack.kind); };
  const fresh = onceOnly(), check = (l: typeof lines[number]) => { const words = fresh(l.check); return words ? ` CHECK: ${words}` : ''; };
  // The other colors of a sealant are no choice: it goes by the grout.
  const swaps = (l: typeof lines[number]) => /^sealant/.test(l.role) ? [] : l.others.slice(0, 3);
  if (!full) {
    const settle = warnings.length ? ['TO SETTLE', ...warnings.map(w => `- ${w}`)] : [], none = lines.filter(l => !l.skipped && !l.product);
    return [`BUILD-UP with ${SYSTEM_NAMES[job.build!.system]}`, ...settle, ...none.length ? [`NOT IN THE CATALOG, so not on the buying list: ${none.map(l => `${l.does.toLowerCase()} (${l.role})`).join(', ')}.`] : [], ...settle.length || none.length ? ['', 'CHOSEN'] : [], ...lines.map(l => {
      if (l.skipped) return `- ${l.role}: left out`; if (!l.product) return `- ${l.role}: ${l.does}. NOT IN THE CATALOG. ${l.check}`;
      const words = inShort(fresh(l.why)), other = [...new Set(swaps(l).map(o => o.product))].filter(id => id !== l.product!.id).slice(0, 2);
      return `- ${l.role}: ${amount(l.id, l.part)} of ${l.product.maker} ${l.product.name}${l.item!.name !== l.product.name ? `, ${l.item!.name}` : ''}${l.item!.sku ? `, item ${l.item!.sku}` : ', no item number found'} (${l.product.id}). ${words}${check(l)}${other.length ? ` Or: ${other.join(', ')}.` : ''}`.trim();
    }), '', 'Other sizes and choices, where each thing goes and every reason: "full": true with "preview": true. The makers’ instructions and the local code decide.'].join('\n');
  }
  return [`BUILD-UP with ${SYSTEM_NAMES[job.build!.system]}`, ...lines.map(l => `- ${l.role}: ${l.does}, ${l.on.map(g => GROUP_WORDS[g].toLowerCase()).join(', ')}\n    ${l.skipped ? 'left out' : !l.product ? `NOT IN THE CATALOG. ${l.check}` : `${amount(l.id, l.part)} of ${l.product.maker} ${l.product.name}${l.item!.name !== l.product.name ? `, ${l.item!.name}` : ''}${l.item!.sku ? `, item ${l.item!.sku}` : ', no item number found'} (${l.product.id}). ${fresh(l.why)}${check(l)}`}${swaps(l).length ? `\n    Or: ${[...Map.groupBy(swaps(l), o => o.product)].map(([product, of]) => `${of.map((o, i) => { const at = i ? o.name.indexOf(', ') : -1; return at > 0 && of[0].name.startsWith(o.name.slice(0, at + 2)) ? o.name.slice(at + 2) : o.name; }).join(' / ')} (${product})`).join('; ')}${l.others.length > 3 ? `; and ${l.others.length - 3} more` : ''}` : ''}`),
    ...warnings.length ? ['', 'TO SETTLE', ...warnings.map(w => `- ${w}`)] : [], '', 'What each maker says about its product was read on the page named in the job. Which product goes where is this app’s reading of it: the makers’ instructions and the local code decide.'].join('\n');
}

/** The waterproofing of a job in words: what goes where, the strips and rolls or coats, what is sealed, and the order. */
export function waterproofed(job: Job): string {
  const p = wetOf(job), len = (n: number) => formatCut(n, job.units);
  if (!hasWet(p)) return 'No surface of this job gets wet or has a membrane. Mark one as wet with edit_job (surfaces/<id>/wet), then run build_up.';
  return ['WATERPROOFING', ...wetLines(job, p).map(t => `- ${t}`), ...p.problems.map(t => `- TO SETTLE: ${t}`), 'SURFACES', ...p.faces.map(x => `- ${x.face.id} (${x.face.name}): ${x.how === 'open' ? 'nothing chosen' : x.how === 'ready' ? `${x.by}, waterproof itself` : x.by}`),
    ...p.sheets.flatMap(s => [`STRIPS of ${s.material.name}, width x height as they hang`, ...stripRows(s).map(({ strip, roll }) => `- ${strip.label}: ${strip.face.name}, ${len(strip.size[0])} x ${len(strip.size[1])}, roll ${roll}${strip.cut ? ', cut to the drawing' : ''}`), ...s.rolls.map((r, i) => `Roll ${i + 1}: ${formatRun(r.used, job.units)} of ${formatRun(s.roll[0], job.units)} used.`)]),
    ...p.coats.flatMap(c => [`COATS of ${c.material.name}`, ...c.faces.map(f => `- ${f.face.name}: ${formatArea(f.area, job.units)}${f.litres === null ? '' : `, ${pailWords(f.litres / Math.max(1, c.rule.coats), job)} each coat`}`)]),
    ...p.runs.length ? ['CORNERS, EDGES AND SEAMS', ...runRows(p).map(r => `- ${r.label}: ${r.count > 1 ? `${r.count} x ` : ''}${runWords(r, job.units)}, ${r.where}, ${formatRun(r.length, job.units)}`)] : [], 'IN THIS ORDER', ...wetSteps(job, p).map((t, i) => `${i + 1}. ${t}`), ...p.rule?.source ? [`${p.rule.height} Read in: ${p.rule.source}.`] : [], ...WET_NOTES].join('\n');
}

/** Which kind of drawn glass each kind of ordered glass is. */
const GLASS_OF: Record<string, string> = { fixed: 'glass', door: 'glass-door', slider: 'glass-slider' };
/** Whether the ordered glass is seen in place of a ready door of another kind that is still in the job: the rule is that of `asOrdered` in view/scene.ts. */
const insteadOf = (o: GlassOpening) => !!o.typed?.use && !!o.use && !!GLASS_OF[o.use] && o.there.length > 0 && o.there.every(t => t.part && t.kind !== GLASS_OF[o.use!]) && !undrawn({ ...o, there: [] });
/** Glass made to measure: every opening with each size and where it comes from, and what is still to be asked. */
export function glassed(job: Job): string {
  const all = glassOpenings(job), ready = readyDoor(job); if (typeof all === 'string') return all;
  return [`GLASS MADE TO MEASURE, seen from the room, outside the ${all.every(o => o.tub) ? 'tub' : all.some(o => o.tub) ? 'shower or tub' : 'shower'}. ${GLASS_FIRST}`, ...ready ? [`A ready door is on the buying list: ${ready.name}. ${all.some(o => o.wanted) ? 'Leave it out with choose_fixtures (leave_out: ["shower-door"]) if the glass shop makes the door.' : 'So no glass is asked for, and there is no sheet for it.'}`] : [],
    ...all.flatMap(o => [`${o.id} (${o.name})${o.use === 'none' ? ': no glass here' : o.wanted ? '' : ': no glass asked for yet; say what “stands” there'}`, ...o.use === 'none' ? [] : [...glassRows(job, o).map(r => `- ${r.what}: ${r.size || 'NOT KNOWN'}${r.size && r.how ? ` (${HOW_WORDS[r.how]})` : ''}`), ...o.points.map(t => `- TO SETTLE: ${t}`), ...o.wanted ? [...woodWords(job, o).map(t => `- WOOD: ${t}`), `- IN 3D AND PICTURES: ${insteadOf(o) ? `drawn there, in these sizes, in place of ${o.there.map(t => t.name).join(' and ')} (${o.there.map(t => t.id).join(', ')}), which is of another kind and is still in the job` : o.there.length ? `${o.there.map(t => t.name).join(' and ')} (${o.there.map(t => t.id).join(', ')}), a thing of its own, is what is seen there` : undrawn(o) ? `NOT DRAWN, because this is not decided: ${undrawn(o)}` : 'drawn there, in these sizes'}`] : []]]),
    ...all.some(o => o.wanted) ? [WOOD_NOTE(job), `${GLASS_LAST}${all.some(o => o.wanted && o.tub) ? ` ${RIM_ASK}` : ''} The sheet for the shop is “glass-order” in what save_package writes, and is in the installer’s papers.`] : []].join('\n');
}
/** Floor warming: each warmed floor with its cable, where things are, and the order of work. */
export function warmed(job: Job): string {
  const plans = heatOf(job), cold = warmable(job).filter(s => !plans.some(p => p.surface.id === s.id));
  if (!plans.length && !cold.length) return 'This job has no dry indoor floor, and only those can be warmed here.';
  return [...plans.flatMap(p => { const b = bounds([p.surface.outline]), spot = ([x, y]: [number, number]) => `${formatCut(x - b.x0, job.units)} from the left, ${formatCut(y - b.y0, job.units)} up`; return [`FLOOR WARMING of ${p.surface.id} (${p.surface.name})`, ...heatFacts(job, p).map(([a, v]) => `- ${a}: ${v}`), `- Thermostat: ${p.heat.thermostat}, on the wall at ${spot(p.box)}`, `- Runs lie ${p.way === 'up' ? 'up and down' : 'across'}`,
    ...p.zones.map(z => `- Goes round ${z.name} (${z.kind}${z.keep ? '' : ', from the drawing'})`), ...heatProblems(job, p).map(t => `- TO SETTLE: ${t}`), 'IN THIS ORDER', ...heatSteps(job, p).map((t, i) => `${i + 1}. ${t}`)]; }), ...cold.length ? [`Not warmed: ${cold.map(s => `${s.id} (${s.name})`).join(', ')}.`] : [], ...plans.length ? heatNotes(plans) : []].join('\n');
}

/** Leveler for a low spot that was only named: a range, and not on the buying list. */
const bagged = (job: Job, x: ReturnType<typeof prepSums>[number]): string[] => { const spot = x.checks.some(c => c.id === 'flat' && c.state === 'fix') && x.worst === null ? lowSpotOf(job, x.surface) : null, n = spot && spotBags(job, catalog(), spot, x.prep.pour?.product); return n ? [`- Leveler for that spot, if self-leveler fills it: ${n.least === n.most ? plural(n.most, 'bag') : `${n.least} to ${n.most} bags`} of ${n.name}, waste included. The fewer when it falls evenly to its deepest point, the more when its bottom is flat. Not on the buying list: that takes heights.`] : []; };
/** The floor under the tile: what was found, what is poured, and the order of work. */
export function footed(job: Job): string {
  const all = prepSums(job), left = prepable(job).filter(s => !all.some(x => x.surface.id === s.id)), u = job.units;
  if (!all.length && !left.length) return 'This job has no dry indoor floor to look at.';
  return [...all.flatMap(x => [`THE FLOOR UNDER ${x.surface.id} (${x.surface.name}): ${prepLine(x)}.`, ...prepFacts(job, x).map(([a, b]) => `- ${a}: ${b}`), ...x.checks.map(c => `- ${{ fix: 'TO SETTLE', ask: 'TO LOOK AT', ok: 'FINE' }[c.state]}: ${c.title}${c.title.endsWith('?') ? '' : '.'} ${c.says}`), ...bagged(job, x),
    `- Marks every ${formatLength(x.prep.step, u)}: ${x.grid.ys.length} rows, up at ${x.grid.ys.map(y => formatCut(y - x.grid.ys[0], u)).join(', ')}; ${x.grid.xs.length} in each, from the left at ${x.grid.xs.map(v => formatCut(v - x.grid.xs[0], u)).join(', ')}`, 'IN THIS ORDER', ...prepSteps(job, x).map((t, i) => `${i + 1}. ${t}`)]), ...left.length ? [`Not looked at yet: ${left.map(s => `${s.id} (${s.name})`).join(', ')}.`] : [], ...all.length ? ['This is not an approval: someone qualified decides about the structure.', ...prepSources(all)] : []].join('\n');
}

/** Taking out the old, and which sizes of a scanned space still wait for the tape. */
export function renovated(job: Job): string {
  const s = tearoutOf(job), t = job.tearout, u = job.units, first = tapeFirst(job), sizes = (job.scans ?? []).map(x => `- ${x.id} (${x.name}): ${SIZES.map(k => `${k} ${(x.board && !x.taped.includes(k) ? formatCut : formatLength)(x[k], u)} ${x.taped.includes(k) ? 'by tape' : x.board && k !== 'height' ? 'worked out for the new board' : 'from the scan'}`).join(', ')}; ${x.board ? 'drawn to the new board' : 'drawn to the face of the old tile'}`), plans = boardPlans(job);
  return [...sizes.length ? ['SIZES', ...sizes, ...first ? [`TO SETTLE: ${first} Ask the user, then give “tape”.`] : []] : [],
    ...!s || !t ? ['TAKING OUT THE OLD: nothing listed. With “start” the walls and floors that will be tiled are listed as they probably are now.'] : [`TAKING OUT THE OLD: ${tearoutLine(job, s)} ${HAUL_WORDS[t.haul]}.`,
      ...s.rows.map(r => `- ${r.id} (${r.name}): ${oldWords(r)}, ${formatArea(r.now, u)}${r.surface ? '' : ' (typed)'}, ${formatLength(r.deep, u)} thick, ${r.kg === null ? 'weight not known' : `about ${weightWords(r.kg, u)}`}`), ...[...s.kept, ...s.out].map(x => `- ${x.name}${x.count > 1 ? ` × ${x.count}` : ''}: ${x.keep ? 'set aside and put back' : 'goes out'}`),
      ...s.unweighed.length ? [`Not in the weight, because it is not known: ${s.unweighed.join(', ')}.`] : [], ...s.warnings.map(w => `- TAKE CARE: ${w.text} (${w.source})`),
      ...s.gains.length ? [`HOW THE ROOM CHANGES (${GAIN_HEAD.slice(1).join('; ').toLowerCase()})`, ...s.gains.map(g => { const [name, now, open, done] = gainRow(job, g); return `- ${name}: ${[now, open, done].filter(Boolean).join('; ')}`; })] : [],
      ...plans.map(p => p.done ? `${p.scan.name} is drawn to the new board.` : `TO SETTLE: ${p.scan.name} ${p.scan.board ? 'is drawn to the new board by other thicknesses than those listed now' : 'is still drawn to the old tile'}. With “to_board”: “new” it is ${formatCut(p.width, u)} wide and ${formatCut(p.depth, u)} deep.`), 'IN THIS ORDER', ...tearoutSteps(t, s).map((x, i) => `${i + 1}. ${x}`), ...TEAROUT_NOTES]].join('\n');
}

/** What it takes to make the tiles of a print, and what is still to be asked. */
export function makingSaid(job: Job, id: string): string {
  const m = makingOf(job, together(job, job.prints!.find(p => p.id === id)!)[0]), told = makingInEstimate(job, m.p);
  return [`MAKING ITS TILES${m.work ? m.work.by === 'shop' ? ', by a shop' : ', by the user' : ''}: ${plural(m.tiles, 'tile')} on the wall${m.made > m.tiles ? `, ${m.made} made with tests and spares` : ''}.`, ...m.hands ? [`  By hand: ${hourWords(m.hands)}.`] : [], ...m.kiln ? [`  In the kiln: ${hourWords(m.kiln)}, day and night.`] : [],
    ...m.cost === null ? [] : [`  Cost: ${job.currency}${m.cost.toFixed(2)}${m.work!.by === 'self' && m.kiln ? ', without the firings (my_kiln)' : ''}. ${told === null ? 'Not in the estimate yet: “making”: {"to_estimate": true}.' : told === m.cost ? 'It is in the estimate.' : `The estimate still has ${job.currency}${told.toFixed(2)}: “making”: {"to_estimate": true}.`}`], ...m.missing.length ? [`  Still to ask the user, never to guess: ${m.missing.join('; ')}.`] : []].join('\n');
}

/** The work plan: the times as entered, then each day. */
export function planned(job: Job, plan: WorkPlan): string {
  const tasks = tasksOf(job), p = planDays(job, plan), shown = dated(plan, p), units = job.units, needs = job.supply ? needsOf(job) : [];
  if (!p.steps.length) return 'There is no work to plan yet. Lay the tile first.';
  return [daysLine(plan, p), ...planGaps(p).map(t => `- TO SETTLE: ${t}`), `TIMES (first day ${plan.start ?? 'not set'}, ${plan.hours} hours a day${plan.weekends ? ', weekends too' : ''})`,
    ...[...tasks].map(([t, amount]) => { const v = plan.times.find(x => x.task === t)?.value; return `- ${t} (${taskName(t, tasks)}${amount === null ? '' : `, ${formatArea(amount, units)}`}): ${v === undefined ? 'not entered' : `${TASK_WORDS[t].by === 'area' ? speedOf(v, units) : v} ${unitOf(t, units)}`}`; }),
    ...p.workshop.length ? ['DECORATED TILE, made beforehand (times with picture_on_tile “making” and my_kiln)', ...p.workshop.map(w => { const r = workshopRow(w, shown); return `- ${r.name}: ${r.begin}${r.time ? `, ${r.time}` : ''}. ${r.ready}.`; })] : [],
    'DAYS', ...p.days.flatMap(d => [`Day ${d.number}${d.date ? `, ${dayWords(d.date)}` : ''}: ${d.work.map(workWords).join('; ') || 'nothing to do on this job'}`, ...d.bring.length ? [`  bring: ${d.bring.map(b => `${b.name} (${b.amount})`).join('; ')}`] : [], ...notHere(job, d.bring.map(b => b.name), d.date, needs).map(t => `  NOT HERE YET: ${t}`), ...d.drying.map(w => `  dries: ${waitWords(w, shown, d.at)}. ${w.says} [${w.source}]`)]),
    ...((o: string) => o ? [o] : [])(offWords(shown, p)), ...((o: string[]) => o.length > 1 ? ['ORDER OF SETTING, as the corners ask for it', ...o] : [])(orderLines(job)), ...p.ready.length ? ['BEFORE WATER IN THE SHOWER', ...p.ready.map(w => `- ${w.says} [${w.source}]`)] : [], ...p.steam.length ? ['BEFORE STEAM IS TURNED ON', ...p.steam.map(w => `- ${w.says} [${w.source}]`)] : [], ...p.recess.length ? ['FLOORS LEVEL AT THE SHOWER ENTRANCE, before boards and tray (decisions go into build_up “entrance”)', ...p.recess.map(t => `- ${t}`)] : [], ...PLAN_NOTES].join('\n');
}

/** Spacers, clips and wedges: what is on the list, and what each layer takes. */
export function spacedOut(job: Job, /** Why nothing is counted though it was asked for. */ why: string[] = []): string {
  const on = spacingOf(job), lines = spacingLines(job), parts = liveParts(job).filter(p => p.counts?.tile), units = job.units;
  if (!lines.length) return 'This job has no tile laid in a pattern, so there is nothing to space or level.';
  return [...on ? ['SPACERS AND LEVELING CLIPS on the buying list', ...parts.map(p => `- ${partLine(p)}`), ...on.system === 'none' ? [] : [`Clips are for tile from ${formatLength(on.from, units)} long.`], ...spacingGaps(job).map(g => `- TO SETTLE: ${g}`)] : [why.length ? 'NOTHING ON THE BUYING LIST.' : 'No spacers or leveling clips are counted. Choose with “leveling”.', ...why.map(w => `- ${w}`)],
    `EACH LAYER, before waste${on ? '' : ', with spacers only'}`, ...lines.map(l => `- ${l}`), 'HOW IT IS COUNTED', ...spacingRules(startSpacing(job).system).map(r => `- ${r}`)].join('\n');
}

/** The boards of a job as someone would read them out: what to buy, each surface, each piece, and how the sheets are cut. */
export function boarded(job: Job): string {
  const plans = boardsOf(job), len = (n: number) => formatCut(n, job.units);
  if (!plans.length) return 'This job has no backer board. Run build_up with walls “studs”, or floor “wood” and a floor_board.';
  return plans.flatMap(plan => { const problems = boardProblems(plan, job.build?.studs ?? inches(16)), { whole } = sheetsApart(plan); return [`BOARD: ${plan.part.name}. ${planLine(job, plan)}.`, ...problems.map(p => `- TO SETTLE: ${p}`),
    ...plan.surfaces.map(x => `- ${x.surface.id} (${x.surface.name}): ${plural(x.pieces.length, 'piece')}, sheets ${x.way === 'across' ? 'lying' : 'standing'}${x.studs.length ? `, first ${x.joists ? `joist ${len(x.studs[0] - (x.joists === 'up' ? x.frame.x0 : x.frame.y0))} from the ${x.joists === 'up' ? 'left' : 'bottom'} of the drawing, seen from below` : `stud ${len(x.studs[0] - x.frame.x0)} from the left`}${x.first === null ? '' : ' of the bare framing'}` : ''}`), 'PIECES, width x height as they stand', ...pieceRows(job, plan).map(r => `- ${r.piece.label}: ${r.piece.surface.name}, ${len(r.piece.size[0])} x ${len(r.piece.size[1])}, sheet ${r.sheet}${r.about ? `; ${r.about}` : ''}`),
    ...whole.length ? [`Without a cut: ${whole.join(', ')}.`] : [], `Rules used: screws every ${plan.rule.wall} in on walls, ${plan.rule.floor} in on floors. ${plan.rule.says} ${plan.rule.layout}`]; }).concat(boardNotes(plans, workGroups(job).groups.has('curb'))).join('\n');
}

/** Other products first, each once and those in the metal that was taken before the rest, then the other finishes of the one that was taken. */
const swapsFor = (l: FixturePlan['lines'][number], full: boolean): string => {
  const other = [...new Map(l.others.filter(o => o.product !== l.product?.id).toReversed().map(o => [o.product, o])).values()].reverse(), metal = familyOf(l.finish), fits = (o: { name: string }) => metal !== null && o.name.split(', ').some(w => familyOf(w) === metal), near = [...other.filter(fits), ...other.filter(o => !fits(o))].slice(0, 4), same = l.others.filter(o => o.product === l.product?.id).slice(0, 5);
  if (!full) { const two = near.slice(0, 2), like = same.filter(o => metal !== null && familyOf(o.name.split(', ').at(-1)!) === metal).slice(0, 3); return `${two.length ? `\n    others: ${two.map(o => `${o.product} / ${o.item} (${o.name.split(', ').at(-1)})`).join('; ')}` : ''}${like.length ? `${two.length ? ';' : '\n   '} also as item ${like.map(o => o.item).join(', ')}` : ''}`; }
  return `${near.length ? `\n    others: ${near.map(o => `${o.product} / ${o.item} (${o.name})`).join('; ')}` : ''}${same.length ? `\n    also as item ${same.map(o => `${o.item} (${o.name.split(', ').at(-1)})`).join(', ')}` : ''}`;
};
/** The fixtures that were chosen, each with its reason, what to check, and others to swap in; then where the holes are. */
export function fitted({ job, lines, warnings, notes, more }: FixturePlan, full = false): string {
  const problems = fixtureProblems(job), rows = schedule(job);
  if (!full) {
    const settle = [...warnings, ...problems.map(x => x.text)], where = rows.filter(r => r.where || r.depth), from = (s: string) => s.replace(/, https?:\/\/\S+?(?=, read |$)/, '').replace(/ \((?:hosted by )[^)]*\)/, '').replace(/, read \S+$/, '');
    return [...settle.length ? ['TO SETTLE', ...settle.map(x => `- ${x}`), ''] : [], ...lines.map(l => `- ${l.slot}: ${l.does}\n    ${l.inBox ? `in the box of ${l.inBox}` : l.skipped ? 'left out' : !l.product ? `NOTHING FOUND. ${l.check}` : `${l.product.maker} ${l.product.name}, ${l.finish}, ${l.item!.sku ? `item ${l.item!.sku}` : 'no item number found'} (${l.product.id}).${l.check ? ` CHECK: ${l.check}` : ''} Read: ${from(l.source)}`}${l.inBox || l.skipped ? '' : swapsFor(l, false)}`),
      ...where.length ? ['', 'WHERE', ...where.map(r => `- ${r.slot}: ${[r.where, r.hole && `hole ${r.hole}`, r.depth && `depth from the finished tile ${r.depth}`].filter(Boolean).join('. ')}`)] : [], ...notes.length ? ['', ...notes] : [],
      ...more.length ? ['', `Can be added: ${more.join(', ')}. Finishes: ${Object.keys(FAMILIES).join(', ')}. The makers’ notes for the plumber, every reason and more choices: "full": true with "preview": true.`] : []].join('\n');
  }
  return [...lines.map(l => `- ${l.slot}: ${l.does}\n    ${l.inBox ? `in the box of ${l.inBox}` : l.skipped ? 'left out' : !l.product ? `NOTHING FOUND. ${l.check}` : `${l.product.maker} ${l.product.name}, ${l.finish}, ${l.item!.sku ? `item ${l.item!.sku}` : 'no item number found'} (${l.product.id}). ${l.why}${l.check ? ` CHECK: ${l.check}` : ''} Read: ${l.source.replace(/, https?:\/\/\S+?(?=, read |$)/, '')}`}${swapsFor(l, true)}`),
    ...rows.some(r => r.where || r.depth || r.notes) ? ['', 'WHERE', ...rows.filter(r => r.where || r.depth || r.notes).map(r => `- ${r.slot}: ${[r.where, r.hole && `hole ${r.hole}`, r.depth && `depth from the finished tile ${r.depth}`, r.notes].filter(Boolean).join('. ')}`)] : [],
    ...notes.length ? ['', ...notes] : [], ...warnings.length || problems.length ? ['', 'TO SETTLE', ...warnings.map(x => `- ${x}`), ...problems.map(x => `- ${x.text}`)] : [], ...more.length ? ['', `Can be added: ${more.map(s => `${s} (${SLOTS[s].does.toLowerCase()})`).join(', ')}. Finishes: ${Object.entries(FAMILIES).map(([k, v]) => `${k} (${v.toLowerCase()})`).join(', ')}.`] : []].join('\n');
}

/** The designs of a job side by side: price, what each is made of, and how they differ in size. */
/** What a job really took and brought in, and what the next one could learn from it. */
export function resulted(job: Job, goal: number | null): string {
  const r = resultOf(job, goal), s = job.spent, cash = (n: number) => `${n < 0 ? '−' : ''}${money(Math.abs(n), job.currency)}`, h = (n: number) => `${+n.toFixed(2)} h`, u = job.units;
  return [r.perHour === null ? 'What an hour brought in cannot be told yet.' : `${r.finished ? 'An hour of work brought in' : 'So far an hour of work brings in'} ${cash(r.perHour)}${goal === null ? '' : `; it should be ${cash(goal)}, so the job is ${cash(Math.abs(r.short!))} ${r.short! > 0 ? 'SHORT' : 'over'}`}.`, ...goal === null ? ['Nobody has said yet what an hour has to bring in (hour_should_bring).'] : [], ...r.notes.map(n => `- NOTE: ${n}`),
    `MONEY, without the client’s tax: ${r.income === null ? 'nothing priced' : `${cash(r.income)} ${r.agreed ? 'agreed' : 'by the estimate'}`}; materials ${cash(r.materials.paid ?? r.materials.planned)} ${r.materials.paid === null ? 'by the buying list' : `paid, ${cash(r.materials.planned)} by the buying list`}${r.credits.got || r.credits.awaited ? `; credits for returns ${cash(r.credits.got)}${r.credits.awaited ? ` (${[r.credits.expected ? cash(r.credits.expected) : '', r.credits.got ? 'more' : '', 'awaited, NOT counted'].filter(Boolean).join(' ')})` : ''}` : ''}; other costs ${cash(r.other)}; left for the work ${r.left === null ? 'not known' : cash(r.left)}; ${h(r.hours)} of all people together.`,
    'WORK (hours each task took; a task can be given to “hours” by its id)', ...r.did.map(d => `- ${d.task ?? 'other'} (${d.name}${d.amount === null ? '' : `, ${formatArea(d.amount, u)}`}): ${d.crew ? `${h(d.crew)} of work, ${h(d.people)} of all people` : 'no hours yet'}${d.planned === null ? '' : `, planned ${h(d.planned)}`}${d.speed === null ? '' : `. ${speedOf(d.speed, u)} ${unitOf(d.task!, u)}${d.plannedSpeed === null ? '' : `, planned ${speedOf(d.plannedSpeed, u)}`}`}`),
    ...r.stages.length ? ['EARNED BY', ...r.stages.map(x => `- ${x.name}: charged ${cash(x.charged)}, ${h(x.people)}${x.perHour === null ? '' : `, ${cash(x.perHour)} an hour`}`)] : [], ...r.unplaced.length ? [`Charged, but not placed with any work: ${r.unplaced.join(', ')}.`] : [],
    ...r.rates.length ? [`RATES that would bring in ${cash(goal!)} an hour`, ...r.rates.map(x => `- ${x.labor.of} (${x.labor.text}): ${cash(x.needed)} a ${x.per} instead of ${cash(x.labor.rate!)}`)] : [],
    ...r.leftovers.length ? ['LEFT OVER', ...r.leftovers.map(x => `- ${x.material} (${x.name}): ${x.count} ${x.unit} left of ${x.bought ?? 'an unknown number'}${x.typed ? ' bought' : ' on the buying list'}${x.beyond === null ? '' : `, ${x.beyond.toFixed(1)}% used beyond the drawing`}${x.back ? `, ${x.back} went back to the supplier` : ''}`)] : [], ...r.waste === null ? [] : [`Tile took ${r.waste.toFixed(1)}% beyond a whole tile for every cut; the job allowed ${job.rules.wastePercent}%.`],
    ...s?.hours.length || s?.receipts.length ? ['WRITTEN DOWN', ...(s.hours).map(x => `- ${x.id}: ${x.on}, ${x.task ?? 'other'}, ${x.people} × ${h(x.hours)}${x.note ? `, ${x.note}` : ''}`), ...s.receipts.map(x => `- ${x.id}: ${x.on}, ${x.kind}, ${cash(x.amount)}${x.from ? `, ${x.from}` : ''}${x.text ? `, ${x.text}` : ''}`)] : []].join('\n');
}
/** What is billed of the agreed total, and paid. */
export function billed(job: Job): string {
  const a = account(job), day = dayOf(new Date()), cash = (n: number) => `${n < 0 ? '−' : ''}${money(Math.abs(n), job.currency)}`, loose = unbilledOrders(job);
  return [a.agreed === null ? 'No price is agreed with the client yet (a person records that, under Client), so only amounts of your own can be billed.' : `Agreed in all: ${cash(a.agreed)}. Billed: ${cash(a.billed)}. Still to be billed: ${cash(a.left!)}. Paid: ${cash(a.paid)}. Billed and not paid: ${cash(a.open)}.`,
    ...(job.bills ?? []).map(b => { const s = billState(b, day); return `- ${b.name}, ${b.on}: ${b.text}, ${cash(b.amount)}${b.tax ? ` with ${cash(b.tax)} tax` : ''}; ${s === 'paid' ? b.amount < 0 ? 'credit' : 'paid' : `${cash(openOn(b))} open${b.due ? `, due ${b.due}${s === 'late' ? ', LATE' : ''}` : ''}`}`; }),
    ...loose.length ? [`Agreed and not billed by name: ${loose.map(o => `change order ${o.number}, ${cash(o.amount)} (${o.id})`).join('; ')}. It is part of what is still to be billed.`] : [], ...!job.bills?.length && depositOf(job) ? [`The offer they agreed to asks for ${depositOf(job)}% when the work is agreed: kind “deposit”.`] : []].join('\n');
}

/** What was agreed with the client, what waits for their answer, and what differs since. */
export function ordered(job: Job): string {
  const a = agreedOf(job); if (!a) return 'The client has not agreed to anything yet, so there is nothing to change: until then, edit the job and send the proposal again. Only a person records an approval, in the app under Client.';
  const cash = (n: number) => money(n, job.currency), plus = (n: number) => signed(n, job.currency), w = a.waiting, d = draft(job, w?.hold ?? true, w?.extras ?? [])!, behind = !!w && isBehind(w, d);
  const cost = (c: { lines: Order['lines']; tax: number; amount: number }, extras: Order['extras']) => [...c.lines.map(l => `    ${l.text}${l.detail ? ` (${l.detail})` : ''}: ${plus(l.amount)}`), ...extras.map(x => `    ${x.text}: ${plus(x.amount)}`), ...c.tax ? [`    Tax: ${plus(c.tax)}`] : [], `    This change: ${plus(c.amount)}`];
  const settle = [...d.cost.missing.length ? [`No price is entered, so it is not in this change: ${d.cost.missing.join(', ')}.`] : [], ...d.hints, ...d.held.length ? [`Counted at the agreed prices, not today’s: ${d.held.join('; ')}.`] : [], ...d.days.days === null ? [`Days later: not known. ${d.days.why}`] : []];
  return [`${a.contract.by} agreed on ${a.contract.on}${a.contract.total === null ? ', without a price' : `: ${cash(a.contract.total)}`}.`, ...a.orders.map(o => `Change order ${o.number}${o.title ? ` “${o.title}”` : ''}, ${o.on}: ${plus(o.amount)}, ${o.state === 'waiting' ? 'WAITING for their answer' : `${o.state} by ${o.settled?.by ?? 'the client'} on ${o.settled?.on ?? o.on}`}`), ...a.total === null ? [] : [`Agreed in all: ${cash(a.total)}.`],
    ...w ? ['', `CHANGE ORDER ${w.number} says:`, ...w.changes.map(c => `  - ${c}`), ...cost(w, w.extras), ...w.days === null ? [] : [`    ${dayWordsOf(w.days)}`], ...behind ? ['The job was changed after this was written: use “write” to bring it up to date before the client sees it.'] : []]
      : d.nothing ? ['Nothing differs from what was agreed.'] : ['', 'CHANGED SINCE, and not written down yet:', ...d.changes.map(c => `  - ${c}`), ...cost(d.cost, []), ...d.days.days === null ? [] : [`    ${dayWordsOf(d.days.days)}`]],
    ...!d.nothing && settle.length ? ['', 'TO SETTLE:', ...settle.map(x => `- ${x}`)] : []].join('\n');
}

/** `full`: ids of the designs told in full, the others in one line; left out, all are. */
export function compared(job: Job, full?: readonly string[]): string {
  const all = designs(job), open = all.find(d => d.open)!, cash = (n: number) => money(n, job.currency);
  return all.map((d, i) => { const p = priceOf(d.job), own = job.choices?.[i].lines ?? [], apart = d.open ? [] : sizesApart(job, d.job);
    if (full && job.choices && !full.includes(d.id)) return `${d.letter}. “${d.name}” (id ${d.id})${d.open ? ', OPEN' : ''}${d.shown ? '' : ', not on the proposal'}: ${p.total ? cash(p.total) : 'no price yet'}${traits(d.job).slice(0, 1).map(t => `; ${t.what}: ${t.is}`).join('')}${apart.length ? `; DRAWN IN ANOTHER SIZE than ${open.letter} (same_sizes)` : ''}`;
    return [`${d.letter}. “${d.name}”${d.id ? ` (id ${d.id})` : ''}${d.open && d.id ? ', OPEN: every other tool works on this one' : ''}${d.shown ? '' : ', not on the proposal'}: ${p.total ? cash(p.total) : 'no price yet'}${p.missing.length ? `, without ${p.missing.length} things that have no price` : ''}`,
      ...traits(d.job).map(t => `    ${t.what}: ${t.is}`), ...own.map(l => `    Only in this one: ${l.text}, ${cash(l.amount)}`), ...d.note ? [`    For the client: ${d.note}`] : [], ...apart.length ? [`    Drawn in another size than ${open.letter}: ${apart.join(', ')}. If that is not meant, use same_sizes.`] : []].join('\n'); }).concat(saidWords(job) ?? []).join('\n');
}

/** The recipe without the notes it keeps for itself among its shapes: where col and row were counted from (compose.ts). */
export const recipeShown = (r: Recipe): Recipe => { const { shapes, ...rest } = r, own = Object.entries(shapes ?? {}).filter(([k]) => !COUNTED.test(k)); return own.length ? { ...rest, shapes: Object.fromEntries(own) as Recipe['shapes'] } : rest; };
export const recipeLine = (r: Recipe): string => { const shapes = Object.keys(recipeShown(r).shapes ?? {}); return `- over ${r.surfaces.join(', ')}${r.along?.length ? ` with ${r.along.join(', ')}` : ''}, in ${r.unit === 1 ? 'mm' : 'inches'}: ${JSON.stringify({ ...r.tiles ? { tiles: r.tiles } : {}, ...shapes.length ? { shapes } : {}, ...r.paint.length ? { paint: r.paint } : {}, ...r.turn ? { turn: r.turn } : {} })}`; };
/** All a customer brought, with what is still open of it. */
const wished = (job: Job): string[] => { const w = job.wishes, line = wishLine(job); return w && line ? [line, ...w.picks.filter(p => p.state === 'open').map(p => `- open: ${p.id} “${p.said}”. ${p.tiles.length ? `It could be ${p.tiles.map(t => `${t.name} (item ${t.item})`).join(', or ')}. ` : ''}${p.note} Settle it with start_session, “settle”.`), ...w.sizes ? [`Sizes as said: “${w.sizes}”.`] : [], ...w.assumed?.length ? [`Assumed at the start, not said: ${w.assumed.join('; ')}.`] : []] : []; };
export function summary(job: Job): string {
  const used = new Set(job.layers.flatMap(l => [...cutFrom(l), l.grout, l.mortar])), lines = [
    `${job.name} (id ${job.id})${job.client ? `, for ${job.client}` : ''}${job.po ? `, PO ${job.po}` : ''}. Units: ${job.units}. ${plural(job.surfaces.length, 'surface')}.`, ...job.choices ? [`One of ${job.choices.length} designs to choose from. Open is ${openName(job)!.letter}. “${openName(job)!.name}”, and this is that one. See the tool choices${job.choices.some(c => c.said) ? ', which also tells what the customer said of each' : ''}.`] : [], ...job.notes ? [`Notes: ${job.notes}`] : [], ...wished(job), '', 'SURFACES'];
  const said = new Map<string, string>(); // the same tile on the next wall
  const layer = (l: Layer): string => { const line = layerLine(job, l), what = line.slice(line.indexOf('): ') + 3), had = said.get(what); if (what.length < 60) return line; if (had) return `${line.slice(0, line.indexOf('): ') + 3)}the same as ${had}`; said.set(what, l.id); return line; };
  for (const s of job.surfaces) {
    lines.push(`- ${s.id} “${s.name}”: ${s.type}, ${boxOf(job, s.outline)}${s.wet ? ', wet' : ''}${s.outdoors ? ', outdoors' : ''}${s.waterproofing ? `, waterproofed with ${nameOf(job, s.waterproofing)}` : ''}`);
    for (const o of s.openings) { const r = roundOf(o); lines.push(`    opening ${o.id} (${o.type}): ${r ? `${r.square ? 'square' : 'round'}, ${formatLength(r.d, job.units)} wide` : boxOf(job, o.outline)}, ${at(job, o.outline)}`); }
    for (const x of doorsOf(s)) lines.push(`    doorway ${x.door.id} “${x.door.name}” in side ${x.side.side + 1}: ${formatLength(x.door.width, job.units)} wide; ${doorWords(job, x).text}`);
    const own = job.layers.filter(l => l.surface === s.id);
    if (!own.length) lines[lines.length - 1] += s.openings.length || doorsOf(s).length ? '\n    nothing laid yet' : '; nothing laid yet';
    for (const l of own) lines.push(`    layer ${layer(l)}`, ...l.type === 'field' ? printsOn(job, l.id).map(p => `      on its face: ${p.id} “${p.name}”${p.layers[0] === l.id ? '' : ', running on from another surface'}, ${methodOf(p)?.name ?? 'how it is made is not chosen'} (picture_on_tile)`) : []);
  }
  if (!job.surfaces.length) lines.push('none yet: use add_space');
  if (job.composed?.length) lines.push('', 'COMPOSED, tile by tile. After a change to the tile or the walls: compose with again: true; to change one part, give only that part', ...job.composed.map(recipeLine));
  // What no layer uses may still be a trim, a membrane or a sealant. The rest are only named: a new job brings nine of them.
  const text = JSON.stringify([job.surfaces, job.build ?? null, job.composed ?? null]), idle = job.materials.filter(m => !used.has(m.id) && !m.product && !m.sku && !text.includes(JSON.stringify(m.id)));
  lines.push('', 'MATERIALS (* in use)', ...job.materials.filter(m => !idle.includes(m)).map(m => `${used.has(m.id) ? '*' : '-'} ${materialLine(job, m)}`), ...idle.length ? [`- not used by anything yet: ${idle.map(m => m.id).join(', ')} (all of one: “item”: "materials/${idle[0].id}")`] : []);
  if (job.parts.length) lines.push('', 'PARTS, bought by the piece', ...liveParts(job).map(p => `- ${partLine(p)}`));
  if (job.things.length) lines.push('', 'IN THE ROOM, for pictures only', ...job.things.map(t => `- ${t.id} (${t.kind}): ${t.name}, ${t.size.map(n => formatLength(n, job.units, false)).join(' x ')} ${job.units}`));
  if (job.views.length) lines.push('', `SAVED VIEWS: ${job.views.map(v => `${v.id} “${v.name}”`).join(', ')}`);
  if (job.approvals.length) lines.push('', `APPROVED by ${job.approvals.map(a => `${a.by} on ${a.on}`).join(', ')}. A change to those surfaces makes the approval out of date${job.approvals.some(a => a.role === 'client') ? ', and after the client’s approval it needs a change order: see change_orders' : ''}.`);
  if (job.orders?.length) lines.push(`CHANGE ORDERS: ${job.orders.map(o => `${o.number}${o.title ? ` “${o.title}”` : ''} ${signed(o.amount, job.currency)} (${o.state === 'waiting' ? 'waiting for the client' : o.state})`).join(', ')}`);
  return lines.join('\n');
}

/** The kinds of point that a build-up settles, and how each is said. */
const SETTLED: [RegExp, (n: number) => string][] = [
  [/^No movement joint at/, n => `No movement joint on ${plural(n, 'surface')}`], [/^Cuts do not allow for the tile on the next surface/, n => `cuts that do not allow for the tile on the next surface on ${n}`], [/^Neither tile covers the edge/, n => `neither tile covers the edge of the other on ${n}`],
  [/^No mortar chosen for/, () => 'No mortar chosen'], [/^Gets wet, but no waterproofing chosen/, () => 'Gets wet, but no waterproofing chosen'],
];
/** What build_up settles in a job that has none yet. It is tried on a copy, so nothing is left out of the list that would still be there afterwards. */
function settledByBuild(job: Job, points: { surface: string; text: string }[]): Set<string> {
  const mine = points.flatMap(p => SETTLED.flatMap(([is]) => is.test(p.text) ? [{ ...p, is }] : [])), none = new Set<string>(); if (job.build || !mine.length) return none;
  try {
    const after = assemble({ ...job, surfaces: decideCorners(job) }, catalog(), startBuild(job)).job, gaps = jobTakeoff(after).gaps, left = (surface: string) => { const s = after.surfaces.find(s => s.id === surface); return s ? (f => [...f.wrong, ...f.later])(findings(after, s)) : gaps; };
    return new Set(mine.filter(p => !left(p.surface).some(t => p.is.test(t))).map(p => `${p.surface}/${p.text}`));
  } catch { return none; } // it cannot be built up as it is, so everything is listed
}

const NARROW = /^(\d+) cut pieces? (?:has|have) (a part narrower than .+) \(red\)\.$/, APART = /^(.*: its pattern does not meet that on )(.+?)(\. It is .+ apart in height at the corner\.)$/, NOT_KNOWN = /^Not known if .+ suits? wet areas\. Check /, NOT_CHECKED = /^Not checked against the real product: /;
/** What stands on many surfaces for one and the same reason, said once with every surface it is on. Nothing is dropped: each surface is named with its number. Gives what is left for each surface, too. */
function groupedBad(job: Job, all: { s: Surface; bad: string[] }[]): { rest: Map<string, string[]>; lines: string[]; many: number } {
  const rest = new Map(all.map(({ s, bad }) => [s.id, bad])), lines: string[] = [], narrow = Map.groupBy(all.flatMap(({ s, bad }) => bad.flatMap(t => { const m = NARROW.exec(t); return m ? [{ s, t, n: Number(m[1]), what: m[2] }] : []; })), x => x.what);
  for (const [what, on] of narrow) if (on.length > 2) {
    // A star or a scale is cut to a point or a shaving somewhere along every edge, so there a number without its whole says nothing.
    const shaped = on.every(({ s }) => job.layers.some(l => l.type === 'field' && l.surface === s.id && !l.region && !repeatOf(job, l))), cuts = shaped ? on.reduce((n, { s }) => n + (tryLayout(job, s).layout?.layers.flatMap(l => l.pieces).filter(p => p.cut).length ?? 0), 0) : 0;
    lines.push(`On ${on.length} surfaces`, `  PROBLEM: ${on.reduce((n, x) => n + x.n, 0)} cut pieces have ${what} (red): ${on.sort((a, b) => b.n - a.n).map(x => `${x.s.id} ${x.n}`).join(', ')}.${shaped ? ` That is of ${cuts} cuts: tile of this shape often leaves some along an edge, wherever it starts. move_tile with “largest”: "everywhere" finds the starts with the fewest.` : ''}`);
    for (const x of on) rest.set(x.s.id, rest.get(x.s.id)!.filter(t => t !== x.t));
  }
  for (const [id, bad] of rest) { const same = Map.groupBy(bad.filter(t => APART.test(t)), t => { const m = APART.exec(t)!; return m[1] + m[3]; }); for (const list of same.values()) if (list.length > 1) { const m = list.map(t => APART.exec(t)!), one = `${m[0][1]}${m.map(x => x[2]).join(' and ')}${m[0][3]}`; rest.set(id, rest.get(id)!.flatMap(t => t === list[0] ? [one] : list.includes(t) ? [] : [t])); } }
  return { rest, lines, many: lines.length / 2 };
}
/** Data sheets to look up, each material once, whichever surfaces it is on. */
function sheetsToCheck(job: Job, unsure: Map<string, string[]>): void {
  for (const [is, say] of [[NOT_KNOWN, (n: string[]) => `Not known if ${n.join(', ')} ${n.length > 1 ? 'suit' : 'suits'} wet areas. Check ${n.length > 1 ? 'their data sheets' : 'its data sheet'}.`], [NOT_CHECKED, (n: string[]) => `Not checked against the real product: ${n.join(', ')}.`]] as const) {
    const own = [...unsure].filter(([t]) => is.test(t)); if (own.length < 2) continue;
    // Names are looked for from the longest, so that one that begins like another is not counted for it.
    const names = new Set<string>(); for (const [t] of own) { let left = t; for (const n of [...new Set(job.materials.map(m => m.name))].sort((a, b) => b.length - a.length)) if (left.includes(n)) { names.add(n); left = left.replaceAll(n, ''); } }
    for (const [t] of own) unsure.delete(t); unsure.set(say([...names]), [...new Set(own.flatMap(([, on]) => on))]);
  }
}
const few = (all: string[]) => all.length > 3 ? `${all.slice(0, 3).join(', ')} and ${all.length - 3} more` : all.join(', ');
export function checked(job: Job): string {
  const all = job.surfaces.map(s => ({ s, f: findings(job, s) })), { gaps } = jobTakeoff(job), points = [...all.flatMap(({ s, f }) => [...f.later, ...f.wrong].map(text => ({ surface: s.id, text }))), ...gaps.map(text => ({ surface: '', text }))], settled = settledByBuild(job, points), first = points.filter(p => settled.has(`${p.surface}/${p.text}`));
  const lines: string[] = [], unsure = new Map<string, string[]>(), bareOnes: string[] = [];
  let wrong = 0; const one = groupedBad(job, all.map(({ s, f }) => ({ s, bad: [...f.wrong, ...f.later].filter(t => !settled.has(`${s.id}/${t}`)) })));
  if (first.length) lines.push(`The layers behind the tile are not worked out yet: run build_up; it settles ${plural(first.length, 'point')} (${SETTLED.flatMap(([is, say]) => { const n = first.filter(p => is.test(p.text)).length; return n ? [say(n)] : []; }).join('; ')}).`);
  for (const { s, f } of all) {
    const bare = !job.layers.some(l => l.surface === s.id), bad = one.rest.get(s.id)!;
    wrong += bad.length;
    if (bad.length) lines.push(`${s.name} (${s.id})`, ...bad.map(x => `  PROBLEM: ${x}`));
    if (bare) bareOnes.push(s.id);
    for (const x of [...f.unsure, ...jointNotes(job, s, catalog().products)]) if (!f.later.length || !x.startsWith('The layers behind the tile')) unsure.set(x, [...unsure.get(x) ?? [], s.id]); // the same on many surfaces is said once
  }
  lines.push(...one.lines); wrong += one.many; sheetsToCheck(job, unsure);
  for (const { tile, on } of wallTileUnderfoot(job)) {
    const ids = on.map(s => s.id), pan = job.surfaces.filter(s => s.type === 'floor' && s.wet && !on.includes(s)).flatMap(s => job.layers.filter((l): l is FieldLayer => l.type === 'field' && l.surface === s.id && !l.region)).map(l => job.materials.find(m => m.id === l.material)!).find(m => m.floors === 'yes');
    lines.push(`WHAT TO DO: ${tile.name} is for walls only, and one steps or sits on ${ids.join(', ')}. ${pan && on.every(s => s.type !== 'floor') ? `Lay the tile of the shower floor there: lay_tile with {"surfaces": ${JSON.stringify(ids)}, "tile": "${pan.id}"}` : `Lay tile there that its maker allows on floors: find_products with "suits": ${on.some(s => s.wet) ? '["wet", "floors"]' : '["floors"]'}, then lay_tile with "surfaces": ${JSON.stringify(ids)}; or carry_idea, which chooses it to go with the walls`}.`);
  }
  // Doorways and the gaps for them in the base: one call mends all of a floor.
  for (const s of job.surfaces) { const off = baseGaps(job, s), again = off.find(x => x.again)?.again, high = again ? formatLength(again.height, job.units) : '', doors = off.filter(x => !x.again).map(x => x.wall.id); if (off.length) lines.push(`WHAT TO DO: ${doors.length ? `put the door into ${[...new Set(doors)].join(', ')} where the doorway of ${s.id} is (put_in_wall), then wall_base again` : `wall_base with ${JSON.stringify({ floor: s.id, tile: again!.tile, height: /^[\d.]/.test(high) ? high : `${again!.height} mm`, ...again!.without.length ? { without: again!.without } : {} })}: it lays the base again, open at every doorway of the floor`}.`); }
  if (bareOnes.length) lines.push(`Nothing is laid on: ${bareOnes.join(', ')}`);
  if (unsure.size) lines.push('To check', ...[...unsure].map(([x, on]) => `  ${x} (${on.length > 4 ? `${on.slice(0, 3).join(', ')} and ${on.length - 3} more` : on.join(', ')})`));
  const loose = fixtureProblems(job).filter(x => x.surface === null); wrong += loose.length;
  if (loose.length) lines.push('Fixtures', ...loose.map(x => `  PROBLEM: ${x.text}`));
  const missing = gaps.filter(g => !settled.has(`/${g}`));
  if (missing.length) lines.push('Missing from the buying list', ...missing.map(g => `  ${g}`));
  // “0 problems” is about the drawing. What nobody can order yet is said in the same breath, or it is read as finished.
  const fields = JSON.stringify(job.layers.flatMap(l => l.type === 'field' ? [l.joint ? l : { ...l, grout: '' }] : [])), made_up = job.materials.filter(m => !m.product && !m.sku && fields.includes(JSON.stringify(m.id))), open = [...first.length ? ['what goes behind the tile (build_up)'] : [], ...missing.length ? [`${plural(missing.length, 'thing')} missing from the buying list, below`] : [], ...made_up.length ? [`${few(made_up.map(m => m.id))} ${made_up.length === 1 ? 'is a stand-in, not a product' : 'are stand-ins, not products'} one can buy (find_products, change_look)`] : []], ready = open.length ? ` NOT READY TO ORDER: ${open.join('; ')}.` : '';
  return !job.surfaces.length ? 'The job has no surfaces yet.' : lines.length ? `${plural(wrong, 'problem')}.${ready}\n${lines.join('\n')}` : `Nothing found to correct.${ready}`;
}

/** How a program types in what the user pays. Only said where something on the list has no price. */
const TYPE_PRICES = 'To enter what the user pays: edit_job with {"at": "materials/<id>", "set": {"price": {"amount": 2.1, "per": "sqft"}}} (or per piece, pack, m2, ft, m), and {"at": "parts/<id>", "set": {"price": 14.5}} for one of a part; or price_lists. Ask for prices, never make one up.';
/** Tile that is counted under cabinets, so that somebody decides whether it goes there. */
function cabinetTile(job: Job): string[] {
  const under = tiledUnder(job); if (!under.length) return [];
  const [{ thing, floor, box: b }] = under, o = bounds([floor.outline]), len = (n: number) => `${job.units === 'in' ? +(n / 25.4).toFixed(3) : +n.toFixed(1)} ${job.units}`, cut = { at: `surfaces/${floor.id}/openings`, add: { name: thing.name, type: 'fixture', left: len(Math.max(b.x0, o.x0)), up: len(Math.max(b.y0, o.y0)), width: len(Math.min(b.x1, o.x1) - Math.max(b.x0, o.x0)), height: len(Math.min(b.y1, o.y1) - Math.max(b.y0, o.y0)) } };
  return [`ASK: tile, mat and mortar are counted under ${under.map(x => `${x.thing.name} (${formatArea(x.area, job.units)})`).join(', ')}. Where the tile stops at them instead, leave their place out of the floor: edit_job with ${JSON.stringify(cut)}.`];
}

export function buying(job: Job): string {
  const list = jobTakeoff(job), { items, parts, failed, gaps, undecided } = list, sum = sumOf(list);
  if (!items.length && !parts.length) return 'Nothing to buy yet: no surface has tile on it.';
  return [...tapeFirst(job) ? [`TO SETTLE: ${tapeFirst(job)}`] : [], `With ${job.rules.wastePercent}% waste:`, ...items.map(p => `- ${p.material.name}${madeBy(p.material) ? `, ${madeBy(p.material)}` : ''} (${p.material.id}, ${KIND_WORDS[p.material.type]}): uses ${amountOf(p, 'used', job.units)}, buy ${amountOf(p, 'need', job.units)}${p.shared ? `, ${p.shared}` : p.packs !== null ? ` = ${plural(p.packs, p.material.pack.kind)}` : ''}, ${p.cost === null ? 'cost not known' : money(p.cost, job.currency)}${p.material.verified ? '' : ' (not checked)'}${p.notes.length ? `. ${p.notes.join(' ')}` : ''}`),
    ...parts.map(({ part, cost, shared }) => `- ${partLine(part)}${shared ? `: ${shared}` : ''}, ${cost === null ? 'cost not known' : money(cost, job.currency)}`),
    sum.amount === null ? `${sum.label}.` : `${sum.label}: ${money(sum.amount, job.currency)}`,
    ...failed.length ? [`Not counted, because of a problem to fix first: ${failed.join(', ')}.`] : [], ...gaps, ...undecided ? [undecided] : [], ...cabinetTile(job), ...items.some(p => p.cost === null && !p.material.price) || parts.some(p => p.cost === null) ? [TYPE_PRICES] : [], leftOut(job)].join('\n');
}

/** A small area charged as whole boxes, at least two fifths more than is laid, said at the price. */
function wholeBoxes(job: Job): string[] {
  const own = jobTakeoff(job).items.flatMap(p => { const { type, pack, size, shape } = p.material, box = pack.area ?? (pack.pieces && shape === 'rectangle' ? pack.pieces * size[0] * size[1] : 0); return type === 'tile' && pack.kind === 'box' && p.packs && p.cost && box ? [{ p, box }] : []; }); if (!own.length) return [];
  const laid = new Map<string, number>(); for (const s of job.surfaces) for (const l of tryLayout(job, s).layout?.layers ?? []) for (const x of l.pieces) laid.set(x.material.id, (laid.get(x.material.id) ?? 0) + x.area);
  return own.flatMap(({ p, box }) => { const used = laid.get(p.material.id) ?? 0; return used && p.packs! * box > 1.4 * used ? [`  Charged by the whole box: ${p.material.name}, ${formatArea(used, job.units)} laid, ${plural(p.packs!, 'box')} of ${formatArea(box, job.units)}.`] : []; });
}
/** The price as it stands, with what every line is worked out from. */
export function priced(job: Job): string {
  const work = workIn(job), p = priceOf(job, work), cash = (n: number) => money(n, job.currency), { offer } = job;
  return ['The price for the client:', ...p.lines.map(l => `- ${l.text}${l.detail ? `, ${l.detail}` : ''}: ${cash(l.amount)}`), ...offer.materials ? [`  Materials cost ${cash(p.cost)}, with ${offer.markupPercent}% added.`, ...wholeBoxes(job)] : [], ...p.tax ? [`- Tax, ${offer.taxPercent}% on ${offer.taxOn}: ${cash(p.tax)}`] : [], p.total === 0 && p.missing.length ? 'No total yet: nothing in it has a price. Give the user no amount. If they only ask what it might cost, rough_price makes a range from the sizes and what they say tile and work cost.' : `Total: ${cash(p.total)}${p.deposit ? `, of which ${cash(p.deposit)} is due when agreed` : ''}`,
    ...p.options.map(o => `- Option, not in the total: ${o.text}${o.detail ? `, ${o.detail}` : ''}: ${cash(o.amount)}`), ...p.missing.length ? [`NOT IN THE PRICE YET: ${p.missing.join(', ')}.`, ...offer.materials && jobTakeoff(job).items.some(i => i.cost === null) ? [TYPE_PRICES] : []] : [], ...p.gaps,
    `Counted in the drawing: ${(Object.keys(work) as (keyof typeof work)[]).filter(k => work[k] > 0).map(k => { const per = usualUnit(k, job.units); return `${k} ${amountOfWork({ id: '', text: '', of: k, count: 0, per, rate: null, optional: false }, work)} ${PER_WORDS[per]}`; }).join(', ') || 'nothing'}.`].join('\n');
}

/** What was laid on a surface: how many tiles, cuts and narrow ones. */
export function laidLine(job: Job, layerId: string): string {
  const l = job.layers.find(x => x.id === layerId)!, s = job.surfaces.find(x => x.id === l.surface)!, laid = tryLayout(job, s), own = laid.layout?.layers.find(x => x.layer.id === layerId), f = findings(job, s, laid);
  if (!own) return `- ${s.name}: layer ${layerId} could not be laid out. ${laid.error}`;
  const bad = f.wrong.filter(w => !BUILD_SETTLES.test(w)), later = [...f.later, ...f.wrong.filter(w => BUILD_SETTLES.test(w))]; // what the next steps settle by themselves is no fault of the laying
  // Which outlets the narrow ones are at, so that one knows what to move the tile against.
  const at = (laid.layout ? narrowPieces(job, laid.layout) : []).filter(p => own.pieces.includes(p)).flatMap(p => { const b = bounds([p.shape.outer]), by = ('edgeJoint' in own.layer ? own.layer.edgeJoint : 0) + 1; return s.openings.filter(o => { const c = bounds([o.outline]); return o.type === 'outlet' && b.x0 < c.x1 + by && b.x1 > c.x0 - by && b.y0 < c.y1 + by && b.y1 > c.y0 - by; }); });
  const outlets = [...new Set(at)].map(o => `${o.id} ${at.filter(x => x === o).length}`);
  const edges = own.layer.type === 'field' ? cutsLine(job, edgeCuts(job, own.layer, own.room, own.pieces)) : '';
  const strips = own.layer.type === 'field' ? twoStrips(job, own.layer).map(x => { const way = x.axis ? 'up' : 'across', call = (how: string) => `move_tile with {"layer": "${layerId}", "${way}": "${how}"}`; return stripWords(x, job.units, { whole: `${call('full-first')}, or “full-last” for the cut at the other end`, middle: call('joint-centered') }); }) : [];
  return `- ${s.name}: layer ${layerId}, ${plural(own.pieces.length, 'tile')}, ${own.pieces.filter(p => p.cut).length} cut, ${formatArea(own.pieces.reduce((t, p) => t + p.area, 0), job.units)}${own.note ? `. ${own.note}` : ''}${own.about ? `. ${own.about}` : ''}${edges ? `\n    cuts at the edges: ${edges}` : ''}${strips.map(t => `\n    TO CHOOSE: ${t}`).join('')}${bad.length ? `\n    PROBLEM: ${bad.join('\n    PROBLEM: ')}` : ''}${outlets.length ? `\n    narrow pieces beside outlets: ${outlets.join(', ')}. move_tile with “fewest”, or “beside” with a side of one outlet, moves the rows` : ''}${later.length ? `\n    ${STILL_OPEN}` : ''}`;
}
/** Several layers laid at once. What holds for all of them, such as how stars are drawn, is said once below them. */
export function laidLines(job: Job, layers: string[]): string[] {
  const all = layers.map(id => laidLine(job, id)); if (all.length < 2) return all;
  const open = `\n    ${STILL_OPEN}`, abouts = new Set(layers.flatMap(id => { const l = job.layers.find(x => x.id === id)!; return tryLayout(job, job.surfaces.find(s => s.id === l.surface)!).layout?.layers.find(x => x.layer.id === id)?.about ?? []; })), said: string[] = []; let lines = all;
  for (const t of abouts) if (lines.filter(x => x.includes(`. ${t}`)).length > 1) { lines = lines.map(x => x.replace(`. ${t}`, '')); said.push(t); }
  if (lines.filter(x => x.includes(open)).length > 1) { lines = lines.map(x => x.replace(open, '')); said.push(`On these surfaces ${STILL_OPEN}.`); }
  return [...lines, ...said];
}
const STILL_OPEN = 'still open, as after every laying: which tile runs behind in the corners, and movement joints. build_up or set_behind_and_edges settles them; check_job lists them';
/** What is different about tile that is not flat, for the layers that were just laid: each tile and each thing to settle once, however many surfaces have it. */
export function raisedLaid(job: Job, layers: string[]): string[] {
  const on = job.surfaces.filter(s => raisedOn(job, s).length && job.layers.some(l => layers.includes(l.id) && l.surface === s.id)), notes = new Map<string, string[]>(); if (!on.length) return [];
  for (const s of on) for (const n of raisedNotes(job, s, tryLayout(job, s).layout)) notes.set(n, [...notes.get(n) ?? [], s.name]);
  return [...raisedSaid(job, [...new Set(on.flatMap(s => raisedOn(job, s)))]), ...[...notes].map(([n, at]) => `TO SETTLE (${at.length > 3 ? `${at.slice(0, 2).join(', ')} and ${at.length - 2} more` : at.join(', ')}): ${n}`)];
}
/** Joints narrower than the makers name, for the layers that were just laid: each once, however many surfaces have it. */
/** Steps between columns and rows of tile that formulas have to be fitted to, once for each pattern, and the tile in the middle where it is one surface. Bricks and squares say theirs when they are composed. */
export function stepsLaid(job: Job, layers: string[]): string[] {
  const all = Map.groupBy(job.layers.filter((l): l is FieldLayer => layers.includes(l.id) && l.type === 'field' && !l.region && !['grid', 'running-bond'].includes(l.pattern.type)), l => JSON.stringify([l.pattern, l.material, l.rotationDeg, l.joint])), unit = job.units === 'in' ? 25.4 : 1, n = (v: number) => +(v / unit).toFixed(2);
  return [...all.values()].flatMap(([l, ...more]) => {
    const words = stepsWords(job, l, unit); if (!words) return []; if (more.length) return [`${words} compose says which tile lies in the middle.`];
    const b = bounds([job.surfaces.find(s => s.id === l.surface)!.outline]), mid = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], own = layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id)!.pieces.filter(p => p.material.id === l.material).map(p => ({ p, at: middle(p.whole) })).sort((p, q) => Math.hypot(p.at[0] - mid[0], p.at[1] - mid[1]) - Math.hypot(q.at[0] - mid[0], q.at[1] - mid[1]))[0]; if (!own) return [words];
    const [row, col] = placeOf(l, own.p.tile); return [`${words} Nearest the middle (x ${n(mid[0] - b.x0)}, y ${n(mid[1] - b.y0)}): x ${n(own.at[0] - b.x0)}, y ${n(own.at[1] - b.y0)}, col ${col}, row ${row}.`];
  });
}
export const jointsLaid = (job: Job, layers: string[]): string[] => [...new Set(job.surfaces.flatMap(s => jointNotes(job, s, catalog().products, layers)))].map(n => `TO DECIDE: ${n}`);
/** The system warranties of the makers in a build-up, and whether the products chosen are on their lists. */
export const warrantied = (list: Judged[]): string => list.length ? `\n\nSYSTEM WARRANTIES (only the maker decides whether one applies):\n${list.map(j => `- ${j.doc.maker}, ${j.doc.title}, ${j.doc.length}: ${j.fits ? '' : 'NOT AS CHOSEN. '}${warrantyWords(j)}`).join('\n')}` : '';
/** The end of a job: what is missing, what was written down, and the makers' warranties. */
export function closed(job: Job, c: Closing): string {
  const { site } = job, name = (id: string) => job.materials.find(m => m.id === id)!.name, open = site.punch.filter(p => p.done === null), lots = usedIn(job).map(m => ({ m, lot: site.lots.filter(l => l.material === m.id && l.lot).map(l => l.lot).join(', ') })), missing = c.points.filter(p => !p.done);
  return [missing.length ? 'STILL MISSING for the closing file:' : 'Nothing is missing for the closing file.', ...missing.map(p => `- ${p.text}. ${p.why}`), '', 'MATERIALS AND LOTS:', ...lots.map(x => `- ${x.m.id} (${x.m.name}): ${x.lot || 'no lot yet'}`),
    ...testsOf(job).map(t => `Water test, filled ${t.on}, ${plural(t.hours, 'hour')}, ${t.surface ? job.surfaces.find(s => s.id === t.surface)!.name : 'the whole shower'}: ${t.tight ? 'the level held' : 'IT LOST WATER'}${t.by ? `, by ${t.by}` : ''}`),
    ...(site.spare ?? []).map(x => `Left with the client: ${name(x.material)}, ${x.amount}${x.note ? `, ${x.note}` : ''}`), ...open.map(p => `Open on the punch list: ${p.id}, ${p.text}`), ...site.closing?.finished ? [`Finished on ${site.closing.finished}.`] : [], ...site.closing?.promise.trim() ? [`The contractor’s own warranty: ${site.closing.promise.trim()}`] : []].join('\n')
    + (warrantied(c.warranties) || `\n\n${c.none}`) + (c.warranties.length ? `\n${c.warranties.map(j => `What ${j.doc.maker} asks for: ${j.doc.asks.join(' ')} Claim: ${j.doc.claim} ${j.doc.not.join(' ')} Read in ${j.doc.version}: ${j.doc.url}`).join('\n')}` : '');
}

/** Where a job stands on its way to the book: steps, what to ask the user, what they would approve, and the books that are there. */
export function approvalSaid(job: Job, needs: Need[], { issues, folder }: Shelf): string {
  const since = sinceYes(job), yes = since && !since.changes.length ? since.approval : null, last = newest(job, issues, yes), top = issues[0], ask = needs.filter(n => n.state !== 'done' && n.who === 'user'), mine = needs.filter(n => n.state !== 'done' && n.who === 'app');
  const priced = job.offer.showPrice && (job.offer.labor.length > 0 || job.offer.lines.length > 0), p = priced ? priceOf(job) : null, days = job.plan && planDays(job, job.plan);
  const used = new Map<string, string[]>(); for (const l of job.layers) { const on = job.surfaces.find(s => s.id === l.surface)!, s = on.name, /* a composed wall shows other tile than the one it was first laid in */ seen = l.type === 'field' && l.swaps.length ? tryLayout(job, on).layout?.layers.find(x => x.layer.id === l.id)?.pieces.map(p => p.material.id) : undefined; for (const id of seen?.length ? new Set(seen) : cutFrom(l)) used.set(id, [...used.get(id) ?? [], s]); }
  const file = (i: Issue) => i.files.map(f => `  - ${f.name} (${f.copy}, ${plural(f.pages, 'page')})`);
  return [
    `APPROVAL: ${!since ? 'not approved yet. Only the user can do it, on the page that “open” shows.' : yes ? `approved as it is now, by ${yes.by} on ${yes.on}.` : `OUT OF DATE. ${since.approval.by} approved an earlier version on ${since.approval.on}. Different now:`}`, ...(since?.changes ?? []).slice(0, 12).map(c => `- ${c}`),
    ...since && !yes && agreedOf(job)?.total != null ? ['A price was agreed on, so write the change with change_orders. Once the client says yes to it, the next book is made.'] : [],
    '', 'STEPS', ...needs.filter(n => n.state !== 'done').map(n => `- ${n.step}: ${n.state === 'missing' ? 'MISSING' : 'open'}. ${n.text}`), ...needs.some(n => n.state === 'done') ? [`- Done: ${needs.filter(n => n.state === 'done').map(n => n.step).join(', ')}.`] : [],
    ...mine.length && !yes ? ['', 'FOR YOU TO SETTLE', ...mine.map(n => `- ${n.step}, with ${n.tool}`)] : [],
    ...ask.length && !yes ? ['', 'ASK THE USER, in one go, what is open above. They may leave any of it open:', ...ask.map(n => `- ${n.step}, then ${n.tool}`)] : [],
    '', yes ? 'WHAT WAS APPROVED' : 'WHAT THEY WOULD APPROVE', `- ${job.name}${job.client ? `, for ${job.client}` : ''}: ${plural(job.surfaces.length, 'surface')}`, ...[...used].map(([id, on]) => `- ${job.materials.find(m => m.id === id)!.name}: ${[...new Set(on)].slice(0, 5).join(', ')}${new Set(on).size > 5 ? ` and ${new Set(on).size - 5} more` : ''}`),
    ...schedule(job).filter(r => !r.hidden).map(r => `- ${r.slot}: ${r.part.name}`), `- Price: ${p ? `${money(p.total, job.currency)}${p.missing.length ? `, with ${plural(p.missing.length, 'item')} left out for want of a price` : ''}` : 'none shown'}`, `- Days: ${days && !days.missing.length ? `${plural(days.days.length, 'day')} of work${job.plan!.start ? ` from ${job.plan!.start}` : ''}` : 'not planned'}`,
    '', 'BOOKS', ...!issues.length ? ['None yet. The first is made by itself when the design is approved.'] : [
      ...top.state === 'making' ? [`Book ${top.number} is being made now: ${top.files.length} of 4 copies are done. Ask again in half a minute.`] : top.state === 'failed' ? [`Book ${top.number} could not be made: ${top.problem} Try again with “make”.`] : [],
      ...last ? [`Book ${last.issue.number}, version ${last.issue.version}, approved by ${last.issue.by} on ${last.issue.on}, is ready${last.current ? '' : ', but OUT OF DATE: the design changed since'}. In ${folder}, folder ${last.issue.number}:`, ...file(last.issue)] : [], ...issues.filter(i => i.state === 'ready' && i !== last?.issue).map(i => `Older: book ${i.number}, version ${i.version}, ${i.on}.`)],
    ...yes && !issues.some(i => i.agreement === yes.id) ? ['The approved design has no book yet: “make” makes it.'] : [],
  ].join('\n');
}

/** From where to where each wall of a composition reaches in x, in its own unit. */
const wallsInX = (job: Job, r: Recipe): Map<string, [number, number]> => { let x = 0; return new Map(r.surfaces.flatMap(id => { const s = job.surfaces.find(s => s.id === id); if (!s) return []; const b = bounds([s.outline]), from = x; x += (b.x1 - b.x0) / r.unit; return [[id, [from, x]] as const]; })); };
const round = (n: number) => String(Math.round(n * 100) / 100);
/** Where x counts from, for whoever writes the next formula. */
export const xRuns = (job: Job, r: Recipe): string => { const all = [...wallsInX(job, r)]; return all.length > 1 ? `x runs on from wall to wall: ${all.map(([id, [a, b]]) => `${id} ${round(a)} to ${round(b)}`).join(', ')}.` : `x 0 is the left end of ${all[0]?.[0] ?? 'the wall'}.`; };
/** Walls of a composition that begin at another x since one of them was taken out, with what is to be done about it. */
export function xMoved(was: Job, now: Job): string[] {
  return (was.composed ?? []).flatMap(r => {
    const next = now.composed?.find(x => x.surfaces.length < r.surfaces.length && x.surfaces.every(id => r.surfaces.includes(id))); if (!next) return [];
    const a = wallsInX(was, r), b = wallsInX(now, next), moved = [...b].flatMap(([id, [to]]) => { const from = a.get(id)?.[0] ?? to; return Math.abs(from - to) > 0.01 ? [`${id} from x ${round(from)} to ${round(to)}`] : []; });
    return moved.length ? [`x is counted from the first wall that is left (${next.surfaces[0]}): ${moved.join(', ')}. Its shapes and formulas count as before, so the picture has moved: compose with them moved by the difference, or with again: true where that does not matter.`] : [`x still counts from ${next.surfaces[0]}. compose with again: true where the picture no longer meets.`];
  });
}
