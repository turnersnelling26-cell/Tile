// The user's own kiln: what goes on a shelf, how many loads a job takes, and in which order the firings come. Pure arithmetic. Everything about the kiln is typed by
// its owner: what is not filled in is named as missing and nothing is put in its place. What clay shrinks is worked out in make/clay.ts.
import { plural } from './words.ts';

export type Kiln = {
  name: string; /** Seen from above. */ shape: 'rect' | 'round' | null;
  /** Inside, in mm. A round one has a diameter in place of width and depth. */ width: number | null; depth: number | null; diameter: number | null; height: number | null;
  /** One layer of shelf, in mm: two half shelves side by side count as the round one they make. */ shelf: { width: number | null; depth: number | null; diameter: number | null; thick: number | null };
  /** The shortest posts at hand (mm), and how many layers of shelf there are. */ post: number | null; shelves: number | null;
  /** The highest cone on its plate, such as '6' or '05'. */ cone: string | null; control: 'manual' | 'sitter' | 'controller' | null; volts: number | null;
};
/** Every line still blank, to be filled in on the page My kiln. */
export const newKiln = (name = ''): Kiln => ({ name, shape: null, width: null, depth: null, diameter: null, height: null, shelf: { width: null, depth: null, diameter: null, thick: null }, post: null, shelves: null, cone: null, control: null, volts: null });

// ---- Cones ----

/** Orton's chart in °C, self supporting cones, regular, heated at 60 °C an hour over the last 100 °C. Another speed moves every number, and a witness cone beside the tile is what counts. */
export const CONE_CHART = { title: 'Temperature Equivalent Chart for Orton Pyrometric Cones (°C)', url: 'https://cdn.shopify.com/s/files/1/0010/1931/4239/files/wall_chart_degreeC.pdf', read: '2026-12-26', perHour: 60, words: 'Orton self supporting cones, heated at 60 °C (108 °F) an hour over the last 100 °C' };
/** From the coolest to the hottest. */
export const CONES: readonly (readonly [cone: string, celsius: number])[] = [
  ['022', 586], ['021', 600], ['020', 626], ['019', 678], ['018', 715], ['017', 738], ['016', 772], ['015', 791], ['014', 807], ['013', 837], ['012', 861], ['011', 875], ['010', 903],
  ['09', 920], ['08', 942], ['07', 976], ['06', 998], ['05.5', 1015], ['05', 1031], ['04', 1063], ['03', 1086], ['02', 1102], ['01', 1119],
  ['1', 1137], ['2', 1142], ['3', 1152], ['4', 1162], ['5', 1186], ['5.5', 1203], ['6', 1222], ['7', 1239], ['8', 1249], ['9', 1260], ['10', 1285],
];
const AT = new Map(CONES);
/** A cone as people type it: "cone 06", "^6", "05 1/2", "Δ04". The zero in front is part of its name: 06 is some 220 °C cooler than 6. */
const coneName = (cone: string) => cone.trim().toLowerCase().replace(/^(cone|\^|δ)\s*/, '').replace(/\s*(½|1\/2)$/, '.5');
export const coneCelsius = (cone: string): number | null => AT.get(coneName(cone)) ?? null;
/** The coolest and hottest of a range in words, such as '05 to 10', '019-018' or '6'. Null where a cone in it is not on the chart. */
export function coneRange(cones: string): [number, number] | null {
  const all = cones.split(/\s*(?:-|–|\/(?!2)|\bto\b)\s*/).map(coneCelsius);
  return all.length && all.every(c => c !== null) ? [Math.min(...all as number[]), Math.max(...all as number[])] : null;
}
/** Whether the kiln gets as hot as this cone. Null when its own highest cone is not filled in, or one of the two is not on the chart. */
export function reaches(kiln: Kiln, cone: string): boolean | null {
  const most = kiln.cone ? coneCelsius(kiln.cone) : null, need = coneRange(cone);
  return most === null || !need ? null : need[0] <= most;
}

// ---- Loading ----

export type Batch = { label: string; /** One tile as it goes into the kiln, in mm. */ width: number; height: number; thick?: number; /** Needed on the job, before spares. */ count: number };
/** Flat on the shelf, or standing or stacked in tile setters. How many a setter holds and how high it stands with them is typed by the user; so is its footprint, else the tile's own size is taken and that is said. */
export type Way = { kind: 'flat' } | { kind: 'setters'; tiles: number | null; height: number | null; footprint?: [number, number] };
export type ShelfLoad = { label: string; tiles: number };
export type LoadPlan = {
  /** What has to be filled in first. The plan is empty while anything stands here. */ missing: string[]; /** What cannot work as typed. */ problems: string[]; /** What to know about the numbers. */ notes: string[];
  sizes: { label: string; /** To fire, with spares. */ make: number; perShelf: number; shelves: number }[];
  shelvesPerLoad: number | null; loads: number | null; /** What goes into each load, shelf by shelf from the bottom. */ each: { tiles: number; shelves: ShelfLoad[] }[];
};

/** Skutt's advice on loading, taken over for every kiln: a post of an inch under the lowest shelf, and an inch free between a shelf and the wall. */
export const LOADING = { floorPost: 25.4, toWall: 25.4, source: 'https://skutt.com/?p=30494' };
const EPS = 1e-6;
/** So many of one length in a row, with a gap between two but none at the ends. */
const inRow = (length: number, one: number, gap: number) => Math.max(0, Math.floor((length + gap) / (one + gap) + EPS));

/** Tiles that lie side by side on a rectangular shelf: all one way in columns, and what is left at the side with tiles turned a quarter. */
export function onRect(width: number, depth: number, w: number, h: number, gap: number): number {
  const best = (w: number, h: number) => {
    const rows = inRow(depth, h, gap); let most = 0;
    for (let columns = rows ? inRow(width, w, gap) : 0; columns >= 0; columns--) {
      const left = width - columns * (w + gap); // the gap after the last column is needed only if something follows it
      most = Math.max(most, columns * rows + (left > 0 ? inRow(left, h, gap) * inRow(depth, w, gap) : 0));
    }
    return most;
  };
  return Math.max(best(w, h), best(h, w));
}

/** Tiles on a round shelf, in straight rows, each row pushed to where most fit. Rows are tried at every height where one of them just takes one tile more, which is where the best answer is. */
export function onCircle(diameter: number, w: number, h: number, gap: number): number {
  const r = diameter / 2;
  const best = (w: number, h: number) => {
    const row = (y: number) => { const far = Math.max(Math.abs(y), Math.abs(y + h)); return far > r + EPS ? 0 : inRow(2 * Math.sqrt(Math.max(0, r * r - far * far)), w, gap); };
    const starts: number[] = [-h / 2, gap / 2];
    for (let k = 1, span = w; span <= diameter + EPS; k++, span = k * w + (k - 1) * gap) { const edge = Math.sqrt(Math.max(0, r * r - span * span / 4)); starts.push(-edge, edge - h); }
    let most = 0;
    for (const start of starts) {
      let sum = 0, y = start; while (y - (h + gap) >= -r - EPS) y -= h + gap;
      for (; y + h <= r + EPS; y += h + gap) if (y >= -r - EPS) sum += row(y);
      most = Math.max(most, sum);
    }
    return most;
  };
  return Math.max(best(w, h), best(h, w));
}

/** What the kiln's page still has to say before a load can be worked out, in plain words. */
export function kilnMissing(k: Kiln): string[] {
  const out: string[] = [], need = (v: unknown, words: string) => { if (v === null) out.push(words); };
  need(k.shape, 'whether the kiln is round or has corners'); need(k.height, 'the height inside the kiln');
  if (k.shape === 'round') { need(k.diameter, 'the diameter inside the kiln'); need(k.shelf.diameter, 'the diameter of a shelf'); }
  if (k.shape === 'rect') { need(k.width, 'the width inside the kiln'); need(k.depth, 'the depth inside the kiln'); need(k.shelf.width, 'the width of a shelf'); need(k.shelf.depth, 'the depth of a shelf'); }
  need(k.shelf.thick, 'how thick a shelf is'); need(k.post, 'the shortest posts you have'); need(k.shelves, 'how many shelves you have');
  return out;
}

/** How many tiles go on a shelf and in a load, and how many loads the job takes. `spare` is a fraction: 0.1 makes one more for every ten. Every shelf takes one size, so a real load with sizes mixed can only be better. */
export function loadPlan(kiln: Kiln, tiles: Batch[], spare: number, way: Way, gap: number): LoadPlan {
  const plan: LoadPlan = { missing: kilnMissing(kiln), problems: [], notes: [], sizes: [], shelvesPerLoad: null, loads: null, each: [] };
  if (way.kind === 'setters') { if (way.tiles === null) plan.missing.push('how many tiles one setter holds'); if (way.height === null) plan.missing.push('how high a setter stands with its tiles in it'); }
  const wanted = tiles.filter(t => t.count > 0);
  if (!wanted.length) plan.missing.push('which tiles are to be fired, and how many');
  const typed = [kiln.width, kiln.depth, kiln.diameter, kiln.height, kiln.shelf.width, kiln.shelf.depth, kiln.shelf.diameter, kiln.shelf.thick, kiln.post, kiln.shelves, ...way.kind === 'setters' ? [way.tiles, way.height, ...way.footprint ?? []] : [], ...wanted.flatMap(t => [t.width, t.height])];
  if (typed.some(n => n !== null && !(n > 0))) plan.problems.push('A size or a number is zero or less.');
  if (!(spare >= 0) || !(gap >= 0)) plan.problems.push('Spares and the gap between tiles cannot be less than nothing.');
  if (plan.missing.length || plan.problems.length) return plan;

  const round = kiln.shape === 'round', { shelf } = kiln, thick = shelf.thick!, setter = way.kind === 'setters' ? way : null, stack = setter?.tiles ?? 1;
  const free = round ? (kiln.diameter! - shelf.diameter!) / 2 : Math.min(kiln.width! - shelf.width!, kiln.depth! - shelf.depth!) / 2;
  if (free < -EPS) plan.problems.push('The shelf is larger than the inside of the kiln.');
  else if (free < LOADING.toWall - EPS) plan.notes.push('The shelf comes nearer to the wall of the kiln than the 1 in Skutt advises.');
  // A layer is a shelf and the room over it. Posts come in fixed lengths, so where a setter is higher than the shortest post, longer ones are needed.
  const over = Math.max(kiln.post!, setter?.height ?? 0, ...setter ? [] : wanted.map(t => t.thick ?? 0)), layers = Math.max(0, Math.floor((kiln.height! - LOADING.floorPost) / (thick + over) + EPS)), perLoad = Math.min(kiln.shelves!, layers);
  if (over > kiln.post! + EPS) plan.notes.push(`Between shelves it needs posts of at least ${Math.ceil(over)} mm, longer than your shortest.`);
  if (!layers) plan.problems.push('Not even one shelf with its tiles fits under the lid.');
  else if (layers < kiln.shelves!) plan.notes.push(`Only ${layers} of your ${kiln.shelves} shelves fit in at this height.`);
  plan.notes.push('Skutt advises at least one heating element between any two shelves: check that against your posts, the elements are not in this plan.');
  if (setter && !setter.footprint) plan.notes.push('A setter is taken to be as large as its tile, because its own size is not filled in. Most are a little larger, so measure one.');
  for (const t of wanted) {
    const [w, h] = setter?.footprint ?? [t.width, t.height], spots = round ? onCircle(shelf.diameter!, w, h, gap) : onRect(shelf.width!, shelf.depth!, w, h, gap);
    const make = t.count + Math.ceil(+(t.count * spare).toFixed(6)), perShelf = spots * stack;
    if (!spots) plan.problems.push(`${t.label} does not fit on the shelf.`);
    plan.sizes.push({ label: t.label, make, perShelf, shelves: perShelf ? Math.ceil(make / perShelf) : 0 });
  }
  if (plan.problems.length) return plan;
  const full = plan.sizes.flatMap(s => Array.from({ length: s.shelves }, (_, i): ShelfLoad => ({ label: s.label, tiles: Math.min(s.perShelf, s.make - i * s.perShelf) })));
  for (let i = 0; i < full.length; i += perLoad) { const shelves = full.slice(i, i + perLoad); plan.each.push({ tiles: shelves.reduce((n, s) => n + s.tiles, 0), shelves }); }
  return { ...plan, shelvesPerLoad: perLoad, loads: plan.each.length };
}

/** The plan in one line, or what is still needed for it. */
export function loadLine(p: LoadPlan): string {
  if (p.missing.length) return `Still needed: ${p.missing.join(', ')}.`;
  if (p.problems.length) return p.problems.join(' ');
  return `${plural(p.each.reduce((n, l) => n + l.tiles, 0), 'tile')} in ${plural(p.loads!, 'load')}, ${plural(p.shelvesPerLoad!, 'shelf', 'shelves')} at a time.`;
}

// ---- Order, time and cost ----

export type Firing = { what: string; /** One cone or a range, as its maker gives it. */ cone: string | null; /** Where the maker gives degrees instead. */ celsius?: readonly [number, number] | null };
const hottest = (f: Firing): number | null => f.celsius ? f.celsius[1] : f.cone ? coneRange(f.cone)?.[1] ?? null : null;
/** Hottest first and coolest last, because a hotter firing afterwards would fire the finished color again. `firings` come in the order they are planned in; a warning says where that order goes wrong.
 *  Those without a temperature stand last and are named. Of a range the hottest end counts. */
export function firingOrder(firings: Firing[]): { order: Firing[]; warnings: string[] } {
  const known = firings.filter(f => hottest(f) !== null), blank = firings.filter(f => hottest(f) === null), warnings: string[] = [];
  known.forEach((f, i) => {
    const before = known.slice(0, i).filter(b => hottest(b)! < hottest(f)!);
    if (before.length) warnings.push(`${f.what} (${Math.round(hottest(f)!)} °C) is fired after ${before.map(b => `${b.what} (${Math.round(hottest(b)!)} °C)`).join(' and ')}, which is cooler: the hotter firing would fire that color again. Fire ${f.what} first.`);
  });
  for (const f of blank) warnings.push(`${f.what} has no cone or temperature yet: take it from the label of its maker.`);
  return { order: [...known.toSorted((a, b) => hottest(b)! - hottest(a)!), ...blank], warnings };
}

/** Days the kiln is busy, day and night: loads x firings x (hours to heat + hours to cool). Null until both times are typed. */
export function kilnDays(loads: number | null, firings: number, heat: number | null, cool: number | null): number | null {
  return loads === null || heat === null || cool === null ? null : loads * firings * (heat + cool) / 24;
}
/** What the firings cost, from the user's own price for one. Null without it. */
export const firingCost = (loads: number | null, firings: number, each: number | null): number | null => loads === null || each === null ? null : loads * firings * each;

/** What to keep to at the kiln, each from the page it was read on, 2026-12-26. */
export const KILN_CARE: { about: 'air' | 'dust' | 'lead' | 'loading' | 'cooling' | 'cones'; says: string; source: string }[] = [
  { about: 'air', says: 'Fumes and heat of the kiln go straight outdoors by an exhaust fan. Cadmium and selenium, which make bright reds and oranges, give off more fumes than most metals.', source: 'https://doh.wa.gov/node/17081' },
  { about: 'air', says: 'Decals are fired in a room with air to the outdoors, and the kiln stays well vented up to 1000 °F (535 °C) while their film burns off.', source: 'https://theceramicshop.com/Decal_Info/Ceramic_Firing_Instructions_MDA.pdf' },
  { about: 'dust', says: 'Glaze and clay dust is taken up with a HEPA vacuum or wet, never swept.', source: 'https://doh.wa.gov/node/17081' },
  { about: 'lead', says: 'A kiln that once fired lead glaze can put lead on lead-free ware. Ask what an older kiln was used for.', source: 'https://www.fda.gov/food/environmental-contaminants-food/questions-and-answers-lead-glazed-traditional-pottery' },
  { about: 'loading', says: 'Tile stays 1 in from heating elements, walls and the sensor. Unglazed pieces may touch each other.', source: 'https://ceramicartsnetwork.org/daily/article/Ten-Basics-of-Firing-Electric-Kilns' },
  { about: 'loading', says: 'Leave 1 in or more between a shelf and the wall, and 2 in all round the tip of the thermocouple.', source: LOADING.source },
  { about: 'cooling', says: 'Open the kiln only when it is down to room temperature: tile can break from the shock.', source: 'https://ceramicartsnetwork.org/daily/article/Ten-Basics-of-Firing-Electric-Kilns' },
  { about: 'cones', says: 'Set witness cones beside the tile about 2 in from the edge of the shelf, in the same place every time: they show the heat the tile really had.', source: LOADING.source },
];
