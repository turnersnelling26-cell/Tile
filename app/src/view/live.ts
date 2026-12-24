// The live 3D view: orbit, zoom, and redraw only when something changed.
import { Matrix4, Mesh, MeshBasicMaterial, NeutralToneMapping, PerspectiveCamera, Plane, Raycaster, RectAreaLightNode, Vector2, Vector3, WebGPURenderer } from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightTexturesLib } from 'three/addons/lights/RectAreaLightTexturesLib.js';
import type { Job, Thing } from '../core/job.ts';
import { offset, poly, subtract } from '../core/geometry.ts';
import { toRoom, type Vec3 } from '../core/surface.ts';
import { backOf, dragged, HANGS } from '../core/things.ts';
import { aim, fromScene, toScene, type Look } from './camera.ts';
import { bounced } from './light.ts';
import { buildScene, openTowards, placement, type Built } from './scene.ts';
import { solids } from './solid.ts';

/** Square metres round the room a job stands in: the box about its surfaces, at least 2.4 m each way. */
function roomArea(job: Job): number {
  const points = job.surfaces.flatMap(s => s.outline.map(p => toRoom(s, p)));
  const [w, d, h] = [0, 1, 2].map(i => Math.max(2.4, points.length ? (Math.max(...points.map(p => p[i])) - Math.min(...points.map(p => p[i]))) / 1000 : 0));
  return 2 * (w * d + w * h + d * h);
}

export class LiveView {
  readonly canvas: HTMLCanvasElement;
  #renderer: WebGPURenderer;
  #camera = new PerspectiveCamera();
  #controls: OrbitControls;
  #built: Built | null = null;
  #job: Job | null = null;
  #ready = false;
  #closed = false;
  #frame = 0;
  #resize: ResizeObserver;
  /** Set while the things in the room can be moved: the one that is chosen (or null), what to do when another is clicked, and when it was dragged. */
  arrange: { chosen: string | null; step: number; onChoose: (id: string) => void; onMove: (id: string, at: Thing['at']) => void } | null = null;
  #drag: { t: Thing; plane: Plane; from: Vector3; meshes: { mesh: Mesh; was: Matrix4 }[]; at: Thing['at'] } | null = null;
  #down: { id: string; x: number; y: number } | null = null;
  /** What to do when a surface is clicked, not dragged; null is past them all. */
  onSurface: ((id: string | null) => void) | null = null;
  #pressed: { x: number; y: number } | null = null;
  #marked: string | null = null;
  #frameOf: Mesh | null = null;

  constructor(canvas: HTMLCanvasElement, onError: (e: Error) => void) {
    this.canvas = canvas;
    RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init());
    // Uses WebGL by itself when the browser has no WebGPU.
    this.#renderer = new WebGPURenderer({ canvas, antialias: true });
    this.#renderer.toneMapping = NeutralToneMapping; // made for showing product colors as they are
    canvas.addEventListener('pointerdown', this.#press, true); // before the controls, which would turn the view
    canvas.addEventListener('pointermove', this.#pull);
    canvas.addEventListener('pointerup', this.#drop);
    canvas.addEventListener('pointercancel', this.#cancel);
    this.#controls = new OrbitControls(this.#camera, canvas);
    this.#controls.addEventListener('change', () => this.draw());
    this.#resize = new ResizeObserver(() => this.#fit());
    this.#renderer.init().then(() => {
      if (this.#closed) { this.#renderer.dispose(); return; }
      this.#ready = true;
      this.#resize.observe(canvas);
      this.#fit();
    }, onError);
  }

  get aspect() { return (this.canvas.clientWidth || 1) / (this.canvas.clientHeight || 1); }

  #fit() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.#renderer.setPixelRatio(devicePixelRatio);
    this.#renderer.setSize(w, h, false);
    this.#camera.aspect = w / h;
    this.#camera.updateProjectionMatrix();
    this.draw();
  }

  /** Shows a job; the camera stays where it is. Returns the names of surfaces that could not be laid out. */
  show(job: Job, surroundings: boolean): string[] {
    const old = this.#built;
    this.#built = buildScene(job, surroundings);
    this.#built.scene.add(bounced(job.lighting, roomArea(job)));
    this.#job = job;
    this.#outline();
    old?.dispose();
    this.draw();
    return this.#built.failed;
  }

  /** Draws a line round a surface, or takes it away. */
  mark(id: string | null) { if (id !== this.#marked) { this.#marked = id; this.#outline(); this.draw(); } }
  #outline() {
    this.#frameOf?.removeFromParent(); this.#frameOf?.geometry.dispose(); (this.#frameOf?.material as MeshBasicMaterial | undefined)?.dispose(); this.#frameOf = null;
    const s = this.#job?.surfaces.find(s => s.id === this.#marked);
    if (!s || !this.#built) return;
    const face = Math.max(0, ...(this.#built.layouts.get(s.id)?.layers ?? []).map(l => l.layer.bed + l.depth)), whole = [poly(s.outline)];
    const band = subtract(whole, offset(whole, -7)); // mm: about the width of a pencil
    if (!band.length) return;
    // On top of the tile by a hair, and unlit, so it is the same blue in every light.
    const mesh = this.#frameOf = new Mesh(solids(band.map(shape => ({ shape })), face + 0.5, face + 2.5), new MeshBasicMaterial({ color: '#3c63ff', toneMapped: false, depthTest: false }));
    mesh.name = `${s.id}/chosen`; mesh.renderOrder = 1; // over the tile of the next wall, which covers its edge
    mesh.matrixAutoUpdate = false; mesh.matrix.copy(placement(s)); mesh.matrixWorldNeedsUpdate = true;
    this.#built.scene.add(mesh);
  }

  #ray(e: PointerEvent): Raycaster {
    const r = this.canvas.getBoundingClientRect(), ray = new Raycaster();
    ray.setFromCamera(new Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.#camera);
    return ray;
  }
  /** The surface under the pointer, seen through glass. */
  #surfaceAt(e: PointerEvent): string | null {
    const meshes = this.#built!.scene.children.filter(o => o instanceof Mesh && o.visible && !(o.material as MeshBasicMaterial).transparent), id = this.#ray(e).intersectObjects(meshes, false)[0]?.object.name.split('/')[0];
    return this.#job!.surfaces.some(s => s.id === id) ? id! : null;
  }
  #press = (e: PointerEvent) => {
    this.#pressed = e.button || !e.isPrimary ? null : { x: e.clientX, y: e.clientY };
    if (e.button || !this.arrange || !this.#built || !this.#job) return;
    const meshes = this.#built.scene.children.filter(o => o instanceof Mesh && o.visible) as Mesh[], hit = this.#ray(e).intersectObjects(meshes, false)[0], id = /^thing:([^/]+)/.exec(hit?.object.name ?? '')?.[1];
    if (!id) return;
    this.#down = { id, x: e.clientX, y: e.clientY };
    const t = this.#job.things.find(t => t.id === id);
    if (!t || id !== this.arrange.chosen) return; // others still turn the view, so nothing is moved by accident
    const back = backOf(t), out = toScene(toRoom(back, [0, 0], 1000)).sub(toScene(toRoom(back, [0, 0]))).normalize();
    this.#drag = { t, at: t.at, from: hit.point.clone(), plane: new Plane().setFromNormalAndCoplanarPoint(HANGS.has(t.kind) ? out : new Vector3(0, 1, 0), hit.point),
      meshes: meshes.filter(m => m.name.startsWith(`thing:${id}/`)).map(mesh => ({ mesh, was: mesh.matrix.clone() })) };
    this.#controls.enabled = false;
    this.canvas.setPointerCapture(e.pointerId);
  };
  #pull = (e: PointerEvent) => {
    const d = this.#drag, to = d && this.#ray(e).ray.intersectPlane(d.plane, new Vector3());
    if (!d || !to || to.distanceTo(this.#camera.position) > 50) return; // near the horizon a hair of the hand is many metres
    const room = (v: Vector3): Vec3 => [v.x * 1000, -v.z * 1000, v.y * 1000];
    d.at = dragged(d.t, room(d.from), room(to), this.arrange?.step ?? 1);
    const by = toScene([d.at.x - d.t.at.x, d.at.y - d.t.at.y, d.at.z - d.t.at.z]), shift = new Matrix4().makeTranslation(by);
    for (const { mesh, was } of d.meshes) { mesh.matrix.multiplyMatrices(shift, was); mesh.matrixWorldNeedsUpdate = true; }
    this.draw();
  };
  #drop = (e: PointerEvent) => {
    this.#pull(e); // the last movement may not have come yet
    const d = this.#drag, down = this.#down;
    this.#drag = this.#down = null;
    if (d) { this.#controls.enabled = true; if (d.at.x !== d.t.at.x || d.at.y !== d.t.at.y || d.at.z !== d.t.at.z) this.arrange?.onMove(d.t.id, d.at); }
    else if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) this.arrange?.onChoose(down.id);
    else if (!down && this.#pressed && this.#built && Math.hypot(e.clientX - this.#pressed.x, e.clientY - this.#pressed.y) < 5) this.onSurface?.(this.#surfaceAt(e));
    this.#pressed = null;
  };
  #cancel = () => {
    this.#pressed = null;
    if (this.#drag) { for (const { mesh, was } of this.#drag.meshes) { mesh.matrix.copy(was); mesh.matrixWorldNeedsUpdate = true; } this.#controls.enabled = true; this.draw(); }
    this.#drag = this.#down = null;
  };

  look(l: Look) {
    aim(this.#camera, l, this.aspect);
    this.#controls.target.copy(toScene([l.to.x, l.to.y, l.to.z]));
    this.#controls.update();
    this.draw();
  }

  /** Where the camera is now. */
  current(): Look {
    return { from: fromScene(this.#camera.position), to: fromScene(this.#controls.target), fovDeg: this.#camera.fov };
  }

  draw() {
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      if (!this.#ready || this.#closed || !this.#built) return;
      openTowards(this.#built.scene, this.#job!, fromScene(this.#camera.position));
      this.#renderer.render(this.#built.scene, this.#camera);
      this.canvas.dataset.drawn = String(Number(this.canvas.dataset.drawn ?? 0) + 1); // for tests
    });
  }

  /** What is seen now, as a JPEG in a data URL. Drawn at that moment, because a canvas may be empty again after its frame. */
  capture(): string {
    if (!this.#ready || !this.#built) throw new Error('The 3D view has not started yet.');
    openTowards(this.#built.scene, this.#job!, fromScene(this.#camera.position));
    this.#renderer.render(this.#built.scene, this.#camera);
    return this.canvas.toDataURL('image/jpeg', 0.88);
  }

  close() {
    this.#closed = true;
    cancelAnimationFrame(this.#frame);
    this.#resize.disconnect();
    this.canvas.removeEventListener('pointerdown', this.#press, true);
    this.canvas.removeEventListener('pointermove', this.#pull);
    this.canvas.removeEventListener('pointerup', this.#drop);
    this.canvas.removeEventListener('pointercancel', this.#cancel);
    this.#controls.dispose();
    this.#built?.dispose();
    if (this.#ready) this.#renderer.dispose();
  }
}
