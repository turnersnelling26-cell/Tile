// Tiled walls seen at a slant, for the live view. A glaze mirrors far more along its face than straight on, and what the side wall of a shower really mirrors there is the wall beside it, in the
// same tile. The live view knows only the sky to mirror, so deep green side walls came out pale gray beside a deep green back wall, and white ones gray. The realistic picture follows the light and needs none of this.
import { Mesh, type MeshPhysicalMaterial, type Node, type Object3D } from 'three/webgpu';
import { cameraProjectionMatrix, float, materialColor, materialNormal, mix, normalViewGeometry, positionView, positionViewDirection, screenSize, smoothstep, transformNormalToView, vec3 } from 'three/tsl';
import { isTile, type Job } from '../core/job.ts';

/** How squarely a wall is looked at (cosine) where its mirror is turned all the way down, and from where on it is whole. */
const ALONG = 0.3, FACING = 0.75;
/** How much of the mirror is left along a wall, and how much lighter its own color gets for the tile it would have mirrored. By eye and by measure, beside realistic pictures of the same showers. */
const LEFT = 0.15, BESIDE = 0.22;
/** How much of the mirror is left on a wall looked at squarely in a room without a window: what it shows then is a window that is not there, which turned a third of a deep green wall gray. By eye. */
export const NO_WINDOW = 0.5;
/** And how much lighter the color of the tile gets for it, on every wall alike, so that white stays as white as it was. */
const INSTEAD = 0.07;
/** A face duller than this mirrors nothing to speak of. */
const DULL = 0.4;
/** What a renderer that works with nodes takes from a material, if it is there. */
type Noded = MeshPhysicalMaterial & { clearcoatNode?: unknown; specularIntensityNode?: unknown; colorNode?: unknown };

/** Lets upright tile keep its mirror toward the camera, and along the wall show its own color instead of the sky. Floors stay as they are: they do mirror the room. */
export function calmAlong(scene: Object3D, job: Pick<Job, 'surfaces'>, mirror = 1): void {
  const walls = new Set(job.surfaces.filter(s => s.type !== 'floor').map(s => s.id)), facing = smoothstep(ALONG, FACING, normalViewGeometry.dot(positionViewDirection).abs()), share = float(LEFT).add(facing.mul(1 - LEFT)).mul(mirror), lit = mirror < 1 ? float(1 + INSTEAD) : facing.oneMinus().mul(BESIDE).add(1);
  for (const o of scene.children) if (o instanceof Mesh) {
    const [surface, , what] = o.name.split('/'), look = o.material as Noded;
    if (what !== 'tile' || !walls.has(surface) || !look.isMeshPhysicalMaterial || look.metalness > 0.5) continue;
    if (look.clearcoat) look.clearcoatNode = share.mul(look.clearcoat);
    else if (look.roughness > DULL) continue;
    look.specularIntensityNode = share.mul(look.specularIntensity); look.colorNode = materialColor.mul(lit);
  }
}

/** A rib this many points wide in the picture or narrower is drawn at its calmest, and one of so many has its whole shape. */
const NARROW = 3, WIDE = 11;
/** How much of its slope is taken from the narrowest rib. By eye: with all of it gone the wall is flat. */
const CALMER = 0.55;
/** Ribs and waves seen from across the room are a few points wide. Every point then caught another part of the round, bright edge or dark foot, and even ribs came out as uneven stripes. The narrower
 *  they are in the picture, the flatter their light, as the eye sees them from there; close by nothing changes. `fine`: how many times as large the picture is drawn before it is made smaller. */
export function calmRibs(scene: Object3D, job: Pick<Job, 'layers' | 'materials'>, fine: number): void {
  const tall = (cameraProjectionMatrix as unknown as { element: (i: number) => { element: (i: number) => Node<'float'> } }).element(1).element(1); // how narrow the view is, which the types do not know a matrix can be asked for
  for (const o of scene.children) if (o instanceof Mesh) {
    const [, layer, what, other] = o.name.split('/'), l = what === 'tile' && job.layers.find(l => l.id === layer), m = l && job.materials.find(m => m.id === (other ?? (l.type === 'field' ? l.material : ''))), look = o.material as MeshPhysicalMaterial & { normalNode?: unknown; clearcoatNormalNode?: unknown };
    if (!m || !isTile(m) || m.bumps !== 'flutes' && m.bumps !== 'waves' || !look.isMeshPhysicalMaterial) continue;
    // The way the tile faces, not its ribs, so that this is the same all over one rib.
    const face = transformNormalToView(vec3(0, 0, 1)).normalize(), point = positionView.z.negate().mul(2 * fine * 1000).div(tall.mul(screenSize.y)).div(face.dot(positionViewDirection).abs().max(0.15));
    const calm = smoothstep(NARROW, WIDE, float(m.relief.spacing).div(point)).oneMinus().mul(CALMER), normal = mix(materialNormal, face, calm).normalize();
    look.normalNode = normal; look.clearcoatNormalNode = normal; look.needsUpdate = true;
  }
}
