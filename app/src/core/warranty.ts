// What the makers' system warranties ask for, held against what the job is made of. Each was read in the maker's own document, named with its date and link.
// It says which lists the products are on, never that a warranty applies: that is for the maker to decide, from the document in force on the day of the purchase.
import { liveParts } from './amounts.ts';
import type { Kind, Product } from './catalog.ts';
import { cutFrom, settingOf, type Job, type Material, type Part } from './job.ts';
import type { Catalog } from './products.ts';

export type Role = 'mortar' | 'grout' | 'waterproofing' | 'parts' | 'mat' | 'floor' | 'sealant' | 'board';
export const ROLE_NAMES: Record<Role, string> = { mortar: 'Mortar', grout: 'Grout', waterproofing: 'Waterproofing', parts: 'Shower parts', mat: 'Mat under the tile', floor: 'Self-leveler, bed and primer', sealant: 'Sealant', board: 'Backer board' };
export type WarrantyDoc = {
  id: string; maker: string; title: string; /** How long it runs, and from when. */ length: string; /** Its number and date, as printed. */ version: string; url: string; /** Published by a seller, because the maker's own site refuses automated readers. */ seller: boolean;
  /** What has to come from its list for the whole to count, by product of the catalog. */ lists: Partial<Record<Role, string[]>>;
  /** Named in the document, but a product of another maker there does not break its rule as far as we can tell: the maker has to be asked. */ ask: Role[];
  /** In our own words, with nothing added. */ asks: string[]; claim: string; to: string; not: string[];
};
export const READ_ON = '2026-12-25';

const CUSTOM_LONG = ['custom-megalite', 'custom-flexbond', 'custom-glass-tile-mortar', 'custom-ebm-lite'], CUSTOM_GROUT = ['custom-fusion-pro-designer', 'custom-prism', 'custom-ceg-lite', 'custom-polyblend-plus-nonsanded', 'custom-polyblend-plus-sanded'];
const CUSTOM_AT = 'Technical Services, Custom Building Products, 10400 Pioneer Blvd., Santa Fe Springs, CA 90670, 800-272-8786';
/** The longest of a maker first, and of equals the newest. */
export const WARRANTIES: WarrantyDoc[] = [{
  id: 'schluter-shower', maker: 'Schluter', title: 'Schluter-Shower System 10-Year Limited Warranty', length: '10 years from the day of installation', version: 'for installations from March 3, 2025', url: 'https://pdf.lowes.com/productdocuments/d39d60a8-2009-480c-af05-ad54902a8e39/70031926.pdf', seller: true,
  lists: { waterproofing: ['schluter-kerdi', 'schluter-kerdi-ds', 'schluter-kerdi-board'], parts: [] }, ask: ['floor'],
  asks: ['Every part of the shower system is Schluter’s own: a part of another maker in its place makes the warranty void.', 'Set by the Shower System Installation Handbook and the membrane data sheet in force at the time.', 'Bought from Schluter or a seller it has authorized.', 'Indoors only, unless Schluter agreed in writing.'],
  claim: 'In writing within 30 days of the defect, with the date and proof of purchase, the name and address of every installer, and all invoices of the installation. Without these it has no effect.', to: 'Schluter Systems L.P., 194 Pleasant Ridge Rd., Plattsburgh, NY 12901, 800-472-4588',
  not: ['It covers the owner at the time of installation and does not pass on to the next one.', 'Mortar and grout do not have to be Schluter’s for this one. Schluter also has a longer warranty for work set with its own mortars, which has to be registered: ask Schluter for its text.'],
}, {
  id: 'laticrete-25', maker: 'LATICRETE', title: '25 Year System Limited Warranty', length: '25 years from the day of purchase', version: 'DS-025.0, June 2025', url: 'https://cdnmdm.laticrete.com/Document/DS025.0%20-%2025%20Year%20System%20Warranty%20Rev.%2006242025.pdf', seller: false,
  lists: {
    mortar: ['laticrete-254-platinum-plus', 'laticrete-254-platinum', 'laticrete-254r-platinum-rapid', 'laticrete-latapoxy-300', 'laticrete-glass-tile-adhesive-lite', 'laticrete-multimax-lite', 'laticrete-tri-lite'],
    grout: ['laticrete-spectralock-pro', 'laticrete-spectralock-1', 'laticrete-ready-to-use', 'laticrete-permacolor', 'laticrete-permacolor-select'],
    waterproofing: ['laticrete-hydro-ban', 'laticrete-9235', 'laticrete-hydro-ban-sheet', 'laticrete-hydro-ban-quick-cure', 'laticrete-hydro-ban-board'],
    parts: [], mat: ['laticrete-strata-mat', 'laticrete-strata-heat-mat'], sealant: ['laticrete-latasil'],
    floor: ['laticrete-nxt-level-plus', 'laticrete-primer-plus', 'laticrete-prime-n-bond', 'laticrete-3701-mortar-bed', 'laticrete-quick-cure-mortar-bed'],
  }, ask: ['board'],
  asks: ['Every application in the job is done only with products from its list.', 'Installed by LATICRETE’s written specifications and the industry’s guidelines.', 'Flexible sealant in movement joints, corners and changes of plane, by TCNA detail EJ171.'],
  claim: 'In writing within 30 days of finding the defect. LATICRETE may ask for proof of purchase and use.', to: 'LATICRETE International, Technical Services, 1 LATICRETE Park North, Bethany, CT 06524, 1-800-243-4788',
  not: ['It covers the original purchaser and does not pass on to the next owner.', 'Thermostats have a warranty of their own, of one year.'],
}, {
  id: 'custom-residential', maker: 'Custom Building Products', title: 'Residential Lifetime Warranty, limited system warranty', length: 'for the life of the installation', version: 'RESLTW 6/24', url: 'https://www.custombuildingproducts.com/wp-content/uploads/LTW_Residential_RESLTW_6-24.pdf', seller: false,
  lists: { mortar: CUSTOM_LONG, grout: [...CUSTOM_GROUT, 'custom-prism-scg'], waterproofing: ['custom-redgard'], mat: ['custom-redgard-uncoupling-mat'], floor: ['custom-levelquik-rs', 'custom-levelquik-primer', 'custom-levellite'] }, ask: ['board', 'parts'],
  asks: ['A complete system of Custom products: surface preparation, mortar and grout from its list.', 'Installed by Custom’s latest published instructions and the industry’s standards.', 'Over 5,000 sq ft, Custom has to agree beforehand.'],
  claim: 'At once and in writing, before any repair is done. Proof of purchase may be asked for.', to: CUSTOM_AT,
  not: ['It covers the original owner and does not pass on.', 'Differences in shade or dye lot are not covered.', 'It starts when the finished work is validated.'],
}, {
  id: 'custom-lifetime', maker: 'Custom Building Products', title: 'Professional Builder’s Limited Warranty, lifetime', length: 'for the life of the installation', version: 'PROLTW 7/22', url: 'https://2021.custombuildingproducts.com/wp-content/uploads/LTW_Professional_USA_PROLTW_7-22.pdf', seller: false,
  lists: { mortar: CUSTOM_LONG, grout: CUSTOM_GROUT, waterproofing: ['custom-redgard', 'custom-redgard-fabric'], mat: ['custom-redgard-uncoupling-mat'], floor: ['custom-levelquik-rs', 'custom-levellite', 'custom-speedslope', 'custom-mbp', 'custom-levelquik-primer'] }, ask: ['board', 'parts'],
  asks: ['A complete system of Custom products, with one mortar and one grout from its list.', 'Installed by Custom’s latest published instructions and the industry’s standards.', 'Over 5,000 sq ft, Custom has to agree beforehand.'],
  claim: 'At once and in writing, before any repair is done. Proof of purchase is required.', to: CUSTOM_AT,
  not: ['It covers the original owner or occupant and does not pass on.', 'Differences in shade or dye lot are not covered.', 'For houses and apartments in the USA. It starts when the finished work is validated.'],
}, {
  id: 'custom-10', maker: 'Custom Building Products', title: 'Professional Builder’s Limited Warranty, 10 years', length: '10 years from the end of the work', version: 'PROLTW 7/22', url: 'https://2021.custombuildingproducts.com/wp-content/uploads/LTW_Professional_USA_PROLTW_7-22.pdf', seller: false,
  lists: { mortar: [...CUSTOM_LONG, 'custom-prolite', 'custom-prolite-rs', 'custom-versabond-lite', 'custom-versabond', 'custom-omnigrip', 'custom-acrylpro'], grout: CUSTOM_GROUT, waterproofing: ['custom-redgard', 'custom-redgard-fabric'], mat: ['custom-redgard-uncoupling-mat'], floor: ['custom-levelquik-rs', 'custom-levellite', 'custom-speedslope', 'custom-mbp', 'custom-levelquik-primer'] }, ask: ['board', 'parts'],
  asks: ['A complete system of Custom products, with one mortar and one grout from its list.', 'Installed by Custom’s latest published instructions and the industry’s standards.', 'Over 5,000 sq ft, Custom has to agree beforehand.'],
  claim: 'At once and in writing, before any repair is done. Proof of purchase is required.', to: CUSTOM_AT,
  not: ['It covers the original owner or occupant and does not pass on.', 'Differences in shade or dye lot are not covered.', 'For houses and apartments in the USA. It starts when the finished work is validated.'],
}, {
  id: 'mapei-lifetime', maker: 'MAPEI', title: 'Tile & Stone Installation Systems, System Limited Lifetime Warranty', length: 'as long as the original owner leaves the work unchanged', version: 'version 07/10/25', url: 'https://www.buildsite.com/pdf/mapei/MAPEI-System-Limited-Lifetime-Warranty-Tile-Stone-Installation-Systems-2964679.pdf', seller: true,
  lists: { mortar: ['mapei-keraflex-super', 'mapei-ultraflex-lft', 'mapei-ultraflex-lft-rapid'], grout: ['mapei-kerapoxy', 'mapei-kerapoxy-cq', 'mapei-ultracolor-plus-fa'], waterproofing: ['mapei-aquadefense'], mat: [], floor: [], sealant: ['mapei-mapesil-t-plus'] }, ask: ['board', 'parts'],
  asks: ['A MAPEI product from its list for each layer in the design.', 'Print the warranty, mark each product that was bought, and keep it with the proof of purchase.', 'Installed by the data sheets and within the shelf life of the products.'],
  claim: 'In writing within 15 days of finding the defect, with proof of purchase, and before any repair is done: otherwise it is void.', to: 'MAPEI Corporation, Technical Services, 1144 East Newport Center Drive, Deerfield Beach, FL 33442, 1-800-992-6273',
  not: ['It covers the original purchaser and does not pass on.', 'Work under water, such as pools, is not covered.', 'The version for products bought at Lowe’s has a list of its own and asks for registration on the web within 90 days of the purchase.'],
}];

export type Layer = { role: Role; name: string; maker: string; /** `listed`: on its list. `accessory`: the same maker's small part, which the list does not name one by one. `unlisted`: the same maker's, but not on the list. `other`: another maker's.
  *  `ask`: another maker's, where the document does not say. `open`: not a product yet. */ state: 'listed' | 'accessory' | 'unlisted' | 'other' | 'ask' | 'open' };
export type Judged = { doc: WarrantyDoc; layers: Layer[]; /** Every layer the document speaks of is on its list, as far as the job tells. */ fits: boolean };

/** Every material the job is made of, tile first. What is only on the shelf is left out. */
export function usedIn(job: Job): Material[] {
  const ids = new Set([...job.layers.flatMap(l => [...cutFrom(l), ...(l.type === 'field' && l.soldAs ? [l.soldAs] : [])]), ...job.layers.map(l => l.grout), ...job.surfaces.filter(s => s.waterproofing || job.layers.some(l => l.surface === s.id)).flatMap(s => settingOf(job, s))]);
  return [...ids].flatMap(id => job.materials.find(m => m.id === id) ?? []);
}

const PARTS = new Set<Kind>(['tray', 'curb', 'drain', 'niche', 'bench', 'kit', 'band', 'corner', 'seal']), FLOOR = new Set<Kind>(['leveler', 'primer']);
type Made = { role: Role; name: string; maker: string; product: string };
function madeOf(job: Job, catalog: Catalog): Made[] {
  const find = new Map(catalog.products.map(p => [p.id, p] as const)), out: Made[] = [], put = (role: Role, m: Material | Part) => { const product = m.product ?? ''; if (!out.some(x => x.role === role && x.name === m.name)) out.push({ role, name: m.name, maker: m.maker, product }); };
  for (const m of usedIn(job)) {
    const kind = find.get(m.product ?? '')?.kind;
    if (m.type === 'mortar' || m.type === 'grout' || m.type === 'sealant') put(m.type, m);
    else if (kind === 'uncoupling') put('mat', m);
    else if (m.type === 'waterproofing') put('waterproofing', m);
    else if (kind && PARTS.has(kind)) put('parts', m);
  }
  for (const p of liveParts(job)) {
    if (p.count <= 0) continue;
    const kind = find.get(p.product)?.kind;
    if (kind === 'board') put(p.dry?.length || /^(schluter-kerdi-board|laticrete-hydro-ban-board)$/.test(p.product) ? 'waterproofing' : 'board', p);
    else if (kind === 'uncoupling') put('mat', p); else if (kind === 'waterproof-sheet' || kind === 'waterproof-liquid') put('waterproofing', p); else if (kind === 'mortar' || kind === 'epoxy-mortar') put('mortar', p);
    else if (kind && PARTS.has(kind)) put('parts', p); else if (kind && FLOOR.has(kind)) put('floor', p);
  }
  return out;
}

/** The warranties that the makers in this job offer, the best fit of each maker, held against its products. */
export function warranties(job: Job, catalog: Catalog): Judged[] {
  const made = madeOf(job, catalog), all = WARRANTIES.flatMap((doc): Judged[] => {
    const lists = doc.lists, own = made.filter(x => x.maker === doc.maker && (lists[x.role] || doc.ask.includes(x.role)));
    if (!own.some(x => x.role === 'mortar' || x.role === 'waterproofing')) return []; // a grout or a primer alone is no system
    const layers = made.flatMap((x): Layer[] => {
      const list = lists[x.role], state: Layer['state'] | null = list?.includes(x.product) ? 'listed' : !x.maker && !x.product ? list ? 'open' : null : x.maker === doc.maker ? x.role === 'parts' ? 'accessory' : list ? 'unlisted' : null : list ? 'other' : doc.ask.includes(x.role) ? 'ask' : null;
      return state ? [{ role: x.role, name: x.name, maker: x.maker, state }] : [];
    });
    return [{ doc, layers, fits: layers.every(l => l.state === 'listed' || l.state === 'accessory' || l.state === 'ask') }];
  });
  const wrong = (j: Judged) => j.layers.filter(l => l.state === 'unlisted' || l.state === 'other' || l.state === 'open').length;
  return [...Map.groupBy(all, j => j.doc.maker).values()].map(own => own.reduce((a, b) => wrong(b) < wrong(a) ? b : a)).sort((a, b) => wrong(a) - wrong(b));
}

/** Why no warranty is named, for a job in which `warranties` finds none: what is there of these makers, or that there is nothing. */
export function whyNone(job: Job, catalog: Catalog): string {
  const makers = [...new Set(WARRANTIES.map(w => w.maker))], own = [...new Set(madeOf(job, catalog).filter(x => makers.includes(x.maker) && x.product).map(x => x.name.split(', ')[0]))];
  return `No system warranty of Schluter, LATICRETE, Custom or MAPEI is named, the four whose texts we read: ${own.length ? `none of those texts speaks of a floor or wall made of what is in this job from them (${and(own)}). They may offer others: ask the maker` : 'the job has no mortar or waterproofing of theirs from the catalog'}.`;
}
const and = (all: string[]): string => { const list = all.length > 4 ? [...all.slice(0, 3), `${all.length - 3} more`] : all; return list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`; };
/** What stands in the way of one warranty, or that nothing the app can see does. */
export function warrantyWords(j: Judged): string {
  const of = (s: Layer['state']) => j.layers.filter(l => l.state === s).map(l => l.name), out: string[] = [], [gone, others, open, ask] = [of('unlisted'), of('other'), of('open'), of('ask')];
  if (gone.length) out.push(`Not on its list: ${and(gone)}.`);
  if (others.length) out.push(`From another maker: ${and(others)}.`);
  if (open.length) out.push(`Not a real product yet: ${and(open)}.`);
  if (!out.length) out.push('Every layer it speaks of is from its list, as far as this job tells.');
  if (ask.length) out.push(`It does not say whether this may come from another maker, so ask: ${and(ask)}.`);
  return out.join(' ');
}
export const productOf = (catalog: Catalog, m: { product?: string }): Product | undefined => m.product ? catalog.products.find(p => p.id === m.product) : undefined;
