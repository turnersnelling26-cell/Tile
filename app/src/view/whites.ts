// How the pieces of a white hand-made tile differ. A white glaze has no thick, dark side as a green one has: where it lies thicker it turns to cream, not to gray, and a box of it holds
// warm whites, creams and a few with a hint of cool, all nearly as light as one another. The rest of what one sees on such a wall is what each face mirrors. Ours by eye. No browser code.

/** From this darkest color channel on (0 to 1, as a screen counts it) a color begins to count as white, and here it is all white. */
const FROM = 0.74, ALL = 0.86;
/** How much lighter and darker the pieces are: a little always, and more by the variation of the material (percent) up to the most. */
const ALWAYS = 0.012, MORE = 0.16, MOST = 20;
/** How far blue goes down in the most creamy piece; in the coolest it goes up half as far, for a trace of blue on white already shows. With twice as much a wall was a checkerboard of cream and pale blue. */
const CREAM = 0.014;
/** And how far in the thickest piece, whatever else: what is darker without being creamier looks gray among whites. */
const THICK = 0.014;
/** Nothing gets lighter than this. */
const TOP = 0.99;

/** How much a color (red, green, blue from 0 to 1) is a white, from 0 to 1. */
export const whiteness = (own: readonly number[]): number => Math.min(1, Math.max(0, (Math.min(...own) - FROM) / (ALL - FROM)));
/** The color of a piece of white glaze as a share of its material's. `step` of `steps` tones, the first the thickest; over all of them it adds up to nothing. */
export function whiteCast(own: readonly number[], variation: number, step: number, steps: number): [number, number, number] {
  const top = Math.max(...own), much = Math.min(ALWAYS + MORE * Math.min(MOST, variation) / 100, Math.max(ALWAYS, TOP / top - 1)), tone = step / (steps - 1) * 2 - 1;
  // Few are cream and many a little cool, whatever their thickness.
  const mean = (2 * steps - 1) / (6 * (steps - 1)), cream = CREAM * 1.5 * (((step * 7 + 3) % steps / (steps - 1)) ** 2 - mean) - THICK * tone, light = 1 + much * tone;
  return [light * (1 + 0.15 * cream), light, light * (1 - cream)];
}
