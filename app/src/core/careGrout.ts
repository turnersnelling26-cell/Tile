// How the makers of grout say it is kept clean, and how Riad Tile says its zellige and cement tile are. Read on 2026-12-27 from their data sheets and pages, in our own words; what a sheet does not say is left out and said to be missing.
// mapei.com refuses AI readers, so nothing is here for its grouts.
export type GroutCare = { /** Products of the catalog it holds for. */ of: string[]; clean: string[]; never: string[]; /** Takes the place of what the catalog knows of sealing. */ seal?: string; source: { title: string; url: string } };

const LATICRETE_SHEETS = 'https://cdn-global.laticrete.com/-/media/project/laticrete-international', CUSTOM = 'https://www.custombuildingproducts.com', ARDEX = 'https://www.ardexamericas.com/wp-content/uploads/2018/05', BOSTIK = 'https://www.bostik.com/files/live/sites/shared_bostik/files/documents-brochures/united-states/Documents/TDS';
const cement = { title: 'LATICRETE, Cement Grout Care & Maintenance, TDS 113, 20 April 2026', url: `${LATICRETE_SHEETS}/shared/files/support-and-downloads/technical-datasheets/tds113.ashx?la=en` };
const colored = 'Acid on colored joints.', daily = ['Use a clear, pH-neutral cleaner, and wipe spills up at once.', 'Try anything stronger on a hidden spot first.'];
const ardex = { clean: ['Clean it regularly with a pH-neutral cleaner, tried on a small spot first. It resists stains but is not proof against them.'], never: ['Long steam cleaning or power washing.'] };
const bostik = { clean: ['Use a pH-neutral, water-based cleaner for ceramic tile.', 'Household cleaners only from 7 days after grouting.', 'Soiled joints: a mild scouring cream on a white pad, then rinse and dry.'], never: ['Undiluted bleach or other harsh chemicals.', 'Enzymatic floor cleaners: they end its maker’s warranty. Cleaners with acid and those sold as needing no rinse are advised against.'], seal: 'Its maker says it does not need to be sealed. One that is put on all the same has to be water-based.' };
export const GROUT_CARE: readonly GroutCare[] = [
  { of: ['laticrete-permacolor-select'], clean: daily, never: [colored], source: cement },
  { of: ['laticrete-permacolor'], clean: daily, never: [colored], source: cement, seal: 'Its maker’s product page says it does not need to be sealed; its data sheet (DS-250, 2023) still recommends a sealer against common stains.' },
  { of: ['laticrete-spectralock-pro'], clean: ['Use neutral soap and water.', 'Household cleaners only from 7 days after grouting.', 'Ask the maker of any other cleaner first.'], never: ['Acid cleaners in the first 7 days.', 'Enzymatic cleaners and those sold as needing no rinse.'], seal: 'Its maker says it never needs to be sealed.', source: { title: 'LATICRETE, SPECTRALOCK PRO Premium instructions, DS-681.5, 2024', url: 'https://cdnmdm.laticrete.com/ProductAssets/Product%20Documents/ds-6815-la-en.pdf' } },
  { of: ['custom-prism'], clean: ['Its sheet asks for no special care, and names no cleaner.'], never: ['Harsh chemicals or high-pressure cleaning.'], seal: 'Its maker says it does not need to be sealed. For more protection: a pH-neutral, water-based sealer, 48 hours after grouting at the earliest.', source: { title: 'Custom Building Products, Prism, TDS-128, 9 January 2026', url: `${CUSTOM}/wp-content/uploads/Prism%C2%AE-Ultimate-Performance-Grout-1-9-26-1.pdf` } },
  { of: ['custom-fusion-pro-designer'], clean: ['Use a neutral cleaner, thinned as its label says, then rinse.'], never: ['Harsh chemicals or high-pressure cleaning.', 'Sealers with solvent, also those meant for the tile beside it.'], seal: 'Its maker says it does not need to be sealed.', source: { title: 'Custom Building Products, Fusion Pro, TDS-242, 12 March 2024', url: `${CUSTOM}/TDS/TDS-242.pdf` } },
  { of: ['ardex-fl'], ...ardex, source: { title: 'ARDEX FL data sheet, 31 October 2024', url: `${ARDEX}/ARDEX-FL-TDS-2024-10-31-English.pdf` } },
  { of: ['ardex-fh'], ...ardex, source: { title: 'ARDEX FH data sheet, 2 December 2024', url: `${ARDEX}/FH-TDS-2024-12-02-English.pdf` } },
  { of: ['bostik-trucolor'], ...bostik, source: { title: 'Bostik TruColor data sheet, 8 August 2025', url: `${BOSTIK}/trucolor-with-ezclean-technology-tds.pdf` } },
  { of: ['bostik-dimension'], ...bostik, source: { title: 'Bostik Dimension data sheet, 8 August 2025', url: `${BOSTIK}/dimension-with-ezclean-technology-tds.pdf` } },
];

export const groutCare = (product: string | undefined): GroutCare | undefined => GROUT_CARE.find(c => c.of.includes(product ?? ''));

const RIAD = 'https://riadtile.com/pages';
/** Zellige and cement tile, by the maker the owner buys them from. `zellige` tells glazed from unglazed by the name of the product. */
export const RIAD_CARE = {
  glazed: { what: 'Glazed zellige', clean: ['Mild soap or a neutral cleaner is enough.'], never: [], seal: 'Its maker says that glazed zellige does not need to be sealed.', source: { title: 'Riad Tile, zellige installation', url: `${RIAD}/zellige-tile-installation` } },
  bare: { what: 'Unglazed zellige', clean: ['Mild soap or a neutral cleaner is enough.'], never: [], seal: 'Seal it with a penetrating sealer before grouting and again after, then as needed.', source: { title: 'Riad Tile, zellige installation', url: `${RIAD}/zellige-tile-installation` } },
  cement: { what: 'Cement tile and terrazzo', clean: ['Clean it regularly with a pH-neutral cleaner.'], never: ['Acid of any kind.', 'Bleach.'], seal: 'Seal it once before grouting and once after the grout has cured, then every few years. What it comes with from the factory only protects it on the way.', source: { title: 'Riad Tile, how to keep tile floors clean, 20 March 2023; sealing from its page on installing cement tile', url: 'https://riadtile.com/blogs/concrete-tile/how-to-keep-tile-floors-clean-and-shiny' } },
} satisfies Record<string, { what: string; clean: string[]; never: string[]; seal: string; source: { title: string; url: string } }>;
export type RiadKind = keyof typeof RIAD_CARE;
/** Which of these a product of the catalog is; null for all other tile, whose maker may say something else. */
export const riadKind = (p: { id: string; maker: string; name: string; body?: string } | null | undefined): RiadKind | null => p?.maker !== 'Riad Tile' ? null : /zellige/i.test(p.name) ? /unglazed/i.test(p.name) ? 'bare' : 'glazed' : p.body === 'cement' ? 'cement' : null;
