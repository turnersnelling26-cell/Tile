// What a photographer does after the shutter: sets white and brightness by what stands in the picture. The path tracer knows the true color of whatever each point
// shows, so the whole picture serves as a grey card: picture divided by color is the light that fell there. For realistic pictures only, and gentle on purpose, so
// that evening light stays warm and tile keeps its color. No browser code.

/** The light in a picture as the camera saw it: how light a sheet of white paper would have come out on average (1 is white), and its tint, with an average of 1. */
export type Light = { level: number; tint: [number, number, number] };
/** How a picture is developed: how much longer the exposure, and what red, green and blue are multiplied by. */
export type Develop = { longer: number; white: [number, number, number] };

/** How a picture was developed, to be used for another one: how light a job's lighting and the darkroom made it together, and its white. */
export type Exposed = { light: number; white: [number, number, number] };
/** One way to develop pictures that stand side by side, so that a pale design looks paler than a dark one: the middle of them all, but not so far from the shortest that the palest one burns out. */
export function alike(all: Exposed[]): Exposed {
  const middle = (of: number[]) => Math.exp(of.reduce((t, v) => t + Math.log(v), 0) / of.length);
  return { light: Math.min(middle(all.map(e => e.light)), Math.min(...all.map(e => e.light)) * BESIDE_PALE), white: [0, 1, 2].map(i => middle(all.map(e => e.white[i]))) as Exposed['white'] };
}
/** By eye. */
const BESIDE_PALE = 1.15;
/** Whether a picture was developed so nearly like that that nobody sees a difference. */
export const nearlyAs = (a: Exposed, b: Exposed): boolean => Math.abs(Math.log(a.light / b.light)) < 0.03 && a.white.every((v, i) => Math.abs(v - b.white[i]) < 0.01);

export const toLinear = (v: number): number => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
export const toScreen = (v: number): number => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
const light = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** With less than this part of the picture white or grey, its white is less sure and less is done about it. */
const ENOUGH = 0.06;
/** Reads the light from a small copy of the picture and one of the true colors of what it shows (both RGBA, 0 to 255). Null where too little can be read, as in a picture of a
 *  black wall. What is nearly black or nearly white tells nothing: windows and lamps are white whatever the light, and black shows only what it mirrors. */
export function readLight(picture: ArrayLike<number>, colors: ArrayLike<number>): Light | null {
  const sum = [0, 0, 0], own = [0, 0, 0]; let n = 0, of = 0, grey = 0;
  for (let i = 0; i < picture.length; i += 4) {
    of++;
    const p = [0, 1, 2].map(k => toLinear(picture[i + k] / 255)), c = [0, 1, 2].map(k => toLinear(colors[i + k] / 255));
    if (Math.min(...c) < 0.06 || Math.max(...p) > 0.8 || Math.min(...p) < 0.004) continue;
    // The tone curve of the picture (Khronos neutral) takes this much off everything but the darkest.
    const low = Math.min(...p), less = low < 0.04 ? 0.4 * Math.sqrt(low) - low : 0.04; // undoes x - 6.25 x² below 0.08
    // White is set by what has no color itself, such as paint, a towel or white tile, as one does by eye. Beige tile in lamplight would otherwise turn the paint beside it blue.
    const plain = Math.max(0, 1 - 2.5 * (1 - Math.min(...c) / Math.max(...c))) ** 2;
    n++; grey += plain; p.forEach((v, k) => { const e = Math.log((v + Math.max(0, less)) / c[k]); sum[k] += e; own[k] += e * plain; });
  }
  if (n < of * 0.1) return null;
  const e = sum.map(s => Math.exp(s / n)), sure = Math.min(1, grey / of / ENOUGH), by = own.map(s => Math.exp(s / (grey || 1))), all = light(by[0], by[1], by[2]);
  return { level: light(e[0], e[1], e[2]), tint: by.map(v => (v / all) ** sure) as Light['tint'] };
}

/** Only so much of a tint is taken out, and no color is changed by more than `MOST`. */
const SHARE = 0.7, MOST = 0.1;
/** White paper in a well exposed room comes out about this light; a darker picture is brought part of the way there, and never made darker. */
const WELL = 0.62, PART = 0.6, LONGEST = 1.5;
/** The same where the light itself is meant to be white, by day or with the lights on in a bathroom: there white tile has to come out white. From wall to wall light turns yellow, and yellow in a dim picture looks olive. By measure
 *  beside pictures of white tile. */
const PLAIN = { share: 0.85, most: 0.2, well: 0.8, part: 0.85, longest: 2.2 };
/** Not more light than this on the brightest part of what is lit (white is 1), or pale tile right under a lamp burns out to a white patch. For lamps in the evening the picture may also be taken this much shorter; by day a wall beside the
 *  window may go white, as in any photograph, or the tile further in would come out gray. By eye. */
const BURNS = 1.1, SHORTEST = 0.78, BESIDE_WINDOW = 1.35;
/** And by day no more light than this on the lightest third of it: white tile, white paint and a white toilet all ran into one. */
const WASHED = 0.76; const THIRD = 0.35;
/** Where the light was set far too strong, even that third is burnt out, and white with a little yellow in it reads as yellow paint. Then the picture may be taken this much shorter, as any camera would by itself. */
const FAR_TOO_BRIGHT = 0.3;
/** `plain`: the light is meant to be white. `bright` and `third`: how light the brightest part is, and the lightest third (`brightest`). */
export function develop(l: Light | null, { plain = false, bright = 0, third = 0 }: { plain?: boolean; bright?: number; third?: number } = {}): Develop {
  const held = (longer: number) => Math.min(longer, bright > 0 ? plain ? Math.max(1, BESIDE_WINDOW / bright) : Math.max(SHORTEST, BURNS / bright) : Infinity, plain && third > 0 ? Math.max(FAR_TOO_BRIGHT, WASHED / third) : Infinity);
  if (!l) return { longer: held(1), white: [1, 1, 1] };
  const { share, most, well, part, longest } = plain ? PLAIN : { share: SHARE, most: MOST, well: WELL, part: PART, longest: LONGEST };
  // Held back as a whole and not color by color: with only its blue cut short, what is left of the filter took red out of lamplight and gave green for it, and oak and pale paint came out olive in the evening.
  const far = Math.max(...l.tint.map(t => Math.log(t) / Math.log(t > 1 ? 1 / (1 - most) : 1 / (1 + most)))), by = l.tint.map(t => t ** -Math.min(share, 1 / Math.max(far, 1e-6)));
  const keep = light(by[0], by[1], by[2]); // as light as before
  return { longer: held(Math.min(longest, Math.max(1, (well / l.level) ** part))), white: by.map(v => v / keep) as Develop['white'] };
}
/** How light the brightest part of a picture is before its tone curve (white is 1), but for the last `past` of it, in which lamps mirror. Both as in `readLight`. What glows by itself, a window or a lamp, has no color of its own and does not count. */
export function brightest(picture: ArrayLike<number>, colors: ArrayLike<number>, past = SPARKS): number {
  const all: number[] = [];
  for (let i = 0; i < picture.length; i += 4) if (Math.min(colors[i], colors[i + 1], colors[i + 2]) > 70) all.push(before(toLinear(Math.max(picture[i], picture[i + 1], picture[i + 2]) / 255)));
  return all.length < picture.length / 4 * 0.05 ? 0 : all.sort((a, b) => a - b)[Math.floor(all.length * (1 - past))];
}
const SPARKS = 0.02;
/** Width by height of the pictures these shares were chosen with. */
const USUAL = 1.5;
/** The same for a picture of any shape. An upright one is cut out of a wide one, and the patch of light in its middle fills more of it: measured by the same share, a square picture in a comparison came out a quarter darker than the wide one from the same place. */
export function sharesOf(width: number, height: number): { sparks: number; third: number } { const narrow = Math.min(2.5, Math.max(1, USUAL * height / width)); return { sparks: SPARKS * narrow, third: Math.min(0.5, THIRD * Math.sqrt(narrow)) }; }

/** Puts the white of `develop` on a picture (RGBA, 0 to 255, changed in place). What is white already stays white. Rounded a little up or down in a fixed pattern, so that even paint does not
 *  show steps. */
export function balance(data: Uint8ClampedArray, width: number, white: Develop['white']): void {
  if (white.every(v => Math.abs(v - 1) < 0.003)) return;
  const steps = white.map(w => Float32Array.from({ length: 256 }, (_, i) => { const v = toLinear(i / 255), near = Math.min(1, Math.max(0, (v - 0.7) / 0.3)); return 255 * toScreen(Math.min(1, v * (1 + (w - 1) * (1 - near)))); }));
  const spread = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16 - 0.5);
  for (let i = 0, n = 0; i < data.length; i += 4, n++) { const d = spread[(n % width & 3) + 4 * (Math.floor(n / width) & 3)]; for (let k = 0; k < 3; k++) data[i + k] = steps[k][data[i + k]] + d; }
}

/** How much shorter the second exposure is that `glareOf` reads, so that a lamp in a glaze still has its true brightness where the picture itself is only white. */
export const SHORTER = 1 / 24;
/** No lens and no eye is clear all through: what is many times brighter than white spreads a little of its light round it. How wide (share of the width of the picture) and how much of the light above white. By eye. */
const SPREADS: [wide: number, much: number][] = [[0.0035, 0.2], [0.012, 0.15], [0.045, 0.1]], BRIGHTEST = 60;
/** What a value of the screen was before the tone curve (Khronos neutral), for grays. */
const before = (v: number): number => v > 0.76 ? 0.0576 / Math.max(0.004, 1 - v) + 0.52 : v < 0.04 ? 0.4 * Math.sqrt(v) : v + 0.04;
/** Light spread round the brightest points, in cells of `cell` pixels. */
export type Glare = { w: number; h: number; cell: number; rgb: Float32Array };
/** Works it out from a picture taken `SHORTER` (RGBA, 0 to 255). Null where nothing is brighter than white, as in most pictures by day. */
export function glareOf(short: ArrayLike<number>, width: number, height: number): Glare | null {
  const cell = Math.max(1, Math.round(width / 480)), w = Math.ceil(width / cell), h = Math.ceil(height / cell), over = new Float32Array(w * h * 3), table = Float32Array.from({ length: 256 }, (_, i) => before(toLinear(i / 255)) / SHORTER);
  let any = false;
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i += 4) {
    const r = table[short[i]], g = table[short[i + 1]], b = table[short[i + 2]], most = Math.max(r, g, b); if (most <= 1.5) continue;
    const part = Math.min(BRIGHTEST, most - 1.5) / most / cell / cell, at = 3 * (Math.floor(y / cell) * w + Math.floor(x / cell)); any = true;
    over[at] += r * part; over[at + 1] += g * part; over[at + 2] += b * part;
  }
  if (!any) return null;
  const rgb = new Float32Array(over.length);
  for (const [wide, much] of SPREADS) { const soft = blurred(over, w, h, wide * w); for (let i = 0; i < rgb.length; i++) rgb[i] += much * soft[i]; }
  return { w, h, cell, rgb };
}
/** Spread evenly over a box three times, which is near a bell curve of this width, across and then up. */
function blurred(from: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2)), n = 2 * r + 1; let a = from.slice(), b = new Float32Array(a.length);
  const along = (count: number, step: number, lines: number, next: number) => { for (let l = 0; l < lines; l++) for (let c = 0; c < 3; c++) { const at = l * next + c; let sum = 0; for (let k = 0; k < r && k < count; k++) sum += a[at + k * step]; for (let k = 0; k < count; k++) { if (k + r < count) sum += a[at + (k + r) * step]; if (k > r) sum -= a[at + (k - r - 1) * step]; b[at + k * step] = sum / n; } } [a, b] = [b, a]; };
  for (let k = 0; k < 3; k++) { along(w, 3, h, 3 * w); along(h, 3 * w, w, 3); }
  return a;
}
/** Lays it over the finished picture (RGBA, 0 to 255, changed in place): what is white stays white. */
export function addGlare(data: Uint8ClampedArray, width: number, { w, h, cell, rgb }: Glare): void {
  const table = Float32Array.from({ length: 256 }, (_, i) => toLinear(i / 255)), height = data.length / 4 / width;
  for (let y = 0, i = 0; y < height; y++) {
    const v = Math.min(h - 1, Math.max(0, (y + 0.5) / cell - 0.5)), y0 = Math.floor(v), fy = v - y0, low = y0 * w, high = Math.min(h - 1, y0 + 1) * w;
    for (let x = 0; x < width; x++, i += 4) {
      const u = Math.min(w - 1, Math.max(0, (x + 0.5) / cell - 0.5)), x0 = Math.floor(u), fx = u - x0, x1 = Math.min(w - 1, x0 + 1);
      for (let c = 0; c < 3; c++) {
        const p = rgb[3 * (low + x0) + c], q = rgb[3 * (high + x0) + c], g = (p + (rgb[3 * (low + x1) + c] - p) * fx) * (1 - fy) + (q + (rgb[3 * (high + x1) + c] - q) * fx) * fy;
        if (g > 0.0005) { const was = table[data[i + c]]; data[i + c] = 255 * toScreen(was + (1 - was) * (1 - Math.exp(-g))); }
      }
    }
  }
}
