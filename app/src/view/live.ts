// The live 3D view: orbit, zoom, and redraw only when something changed.
import { Layers, Matrix4, type Color, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PCFSoftShadowMap, PerspectiveCamera, Plane, Raycaster, RectAreaLightNode, RenderPipeline, type RectAreaLight, SpotLight, Vector2, Vector3, WebGPURenderer, type PassNode, type Scene } from 'three/webgpu';
import { mrt, normalView, pass, screenSize, screenUV, vec2, vec3, vec4 } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightTexturesLib } from 'three/addons/lights/RectAreaLightTexturesLib.js';
import type { Job, Surface, Thing } from '../core/job.ts';
import { offset, poly, subtract, type Point, type Poly } from '../core/geometry.ts';
import { contains } from '../core/layout.ts';
import { toRoom, type Vec3 } from '../core/surface.ts';
import { backOf, dragged, HANGS } from '../core/things.ts';
import { aim, EYE, fromScene, toScene, type Look } from './camera.ts';
import { standingFrom, walkTo, type Shell } from './shell.ts';
import { calmAlong, calmRibs, NO_WINDOW } from './slant.ts';
import { bounced, BY_LAMPS, evenDay, exposure, fromFloor, handedOn, roomTint, spilled } from './light.ts';
import { sendsBack } from './moods.ts';
import { buildBeside } from './beside.ts';
import { openTowards, placement, type Built } from './scene.ts';
import { layShade } from './contact.ts';
import { Reflections } from './reflect.ts';
import { COARSE } from './slab.ts';
import { Arrival, whatLies, type Arriving, type Was } from './arrive.ts';
import { solids } from './solid.ts';

/** Square metres round the room a job stands in: the box about its surfaces, at least 2.4 m each way. */
function roomArea(job: Job): number {
  const points = job.surfaces.flatMap(s => s.outline.map(p => toRoom(s, p)));
  const [w, d, h] = [0, 1, 2].map(i => Math.max(2.4, points.length ? (Math.max(...points.map(p => p[i])) - Math.min(...points.map(p => p[i]))) / 1000 : 0));
  return 2 * (w * d + w * h + d * h);
}

/** Where daylight comes in at the windows, this much of it reaches the room as from the open sky, more on what faces the window, and this much from its walls, the same on every side: without
 *  that the wall round the window would be dark grey, where paint in a real room, and in a picture of this one, is hardly darker than elsewhere. */
const BOUNCED = 0.45, EVEN = 0.2;
/** And the camera is opened this much further, by eye, so that it is as light as a picture of the same. */
const SHUT = 1.45;
/** In a room lit by its lamps alone it is opened further the paler the room is, up to this much: it was not opened at all, and white tile came out mid-gray. A dark bar stays as dark as it is. By measure, beside realistic pictures. */
const LAMPLIT = 1.35, LAMPLIT_FROM = 0.55;
/** Pale rooms by open daylight are taken a little darker, as a camera does: white tile went so near to paper white that its joints were gone. From this share of light sent back on. Not behind the glass of a shower, which takes its part already. */
const PALE = 0.53;

/** Daylight that does not come in at a window: this much is left of the open sky, which is what glazes and metal mirror, and this much comes from every side instead, because pale walls, floor and ceiling hand light on.
 *  With the sky alone, the side wall of a shower that is turned away from it had a third of the light of the other, and people took it for another tile. By eye. */
const SKY = 0.5, AROUND = 0.36;

/** How near something has to be to take light away (metres). */
const NEAR = 0.3;
/** How much of that shade is drawn, and the least light left: joints are only a pixel wide and would turn into black dashes. */
const DEPTH = 0.8, LEAST = 0.6;
/** In a picture, the light also falls off gently toward the corners of the room, from this far (metres) and this much of it, and there is less of the shade close by, which alone looks like a dark frame round each wall. */
const WIDE = 0.9, FALL = 0.3, CLOSE = 0.5;
/** What sits on a sheet of glass, drawn in a layer of its own: the shade is worked out without it, or a wall far behind a door pull gets a smudge beside it. */
const ON_GLASS = 1, onGlass = (name: string): boolean => /handles-(pull|roller|front|back|posts|hinges)/.test(name);

/** A picture is drawn this many times as large across and up, and then made smaller: joints narrower than a point otherwise break up into dashes on a wall seen at a slant. Exactly 2, so that each point is the
 *  mean of its four. Not for a picture of more points than this, which would take half a gigabyte on the graphics card. */
const FINE = 2, MOST_FINE = 2.1e6;

/** Millimetres a second, at an easy walk. */
const PACE = 1300;
export type Step = 'forward' | 'back' | 'left' | 'right' | 'turn-left' | 'turn-right';

/** What a press on one surface does instead of turning the view. Points are in millimetres on the face of that surface. */
export type Hand = {
  surface: string;
  /** The layer whose face the points lie on, or the uppermost. */ layer?: string;
  /** Whether this press is taken. `opening` is the one it fell into. */
  down: (at: Point, opening: string | null) => boolean; move: (at: Point, free: boolean) => void; up: (at: Point | null, free: boolean) => void;
  /** Where the pointer is while nothing is pressed; null when it is not on the surface. */ hover?: (at: Point | null) => void;
};
/** Flat shapes that stand before a surface while something is being moved: tile as it would lie, or the line round an opening. */
export type Ghost = { shapes: Poly[]; color: string; /** Drawn over everything and not lit. */ line?: boolean }[];
type Laid = { surface: string; layer?: string; meshes: Mesh[]; of: Ghost };
/** With more round lights than this in a room, none is drawn with its spill: every light takes time in every frame. */
const SPILLING = 8;

export class LiveView {
  readonly canvas: HTMLCanvasElement;
  #renderer: WebGPURenderer;
  #camera = new PerspectiveCamera();
  #controls: OrbitControls;
  #built: Built | null = null;
  #job: Job | null = null;
  /** Counts what was shown; a scene that is still being built for something older is dropped. */
  #turn = 0;
  /** Whether what was asked for last is on screen with all its stone. */
  #whole = false;
  #onFoot = false;
  /** The job whose room is still being built. */
  #coming: Job | null = null;
  #ready = false;
  #closed = false;
  #frame = 0;
  /** Draws the scene darker where it closes in on itself: under a counter, in a corner, behind a pipe. Made with the first scene. */
  #shaded: { pipeline: RenderPipeline; passes: PassNode[] } | null = null;
  #mirrors = new Reflections();
  #fine: boolean;
  #resize: ResizeObserver;
  /** Set while the things in the room can be moved: the one that is chosen (or null), what to do when another is clicked, and when it was dragged. */
  arrange: { chosen: string | null; step: number; onChoose: (id: string) => void; onMove: (id: string, at: Thing['at']) => void } | null = null;
  #drag: { t: Thing; plane: Plane; from: Vector3; meshes: { mesh: Mesh; was: Matrix4 }[]; at: Thing['at'] } | null = null;
  #down: { id: string; x: number; y: number } | null = null;
  /** What to do when a surface is clicked, not dragged; null is past them all. */
  onSurface: ((id: string | null) => void) | null = null;
  #pressed: { x: number; y: number } | null = null;
  /** Set while something can be moved on the chosen surface. */
  hand: Hand | null = null;
  #handing = false;
  #ghost: Laid | null = null;
  /** Called after each picture, for what is written over it. */
  onDrawn: (() => void) | null = null;
  #marked: string | null = null;
  #frameOf: Mesh | null = null;

  /** What is new since the last room, still landing in this one; and what the room now being built is compared with. */
  #arrival: Arrival | null = null;
  #from: { was: Was | null; how: Arriving; spent: number } | null = null;
  /** The last room, whose tile stays until the new is upon it. */
  #leaving: { built: Built; job: Job; stays: Mesh[]; turn: number } | null = null;
  #landed: (() => void)[] = [];
  #came: (() => void)[] = [];
  /** The camera on its way to another place. */
  #glide: { from: Look; to: Look; ms: number; spent: number } | null = null;
  #last = 0;
  /** Set while someone walks through: which way they look (radians), and the keys held down. */
  #walk: { turn: number; tip: number; held: Set<Step>; last: number; pull: { x: number; y: number } | null } | null = null;

  /** `fine`: for a picture, which is drawn once and looked at long (`FINE`). */
  constructor(canvas: HTMLCanvasElement, onError: (e: Error) => void, fine = false) {
    this.canvas = canvas; this.#fine = fine;
    RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init());
    // Uses WebGL by itself when the browser has no WebGPU.
    this.#renderer = new WebGPURenderer({ canvas, antialias: true });
    this.#renderer.toneMapping = NeutralToneMapping; // made for showing product colors as they are
    this.#renderer.shadowMap.enabled = true; this.#renderer.shadowMap.type = PCFSoftShadowMap; // only the sun over a yard casts any
    this.#camera.layers.enable(ON_GLASS);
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

  /** How many times as large the picture is drawn. */
  get #scale() { return this.#fine && this.canvas.width * this.canvas.height <= MOST_FINE ? FINE : 1; }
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

  /** Shows a job; the camera stays where it is. The room is built between other things, so that the screen never stands still: until it is there, the last one stays. Stone that has to be
   *  painted first is blurred for a moment. Answers when all of it is there, with the names of surfaces that could not be laid out, or with null when another job was shown meanwhile.
   *  The canvas says `data-painting` until then, and counts finished frames only in `data-drawn`. With `arriving`, what is new lands piece by piece. */
  async show(job: Job, surroundings: boolean, arriving?: Arriving, /** Nothing of the last room counts. */ anew = false): Promise<string[] | null> {
    const turn = ++this.#turn, stopped = () => this.#closed || turn !== this.#turn;
    this.#whole = false; this.#coming = job; this.canvas.dataset.painting = '1';
    this.#from = arriving ? { was: !anew && this.#built && this.#job ? whatLies(this.#built, this.#job) : null, how: arriving, spent: 0 } : null;
    const built = await buildBeside(job, surroundings, COARSE, stopped, b => this.#put(b, job), () => this.draw());
    if (!built) return null;
    if (built !== this.#built) this.#put(built, job);
    // What metal and mirrors show is taken when the room has been seen once, so nobody waits for it. A hidden window draws no frames.
    if (!this.canvas.dataset.seen) { await Promise.race([new Promise(next => requestAnimationFrame(() => requestAnimationFrame(next))), new Promise(next => setTimeout(next, 300))]); if (stopped()) return null; }
    if (this.#ready) { this.#mirrors.take(this.#renderer, built.scene); this.#mirrors.dress(built.scene); }
    this.#whole = true; delete this.canvas.dataset.painting;
    this.draw();
    return built.failed;
  }
  #put(built: Built, job: Job) {
    const old = this.#built, was = this.#job;
    // The same room may be put twice, when its stone is there: what is leaving is still that of before.
    const leaves = this.#leaving?.turn === this.#turn; if (!leaves) { this.#gone(); if (old && was && this.#from?.was && this.#from.spent < this.#from.how.ms) this.#leaving = { built: old, job: was, stays: [], turn: this.#turn }; }
    this.#built = built; this.#coming = null; for (const go of this.#came.splice(0)) go();
    // What is being dragged goes on from where it is held, in the new room.
    if (this.#drag) { const d = this.#drag; d.meshes = (built.scene.children.filter(o => o instanceof Mesh && o.name.startsWith(`thing:${d.t.id}/`)) as Mesh[]).map(mesh => ({ mesh, was: mesh.matrix.clone() })); this.#carry(); }
    const tint = roomTint(job, roomArea(job) * 1e6), tinted = <T extends { color: Color }>(l: T): T => { l.color.multiply(tint); return l; }, floor = fromFloor(job.lighting, roomArea(job)); floor.groundColor.multiply(tint);
    const shell = built.scene.userData.shell as Shell | null, gives = shell && !built.scene.userData.yard ? sendsBack(job, shell) : 0.5, on = handedOn(gives);
    this.#built.scene.add(tinted(bounced(job.lighting, roomArea(job), on)), floor);
    if (built.scene.getObjectByName('room-ceiling/lens')) { const lamps = built.scene.children.filter((o): o is SpotLight => o instanceof SpotLight); if (lamps.length <= SPILLING) built.scene.add(...lamps.map(spilled)); }
    const windows = this.#built.scene.userData.windows as RectAreaLight[], within = !!built.scene.userData.shell && !built.scene.userData.yard && !built.scene.userData.soft;
    if (windows.length) { this.#built.scene.add(...windows); this.#built.scene.environmentIntensity = BOUNCED; this.#built.scene.add(tinted(evenDay(job.lighting, EVEN * on))); }
    else if (within) { built.scene.environmentIntensity = SKY; built.scene.add(evenDay(job.lighting, AROUND)); }
    const shut = windows.length > 0;
    if (!built.scene.userData.yard) layShade(built.scene, job, built.layouts); // in the sun there is a real one
    this.#mirrors.dress(built.scene); // the last room, until this one is there with all its stone
    calmAlong(built.scene, job, within && !shut ? NO_WINDOW : 1); calmRibs(built.scene, job, this.#scale);
    for (const o of built.scene.children) if (o.name.startsWith('thing:') && onGlass(o.name)) o.layers.set(ON_GLASS);
    this.#job = job;
    this.#arrive(built, job);
    this.#renderer.toneMappingExposure = exposure(job.lighting) * (shut ? SHUT : !within ? 1 : !job.lighting.lamps.length ? job.things.some(t => t.kind.startsWith('glass')) ? 1 : Math.min(1, PALE / gives) : job.lighting.daylight < BY_LAMPS ? Math.min(LAMPLIT, Math.max(1, gives / LAMPLIT_FROM)) : 1);
    this.#outline();
    // What was let go is built now; what is still held stays in sight, before the new room.
    if (this.#ghost) { if (this.#handing) this.#built.scene.add(...this.#ghost.meshes); else this.#lay(null); }
    if (old !== this.#leaving?.built) old?.dispose();
    this.draw();
    if (this.#onFoot && !this.walking) this.walk(true); // asked for before there was a room to walk in
  }

  #arrive(built: Built, job: Job) {
    const f = this.#from, l = this.#leaving; if (l?.stays.length) l.built.scene.add(...l.stays);
    this.#arrival = f && new Arrival(built, job, f.was, f.how, f.spent, l); if (l && this.#arrival) { l.stays = this.#arrival.stays; if (l.stays.length) built.scene.add(...l.stays); }
    if (this.#arrival?.any && !this.#arrival.done) this.canvas.dataset.arriving = '1'; else this.#settle();
  }
  #gone() { const l = this.#leaving; this.#leaving = null; if (l) { if (l.stays.length) l.built.scene.add(...l.stays); l.built.dispose(); } }
  #settle() { this.#arrival = null; this.#gone(); delete this.canvas.dataset.arriving; for (const go of this.#landed.splice(0)) go(); }
  /** When the room asked for last can be seen, though its stone may still be coming. */
  appeared(): Promise<void> { return this.#coming ? new Promise(go => this.#came.push(go)) : Promise.resolve(); }
  /** When all that was new has landed. */
  landed(): Promise<void> { return this.#arrival ? new Promise(go => this.#landed.push(go)) : Promise.resolve(); }
  /** Moves the camera to another place without a jump. A hand on the view stops it. */
  glide(to: Look, ms: number) { this.walk(false); this.#glide = { from: this.current(), to, ms, spent: 0 }; this.#last = 0; this.draw(); }
  /** Lets time pass for what moves by itself. A frame that took long counts as a short one, or half a wall would land at once. */
  #pass() {
    if (!this.#arrival && !this.#glide) { this.#last = 0; return; }
    const now = performance.now(), time = this.#last ? Math.min(50, now - this.#last) : 0; this.#last = now;
    const g = this.#glide, a = this.#arrival;
    if (g) {
      g.spent += time; const k = Math.min(1, g.spent / g.ms), e = k * k * (3 - 2 * k), mix = (a: Look['from'], b: Look['from']) => ({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, z: a.z + (b.z - a.z) * e });
      this.look({ from: mix(g.from.from, g.to.from), to: mix(g.from.to, g.to.to), fovDeg: g.from.fovDeg + (g.to.fovDeg - g.from.fovDeg) * e });
      this.#glide = k < 1 ? g : null;
    }
    if (a && this.#from) {
      a.tick(time); this.#from.spent = a.spent;
      if (a.done) { this.#settle(); if (this.#whole) { this.#mirrors.take(this.#renderer, this.#built!.scene); this.#mirrors.dress(this.#built!.scene); } } // metal has seen the wall half bare
    }
    this.draw();
  }

  /** Shows how a surface would be, before its room is built again; null takes it away. What is shown stays until the next room is there, so nothing jumps back in between. */
  ghost(surface: string, ghost: Ghost | null, layer?: string) {
    const s = this.#job?.surfaces.find(s => s.id === surface), was = this.#ghost, all = ghost?.filter(g => g.shapes.length) ?? [];
    if (all.length && was && was.surface === surface && was.layer === layer && was.of.length === all.length && was.of.every((g, i) => g.color === all[i].color && g.line === all[i].line)) {
      // The next step of the same drag: only shapes that changed are made again, and materials stay, which the graphics card would have to set up anew.
      const face = this.#face(surface, layer);
      was.meshes.forEach((m, i) => { if (was.of[i].shapes !== all[i].shapes) { m.geometry.dispose(); m.geometry = solids(all[i].shapes.map(shape => ({ shape })), face, face + 1.5 + i); } });
      was.of = all; this.draw(); return;
    }
    this.#lay(null);
    if (all.length && s && this.#built) {
      const face = this.#face(surface, layer), meshes = all.map((g, i) => {
        const mesh = new Mesh(solids(g.shapes.map(shape => ({ shape })), face, face + 1.5 + i), g.line ? new MeshBasicMaterial({ color: g.color, toneMapped: false, depthTest: false }) : new MeshStandardMaterial({ color: g.color, roughness: 0.5 }));
        mesh.name = `ghost/${i}`; if (g.line) mesh.renderOrder = 2; mesh.matrixAutoUpdate = false; mesh.matrix.copy(placement(s)); mesh.matrixWorldNeedsUpdate = true; return mesh;
      });
      this.#lay({ surface, layer, meshes, of: all });
    }
    this.draw();
  }
  #lay(next: Laid | null) {
    for (const m of this.#ghost?.meshes ?? []) { m.removeFromParent(); m.geometry.dispose(); (m.material as MeshBasicMaterial).dispose(); }
    this.#ghost = next; if (next) this.#built!.scene.add(...next.meshes);
  }
  /** How far the front of the tile stands off its surface (mm). */
  #face(surface: string, layer?: string): number { const all = this.#built?.layouts.get(surface)?.layers ?? []; return Math.max(0, ...(all.some(l => l.layer.id === layer) ? all.filter(l => l.layer.id === layer) : all).map(l => l.layer.bed + l.depth)); }
  #spot(surface: string, p: Point): Vector3 | null { const s = this.#job?.surfaces.find(s => s.id === surface); return s ? new Vector3(p[0], p[1], this.#face(surface)).divideScalar(1000).applyMatrix4(placement(s)) : null; }
  /** Where a point of a surface is on the canvas, in CSS pixels; null behind the camera. */
  onScreen(surface: string, p: Point): Point | null {
    const v = this.#spot(surface, p); if (!v) return null;
    this.#camera.updateMatrixWorld(); if (v.clone().applyMatrix4(this.#camera.matrixWorldInverse).z > -0.01) return null;
    v.project(this.#camera); return [(v.x + 1) / 2 * this.canvas.clientWidth, (1 - v.y) / 2 * this.canvas.clientHeight];
  }
  /** Whether nothing but glass stands between the camera and these points of a surface. */
  inSight(surface: string, points: Point[]): boolean[] {
    const eye = this.#camera.position, ray = new Raycaster(), own = (o: { name: string }) => o.name.startsWith(`${surface}/`) || o.name.startsWith('ghost/');
    const before = (this.#built?.scene.children ?? []).filter((o): o is Mesh => o instanceof Mesh && o.visible && !own(o) && !(o.material as MeshBasicMaterial).transparent);
    return points.map(p => { const to = this.#spot(surface, p); if (!to) return false; const way = to.sub(eye), far = way.length() - 0.02; ray.set(eye, way.normalize()); ray.far = far; return ray.intersectObjects(before, false).length === 0; });
  }
  /** The point of a surface under a place in the window, also past its edges; null when it is seen from behind or nearly along it. */
  pointAt(surface: string, layer: string | undefined, at: { clientX: number; clientY: number }): Point | null { const s = this.#job?.surfaces.find(s => s.id === surface); return s ? this.#onFace(s, layer, this.#ray(at))?.at ?? null : null; }
  #onFace(s: Surface, layer: string | undefined, ray: Raycaster): { at: Point; far: number } | null {
    const back = placement(s).invert(), from = ray.ray.origin.clone().applyMatrix4(back), way = ray.ray.direction.clone().transformDirection(back), t = (this.#face(s.id, layer) / 1000 - from.z) / way.z;
    return !(t > 0) || t > 50 ? null : { at: [(from.x + way.x * t) * 1000, (from.y + way.y * t) * 1000], far: t };
  }
  /** Ends what the hand is doing, as if it had never begun. */
  letGo() { this.#cancel(); }
  /** Where a press fell on the surface that can be worked on: the face itself, or an opening in it. */
  #touch(e: PointerEvent, any = false): { at: Point; opening: string | null } | null {
    const h = this.hand, s = h && this.#job?.surfaces.find(s => s.id === h.surface); if (!h || !s || !this.#built) return null;
    const ray = this.#ray(e), on = this.#onFace(s, h.layer, ray); if (!on) return null;
    const { at, far: t } = on; if (any) return { at, opening: null };
    const hit = ray.intersectObjects(this.#built.scene.children.filter(o => o instanceof Mesh && o.visible && !o.name.startsWith('ghost/') && !(o.material as MeshBasicMaterial).transparent), false)[0];
    const opening = s.openings.find(o => contains([o.outline], at))?.id ?? null, own = hit?.object.name.startsWith(`${s.id}/`);
    if (hit && !own && !(opening && hit.distance > t - 0.03)) return null; // something stands before it
    return contains([s.outline], at) ? { at, opening } : null;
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

  #ray(e: { clientX: number; clientY: number }): Raycaster {
    const r = this.canvas.getBoundingClientRect(), ray = new Raycaster();
    ray.layers.enable(ON_GLASS); ray.setFromCamera(new Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.#camera);
    return ray;
  }
  /** The surface under the pointer, seen through glass. */
  #surfaceAt(e: PointerEvent): string | null {
    const meshes = this.#built!.scene.children.filter(o => o instanceof Mesh && o.visible && !(o.material as MeshBasicMaterial).transparent), id = this.#ray(e).intersectObjects(meshes, false)[0]?.object.name.split('/')[0];
    return this.#job!.surfaces.some(s => s.id === id) ? id! : null;
  }
  /** The job with what furnishes its room, so that nobody walks through a vanity. */
  #furnished(): Job { return { ...this.#job!, things: [...this.#job!.things, ...this.#built!.scene.userData.stood as Thing[]] }; }
  #press = (e: PointerEvent) => {
    this.#glide = null;
    if (this.#walk) this.#walk.pull = { x: e.clientX, y: e.clientY };
    this.#pressed = e.button || !e.isPrimary ? null : { x: e.clientX, y: e.clientY };
    if (this.hand && !this.#walk && !e.button && e.isPrimary) {
      const on = this.#touch(e);
      if (on && this.hand.down(on.at, on.opening)) { this.#handing = true; this.#pressed = null; this.#controls.enabled = false; this.canvas.setPointerCapture(e.pointerId); return; }
    }
    if (e.button || !this.arrange || !this.#built || !this.#job) return;
    const meshes = this.#built.scene.children.filter(o => o instanceof Mesh && o.visible) as Mesh[], hit = this.#ray(e).intersectObjects(meshes, false)[0], id = /^thing:([^/]+)/.exec(hit?.object.name ?? '')?.[1];
    const t = this.#job.things.find(t => t.id === id);
    if (!id || !t) return; // what only furnishes the room is not in the job
    const coming = this.#coming?.things.find(x => x.id === id); if (this.#coming && JSON.stringify(coming) !== JSON.stringify(t)) return; // it is about to stand somewhere else
    this.#down = { id, x: e.clientX, y: e.clientY };
    if (id !== this.arrange.chosen) return; // others still turn the view, so nothing is moved by accident
    const back = backOf(t), out = toScene(toRoom(back, [0, 0], 1000)).sub(toScene(toRoom(back, [0, 0]))).normalize();
    this.#drag = { t, at: t.at, from: hit.point.clone(), plane: new Plane().setFromNormalAndCoplanarPoint(HANGS.has(t.kind) ? out : new Vector3(0, 1, 0), hit.point),
      meshes: meshes.filter(m => m.name.startsWith(`thing:${id}/`)).map(mesh => ({ mesh, was: mesh.matrix.clone() })) };
    this.#controls.enabled = false;
    this.canvas.setPointerCapture(e.pointerId);
  };
  #pull = (e: PointerEvent) => {
    if (this.#handing) { const on = this.#touch(e, true); if (on) this.hand?.move(on.at, e.altKey); return; }
    if (this.hand?.hover && !e.buttons && e.type === 'pointermove') this.hand.hover(this.#walk ? null : this.#touch(e)?.at ?? null);
    const w = this.#walk;
    if (w?.pull && !this.#drag) {
      const k = this.#camera.fov * Math.PI / 180 / (this.canvas.clientHeight || 1); // what is under the finger stays there
      w.turn += (e.clientX - w.pull.x) * k; w.tip = Math.max(-1.2, Math.min(1.2, w.tip + (e.clientY - w.pull.y) * k)); w.pull = { x: e.clientX, y: e.clientY };
      const { x, y } = fromScene(this.#camera.position); this.#stand([x, y]); return;
    }
    const d = this.#drag, to = d && this.#ray(e).ray.intersectPlane(d.plane, new Vector3());
    if (!d || !to || to.distanceTo(this.#camera.position) > 50) return; // near the horizon a hair of the hand is many metres
    const room = (v: Vector3): Vec3 => [v.x * 1000, -v.z * 1000, v.y * 1000];
    d.at = dragged(d.t, room(d.from), room(to), this.arrange?.step ?? 1);
    this.#carry(); this.draw();
  };
  /** Puts what is being dragged where it is held now. */
  #carry() {
    const d = this.#drag!, shift = new Matrix4().makeTranslation(toScene([d.at.x - d.t.at.x, d.at.y - d.t.at.y, d.at.z - d.t.at.z]));
    for (const { mesh, was } of d.meshes) { mesh.matrix.multiplyMatrices(shift, was); mesh.matrixWorldNeedsUpdate = true; }
  }
  #drop = (e: PointerEvent) => {
    if (this.#handing) { this.#handing = false; this.#controls.enabled = !this.#walk; this.hand?.up(this.#touch(e, true)?.at ?? null, e.altKey); return; }
    this.#pull(e); // the last movement may not have come yet
    if (this.#walk) this.#walk.pull = null;
    const d = this.#drag, down = this.#down;
    this.#drag = this.#down = null;
    if (d) { this.#controls.enabled = !this.#walk; if (d.at.x !== d.t.at.x || d.at.y !== d.t.at.y || d.at.z !== d.t.at.z) this.arrange?.onMove(d.t.id, d.at); }
    else if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) this.arrange?.onChoose(down.id);
    else if (!down && this.#pressed && this.#built && Math.hypot(e.clientX - this.#pressed.x, e.clientY - this.#pressed.y) < 5) this.onSurface?.(this.#surfaceAt(e));
    this.#pressed = null;
  };
  #cancel = () => {
    if (this.#handing) { this.#handing = false; this.#controls.enabled = !this.#walk; this.hand?.up(null, false); }
    if (this.#walk) this.#walk.pull = null;
    this.#pressed = null;
    if (this.#drag) { for (const { mesh, was } of this.#drag.meshes) { mesh.matrix.copy(was); mesh.matrixWorldNeedsUpdate = true; } this.#controls.enabled = !this.#walk; this.draw(); }
    this.#drag = this.#down = null;
  };

  get walking() { return this.#walk !== null; }
  /** Stands someone in the room at eye height, looking where the view looked; or goes back to turning the room by hand. */
  walk(on: boolean) {
    this.#onFoot = on;
    if (on === this.walking || !this.#job || !this.#built) return;
    if (!on) { this.#walk = null; this.#controls.enabled = true; this.#controls.update(); this.draw(); return; }
    const { from, to } = this.current(), at = standingFrom(this.#furnished(), this.#built.scene.userData.shell as Shell | null, [from.x, from.y], [to.x, to.y]);
    this.#controls.enabled = false;
    const [dx, dy] = [to.x - at[0], to.y - at[1]];
    this.#walk = { turn: Math.hypot(dx, dy) > 50 ? Math.atan2(dy, dx) : Math.atan2(to.y - from.y, to.x - from.x), tip: Math.max(-0.5, Math.min(-0.06, Math.atan2(to.z - EYE, Math.hypot(dx, dy) || 1))), held: new Set(), last: 0, pull: null };
    this.#camera.fov = Math.max(this.#camera.fov, 60); this.#camera.updateProjectionMatrix();
    this.#stand(at);
  }
  #stand(at: [number, number]) {
    const w = this.#walk!, ahead = 1500 * Math.cos(w.tip), to = { x: at[0] + Math.cos(w.turn) * ahead, y: at[1] + Math.sin(w.turn) * ahead, z: EYE + 1500 * Math.sin(w.tip) };
    aim(this.#camera, { from: { x: at[0], y: at[1], z: EYE }, to, fovDeg: this.#camera.fov }, this.aspect);
    this.#controls.target.copy(toScene([to.x, to.y, to.z]));
    this.draw();
  }
  /** Starts or stops a step in one direction; a held key keeps walking. */
  hold(step: Step, down: boolean) { const w = this.#walk; if (!w) return; if (down) { if (!w.held.size) w.last = performance.now(); w.held.add(step); this.draw(); } else w.held.delete(step); }
  /** Moves along by the time since the last frame. */
  #go() {
    const w = this.#walk; if (!w?.held.size) return;
    const now = performance.now(), time = Math.min(0.1, (now - w.last) / 1000), has = (s: Step) => Number(w.held.has(s)); w.last = now;
    w.turn += (has('turn-left') - has('turn-right')) * 1.5 * time;
    const on = has('forward') - has('back'), aside = has('right') - has('left'), k = PACE * time / Math.max(1, Math.hypot(on, aside)), from = fromScene(this.#camera.position), c = Math.cos(w.turn), n = Math.sin(w.turn);
    this.#stand(walkTo(this.#furnished(), this.#built!.scene.userData.shell as Shell | null, [from.x, from.y], [from.x + (c * on + n * aside) * k, from.y + (n * on - c * aside) * k]));
  }

  look(l: Look) {
    this.walk(false); this.#glide = null;
    aim(this.#camera, l, this.aspect);
    this.#controls.target.copy(toScene([l.to.x, l.to.y, l.to.z]));
    this.#controls.update();
    this.draw();
  }

  /** Where the camera is now. */
  current(): Look {
    return { from: fromScene(this.#camera.position), to: fromScene(this.#controls.target), fovDeg: this.#camera.fov };
  }

  #render() {
    const scene: Scene = this.#built!.scene;
    openTowards(scene, this.#job!, fromScene(this.#camera.position));
    if (!this.#shaded) {
      // Slopes and depths first, without glass, which would shade what is seen through it.
      const slopes = pass(scene, this.#camera, { samples: 0 }); slopes.transparent = false; slopes.setLayers(new Layers()); slopes.setMRT(mrt({ output: normalView }));
      const all = pass(scene, this.#camera, { samples: 4 }), normal = slopes.getTextureNode('output'), depth = slopes.getTextureNode('depth'), near = ao(depth, normal, this.#camera);
      if (this.#scale > 1) all.setResolutionScale(this.#scale);
      near.radius.value = NEAR; near.samples.value = 24;
      // One point that falls into a joint is no corner: in a picture each takes the lightest shade of itself and its neighbors, or a wall seen at a slant is strewn with black specks.
      const dark = near.getTextureNode(), beside = (x: number, y: number) => dark.sample(screenUV.add(vec2(x, y).div(screenSize))).r, shade = this.#fine ? dark.r.max(beside(1, 0), beside(-1, 0), beside(0, 1), beside(0, -1)) : dark.r;
      const smooth = denoise(vec4(vec3(shade), 1), { depth, normal, camera: this.#camera, quality: 'quality' }), pipeline = new RenderPipeline(this.#renderer);
      const close = this.#fine ? CLOSE : DEPTH; let light = smooth.r.max(LEAST).mul(close).add(1 - close);
      if (this.#fine) {
        const far = ao(depth, normal, this.#camera); far.radius.value = WIDE; far.samples.value = 32;
        light = light.mul(denoise(vec4(vec3(far.getTextureNode().r), 1), { depth, normal, camera: this.#camera, quality: 'quality' }).r.mul(FALL).add(1 - FALL));
      }
      pipeline.outputNode = vec4(all.rgb.mul(light), 1);
      this.#shaded = { pipeline, passes: [slopes, all] };
    }
    for (const p of this.#shaded.passes) p.scene = scene;
    this.#shaded.pipeline.render();
  }

  draw() {
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      if (!this.#ready || this.#closed || !this.#built) return;
      this.#pass();
      this.#go(); // asks for the next frame itself while a key is held
      this.#render();
      this.canvas.dataset.seen = '1'; this.onDrawn?.();
      if (this.#whole) this.canvas.dataset.drawn = String(Number(this.canvas.dataset.drawn ?? 0) + 1); // for tests, and for whoever takes a picture
    });
  }

  /** What is seen now, as a JPEG in a data URL. Drawn at that moment, because a canvas may be empty again after its frame. */
  capture(): string {
    if (!this.#ready || !this.#built) throw new Error('The 3D view has not started yet.');
    this.#render();
    return this.canvas.toDataURL('image/jpeg', 0.88);
  }

  close() {
    this.#closed = true; this.#settle(); for (const go of this.#came.splice(0)) go();
    cancelAnimationFrame(this.#frame);
    this.#resize.disconnect();
    this.canvas.removeEventListener('pointerdown', this.#press, true);
    this.canvas.removeEventListener('pointermove', this.#pull);
    this.canvas.removeEventListener('pointerup', this.#drop);
    this.canvas.removeEventListener('pointercancel', this.#cancel);
    this.#controls.dispose();
    this.#lay(null); this.#gone(); this.#built?.dispose();
    this.#shaded?.pipeline.dispose(); this.#mirrors.dispose();
    if (this.#ready) this.#renderer.dispose();
  }
}
