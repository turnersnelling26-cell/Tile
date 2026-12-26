// Turns what a finish is made of (core/finishes.ts) into a material both renderers draw the same way: polish, a glaze as a clear layer of its own, sheen, metal, glass and grit.
import { Color, MeshPhysicalMaterial, Vector2, type DataTexture } from 'three';
import { easeOf, isSanded, SURFACES, surfaceOf, type Build } from '../core/finishes.ts';
import { signedArea, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { isShaped, type Material } from '../core/job.ts';
import { breathOf, fineOf, hash, randoms, roughSlab, slabOf, type Faced, type Skin, type Slab } from './slab.ts';

type Texture = (s: Skin, isColor: boolean) => DataTexture;
export type Dressed = { build: Build; slab: Slab; look: MeshPhysicalMaterial; ease: number; /** Glass is drawn as a colored back this far (mm) under a clear front. */ under: number;
  /** Set while the slab is only a stand-in: which one has to be painted, and what puts it on. */ waits: { m: Faced; wear: (slab: Slab) => void } | null };

/** The slab of a material as its surface has it: some have relief even where none was entered. */
const facedAs = (m: Material, build: Build): Faced => build.relief && !m.relief.height && !m.bumps ? { ...m, relief: build.relief, finish: build.finish } : m;
/** The plain color a chrome or painted thing of this finish shines with. */
export const roughOf = (finish: Material['finish']): number => ({ gloss: 0.06, satin: 0.35, matte: 0.75, textured: 0.95 })[finish];

/** `had` finds a slab that is painted already. Without it every slab is painted here and now. */
export function dress(m: Material, px: number, textures: DataTexture[], texture: Texture, had?: (m: Faced, px: number) => Slab | null): Dressed {
  const build = SURFACES[surfaceOf(m)], faced = facedAs(m, build), done = had ? had(faced, px) : slabOf(faced, px), slab = done ?? roughSlab(faced), look = new MeshPhysicalMaterial({ vertexColors: true, metalness: build.metal }), add = (s: Skin, isColor = false) => { const t = texture(s, isColor); textures.push(t); return t; };
  const breath = add(breathOf(build.vary)), even = 1 / (1 - build.vary / 2); // so that the middle of the patches is the roughness that was asked for
  look.roughness = Math.min(1, build.rough * even); look.roughnessMap = breath;
  const bump = (bumps: NonNullable<Slab['relief']>) => {
    const map = add(bumps), scale = new Vector2(bumps.steepest, bumps.steepest);
    if (build.coat !== null) { look.clearcoatNormalMap = map; look.clearcoatNormalScale.copy(scale); }
    // Orange peel is in the glaze only; everything else is in the face itself.
    if (build.micro !== 'peel' || slab.relief) { look.normalMap = map; look.normalScale.copy(scale); }
  }, wear = (slab: Slab) => { if (slab.color) look.map = add(slab.color, true); if (slab.relief) bump(slab.relief); };
  if (build.coat !== null) {
    look.clearcoat = 1; look.clearcoatRoughness = Math.min(1, build.coat * even); look.clearcoatRoughnessMap = breath;
    look.specularIntensity = 0.25; // under a glaze the body meets glass, not air, and hardly shines by itself
  }
  wear(slab); if (!slab.relief && build.micro) bump(fineOf(build.micro));
  return { build, slab, look, waits: done ? null : { m: faced, wear }, ease: easeOf(m), under: surfaceOf(m) === 'glass' && !isShaped(m) && m.thickness > 3 ? Math.min(3, m.thickness * 0.5) : 0 };
}

/** The clear front of a glass tile. Neither renderer bends light in it: what shows is its depth, and the light on its rounded edge. */
export const clearFront = (): MeshPhysicalMaterial => new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.03, metalness: 1, opacity: 0.03, transparent: true });

/** Porcelain and enamel: a white body, which spreads the light, under a clear glaze, which mirrors it almost sharply: any sharper, a lamp draws a line in a basin like a crack. */
export const glazedLook = (color: string): MeshPhysicalMaterial => new MeshPhysicalMaterial({ color, roughness: 0.5, specularIntensity: 0.25, clearcoat: 1, clearcoatRoughness: 0.14 });
/** Metal of a fixture. What is nearly black is a coat over metal, powder or a dark patina: as bare metal of that color it would throw back nothing, not even a soft light along its edge. */
export function metalLook(color: string, roughness: number): MeshPhysicalMaterial {
  const { r, g, b } = new Color(color), coated = Math.max(r, g, b) < 0.09;
  return new MeshPhysicalMaterial({ color, roughness: coated ? Math.min(roughness, 0.38) : roughness, metalness: coated ? 0 : 1 });
}
/** The edge of a sheet of glass, where one looks through a hand's width of it: deeper in color than the sheet is held to be, and polished. */
export const edgeLook = (color: string): MeshPhysicalMaterial => { const c = new Color(color); c.multiplyScalar(0.6); return new MeshPhysicalMaterial({ color: c, roughness: 0.06 }); };

/** Grout with its grains, or sealant, which is smooth and has a sheen. */
export function groutLook(m: Material, joint: number, textures: DataTexture[], texture: Texture): MeshPhysicalMaterial {
  if (m.type === 'sealant') return new MeshPhysicalMaterial({ color: m.color, roughness: 0.38 });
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

/** A handmade tile has no straight sides: those it was made with wander inwards by up to `most` mm. A side that was cut stays straight, and so do the corners between. */
export function wandering(shape: Poly, whole: Ring, seed: string, most = 0.7): Poly {
  const on = ([x, y]: Point, [a, b]: readonly [Point, Point]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.abs((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) / l < 0.02; };
  const sides = whole.map((p, i) => [p, whole[(i + 1) % whole.length]] as const), turn = signedArea(shape.outer) > 0 ? 1 : -1, r = shape.outer;
  return { holes: shape.holes, outer: r.flatMap((p, i) => {
    const q = r[(i + 1) % r.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = sides.findIndex(s => on(p, s) && on(q, s)), n = Math.floor(l / 11); if (k < 0 || n < 3) return [p];
    const random = randoms(hash(`${seed}/${k}`)), [f, g, a, b] = [random(), random(), random() * 7, random() * 7], nx = -(q[1] - p[1]) / l * turn, ny = (q[0] - p[0]) / l * turn;
    return [p, ...Array.from({ length: n - 1 }, (_, j): Point => { const t = (j + 1) / n, d = t * l, ends = Math.min(1, 4 * t, 4 * (1 - t)), in_ = most * ends * (0.5 + 0.3 * Math.sin(d / (13 + 9 * f) + a) + 0.2 * Math.sin(d / (5 + 3 * g) + b)); return [p[0] + (q[0] - p[0]) * t + nx * in_, p[1] + (q[1] - p[1]) * t + ny * in_]; })];
  }) };
}
