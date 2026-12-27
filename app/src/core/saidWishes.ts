// The colors, metals, grout and tile a customer speaks of, in their own words: what they want, what they refuse, and what only belongs to something else there. Nothing is chosen here; it is said back, so that a wish that was misread is seen at once.
import { digits } from './saidSizes.ts';
import { withoutKitchen } from './saidParts.ts';

export type Heard = { want: string[]; no: string[]; /** “Maybe lavender?” */ perhaps: string[]; grout: { want: string[]; no: string[] }; metal: { want: string[]; no: string[] }; tile: string[]; /** Colors that stay or were there before: to go with, or not to repeat. */ beside: string[]; before: string[] };

const SHADES = String.raw`(?:(?:very |really |quite |kind of |sort of )?(?:dark|deep|light|pale|soft|bright|warm|cool|dusty|vintage|calm|muted|rich|burnt|sky|royal|powder|baby|forest|hunter|olive|emerald|sage|mint|navy|grayish|greyish|brick|clay|rosy|stone|slate|jet|ocean|bluish|greenish|off|butter|honey|snow)[ -]+)*`;
const NAMES = String.raw`green(?:ish)?|sage(?:y)?|olive|mint|emerald|moss|jade|teal|turquoise|aqua|peacock|petrol|blue|navy|indigo|cobalt|denim|white|whites|cream|creamy|ivory|butter|yellow|mustard|ochre|honey|gold|orange|terra ?cotta|clay|rust|coral|peach|red|burgundy|maroon|oxblood|pink|blush|rose|plum|purple|lavender|lilac|violet|aubergine|brown|chocolate|caramel|whiskey|leather|tan|taupe|beige|sand|greige|gr[ae]y|charcoal|black|silver|bone|ecru|oatmeal|almond|camel|mocha|sandy|oxblood|limestone|earth tones?|earthy colou?rs|(?:warm |cool |soft )?neutrals|jewel tones?|pastels?`;
const COLOR = String.raw`(?:\b${SHADES}(?:${NAMES})\b)`, LIST = String.raw`(?:(?:too |very |any |much |more |so |a |an |the |anything |all |another )*${COLOR}(?:(?:\s*,\s*(?:or |and |nor )?|\s+(?:or|nor|and|&|to|fading to|with)\s+)(?:too |very |any |a |an |the |a little |a bit of |some |no )*${COLOR})*)`;
const NOT = String.raw`(?:\b(?:no|not|never|without|avoid\w*|hates?|dislikes?|nothing|except|skip|instead of|(?:sick|tired) of|(?:is|are|was|were|do|does|would|wo|ca|should)n't|(?:do|does|is|are|would) not|dont|anything but|other than|rather than|stay(?:ing)? away from|steer clear of|(?:i'm|we're|i am|we are|so) (?:so |totally )?(?:over|done with|through with|finished with)|(?:had )?enough (?:of|with))\s+(?:(?:really |want |like |love |care for |be |do |go |use |it |to |have |see |need |in |mean )*))`;
const REFUSED = new RegExp(`${NOT}(${LIST})`, 'g'), GROUT = new RegExp(`(${COLOR}(?:\\s+(?:or|and)\\s+${COLOR})?)(?:[- ]colou?red)? (?:grout|joints|outlines?|lines)\\b|\\bgrout (?:should be |is |in |to be |lines? )*(${LIST})`, 'g');
const METAL = String.raw`(?:(?:brushed|polished|satin|antique|aged|unlacquered|oil[- ]rubbed|matte|flat|champagne|rose|warm)[ -]+)*(?:brass|bronze|nickel|chrome|stainless(?: steel)?|copper|gold(?=\s+(?:accents?|fixtures?|fittings?|faucets?|taps?|hardware|metals?|trim|handles?|touches|details)\b)|(?:black|silver|gold|white)(?=\s+(?:fixtures?|fittings?|faucets?|taps?|hardware|metals?|trim|handles?)\b))`;
/** “Brushed gold” needs no other word: nobody brushes tile. */
const BRUSHED = String.raw`(?:brushed|polished|satin|antique|champagne)[ -](?:gold|silver|black)`;
const METALS = new RegExp(`(${NOT})?\\b(${METAL}|${BRUSHED}|matte black(?= (?:everything|all over|throughout)\\b))`, 'g');
/** Told of what is or was there, and no wish. */
export const BEFORE = /\b(?:(?:had|has) [^.;!?]*\b(?:last|old|previous|other) (?:house|home|place|apartment|bathroom|shower|kitchen)|(?:the |our )?(?:last|old|previous) (?:house|home|place|one|bathroom|shower|kitchen|tile) (?:had|was|is|has))\b[^.;!?]*|\b(?:used to (?:be|have)|currently|right now (?:it|we))\b[^.;!?]*/g;
const BESIDE = new RegExp(String.raw`\b(?:go(?:es)? with|match(?:es|ing)?|work(?:s)? with|next to|beside|alongside)\s+(?:the |our |my |that )?(${LIST})`, 'g');
const TILE = /\b(?:zellige|sub-?way|herring-?bone|chevron|basket ?weave|hex(?:agons?|es)?|penn(?:y|ies)(?: rounds?| tiles?)?|pickets?|fish ?scales?|scallops?|fish|stars?(?: and cross\w*)?|marble|slate|limestone|travertine|terrazzo|cement tiles?|encaustic|wood[- ]look|stone[- ]look|bricks?|stacked(?: straight up)?|vertical(?:ly)?|hand[- ]?(?:made|painted)(?: look)?|glazed?|pebbles?|mosaics?|checker\w*|borders?|sparkl\w+|glass (?:tile|mosaic)|(?:not |non[- ])(?:too )?(?:slip|shin|gloss)\w*|glossy|matte(?! black)|crackle\w*|(?:light|white|dark|honey|natural|pale) oak(?! (?:cabinet|vanit|cupboard|floor|kitchen))|3 ?x ?12|4 ?x ?4)\b/g;
const split = (s: string): string[] => [...s.matchAll(new RegExp(COLOR, 'g'))].map(m => m[0].replace(/^(?:kind of|sort of|really|very|quite) /, '').trim()), uniq = (x: string[]) => [...new Set(x)];

export function hearWishes(words: string): Heard {
  const out: Heard = { want: [], no: [], perhaps: [], grout: { want: [], no: [] }, metal: { want: [], no: [] }, tile: [], beside: [], before: [] };
  let t = digits(withoutKitchen(words)).replace(/\bcannot\b/g, "can't"); const wipe = (r: RegExp, take: (m: RegExpMatchArray) => void) => { t = t.replace(r, (...a) => { const groups = a.slice(0, a.findIndex(x => typeof x === 'number')) as unknown as RegExpMatchArray; take(groups); return ' '.repeat(a[0].length); }); };
  wipe(BEFORE, m => out.before.push(...split(m[0])));
  wipe(METALS, m => out.metal[m[1] ? 'no' : 'want'].push(m[2]));
  wipe(new RegExp(String.raw`\b(?:cabinets?|cabinetry|cupboards?|vanity|counters?|floors?|beams?)\b[^.;!?,]{0,30}(?:,| is| are) (${LIST})(?:[- ]?(?:colou?red|stain\w*|toned?))?(?=\s*[.;!?]|\s*$)`, 'g'), m => out.beside.push(...split(m[1])));
  // Grout before the tile: “no white grout” refuses no white tile.
  t = t.replace(GROUT, (s, a: string, b: string, at: number) => { const no = new RegExp(`${NOT}$`).test(t.slice(0, at)) || new RegExp(`^${NOT}`).test(s); out.grout[no ? 'no' : 'want'].push(...split(a ?? b)); return '~'.repeat(s.length); });
  if (/\bwarm grout\b/.test(t)) out.grout.want.push('warm'); if (/\bdark(?:er)? (?:grout|outlines?|joints|lines)\b/.test(t)) out.grout.want.push('dark'); if (/\blight grout\b/.test(t)) out.grout.want.push('light');
  // What two people agreed on counts, and what one of them wanted before is no wish any more.
  const agreed = new RegExp(`\\b(?:settled (?:on|for)|decided on|agreed on|ended up with|went with|compromised on)\\s+(?:a |the )?(${LIST})`).exec(t); if (agreed) { t = t.slice(0, agreed.index).replace(new RegExp(COLOR, 'g'), x => ' '.repeat(x.length)) + t.slice(agreed.index); }
  wipe(BESIDE, m => out.beside.push(...split(m[1])));
  // “Brick red has to go”, “yellow would be too much”.
  wipe(new RegExp(`(${LIST})(?: [a-z]+){0,2}? (?:(?:would be|is|are|feels?) )?(?:(?:way |far |just )?too much|(?:has|have|needs?) to go|must go|(?:is|are) out\\b|(?:is|are) not (?:for (?:me|us)|an option))`, 'g'), m => out.no.push(...split(m[1])));
  wipe(REFUSED, m => out.no.push(...split(m[1])));
  for (const m of t.matchAll(new RegExp(COLOR, 'g'))) { const doubt = /\b(?:maybe|perhaps|possibly|or even)\s+(?:a |some )?$/.test(t.slice(0, m.index)) || /^\s*\?/.test(t.slice(m.index + m[0].length)); if (/^[ ]*(?:look|tile)?[ ]*(?:cabinets?|counter)/.test(t.slice(m.index + m[0].length))) continue; out[doubt ? 'perhaps' : 'want'].push(m[0].replace(/^(?:kind of|sort of|really|very|quite) /, '').trim()); }
  for (const m of t.matchAll(TILE)) if (!/^[ -](?:gr[ae]y|blue|green|red|white|pink)\b/.test(t.slice(m.index + m[0].length)) /* slate gray is a color */ && (!new RegExp(`${NOT}$`).test(t.slice(0, m.index)) || /slip|shin|gloss/.test(m[0]))) out.tile.push(/^3 ?x|^4 ?x/.test(m[0]) ? `${m[0]} tile` : m[0]);
  for (const k of ['want', 'no', 'perhaps', 'tile', 'beside', 'before'] as const) out[k] = uniq(out[k]); for (const g of [out.grout, out.metal]) { g.want = uniq(g.want); g.no = uniq(g.no); }
  out.want = out.want.filter(w => !out.no.includes(w)); return out;
}
const or = (x: string[]) => x.length > 1 ? `${x.slice(0, -1).join(', ')} or ${x.at(-1)}` : x[0], and = (x: string[]) => x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x.at(-1)}` : x[0];
/** The same in a few words, to be said back. Empty when no color, metal or tile was spoken of. */
export function heardText(h: Heard): string {
  const color = [h.want.length ? and(h.want) : '', h.perhaps.length ? `perhaps ${or(h.perhaps)}` : '', h.no.length ? `not ${or(h.no)}` : ''].filter(Boolean), grout = [h.grout.want.length ? and(h.grout.want) : '', h.grout.no.length ? `not ${or(h.grout.no)}` : ''].filter(Boolean), metal = [h.metal.want.length ? and(h.metal.want) : '', h.metal.no.length ? `not ${or(h.metal.no)}` : ''].filter(Boolean);
  return [color.length ? `Tile colors: ${color.join(', ')}.` : '', h.beside.length ? `To go with: ${and(h.beside)}.` : '', h.before.length ? `Had before, so not the same again: ${and(h.before)}.` : '', grout.length ? `Grout: ${grout.join(', ')}.` : '', metal.length ? `Metal: ${metal.join(', ')}.` : '', h.tile.length ? `Tile: ${and(h.tile)}.` : ''].filter(Boolean).join(' ');
}
/** What was said, without the color of the grout and without what stood there before: neither is a wish for the color of the tile. */
export const ofTile = (words: string): string => words.replace(BEFORE, ' ').replace(new RegExp(`(?:\\b(?:no|not|without|never|with|and|in) )?(?:any )?\\b(?:${SHADES}(?:${NAMES})|dark(?:er)?|light(?:er)?|bright|warm)(?: or (?:${NAMES}))?(?:[- ]colou?red)? (?:grout|joints)\\b`, 'gi'), ' ');
