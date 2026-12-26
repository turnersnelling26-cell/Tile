// What a photographer does after the shutter: sets white and brightness by what stands in the picture. The path tracer knows the true color of whatever each point
// shows, so the whole picture serves as a grey card: picture divided by color is the light that fell there. For realistic pictures only, and gentle on purpose, so
// that evening light stays warm and tile keeps its color. No browser code.

/** The light in a picture as the camera saw it: how light a sheet of white paper would have come out on average (1 is white), and its tint, with an average of 1. */
export type Light = { level: number; tint: [number, number, number] };
/** How a picture is developed: how much longer the exposure, and what red, green and blue are multiplied by. */
export type Develop = { longer: number; white: [number, number, number] };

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
const SHARE = 0.7, MOST = 0.08;
/** White paper in a well exposed room comes out about this light; a darker picture is brought part of the way there, and never made darker. */
const WELL = 0.62, PART = 0.6, LONGEST = 1.5;
export function develop(l: Light | null): Develop {
  if (!l) return { longer: 1, white: [1, 1, 1] };
  const by = l.tint.map(t => Math.min(1 + MOST, Math.max(1 - MOST, t ** -SHARE))), keep = light(by[0], by[1], by[2]); // as light as before
  return { longer: Math.min(LONGEST, Math.max(1, (WELL / l.level) ** PART)), white: by.map(v => v / keep) as Develop['white'] };
}

/** Puts the white of `develop` on a picture (RGBA, 0 to 255, changed in place). What is white already stays white. Rounded a little up or down in a fixed pattern, so that even paint does not
 *  show steps. */
export function balance(data: Uint8ClampedArray, width: number, white: Develop['white']): void {
  if (white.every(v => Math.abs(v - 1) < 0.003)) return;
  const steps = white.map(w => Float32Array.from({ length: 256 }, (_, i) => { const v = toLinear(i / 255), near = Math.min(1, Math.max(0, (v - 0.7) / 0.3)); return 255 * toScreen(Math.min(1, v * (1 + (w - 1) * (1 - near)))); }));
  const spread = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16 - 0.5);
  for (let i = 0, n = 0; i < data.length; i += 4, n++) { const d = spread[(n % width & 3) + 4 * (Math.floor(n / width) & 3)]; for (let k = 0; k < 3; k++) data[i + k] = steps[k][data[i + k]] + d; }
}
