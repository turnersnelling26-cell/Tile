// Turns what a finish is made of (core/finishes.ts) into a material both renderers draw the same way: polish, a glaze as a clear layer of its own, sheen, metal, glass and grit.
import { BufferAttribute, type BufferGeometry, Color, DataTexture, LinearFilter, type Mesh, MeshPhysicalMaterial, RGBAFormat, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { easeOf, isSanded, SURFACES, surfaceOf, type Build } from '../core/finishes.ts';
import { signedArea, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { isShaped, type Job, type Material } from '../core/job.ts';
import { breathOf, fineOf, hash, randoms, roughSlab, slabOf, type Faced, type Skin, type Slab } from './slab.ts';

/** Glaze over tile made by hand, for looks only: how much further its face rolls than the relief that is entered, how rough the glaze is, and the same for a dull face. Ours by eye. */
const ROLLS = 1.9, WET = 0.07, DULL_ROLLS = 1.5;
/** On pale tile that glaze stays crisp: with soft glints and even shades a white wall looked washed out (blind critics, 5 to 1). */
const WET_PALE = 0.045;
const wetOf = (color: string): number => WET + (WET_PALE - WET) * Math.min(1, Math.max(0, (paleness(color) - DEEP) / (PALE - DEEP)));
/** Under its mirror such a glaze throws a wide soft shine: pinholes, crackle and brush marks too fine to draw. By day it hardly shows, but round a lamp it is the glow over the tiles beside. How rough it is, and how much of the light on the face it takes. By eye. */
const GLOW = 0.28, GLOWS = 1;
/** How far such a tile leans at most (slope), how far its sides lie inside their line (mm, and as a share of its short side), and the most tiles of a layer that get this. */
const LEANS = 0.12, SHORT = 0.9, SHARE = 0.012;
/** Whether a tile looks made by hand: by its glaze, or, where it is dull, by a face that only rolls, without markings or a pattern (`handmade` in core/looks.ts). */
export const byHand = (m: Material): boolean => { const s = surfaceOf(m); return s === 'handmade' || m.type === 'tile' && (s === 'matte' || s === 'satin') && !m.bumps && !m.marks && !m.veins.amount && m.relief.height >= 0.6 && m.relief.spacing >= 40; };
/** Fired brick: dull and mottled, with a face too fine in its relief to roll. Its sides are no straighter than those of hand-made tile, some pieces come redder out of the kiln and some grayer, and fire leaves a trace of sheen (how rough). */
export const isBrick = (m: Material): boolean => m.type === 'tile' && surfaceOf(m) === 'matte' && !m.bumps && !m.marks && !m.veins.amount && m.veins.clouds > 0 && m.relief.height >= 0.6 && m.relief.spacing < 40;
/** Brick as jobs made before 27 Dec 2026 keep it, with a trace of veins along each piece that reads as wood grain, most of all in herringbone: drawn as it is chosen today (`faceOf` in core/looks.ts). */
export const firedClay = (m: Material): Material => m.type === 'tile' && !m.bumps && !m.marks && m.veins.amount > 0 && m.veins.amount < 25 && m.veins.spacing === 38 && m.relief.height === 0.8 && m.relief.spacing === 14 ? { ...m, veins: { ...m.veins, amount: 0, spacing: 44 }, relief: { height: 0.8, spacing: 17 } } : m;
const FIRED = 0.52, FIRED_ROLLS = 1.8;
/** The way a tile made by hand leans: most a little, some a lot, so that a window shows on one and is gone on the next. Only the light sees it. */
export function handTip(seed: number): Point { const r = randoms(seed ^ 0x2f6e2b1), way = r() * 2 * Math.PI, much = LEANS * (0.1 + 0.9 * r() ** 1.5); return [Math.cos(way) * much, Math.sin(way) * much]; }
/** How its glaze gathers at the edge: hardly on one tile, dark and wide on another, and less on a pale glaze, where it would look like a drawn frame. */
export const handRim = (build: Build, seed: number, base: string): Build => { if (!build.rim) return build; const r = randoms(seed ^ 0x11c9dc5), pale = Math.max(...new Color(base).toArray()); return { ...build, rim: { dark: build.rim.dark * (1 - 0.6 * pale) * (0.12 + 0.88 * r() ** 1.5), wide: build.rim.wide * (0.55 + 0.65 * r()) } }; };

type Texture = (s: Skin, isColor: boolean) => DataTexture;
export type Dressed = { build: Build; slab: Slab; look: MeshPhysicalMaterial; ease: number; /** Glass is drawn as a colored back this far (mm) under a clear front. */ under: number;
  /** Set while the slab is only a stand-in: which one has to be painted, and what puts it on. */ waits: { m: Faced; wear: (slab: Slab) => void } | null };

/** The slab of a material as its surface has it: some have relief even where none was entered. */
const facedAs = (m: Material, build: Build): Faced => build.relief && !m.relief.height && !m.bumps ? { ...m, relief: build.relief, finish: build.finish } : m;
/** The plain color a chrome or painted thing of this finish shines with. */
export const roughOf = (finish: Material['finish']): number => ({ gloss: 0.06, satin: 0.35, matte: 0.75, textured: 0.95 })[finish];

/** `had` finds a slab that is painted already. Without it every slab is painted here and now. */
export function dress(m: Material, px: number, textures: DataTexture[], texture: Texture, had?: (m: Faced, px: number) => Slab | null, hand = false): Dressed {
  const build = SURFACES[surfaceOf(m)], faced = facedAs(m, build), done = had ? had(faced, px) : slabOf(faced, px), slab = done ?? roughSlab(faced), look = new MeshPhysicalMaterial({ vertexColors: true, metalness: build.metal }), add = (s: Skin, isColor = false) => { const t = texture(s, isColor); textures.push(t); return t; };
  const breath = add(breathOf(build.vary)), even = 1 / (1 - build.vary / 2); // so that the middle of the patches is the roughness that was asked for
  look.roughness = Math.min(1, (isBrick(m) ? FIRED : build.rough) * even); look.roughnessMap = breath;
  const bump = (bumps: NonNullable<Slab['relief']>) => {
    const map = add(bumps), rolls = bumps.steepest * (isBrick(m) ? FIRED_ROLLS : hand ? build.coat === null ? DULL_ROLLS : ROLLS : 1), scale = new Vector2(rolls, rolls);
    if (build.coat !== null) { look.clearcoatNormalMap = map; look.clearcoatNormalScale.copy(scale); }
    // Orange peel is in the glaze only; everything else is in the face itself.
    if (build.micro !== 'peel' || slab.relief) { look.normalMap = map; look.normalScale.copy(scale); }
  }, wear = (slab: Slab) => { if (slab.color) look.map = add(slab.color, true); if (slab.relief) bump(slab.relief); };
  if (build.coat !== null) {
    look.clearcoat = 1; look.clearcoatRoughness = Math.min(1, (hand ? wetOf(m.color) : build.coat) * even); look.clearcoatRoughnessMap = breath;
    look.specularIntensity = 0.25; // under a glaze the body meets glass, not air, and hardly shines by itself
    if (hand) { look.specularIntensity = GLOWS; look.roughness = GLOW * even; }
  }
  wear(slab); if (!slab.relief && build.micro) bump(fineOf(build.micro));
  return { build, slab, look, waits: done ? null : { m: faced, wear }, ease: easeOf(m), under: surfaceOf(m) === 'glass' && !isShaped(m) && m.thickness > 3 ? Math.min(3, m.thickness * 0.5) : 0 };
}

/** What a photographer's filter leaves of the shine on a glaze: of its mirror, and of the light its body throws back under it, and how much wider the mirror of a hand-made one then spreads, so that a lamp in it is no hard shard.
 *  Mirror and soft shine each send back as much as a whole glaze does (4% from the front), so a pale room was laid twice over the tile, which took a third to half of the color out of a deep petrol. By eye, and by measure beside the same tile without any shine. */
const MIRRORS = 0.85, UNDER = 0.13, SPREAD = 1.4;
/** Tile lighter than this (share of the light it sends back) keeps all its shine, for a veil does not show there and the lamp in it is what says gloss; darker than the first, the filter is turned all the way. */
const DEEP = 0.2, PALE = 0.5;
function paleness(color: string): number { const { r, g, b } = new Color(color); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
/** Turns that filter for a glaze over this color. For realistic pictures only: the live view was not judged with it. What has no glaze stays as it is. */
export function unveil(look: MeshPhysicalMaterial, color: string): void {
  if (!look.clearcoat) return;
  const turned = Math.min(1, Math.max(0, (PALE - paleness(color)) / (PALE - DEEP))), to = (from: number, by: number) => from + (by - from) * turned;
  if (look.specularIntensity >= GLOWS) look.clearcoatRoughness *= to(1, SPREAD);
  look.clearcoat *= to(1, MIRRORS); look.specularIntensity = to(look.specularIntensity, Math.min(look.specularIntensity, UNDER));
}
/** For light to judge color by the filter is turned further, and what a glaze still mirrors is spread, so that it has no edges: how much is left, and how rough it is at least. By eye. */
const DIMMED = 0.6, SPREADS = 0.18;
export function dim(look: MeshPhysicalMaterial): void { if (look.clearcoat) { look.clearcoat *= DIMMED; look.clearcoatRoughness = Math.max(SPREADS, look.clearcoatRoughness); } }
/** The tone curve of a picture takes a layer of shine off everything (Khronos neutral, 4%), which dull and dark things such as charcoal grout and brown brick do not have: they came out nearly black, and brown turned orange. This is the color
 *  (as light) that comes out as the one asked for, in the light a tiled wall usually has in a picture. */
const ON_WALL = 0.62, SHINES = 0.02;
export function undarkened(c: readonly number[]): number[] {
  const low = Math.min(...c), want = ON_WALL * low, more = Math.max(0, ((want < 0.04 ? 0.4 * Math.sqrt(want) : want + 0.04) - SHINES) / ON_WALL - low); return c.map(v => Math.min(1, v + more));
}
/** Gives the grout, the sealant and the brick of a picture that color, by the name of their mesh. */
export function undarken(o: Mesh<BufferGeometry, MeshPhysicalMaterial>, job: Pick<Job, 'layers' | 'materials'>): void {
  const [, layer, what, id] = o.name.split('/'), look = o.material;
  if (what === 'grout' || what === 'hollow' || what === 'bed') look.color.setRGB(...undarkened(look.color.toArray()) as [number, number, number]);
  else if (what === 'edge') { const c = o.geometry.getAttribute('color'); for (let i = 0; c && i < c.count; i++) c.setXYZ(i, ...undarkened([c.getX(i), c.getY(i), c.getZ(i)]) as [number, number, number]); }
  else if (what === 'tile') { const of = job.layers.find(l => l.id === layer), m = job.materials.find(m => m.id === (id ?? (of && 'material' in of ? of.material : ''))); if (!m || !isBrick(firedClay(m))) return; const own = new Color(m.color).toArray(), by = undarkened(own); look.color.setRGB(...own.map((v, i) => by[i] / Math.max(v, 0.01)) as [number, number, number]); }
}
/** The color of the tile in a mesh, from its name (scene.ts): surface/layer/tile, then the material where it is not the first of its layer. Null for anything else. */
export function tileOf(job: Pick<Job, 'layers' | 'materials'>, name: string): string | null {
  const [, layer, what, id] = name.split('/'); if (what !== 'tile') return null;
  const of = job.layers.find(l => l.id === layer), m = job.materials.find(m => m.id === id) ?? job.materials.find(m => of && 'material' in of && m.id === of.material);
  return m?.color ?? null;
}

/** What is printed on such a tile is drawn as on any other. */
export const calm = (look: MeshPhysicalMaterial, build: Build): void => { const k = 1 / (build.coat === null ? DULL_ROLLS : ROLLS); if (build.coat !== null) look.clearcoatRoughness = Math.min(1, build.coat / (1 - build.vary / 2)); look.normalScale.multiplyScalar(k); look.clearcoatNormalScale.multiplyScalar(k); };

/** The clear front of a glass tile. Neither renderer bends light in it: what shows is its depth, and the light on its rounded edge. */
export const clearFront = (): MeshPhysicalMaterial => new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.03, metalness: 1, opacity: 0.03, transparent: true });

/** Porcelain and enamel: a white body, which spreads the light, under a clear glaze, which mirrors it almost sharply: any sharper, a lamp draws a line in a basin like a crack. */
export const glazedLook = (color: string): MeshPhysicalMaterial => new MeshPhysicalMaterial({ color, roughness: 0.5, specularIntensity: 0.25, clearcoat: 1, clearcoatRoughness: 0.14 });
/** Metal of a fixture. What is nearly black is a coat over metal, powder or a dark patina: as bare metal of that color it would throw back nothing, not even a soft light along its edge. */
export function metalLook(color: string, roughness: number): MeshPhysicalMaterial {
  const { r, g, b } = new Color(color), coated = Math.max(r, g, b) < 0.09;
  return new MeshPhysicalMaterial({ color, roughness: coated ? Math.min(roughness, 0.38) : roughness, metalness: coated ? 0 : 1 });
}
/** The cover of a drain, brushed. As bare metal it would mirror only the wall behind it, and steel before green tile came out as a black stripe: brushed under a lamp it throws light every way, as paint of its color does. By eye. */
export function brushedLook(color: string): MeshPhysicalMaterial {
  const c = new Color(color); if (Math.max(c.r, c.g, c.b) < 0.09) return metalLook(color, 0.42);
  c.lerp(new Color('#ffffff'), 0.22); return new MeshPhysicalMaterial({ color: c, roughness: 0.42, metalness: 0.35 });
}
/** Whether a color that is given to a thing of sheet metal, such as a hood, names bare metal and not paint: the gray of steel, or the yellow to red of brass and copper. White, cream, black and strong or dark colors are paint, as is all that is matte. By eye. */
export function bareMetal(color: string, finish: Material['finish']): boolean {
  if (finish === 'matte' || finish === 'textured') return false;
  const { h, s, l } = new Color(color).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace), deg = h * 360;
  return s < 0.05 || s < 0.13 && (deg < 60 || deg > 190 && deg < 230) ? l > 0.45 && l < 0.84 : deg > 12 && deg < 52 && s > 0.28 && l > 0.36 && l < 0.63;
}
/** Such sheet metal, brushed. Brass and copper are drawn paler than the color that stands for them, and mirror more: in their full color a plain sheet of them looks like mustard paint. */
export function sheetMetal(color: string): MeshPhysicalMaterial {
  const c = new Color(color), { h, s, l } = c.getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace), warm = s >= 0.13; if (warm) c.setHSL(h, s * 0.56, Math.min(0.68, l + 0.11), SRGBColorSpace);
  return new MeshPhysicalMaterial({ color: c, roughness: warm ? 0.3 : 0.42, metalness: 1 });
}
/** The edge of a sheet of glass, where one looks through a hand's width of it: deeper in color than the sheet is held to be, and polished. */
export const edgeLook = (color: string): MeshPhysicalMaterial => { const c = new Color(color); c.multiplyScalar(0.6); return new MeshPhysicalMaterial({ color: c, roughness: 0.06 }); };

/** How bright the rim of a lens is, as a share of its middle: behind frosted glass the light sits in the middle. Evenly bright to the rim, its mirror image in a rolling glaze had edges as hard as cut paper. By eye. */
const RIM = 0.06, FROSTED = 128;
/** Lets a lens of radius `r` (metres) fade toward its rim. */
export function frost(lens: Mesh<BufferGeometry, MeshPhysicalMaterial>, r: number): void {
  const data = new Uint8Array(FROSTED * FROSTED * 4).fill(255);
  for (let j = 0, i = 0; j < FROSTED; j++) for (let k = 0; k < FROSTED; k++, i += 4) { const d = Math.min(1, Math.hypot((k + 0.5) / FROSTED - 0.5, (j + 0.5) / FROSTED - 0.5) * 2); data[i] = data[i + 1] = data[i + 2] = Math.round(255 * (RIM + (1 - RIM) * Math.cos(d * Math.PI / 2))); }
  const map = new DataTexture(data, FROSTED, FROSTED, RGBAFormat); map.minFilter = map.magFilter = LinearFilter; map.needsUpdate = true; lens.material.emissiveMap = map;
  const g = lens.geometry, p = g.getAttribute('position'); g.computeBoundingBox(); const mid = g.boundingBox!.getCenter(new Vector3());
  g.setAttribute('uv', new BufferAttribute(Float32Array.from({ length: p.count * 2 }, (_, i) => 0.5 + ((i % 2 ? p.getY(i >> 1) - mid.y : p.getX(i >> 1) - mid.x)) / r / 2), 2));
}

/** Sealant is smooth, but tooled and dusted by hand it hardly mirrors: any shinier, the sun turns a black joint white. */
export const sealantLook = (color: string | null): MeshPhysicalMaterial => new MeshPhysicalMaterial({ color: color ?? '#ffffff', vertexColors: color === null, roughness: 0.8, specularIntensity: 0.5 });
/** Grout with its grains, or sealant. */
export function groutLook(m: Material, joint: number, textures: DataTexture[], texture: Texture): MeshPhysicalMaterial {
  if (m.type === 'sealant') return sealantLook(m.color);
  const fine = fineOf(isSanded(m, joint) ? 'sand' : 'cement'), t = texture(fine, false), look = new MeshPhysicalMaterial({ color: m.color, roughness: 0.92, normalMap: t });
  textures.push(t); look.normalScale.setScalar(fine.steepest);
  return look;
}

/** The color toward the edges: darker, and a little stronger, as glaze is where it is thick. */
export const rimOf = (color: [number, number, number], { rim }: Build, base: string): { color: [number, number, number]; wide: number } | undefined => {
  if (!rim) return undefined;
  const own = new Color(base).toArray(), most = Math.max(...own, 0.01);
  return { wide: rim.wide, color: color.map((v, i) => v * (1 - rim.dark * (1 - 0.45 * own[i] / most))) as [number, number, number] };
};

/** A handmade tile has no straight sides: those it was made with wander inwards by up to `most` mm. A side that was cut stays straight, and so do the corners between.
 *  With `askew` each side also lies a little inside its line, more at one end than at the other, so that no two joints are as wide. Without `fine` only that, which adds no corners. */
export function wandering(shape: Poly, whole: Ring, seed: string, most = 0.7, askew = false, fine = true): Poly {
  const on = ([x, y]: Point, [a, b]: readonly [Point, Point]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.abs((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) / l < 0.02; };
  const sides = whole.map((p, i) => [p, whole[(i + 1) % whole.length]] as const), turn = signedArea(shape.outer) > 0 ? 1 : -1, r = shape.outer;
  const short = askew ? Math.min(SHORT, SHARE * Math.min(...sides.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1])))) : 0, round = signedArea(whole) > 0 ? 1 : -1, far = randoms(hash(`${seed}/askew`)), ends = sides.map(() => [far() * short, far() * short]);
  const moved = (p: Point): Point => { if (!short) return p; let [x, y] = p; sides.forEach((s, k) => { if (!on(p, s)) return; const [a, b] = s, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l / l)), d = (ends[k][0] + (ends[k][1] - ends[k][0]) * t) * round; x -= (b[1] - a[1]) / l * d; y += (b[0] - a[0]) / l * d; }); return [x, y]; };
  return { holes: shape.holes, outer: r.flatMap((p, i) => {
    const q = r[(i + 1) % r.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = sides.findIndex(s => on(p, s) && on(q, s)), n = Math.floor(l / 11); if (k < 0 || n < 3 || !fine) return [moved(p)];
    const random = randoms(hash(`${seed}/${k}`)), [f, g, a, b] = [random(), random(), random() * 7, random() * 7], nx = -(q[1] - p[1]) / l * turn, ny = (q[0] - p[0]) / l * turn;
    return [moved(p), ...Array.from({ length: n - 1 }, (_, j): Point => { const t = (j + 1) / n, d = t * l, near = Math.min(1, 4 * t, 4 * (1 - t)), in_ = most * near * (0.5 + 0.3 * Math.sin(d / (13 + 9 * f) + a) + 0.2 * Math.sin(d / (5 + 3 * g) + b)); const [x, y] = moved([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); return [x + nx * in_, y + ny * in_]; })];
  }) };
}
