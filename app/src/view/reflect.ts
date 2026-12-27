// What metal, glass and mirrors throw back in the live view: the room itself, taken once from its middle, instead of the picture of the sky that lights it. Pictures follow the light and do not need it.
import { CubeCamera, CubeRenderTarget, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial, type MeshPhysicalMaterial, type Node, type Scene, Vector3, type WebGPURenderer } from 'three/webgpu';
import { cubeTexture, float, getParallaxCorrectNormal, mix, normalView, positionViewDirection, reflectVector, vec3 } from 'three/tsl';
import { toScene } from './camera.ts';
import { CUT } from './scene.ts';
import { intoRoom, type Shell } from './shell.ts';

/** Pixels along each side of the six pictures. A mirror shows about a fifth of one. */
const SIZE = 512;
/** How much of the room metal throws back: whole, brass and nickel beside white tile were as bright as a lamp. By eye. */
const METAL = 0.62;
/** How much a sheet of glass throws back looked at straight on, and along it. Real glass throws back several times as much straight on, but a shower stands before a bright room here, and that lay as a gray film over
 *  deep tile, which is what one wants to judge. A photographer turns it away; the edges, the rails and what is seen along it still say that there is glass. By eye. */
const STRAIGHT = 0.01, ALONG = 0.5;
type Box = { size: Vector3; mid: Vector3 };

/** The box of the room, along the axes of the scene. Null where there are no walls round the job. */
function boxOf(scene: Scene): Box | null {
  const shell = scene.userData.shell as Shell | null; if (!shell || shell.house || scene.userData.yard) return null;
  const { from } = intoRoom(shell.turnDeg), b = shell.box, all = [b.p0, b.p1].flatMap(p => [b.q0, b.q1].flatMap(q => [0, shell.ceiling].map(z => toScene([...from([p, q]), z] as [number, number, number]))));
  const low = all.reduce((a, v) => a.min(v), all[0].clone()), high = all.reduce((a, v) => a.max(v), all[0].clone());
  return { size: high.clone().sub(low), mid: low.add(high).multiplyScalar(0.5) };
}

export class Reflections {
  #cube: CubeRenderTarget | null = null;
  #box: Box | null = null;
  /** Takes the room as it is now. All its walls stand while that is done, also those left out before the camera. */
  take(renderer: WebGPURenderer, scene: Scene): void {
    const box = this.#box = boxOf(scene); if (!box || !scene.children.some(o => o instanceof Mesh && o.name.startsWith('thing:') && (o.material as MeshPhysicalMaterial).metalness === 1)) return;
    const cube = this.#cube ??= new CubeRenderTarget(SIZE, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
    const was = scene.children.map(o => [o, o.visible] as const), own = (o: { name: string; material?: unknown }) => o.name.startsWith(CUT) || o.name.startsWith('ghost/') || o.name.endsWith('/chosen') || (o.material as { name?: string } | undefined)?.name === 'mirror';
    for (const [o] of was) o.visible = !own(o);
    const eye = new CubeCamera(0.05, 60, cube); eye.position.copy(box.mid); eye.updateMatrixWorld(true);
    try { eye.update(renderer as never, scene); } finally { for (const [o, seen] of was) o.visible = seen; }
  }
  /** Lets metal, glass and mirrors of a scene show it. */
  dress(scene: Scene): void {
    const cube = this.#cube?.texture, now = boxOf(scene), box = this.#box; if (!cube || !box || !now) return;
    const inRoom = getParallaxCorrectNormal(reflectVector, vec3(box.size), vec3(box.mid)) as Node<'vec3'>;
    for (const o of scene.children) if (o instanceof Mesh && o.name.startsWith('thing:')) {
      const m = o.material as MeshPhysicalMaterial;
      if (m.name === 'mirror') { const flat = new MeshBasicNodeMaterial(); flat.name = 'mirror'; flat.colorNode = cubeTexture(cube, inRoom).rgb.mul(0.92); m.dispose(); o.material = flat; }
      else if (m.metalness === 1 && m.envMap !== cube) {
        m.envMap = cube; m.needsUpdate = true;
        if (m.name !== 'pane') m.envMapIntensity = METAL;
        else (m as unknown as { opacityNode: unknown }).opacityNode = mix(float(STRAIGHT), float(ALONG), normalView.dot(positionViewDirection).abs().oneMinus().pow(4));
      }
    }
  }
  dispose(): void { this.#cube?.dispose(); this.#cube = null; }
}
