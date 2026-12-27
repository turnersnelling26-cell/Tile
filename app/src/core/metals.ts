// The metals beside a tile: the one we would take first and one other good way, each with its reason. Our own judgment, by the color and kind of the tile alone.
import type { Family } from './fixtures.ts';
import { lab } from './wear.ts';

export type Metal = { family: Family; why: string };
/** `drawn`: a shape such as star or scale, whose outline the joint shows. `marble`: it has veins of stone. `outdoors`: what stands in the rain is railing and lantern, not a faucet. */
export function metalsFor(color: string, o: { drawn?: boolean; marble?: boolean; outdoors?: boolean } = {}): [Metal, Metal] {
  const [l, a, b] = lab(color), strong = Math.hypot(a, b), warm = b > 0 && a > -4;
  if (o.outdoors) return warm && strong > 4 ? [{ family: 'bronze', why: 'dark and warm, like lanterns and railings outdoors' }, { family: 'black', why: 'plainer, a thin dark line' }] : [{ family: 'black', why: 'a thin dark line, like railings and window frames' }, { family: 'nickel', why: 'stainless steel stays as it is in the rain' }];
  if (strong >= 9 && warm) {
    // Brass has the color of caramel and ochre itself: beside them it disappears, and dark metal draws the line.
    if (l > 48 && l < 82 && strong > 20) return [{ family: 'bronze', why: 'dark and as warm as the tile, so its line shows; brass has nearly this color itself' }, { family: 'brass', why: 'tone on tone, softer: it melts into the tile' }];
    return l <= 48 ? [{ family: 'brass', why: 'it glows against the deep, warm tile' }, { family: 'nickel', why: 'pale and quiet; dark metal would not be seen here' }] : [{ family: 'brass', why: 'warm like the tile' }, { family: 'bronze', why: 'the same warmth, darker, for a clear line' }];
  }
  if (strong >= 9) return l < 62 ? [{ family: 'brass', why: 'warm against deep green or blue' }, l < 45 ? { family: 'nickel', why: 'cooler and quieter; black would not be seen here' } : { family: 'black', why: 'cooler and plainer, a thin dark line' }] : [{ family: 'nickel', why: 'cool and soft beside a pale, cool wall' }, { family: 'brass', why: 'warmer, so the pale color does not turn cold' }];
  if (l < 40) return [{ family: 'brass', why: 'the one warm thing beside dark tile without a color' }, { family: 'nickel', why: 'cool and quiet: dark and silver' }];
  if (l > 78 && (o.drawn || o.marble || b > 5)) return [{ family: 'brass', why: o.marble ? 'the one warm thing beside cool stone, which alone looks flat' : 'warms the white, so it does not look like a plain bathroom' }, o.marble ? { family: 'black', why: 'a thin dark line that takes up the veins' } : { family: 'bronze', why: 'the same warmth with a clear dark line' }];
  return b > 5 ? [{ family: 'bronze', why: 'as warm as the tile and darker, so its line shows' }, { family: 'nickel', why: 'soft and quiet beside pale stone' }] : [{ family: 'nickel', why: 'soft and gray beside tile without a color' }, { family: 'black', why: 'a thin dark line, for more edge' }];
}
