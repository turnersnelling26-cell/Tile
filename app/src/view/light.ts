// The light in the 3D scene: daylight all round, and the fixtures the user adds. Amounts are real units (lux, lumens),
// scaled so that a normally lit room comes out as a normal picture.
import { AmbientLight, Color, DataTexture, DataUtils, EquirectangularReflectionMapping, HalfFloatType, HemisphereLight, LinearFilter, RectAreaLight, RepeatWrapping, RGBAFormat } from 'three';
import type { Lighting } from '../core/job.ts';
import { toScene } from './camera.ts';

const RAD = Math.PI / 180;
/** Picture brightness per cd/m². White tile under about 600 lux ends up near white. */
const EXPOSURE = 0.005;

/** The color of a glowing body at a temperature, as linear sRGB with a brightness of 1.
 *  Kim et al., "Design of advanced color temperature control system for HDTV applications" (2002), cubic fit, 1667 to 25000 K. */
export function kelvinColor(kelvin: number): [number, number, number] {
  const t = Math.min(25000, Math.max(1667, kelvin));
  const x = t <= 4000 ? -0.2661239e9 / t ** 3 - 0.2343589e6 / t ** 2 + 0.8776956e3 / t + 0.17991
    : -3.0258469e9 / t ** 3 + 2.1070379e6 / t ** 2 + 0.2226347e3 / t + 0.24039;
  const y = t <= 2222 ? -1.1063814 * x ** 3 - 1.3481102 * x ** 2 + 2.18555832 * x - 0.20219683
    : t <= 4000 ? -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867
      : 3.081758 * x ** 3 - 5.8733867 * x ** 2 + 3.75112997 * x - 0.37001483;
  const X = x / y, Z = (1 - x - y) / y; // Y is 1
  return [3.2404542 * X - 1.5371385 - 0.4985314 * Z, -0.969266 * X + 1.8760108 + 0.041556 * Z, 0.0556434 * X - 0.2040259 + 1.0572252 * Z];
}
/** The same, as the camera sees it once set to a white balance. */
const seen = (kelvin: number, white: number) => {
  const a = kelvinColor(kelvin), b = kelvinColor(white);
  return new Color().setRGB(a[0] / b[0], a[1] / b[1], a[2] / b[2]);
};

/** Daylight in a room has touched its walls and floor, and the eye allows for much of its blue, so only this part of the way to 6500 K is left in it. */
const COOL = 0.2;
const dayColor = (l: Lighting) => seen(l.whiteBalance + (6500 - l.whiteBalance) * COOL, l.whiteBalance);

/** A job without lamps has only daylight, which would leave a new job in gloom, so the camera is opened further, as anyone taking a photo there would do. */
export const exposure = (l: Lighting): number => l.lamps.length ? 1 : 1.5;

const WIDTH = 256, HEIGHT = 128;
/** Relative daylight from a direction: a soft sky, a dimmer ground, and one large bright window for tile to reflect. */
function sky(height: number, turned: number): number {
  const edge = (v: number, limit: number) => Math.min(1, Math.max(0, (limit - Math.abs(v)) / 3 + 0.5)); // soft over 3 degrees
  const base = height < 0 ? 0.3 : 0.7 + 0.3 * Math.sin(height * RAD);
  return base + 9 * edge(turned, 26) * edge(height - 18, 26);
}

/** Daylight as a picture of the surroundings, for `scene.environment`. */
export function daylight(l: Lighting): DataTexture {
  const value = new Float64Array(WIDTH * HEIGHT);
  let lux = 0; // on an upright face turned towards the light, for `sky` as it is
  for (let j = 0; j < HEIGHT; j++) for (let i = 0; i < WIDTH; i++) {
    const height = ((j + 0.5) / HEIGHT - 0.5) * 180, angle = ((i + 0.5) / WIDTH - 0.5) * 360;
    // three.js reads column i as the direction atan2(z, x), and z runs the other way from the room's y.
    const turned = ((-angle - l.daylightFromDeg) % 360 + 540) % 360 - 180;
    const v = value[j * WIDTH + i] = sky(height, turned), c = Math.cos(height * RAD);
    lux += v * Math.max(0, c * Math.cos(turned * RAD)) * c * (Math.PI / HEIGHT) * (2 * Math.PI / WIDTH);
  }
  const color = dayColor(l).multiplyScalar(l.daylight / lux * EXPOSURE * l.brightness);
  const data = new Uint16Array(WIDTH * HEIGHT * 4), half = (n: number) => DataUtils.toHalfFloat(Math.min(n, 65000));
  value.forEach((v, i) => data.set([half(v * color.r), half(v * color.g), half(v * color.b), half(1)], i * 4));
  const t = new DataTexture(data, WIDTH, HEIGHT, RGBAFormat, HalfFloatType, EquirectangularReflectionMapping);
  t.wrapS = RepeatWrapping;
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Light that has bounced round the room, for the live view, which follows no paths: what the fixtures give, spread evenly over a room of this many square
 *  metres of walls, floor and ceiling. A closed room with grey surfaces that send back half of what they get holds lumens / area once more (the rule of the integrating sphere). */
export function bounced(l: Lighting, area: number): AmbientLight {
  const sum = new Color(0, 0, 0);
  for (const lamp of l.lamps) sum.add(seen(lamp.kelvin, l.whiteBalance).multiplyScalar(lamp.lumens / area * EXPOSURE * l.brightness));
  return new AmbientLight(sum, 1);
}

/** Daylight thrown back up by the floor, for the live view: without it a ceiling, which no lamp shines on, would be the darkest thing in the room. */
export const fromFloor = (l: Lighting, area: number): HemisphereLight => new HemisphereLight('#000000', dayColor(l), (0.4 * l.daylight + 1.2 * l.lamps.reduce((t, x) => t + x.lumens, 0) / area) * EXPOSURE * l.brightness);

/** What a window shows: daylight three times as bright as the wall it lights, so it looks lit from outside. */
export const windowGlow = (l: Lighting): Color => seen(6500, l.whiteBalance).multiplyScalar(3 * l.daylight / Math.PI * EXPOSURE * l.brightness);

export const fixtures = (l: Lighting): RectAreaLight[] => l.lamps.map(lamp => {
  const light = new RectAreaLight(seen(lamp.kelvin, l.whiteBalance), 1, lamp.size[0] / 1000, lamp.size[1] / 1000);
  light.power = lamp.lumens * EXPOSURE * l.brightness;
  light.position.copy(toScene([lamp.at.x, lamp.at.y, lamp.at.z]));
  light.rotation.set(-Math.PI / 2, 0, lamp.turnDeg * RAD); // shines straight down
  light.name = lamp.id;
  (light as { visibleToCameraRays?: boolean }).visibleToCameraRays = false; // seen in reflections, but never blocks the view
  return light;
});
