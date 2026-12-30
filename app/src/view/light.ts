// The light in the 3D scene: daylight all round, and the fixtures the user adds. Amounts are real units (lux, lumens),
// scaled so that a normally lit room comes out as a normal picture.
import { AmbientLight, Color, DataTexture, DataUtils, DirectionalLight, EquirectangularReflectionMapping, HalfFloatType, HemisphereLight, LinearFilter, RectAreaLight, RepeatWrapping, RGBAFormat, SpotLight } from 'three';
import { area, poly } from '../core/geometry.ts';
import { cutFrom, isTile, type Job, type Lamp, type Lighting, type Thing } from '../core/job.ts';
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
const COOL = 0.08;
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
/** The same without that window, for judging color: its image in a dark glaze is a white patch with a hard edge. Light comes from all round, a little more from the side of the window and from above, and nowhere is there an edge. */
const softSky = (height: number, turned: number): number => 1 + 0.35 * Math.cos(height * RAD) * Math.cos(turned * RAD) + 0.25 * Math.sin(height * RAD);

/** Daylight as a picture of the surroundings, for `scene.environment`. */
export function daylight(l: Lighting, soft = false): DataTexture {
  const value = new Float64Array(WIDTH * HEIGHT);
  let lux = 0; // on an upright face turned towards the light, for `sky` as it is
  for (let j = 0; j < HEIGHT; j++) for (let i = 0; i < WIDTH; i++) {
    const height = ((j + 0.5) / HEIGHT - 0.5) * 180, angle = ((i + 0.5) / WIDTH - 0.5) * 360;
    // three.js reads column i as the direction atan2(z, x), and z runs the other way from the room's y.
    const turned = ((-angle - l.daylightFromDeg) % 360 + 540) % 360 - 180;
    const v = value[j * WIDTH + i] = (soft ? softSky : sky)(height, turned), c = Math.cos(height * RAD);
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

/** Out of doors: how high the sun stands (degrees), and how the light falling on level ground is shared by sky and sun on a clear day. Our own, for looks. */
const SUN_UP = 44, FROM_SKY = 0.3;
/** The sky over a yard: clear with the sun up, the last warm hour with the sun low, or thin cloud with the same light everywhere. */
export type OpenSky = 'sun' | 'low' | 'even';
/** The last hour, by eye: how high its sun stands, its color, and how the light on the ground is shared. Its warmth stays in the picture, as a camera set by hand for daylight keeps it: this much of it is taken out. */
const LOW = { up: 14, kelvin: 3400, fromSky: 0.4, takenOut: 0.2 };
/** The camera is closed this much in the sun, so that pale tile keeps its color. By eye. */
const IN_SUN = 0.72;
const SKY = [1024, 512] as const;
/** A sky with thin clouds, brighter near the sun, and how much of its light falls on level ground, in all and by color. The last one is kept, for it stays the same while the job is worked on. */
let painted: { key: string; rgb: Float32Array; falls: number; by: number[] } | null = null;
function paintSky(sun: [number, number, number], kind: OpenSky): { rgb: Float32Array; falls: number; by: number[] } {
  const [w, h] = SKY, rgb = new Float32Array(w * h * 3), by = [0, 0, 0], sunny = kind !== 'even', low = kind === 'low'; let falls = 0;
  const random = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const smooth = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), [u, v] = [x - i, y - j].map(t => t * t * (3 - 2 * t)); return (random(i, j) * (1 - u) + random(i + 1, j) * u) * (1 - v) + (random(i, j + 1) * (1 - u) + random(i + 1, j + 1) * u) * v; };
  const cloud = (x: number, y: number) => 0.5 * smooth(x, y) + 0.26 * smooth(2.1 * x + 7, 2.1 * y) + 0.14 * smooth(4.3 * x, 4.3 * y + 3) + 0.1 * smooth(9 * x, 9 * y);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const height = ((j + 0.5) / h - 0.5) * Math.PI, angle = -((i + 0.5) / w - 0.5) * 2 * Math.PI, c = Math.cos(height), z = Math.sin(height), x = c * Math.cos(angle), y = c * Math.sin(angle), k = (j * w + i) * 3;
    let color = [0.16, 0.19, 0.13]; // the ground, where nothing else covers it
    if (z > 0) {
      const t = (1 - z) ** 3.2, near = sunny ? Math.max(0, x * sun[0] + y * sun[1] + z * sun[2]) ** 24 * 0.7 : 0, white = Math.min(1, Math.max(0, (cloud(x / (z + 0.22) * 1.5, y / (z + 0.22) * 1.9) - (sunny ? 0.55 : 0.3)) * 4.5)) * Math.min(1, z * 5) * (sunny ? 0.8 : 0.95);
      // Low sun: deep blue overhead, peach at the horizon and stronger on the side of the sun, clouds lit from below.
      const side = low ? 0.55 + 0.45 * (x * sun[0] + y * sun[1]) / Math.max(1e-6, c * Math.hypot(sun[0], sun[1])) : 0, top = low ? [0.12, 0.21, 0.44] : [0.2, 0.4, 0.8], rim = low ? [0.62 + 0.5 * side, 0.52 + 0.14 * side, 0.56 - 0.2 * side] : [0.74, 0.86, 0.98], puff = low ? [0.95, 0.62, 0.52] : [1.02, 1.03, 1.06], glow = low ? [1.5, 0.85, 0.4] : [1, 1, 1];
      color = top.map((v, n) => { const clear = v * (1 - t) + rim[n] * t + near * glow[n]; return clear * (1 - white) + puff[n] * white; });
      const part = z * c * (Math.PI / h) * (2 * Math.PI / w); falls += (0.3 * color[0] + 0.6 * color[1] + 0.1 * color[2]) * part; color.forEach((v, n) => by[n] += v * part);
    }
    rgb.set(color, k);
  }
  return { rgb, falls, by };
}
/** The sky over a yard, as what lights it and as what one sees of it, and the sun, unless the light is to be even. The amount of daylight is what falls on level ground. */
export function openSky(l: Lighting, kind: OpenSky): { around: DataTexture; seen: DataTexture; sun: DirectionalLight | null } {
  const sunny = kind !== 'even', low = kind === 'low', all = l.daylight * EXPOSURE * l.brightness * (sunny ? IN_SUN : 1), day = seen(sunny ? 5600 : 6300, l.whiteBalance), a = l.daylightFromDeg * RAD, up = (low ? LOW.up : SUN_UP) * RAD, sun: [number, number, number] = [Math.cos(up) * Math.cos(a), Math.cos(up) * Math.sin(a), Math.sin(up)];
  const key = `${kind}/${l.daylightFromDeg}`; if (painted?.key !== key) painted = { key, ...paintSky(sun, kind) };
  const { rgb, falls, by } = painted, [w, h] = SKY;
  // The camera is set for the light on the ground, sun and blue sky together: grey tile stays grey there, and only shade looks cooler.
  const share = low ? LOW.fromSky : sunny ? FROM_SKY : 1, own = day.toArray(), warm = low ? seen(LOW.kelvin, l.whiteBalance).toArray().map((v, n) => v / own[n]) : [1, 1, 1], set = by.map((v, n) => (1 / ((1 - share) * warm[n] + share * v / falls)) ** (low ? LOW.takenOut : 1) / own[n]);
  const texture = (much: number, tint: number[]) => {
    const data = new Uint16Array(w * h * 4), one = DataUtils.toHalfFloat(1);
    for (let i = 0; i < w * h; i++) { for (const n of [0, 1, 2]) data[4 * i + n] = DataUtils.toHalfFloat(Math.min(65000, rgb[3 * i + n] * much * tint[n])); data[4 * i + 3] = one; }
    const t = new DataTexture(data, w, h, RGBAFormat, HalfFloatType, EquirectangularReflectionMapping); t.wrapS = RepeatWrapping; t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t;
  };
  const light = sunny ? new DirectionalLight(day.clone().multiply(new Color(...set.map((v, n) => v * warm[n]) as [number, number, number])), all * (1 - share) / Math.sin(up)) : null; light?.position.copy(toScene([sun[0] * 1000, sun[1] * 1000, sun[2] * 1000])); if (light) light.name = 'sun';
  // What is seen of the sky stays as bright as a camera set for the ground shows it, whatever the light.
  return { around: texture(all * share / falls, day.toArray().map((v, n) => v * set[n])), seen: texture((low ? 0.75 : 0.9) / exposure(l), [1, 1, 1]), sun: light };
}

/** Light that has bounced round the room, for the live view, which follows no paths: what the fixtures give, spread evenly over a room of this many square
 *  metres of walls, floor and ceiling. A closed room with grey surfaces that send back half of what they get holds lumens / area once more (the rule of the integrating sphere). */
export const bounced = (l: Lighting, area: number, /** `handedOn` of the room. */ on = 1): AmbientLight => new AmbientLight(ofLamps(l, area).multiplyScalar(on), 1);
/** How often light goes on from wall to wall in a room whose surfaces send back this share of it, against the usual room of a job, which sends back `USUAL`: a white bath oftener, one of deep green all round half as often. The live view alone needs it: a picture follows the light. */
const USUAL = 0.61;
export const handedOn = (share: number): number => Math.min(1.6, Math.max(0.4, share / (1 - share) * (1 - USUAL) / USUAL));
/** The light of all lamps in their own colors, spread over so many square metres. */
function ofLamps(l: Lighting, area: number): Color {
  const sum = new Color(0, 0, 0);
  for (const lamp of l.lamps) sum.add(seen(lamp.kelvin, l.whiteBalance).multiplyScalar(lamp.lumens / area * EXPOSURE * l.brightness));
  return sum;
}

/** Daylight thrown back up by the floor, for the live view: without it a ceiling, which no lamp shines on, would be the darkest thing in the room. */
export const fromFloor = (l: Lighting, area: number): HemisphereLight => new HemisphereLight('#000000', dayColor(l).multiplyScalar(0.4 * l.daylight * EXPOSURE * l.brightness).add(ofLamps(l, area).multiplyScalar(1.2)), 1);

/** A share of the daylight, spread evenly over a room whose walls throw it back and forth. For the live view. */
export const evenDay = (l: Lighting, share: number): AmbientLight => new AmbientLight(dayColor(l).multiplyScalar(share * l.daylight * EXPOSURE * l.brightness), 1);

/** What a window shows: daylight three times as bright as the wall it lights, so it looks lit from outside. Where all daylight comes in at the windows, they are as bright as it takes: `open`
 *  says how large the room is all round and how large its panes are (m²). In a room whose surfaces send back `BACK` of the light, lumens / area / (1 - BACK) falls on each on average. */
export const windowGlow = (l: Lighting, open?: { room: number; panes: number }): Color => (open ? dayColor(l) : seen(6500, l.whiteBalance)).multiplyScalar((open ? open.room * (1 - BACK) / open.panes : 3) * l.daylight / Math.PI * EXPOSURE * l.brightness);
const BACK = 0.6;
/** A pane as a lamp, for the live view, where what glows lights nothing. Turn it with `lookAt` to a point in front of it. */
export function paneLight(glow: Color, width: number, height: number): RectAreaLight {
  const light = new RectAreaLight(glow, 1, width, height); light.name = 'pane'; return light;
}

/** A round light with a beam: it falls off evenly from the middle, and is half as bright at the edge of the beam. Its candela follow from the lumens: spread like that they fill 2π (1 - cos(beam / 2)). */
function downlight(lamp: Lamp, l: Lighting): SpotLight {
  const half = Math.cos(lamp.beam! / 2 * RAD), light = new SpotLight(seen(lamp.kelvin, l.whiteBalance), lamp.lumens / (2 * Math.PI * (1 - half)) * EXPOSURE * l.brightness, 0, Math.acos(Math.max(0, 2 * half - 1)), 1, 2);
  light.position.copy(toScene([lamp.at.x, lamp.at.y, lamp.at.z]));
  light.target.position.set(0, -1, 0); light.add(light.target);
  light.name = lamp.id;
  (light as { radius?: number }).radius = lamp.size[0] / 2000; // for soft shadows in pictures
  return light;
}

/** What a round light spills beside its beam, for the live view, where a lens that glows lights nothing: this share of the light straight below. Without it glaze at eye level, which mirrors the lamp from beside, shows none. */
export const SPILLS = 0.1;
export const spilled = (l: SpotLight): SpotLight => { const s = new SpotLight(l.color, l.intensity * SPILLS, 0, 86 * RAD, 1, 2); s.position.copy(l.position); s.target.position.copy(l.target.position); s.add(s.target); s.name = `${l.name}/spill`; return s; };

export const fixtures = (l: Lighting): (RectAreaLight | SpotLight)[] => l.lamps.map(lamp => {
  if (lamp.beam) return downlight(lamp, l);
  const light = new RectAreaLight(seen(lamp.kelvin, l.whiteBalance), 1, lamp.size[0] / 1000, lamp.size[1] / 1000);
  light.power = lamp.lumens * EXPOSURE * l.brightness;
  light.position.copy(toScene([lamp.at.x, lamp.at.y, lamp.at.z]));
  light.rotation.set(-Math.PI / 2, 0, lamp.turnDeg * RAD); // shines straight down
  light.name = lamp.id;
  (light as { visibleToCameraRays?: boolean }).visibleToCameraRays = false; // seen in reflections, but never blocks the view
  return light;
});

/** How many walls it touches, by measure beside realistic pictures: with more the tile comes nearer to them, but white paint beside it turns peach. */
const TIMES = 1.3;
/** Tile that gives back less light than this colors the room less: a navy wall swallows light, and white paint beside it stays white. And where the tile covers less than this share of the room, as behind a counter, painted walls make up for the rest. By eye, beside realistic pictures. */
const GIVES = 0.4, COVERS = 0.3, PAINT = 0.8;
/** The color light takes on in a room by going from wall to wall, with a brightness of 1: that of its tile and stone, by area. Beside beige tile everything is a little warmer. The realistic
 *  picture follows the light and has this by itself; without it the live view looks greyer than the picture. */
export function roomTint(job: Job, /** Square millimeters round the room. */ round = 0): Color {
  const sum = new Color(0, 0, 0), color = new Map(job.materials.map(m => [m.id, m.color])); let all = 0;
  for (const s of job.surfaces) {
    const l = job.layers.find(l => l.surface === s.id && !('region' in l && l.region)), of = (l && cutFrom(l)[0]) ?? null, size = area([poly(s.outline)]);
    // A composed wall is as colorful as its tiles together, not as the one it was laid with first.
    const own = new Color(of && color.get(of) || s.color), m = job.materials.find(m => m.id === of), swaps = l?.type === 'field' && m && isTile(m) ? l.swaps : [], each = swaps.length && m && isTile(m) ? Math.min(m.size[0] * m.size[1] / size, 1 / swaps.length) : 0;
    const mean = new Color(0, 0, 0).add(own.clone().multiplyScalar(1 - each * swaps.length)); for (const w of swaps) mean.add(new Color(color.get(w.material) ?? s.color).multiplyScalar(each));
    sum.add(mean.multiplyScalar(size)); all += size;
  }
  if (!all) return new Color(1, 1, 1);
  const paint = Math.max(0, round * COVERS - all); sum.add(new Color(PAINT, PAINT, PAINT).multiplyScalar(paint)); all += paint;
  // Light touches more than one wall on its way, and takes on some of the color each time.
  sum.multiplyScalar(1 / all); const gives = Math.min(1, (0.2126 * sum.r + 0.7152 * sum.g + 0.0722 * sum.b) / GIVES); sum.setRGB(sum.r ** TIMES, sum.g ** TIMES, sum.b ** TIMES);
  const light = 0.2126 * sum.r + 0.7152 * sum.g + 0.0722 * sum.b; return light > 0 ? sum.multiplyScalar(gives / light).addScalar(1 - gives) : new Color(1, 1, 1);
}

/** A hood that is lit: two small lamps under its front half, this strong together (lumens, for a camera that is not opened further). Ours by eye. */
const UNDER_HOOD = 260, HOOD_LENS = 60, HOOD_BEAM = 130;
/** The lamps every range hood has in its underside, for pictures by lamplight: without them the hood keeps the light of the ceiling off the tile behind the range, which came out nearly black, and that is where one looks. None by day, out of doors,
 *  or where the job has a lamp there already, and none in a plain box that is called a hood, as of plaster: a blind critic liked its shade on the tile better, twice. */
export function hoodLamps(job: Pick<Job, 'things' | 'lighting'>, stood: readonly Thing[] = []): Lamp[] {
  const { lamps, daylight, brightness } = job.lighting; if (!lamps.length || daylight > BY_LAMPS) return [];
  const mid = (t: Thing, out: number): [number, number] => { const a = t.turnDeg * RAD, u = t.size[0] / 2, v = t.size[1] * out; return [t.at.x + u * Math.cos(a) + v * Math.sin(a), t.at.y + u * Math.sin(a) - v * Math.cos(a)]; };
  const within = (t: Thing, [x, y]: readonly [number, number]) => { const a = t.turnDeg * RAD, [dx, dy] = [x - t.at.x, y - t.at.y], u = dx * Math.cos(a) + dy * Math.sin(a), v = dx * Math.sin(a) - dy * Math.cos(a); return u > 0 && u < t.size[0] && v > 0 && v < t.size[1]; };
  return [...job.things, ...stood].filter(t => t.kind === 'hood' && !lamps.some(l => l.at.z > t.at.z - 400 && l.at.z < t.at.z + t.size[2] && within(t, [l.at.x, l.at.y])))
    .flatMap(t => [-0.25, 0.25].map((by, i): Lamp => { const [x, y] = mid(t, 0.6), a = t.turnDeg * RAD; return { id: `${t.id}/light-${i + 1}`, name: `Light in ${t.name.toLowerCase()}`, at: { x: x + by * t.size[0] * Math.cos(a), y: y + by * t.size[0] * Math.sin(a), z: t.at.z - 4 }, size: [HOOD_LENS, HOOD_LENS], turnDeg: 0, lumens: UNDER_HOOD / 2 / Math.max(1, brightness), kelvin: Math.min(...lamps.map(l => l.kelvin)), beam: HOOD_BEAM }; }));
}
/** With less daylight than this (lux) a room is lit by its lamps. */
export const BY_LAMPS = 60;
