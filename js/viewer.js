// The 3D stage: loading, layers, camera moves, tapping, drawing spread, and pictures for export.
import * as THREE from 'three';
import { OrbitControls } from './../vendor/OrbitControls.js';
import { fetchFile, shapes, readBeneath, closest } from './model.js';
import { dermatome, DERM_COLOR, MIDLINE, BY_ID } from './anatomy.js';
import { normals, refine, spread } from './mesh.js';
import { toDab, dabOn, fieldOf, cornerSizes } from './paint.js';
import { POINTS, JOINT_REGIONS } from './joints.js';
import { STOPS, layerAt, blend, follow } from './depth.js';

const ORGAN = [[/lung/i, 0xe7a5a0], [/liver/i, 0x8e4436], [/gallbladder|bile/i, 0x6f9148], [/colon|cecum|rectum|appendix/i, 0xd59a7c], [/ileum|jejunum|duodenum/i, 0xe3b194], [/pancrea/i, 0xe0bf72], [/spleen/i, 0x7b3b56], [/kidney/i, 0x9c4a3c], [/renal pelvis|ureter|bladder|urethra/i, 0xdcc165], [/heart/i, 0xb23a3a], [/brain/i, 0xe2b9ae], [/uter|ovary|cervix|vagina/i, 0xcf7f92], [/prostate|vesicle|deferens/i, 0xbf8a9d], [/trachea|bronchus|larynx/i, 0xa9c3cf], [/eye/i, 0xf4f4f0]];
const COLOR = { bones: 0xf1e9d8, joints: 0x7db2c4, arteries: 0xc3363a, veins: 0x4a6fb5, nerves: 0xe2b93b, skin: 0xe6bfa8 };
const SHOW = { skin: [], derm: [], muscles: ['muscles', 'bones'], bones: ['bones', 'joints', 'nerves'], organs: ['organs'], vessels: ['arteries', 'veins'] };
// The model files each layer needs. They are fetched the first time the layer is chosen.
const FILES = { muscles: ['muscles', 'bones', 'limbbones'], bones: ['bones', 'limbbones'], organs: ['organs', 'heart'], vessels: ['vessels', 'heart'] };
/** Reds that differ enough to tell neighbouring muscles apart. Left and right get the same one. */
const tones = {}, muscleColor = name => tones[name = name.replace(/^(Left|Right) /, '').toLowerCase()] ??= (i => new THREE.Color().setHSL((.985 + i * .618 % 1 * .04) % 1, .36 + i * .382 % 1 * .2, .37 + i * .755 % 1 * .2).getHex())(Object.keys(tones).length + 1);
const NEAR = 1.9, BRUSH = 20;   // closer than NEAR metres counts as zoomed in; BRUSH is the radius of the brush in screen pixels
/** The skin's own additions to the light: bone close under it (light only, the shape stays), and the paint. */
function skinShader(mat) {
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 shaped; attribute float level; attribute float paint; varying float vLevel; varying float vPaint;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (dot(shaped, shaped) > .1) objectNormal = shaped; vLevel = level; vPaint = paint;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLevel; varying float vPaint;').replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= 1. + clamp(vLevel, -.6, .8) * vec3(.2, .26, .32);
      float edge = max(fwidth(vPaint), .012), on = smoothstep(.5 - edge, .5 + edge, vPaint), rim = on * (1. - smoothstep(.5 + edge * 2., .5 + edge * 4., vPaint));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.80, .06, .11), vec3(.52, .02, .06), rim), on * .66); diffuseColor.a = max(diffuseColor.a, on * .8);`);
  }; return mat;
}
/** Two finished pictures of the same view, faded into each other. Pictures, not see-through models: nothing inside shines through in the wrong order, and a step of the slider costs next to nothing. */
function mixer() {
  const mat = new THREE.ShaderMaterial({ uniforms: { a: { value: null }, b: { value: null }, part: { value: 0 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D a; uniform sampler2D b; uniform float part; varying vec2 at; void main() { gl_FragColor = mix(texture2D(a, at), texture2D(b, at), part); }' });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), scene = new THREE.Scene(); quad.frustumCulled = false; scene.add(quad); return { scene, uniforms: mat.uniforms, cam: new THREE.Camera(), pictures: {}, fresh: new Set() };
}
const V = a => new THREE.Vector3(a[0], a[1], a[2]);

export class Viewer {
  constructor(el, cb) {
    this.el = el; this.cb = cb; this.bodies = {}; this.layer = 'skin'; this.mode = 'mark'; this.later = []; this.held = 0; this.areas = []; this.fields = new Map(); this.seen = []; this.words = 'medical'; this.who = 'Patient’s'; this.dots = true; this.depth = this.goal = 0; this.mix = mixer();   // depth: what is on screen, from skin (0) to bone (2); goal: where the slider is
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); el.append(r.domElement); this.cut = new THREE.Plane(new THREE.Vector3(0, 1, 0), 100); r.clippingPlanes = [this.cut]; this.over = document.createElement('canvas'); this.over.className = 'over'; this.over.setAttribute('aria-hidden', 'true'); el.append(this.over);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(26, 1, .02, 20); this.scene.add(this.camera);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9fb0c0, 1.55));
    const key = new THREE.DirectionalLight(0xffffff, 2); key.position.set(-1.2, 1.6, 5.4); key.target.position.copy(key.position).negate(); key.add(key.target); this.camera.add(key);   // shines where the camera looks, so a close-up is lit like the whole body
    this.marks = new THREE.Group(); this.scene.add(this.marks); this.pads = new THREE.Group(); this.scene.add(this.pads);
    const c = this.controls = new OrbitControls(this.camera, r.domElement); c.enableDamping = true; c.dampingFactor = .12; c.minDistance = .16; c.maxDistance = 6; c.zoomToCursor = true; c.addEventListener('change', () => { this.dirty = true; this.moved(); cb.onView?.(this.facing()); });
    this.ray = new THREE.Raycaster(); this.dirty = true;
    new ResizeObserver(() => this.resize()).observe(el); this.resize(); this.bindPointer();
    const loop = () => { requestAnimationFrame(loop); this.step(); this.brush(); this.sink(); if (this.controls.enabled) this.controls.update(); if (this.dirty) { this.dirty = false; this.render(); this.drawOver(); } else if (this.mixed) this.paint(); this.mixed = false; this.findPoints(); }; loop();
  }
  resize() { const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1; this.renderer.setSize(w, h, false); const k = this.renderer.getPixelRatio(); this.over.width = w * k; this.over.height = h * k; this.moved(); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.dirty = true; if (this.whole) this.reframe(); }
  /** The whole body fits the stage again: another size, or the other body. */
  reframe() { const a = this.anim, p = this.wholePose(a ? a.p1.clone().sub(a.t1).normalize().toArray() : null); this.go(p.target, p.pos, true); if (a) { this.controls.enabled = this.mode !== 'spread'; this.cb.onView?.(this.facing()); } }
  /** Show a body. The simple skin comes first and can be tapped at once; the detailed one replaces it when it arrives. */
  async setBody(sex, marks, onProgress) {
    if (!this.bodies[sex]) {
      const file = shapes(await fetchFile(sex, 'simple', onProgress)), body = { group: new THREE.Group(), meshes: [], sex, marks, catalog: file.catalog, files: {}, ready: new Set() };
      body.skin = body.touch = this.addPart(body, file.parts[0]); body.glass = skinShader(new THREE.MeshStandardMaterial({ color: COLOR.skin, roughness: .72, transparent: true, opacity: .17, depthWrite: false })); this.bodies[sex] = body; this.scene.add(body.group); skinShader(body.touch.material); this.skinOf(body); this.addDetail(body);
    }
    this.body = this.bodies[sex]; for (const k in this.bodies) this.bodies[k].group.visible = k === sex;
    this.lit = null; if (!this.has('muscles') && (this.depth !== this.goal || this.depth % 1)) this.depth = 0; this.seen = []; this.moved(); this.show(); this.setAreas(this.areas); if (this.whole) this.reframe();
  }
  /** The simple skin as js/paint.js wants it. */
  skinOf(body) { const a = body.touch.geometry.attributes; return body.simple ??= { pos: a.position.array, normal: a.normal.array, size: cornerSizes(a.position.array, body.touch.geometry.index.array) }; }
  addPart(body, p) {
    const mat = new THREE.MeshStandardMaterial({ side: p.layer === 'muscles' ? THREE.DoubleSide : THREE.FrontSide, color: p.layer === 'muscles' ? muscleColor(p.name) : p.layer === 'organs' ? (ORGAN.find(o => o[0].test(p.name)) || [0, 0xc98a80])[1] : COLOR[p.layer], roughness: p.layer === 'skin' ? .72 : .6 });
    const m = new THREE.Mesh(p.geometry, mat); m.userData = { layer: p.layer, name: p.name }; body.group.add(m); body.meshes.push(m); return m;
  }
  /**
   * Swap in the detailed skin, between touches so nothing stutters. body.touch stays the simple skin for good: every tap is measured on it,
   * so a place gets the same wording before and after the detail arrives.
   */
  async addDetail(body, tries = 0) {
    let bytes, under; try { [bytes, under] = await Promise.all(['detail', 'beneath'].map(f => fetchFile(body.sex, f))); } catch { if (tries < 5) setTimeout(() => this.addDetail(body, tries + 1), 2000 * 2 ** tries); return; }
    this.whenIdle(() => {
      const g = shapes(bytes).parts[0].geometry, m = new THREE.Mesh(g, body.touch.material); m.userData = body.touch.userData; m.renderOrder = body.touch.renderOrder;
      body.group.remove(body.touch); body.group.add(m); body.meshes[body.meshes.indexOf(body.touch)] = m; body.skin = m; body.corners = { pos: g.attributes.position.array, normal: g.attributes.normal.array, index: g.index.array }; body.beneath = readBeneath(under); if (this.body === body) { this.show(); this.setAreas(this.areas); } this.cb.onDetail?.(); this.addMuscleNames(body); this.addShape(body);
    });
  }
  /** Light the skin as if the bones close under it stood out a little more, so the joints are easy to find. Only the light changes. Made by tools/build-shape.mjs. */
  async addShape(body, tries = 0) {
    let b; try { b = await fetchFile(body.sex, 'shape'); } catch { if (tries < 5) setTimeout(() => this.addShape(body, tries + 1), 2000 * 2 ** tries); return; }
    this.whenIdle(() => {
      const { pos: p, normal: n, index } = body.corners, count = p.length / 3, out = new Float32Array(p.length), level = new Int8Array(count);
      for (let i = 0; i < count; i++) { const h = (b[i] - 128) / 20000; for (let k = 0; k < 3; k++) out[i * 3 + k] = p[i * 3 + k] + n[i * 3 + k] * h; level[i] = Math.max(-127, b[i] - 128); }
      body.shape = { shaped: normals(out, index), level }; this.putShape(body);
    });
  }
  putShape(body) { const g = body.skin.geometry, { shaped, level } = body.shape, fit = (v, size) => new THREE.BufferAttribute(body.pairs ? spread(v, size, body.pairs) : v, size, size === 1); g.setAttribute('shaped', fit(shaped, 3)); g.setAttribute('level', fit(level, 1)); this.dirty = true; }
  /** Bring the corners of the detailed skin closer together, the first time something is painted, so the paint gets a clean edge. The shape stays the same, and names are still looked up at the old corners. */
  fine(body) {
    if (!body.corners || body.pairs) return; const { pos, normal, index } = body.corners, f = refine(pos, index, .007), g = new THREE.BufferGeometry(), old = body.skin.geometry; body.pairs = f.pairs;
    g.setAttribute('position', new THREE.BufferAttribute(spread(pos, 3, f.pairs), 3)); g.setAttribute('normal', new THREE.BufferAttribute(spread(normal, 3, f.pairs), 3)); if (old.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(spread(old.attributes.color.array, 3, f.pairs), 3));
    g.setIndex(new THREE.BufferAttribute(f.index, 1)); g.boundingBox = old.boundingBox; g.boundingSphere = old.boundingSphere; body.skin.geometry = g; if (body.shape) this.putShape(body); old.dispose();
  }
  /** Which muscles lie under each corner of the detailed skin, and what they are called. Small, and fetched last, so it never holds up the first tap. */
  async addMuscleNames(body, tries = 0) { try { body.muscleNames = readBeneath(await fetchFile(body.sex, 'musclenames')); this.cb.onDetail?.(); } catch { if (tries < 5) setTimeout(() => this.addMuscleNames(body, tries + 1), 2000 * 2 ** tries); } }
  /** Do a heavy job between touches and camera moves, one at a time. */
  whenIdle(job) { this.later.push(job); if (this.later.length === 1) this.nextJob(); }
  nextJob() { setTimeout(() => { if (this.held || (this.anim && performance.now() - this.anim.at < 700)) return this.nextJob(); try { this.later[0](); } finally { this.later.shift(); if (this.later.length) this.nextJob(); } }, 30); }
  /** Fetch one model file once. A failed one can be asked for again. */
  file(body, name) {
    return body.files[name] ??= fetchFile(body.sex, name).then(bytes => new Promise(done => { this.whenIdle(() => { for (const p of shapes(bytes).parts) this.addPart(body, p).visible = false; body.ready.add(name); done(); }); })).catch(e => { delete body.files[name]; throw e; });
  }
  has(layer) { return (FILES[layer] || []).every(f => this.body?.ready.has(f)); }
  /** Choose a layer, fetching its models if needed. The skin stays solid until they are there. */
  async setLayer(layer) { this.layer = layer; this.lit = null; if (STOPS.includes(layer)) this.depth = this.goal = STOPS.indexOf(layer); this.show(); await this.fetchLayer(layer); }
  async fetchLayer(layer) { const b = this.body; if (!b || this.has(layer)) return; await Promise.all(FILES[layer].map(f => this.file(b, f))); if (this.body === b) this.show(); }
  /** Move the slider: 0 skin, 1 muscle, 2 bone (js/depth.js). The camera stays where it is. What is on screen waits until the muscles and bones are there, then follows. */
  slide(to) { if (!STOPS.includes(this.layer)) { this.depth = 0; this.layer = 'skin'; this.lit = null; this.show(); } this.goal = to; this.layer = layerAt(to); return this.fetchLayer('muscles'); }
  /** Once per frame: the picture follows the slider. */
  sink() {
    const now = performance.now(), ms = now - (this.sunk || now); this.sunk = now; if (this.depth === this.goal || !STOPS.includes(this.layer) || !this.has('muscles')) return;
    this.depth = matchMedia('(prefers-reduced-motion: reduce)').matches ? this.goal : follow(this.depth, this.goal, ms); this.mixed = true;
  }
  paintDermatomes(body) {
    const g = body.skin.geometry, p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color(), memo = {};
    for (let i = 0; i < p.count; i++) { const d = dermatome([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], body.sex, body.marks); if (!memo[d]) { const [h, s, l] = DERM_COLOR(d); memo[d] = c.setHSL(((h + 360) % 360) / 360, s / 100, l / 100).toArray(); } col.set(memo[d], i * 3); }
    // Soften the borders: they are approximate, and vertex edges would look jagged up close.
    const ix = g.index.array, sum = new Float32Array(col.length), cnt = new Uint16Array(p.count);
    for (let pass = 0; pass < 5; pass++) { sum.set(col); cnt.fill(1); for (let i = 0; i < ix.length; i += 3) for (let e = 0; e < 3; e++) { const a = ix[i + e], b = ix[i + (e + 1) % 3]; for (let k = 0; k < 3; k++) sum[a * 3 + k] += col[b * 3 + k]; cnt[a]++; } for (let i = 0; i < col.length; i++) col[i] = sum[i] / cnt[i / 3 | 0]; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  /** Something changed: draw what the chosen layer shows again. */
  show() { if (!this.body) return; this.dressed = null; if (!STOPS.includes(this.layer)) this.dress(this.layer); this.dirty = true; }
  /** Put on the parts of one view. The skin stays solid until the models of that view are there. */
  dress(view) {
    const b = this.body, on = this.has(view) ? view : 'skin'; if (this.dressed === on) return; this.dressed = on;
    const see = SHOW[on], solid = !see.length, derm = on === 'derm', m = b.touch.material, lit = this.lit && b.meshes.find(x => x.userData.name === this.lit), glass = lit?.userData.layer === 'muscles';
    if (derm && !b.skin.geometry.attributes.color) this.paintDermatomes(b);
    // A deep muscle that was searched for would stay hidden behind the others, so those turn to glass until a layer is chosen again.
    for (const x of b.meshes) if (x !== b.skin) { x.visible = see.includes(x.userData.layer) || (on === 'vessels' && x.userData.name === 'Heart'); x.material.emissive.setHex(x !== lit ? 0 : glass ? 0x7a3a00 : 0x9a5a00); if (x.userData.layer === 'muscles') this.fade(x, glass && x !== lit); }
    if (m.vertexColors !== derm) { m.vertexColors = derm; m.needsUpdate = true; } m.color.setHex(derm ? 0xffffff : COLOR.skin); b.skin.material = solid ? m : b.glass; b.skin.renderOrder = solid ? 0 : 2; if (derm && !b.labels) this.labelDermatomes(b); if (b.labels) b.labels.visible = derm;
  }
  labelDermatomes(b) {
    b.labels = new THREE.Group(); b.group.add(b.labels);
    for (const id of ['forehead', 'nose', 'chin', 'occiput', 'c4', 'larynx', 'clavicle', 'deltoid', 'volar-forearm', 'dorsal-forearm', 'radial-styloid', 'mcp3', 'mcp5', 'med-epi', 'axilla', 'sternum', 'nipple', 'xiphoid', 'epigastrium', 'umbilicus', 'suprapubic', 'inguinal', 'rhomboid', 'scap-angle', 'cva', 'lumbar-para', 'si', 'ischial', 'quad', 'itb', 'med-fem-epi', 'hamstring', 'shin', 'peroneals', 'med-tibia', 'lat-calf', 'med-calf', 'midfoot', 'achilles-ins', 'mt5-base', 'plantar-heel']) for (const k in b.marks[id]) {
      const q = b.marks[id][k], n = q.slice(3), c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); g.font = '600 40px -apple-system, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#13212e'; g.fillText(dermatome(q.slice(0, 3), n, b.sex, b.marks), 64, 34);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true })); s.position.set(...q.slice(0, 3)); s.scale.set(.03, .015, 1); s.userData.n = n; s.renderOrder = 5; b.labels.add(s);
    }
  }
  fade(m, on) { const t = m.material; if (t.transparent === on) return; t.transparent = on; t.opacity = on ? .13 : 1; t.depthWrite = !on; t.needsUpdate = true; }
  /** The side of the body a part is closest to. */
  sideOf(c) { const seen = [[0, 0, 1], [0, 0, -1], [Math.sign(c.x - MIDLINE[this.body.sex]) || 1, 0, 0]].map(d => { this.ray.set(c.clone().addScaledVector(V(d), 1), V(d).negate()); const h = this.ray.intersectObject(this.body.touch).filter(h => h.distance < 1).at(-1); return [h ? 1 - h.distance : 9, d]; }); return seen.sort((a, b) => a[0] - b[0])[0][1]; }
  highlight(name) { const m = this.body.meshes.find(x => x.userData.name === name); if (!m) return;
    if (STOPS.includes(this.layer)) { this.lit = name; this.show(); }
    if (m.userData.layer === 'muscles') { const c = m.geometry.boundingSphere; this.fly(c.center.toArray(), Math.max(.55, c.radius * 5), this.sideOf(c.center)); this.dirty = true; return; }
    if (!this.lit) { m.visible = true; m.material.emissive.setHex(0x9a5a00); } m.geometry.boundingBox || m.geometry.computeBoundingBox(); const c = m.geometry.boundingSphere; this.fly(c.center.toArray(), Math.max(c.radius < .03 ? .3 : .55, c.radius * 6), this.facing().back && /vertebra|Sacrum|Coccyx/.test(name) ? [0, 0, -1] : /vertebra|Sacrum|Coccyx|kidney/.test(name) ? [0, 0, -1] : [0, 0, 1]); }

  /* camera */
  wholePose(dir = null) { const female = this.body?.sex === 'female', d = dir ? V(dir) : this.camera.position.clone().sub(this.controls.target).normalize(), t = new THREE.Vector3(MIDLINE[this.body?.sex || 'male'], female ? .038 : 0, -.02), half = Math.tan(this.camera.fov * Math.PI / 360), h = this.el.clientHeight || 1, room = Math.max(.5, (h - 40 - 60) / h), dist = Math.max((female ? .87 : .955) / half / room, .58 / half / this.camera.aspect * 1.13);
    t.y -= 10 / h * 2 * half * dist;   // the hint on top and the buttons below take 40 and 60 pixels; the feet must stay free. The first number is half the height of that body, with a little air
    return { target: t, pos: t.clone().add(d.multiplyScalar(dist)) }; }
  home(dir = [0, 0, 1], now = false) { const p = this.wholePose(dir); this.whole = true; this.go(p.target, p.pos, now); }
  /** exact: stand at just that distance, also on a narrow screen. */
  fly(center, dist, dir, exact) { this.whole = false; const t = V(center); this.go(t, t.clone().add(V(dir).normalize().multiplyScalar(exact ? dist : dist * Math.max(1, .8 / this.camera.aspect)))); }
  /** Look at the same place from the front, back, left or right. */
  turn(dir) { if (this.whole) return this.home(dir); const t = this.anim?.t1 || this.controls.target, d = (this.anim?.p1 || this.camera.position).distanceTo(t); this.go(t.clone(), t.clone().add(V(dir).multiplyScalar(d))); }
  go(t1, p1, now) {
    if (now || matchMedia('(prefers-reduced-motion: reduce)').matches) { this.anim = null; this.controls.target.copy(t1); this.camera.position.copy(p1); this.camera.lookAt(t1); this.controls.update(); this.moved(); this.dirty = true; return; }
    this.anim = { t0: this.controls.target.clone(), t1, s0: new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target)), s1: new THREE.Spherical().setFromVector3(p1.clone().sub(t1)), p1, at: performance.now() };
    const a = this.anim; let dt = a.s1.theta - a.s0.theta; if (dt > Math.PI) a.s1.theta -= 2 * Math.PI; if (dt < -Math.PI) a.s1.theta += 2 * Math.PI; this.controls.enabled = false;
  }
  step() {
    const a = this.anim; if (!a) return; const k = Math.min(1, (performance.now() - a.at) / 650), e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, mix = (x, y) => x + (y - x) * e;
    const s = new THREE.Spherical(mix(a.s0.radius, a.s1.radius), Math.max(.02, Math.min(Math.PI - .02, mix(a.s0.phi, a.s1.phi))), mix(a.s0.theta, a.s1.theta));
    this.controls.target.lerpVectors(a.t0, a.t1, e); this.camera.position.setFromSpherical(s).add(this.controls.target); this.camera.lookAt(this.controls.target); this.dirty = true;
    this.moved(); if (k === 1) { this.anim = null; this.controls.enabled = this.mode !== 'spread'; this.cb.onView?.(this.facing()); }
  }
  /** Close to one leg and looking across the other, the other one is left out, so the inner side can be seen and tapped. Costs nothing: the cut is always there, only far away. */
  aside(cam, t, close) {
    const mid = MIDLINE[this.body?.sex || 'male'], side = Math.sign(t.x - mid), marks = this.body?.marks, groin = marks ? marks.groin.R[1] : -9, on = close && t.y < groin - .05 && Math.abs(t.x - mid) > .02 && (cam.x - mid) * side < 0;
    if (on) this.cut.set(V([side, 0, 0]), -side * mid); else this.cut.set(V([0, 1, 0]), 100);
  }
  /** The first point of the skin that a look meets, without what is left out. */
  first() { return this.ray.intersectObject(this.body.touch).find(h => this.cut.distanceToPoint(h.point) >= 0); }
  /** Which numbers have another part of the body in front of them, such as the other leg: those are drawn faint, or not at all in a picture. */
  covered(cam) { for (const m of this.marks.children) if (m.isSprite) { const d = m.position.clone().sub(cam), far = d.length(); this.ray.set(cam, d.normalize()); const h = this.first(); m.userData.behind = !!h && h.distance < far - .02; } }
  /** How many screen pixels one centimetre of skin takes up at this point, from here or from `dist` metres away. */
  scale(p, dist = this.camera.position.distanceTo(V(p))) { return this.el.clientHeight / (2 * Math.tan(this.camera.fov * Math.PI / 360) * dist) / 100; }
  distance() { return this.camera.position.distanceTo(this.controls.target); }
  facing() { const d = this.camera.position.clone().sub(this.controls.target).normalize(), right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion); return { x: d.x, y: d.y, z: d.z, back: d.z < 0, right: right.x, rz: right.z }; }

  /* pointer */
  hit(e) {
    const r = this.renderer.domElement.getBoundingClientRect(), q = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    this.ray.setFromCamera(q, this.camera); const h = this.body && this.first(); if (!h) return null;
    return { p: h.point.toArray(), n: this.smoothNormal(h) };
  }
  smoothNormal(h) { const n = this.body.touch.geometry.attributes.normal, v = new THREE.Vector3(), w = h.barycoord; for (const [i, k] of [[h.face.a, w.x], [h.face.b, w.y], [h.face.c, w.z]]) v.addScaledVector(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)), k); return v.normalize().toArray(); }
  bindPointer() {
    const d = this.renderer.domElement; let down = null, path = null; const active = new Set();
    // While painting, a finger on the body paints and one beside it turns the body. A second finger stops the stroke, so pinching works as always. This runs before the camera's own listener.
    this.el.addEventListener('pointerdown', e => { if (e.target !== d || this.mode !== 'paint') return;
      if (active.size) { this.stroke = null; this.controls.enableRotate = true; this.setAreas(this.areas, true); return; }
      const h = !this.anim && e.button === 0 && this.hit(e); this.controls.enableRotate = !h; if (h) this.startStroke(h, e); }, true);
    d.addEventListener('pointerdown', e => { active.add(e.pointerId); this.held = active.size; if (this.anim) return; down = active.size === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
      if (this.mode === 'spread' && down) { const h = this.hit(e); if (h) { path = [h]; d.setPointerCapture(e.pointerId); } } });
    d.addEventListener('pointermove', e => { if (this.stroke) { this.stroke.to.push({ clientX: e.clientX, clientY: e.clientY }); return; }
      if (path) { const h = this.hit(e), last = path.at(-1); if (h && Math.hypot(...h.p.map((v, i) => v - last.p[i])) > .006) { path.push(h); this.cb.onSpreadMove?.(path); } return; }
      if (e.pointerType === 'mouse' && !e.buttons) this.cb.onHover?.(this.anim || this.mode === 'paint' ? null : this.hit(e), e); });
    d.addEventListener('pointerleave', () => this.cb.onHover?.(null));
    const up = e => { active.delete(e.pointerId); this.held = active.size; this.moved(); if (this.stroke) { this.endStroke(); down = null; return; } if (path) { const p = path; path = null; down = null; this.cb.onSpread?.(p); return; }
      if (this.mode !== 'paint' && down && e.type === 'pointerup' && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7) { const h = this.hit(e); if (h) this.cb.onTap?.(h, this.pointAt(e)); } else if (down) this.whole = this.whole && this.distance() > 2.6; down = null; };
    d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up); d.addEventListener('wheel', () => { this.whole = false; }, { passive: true });
  }

  /* painting */
  /** Paint these areas on the skin: a list of stroke lists (js/paint.js). Only what changed is worked out again. */
  setAreas(list, force) {
    this.areas = list; const b = this.body; if (!b || this.stroke) return; if (list.length || this.mode === 'paint') this.fine(b); const g = b.skin.geometry, a = g.attributes, keys = list.map(x => JSON.stringify(x)), key = g.uuid + keys.join(); if (key === this.painted && !force) return;
    if (this.fieldsOf !== g.uuid) { this.fields.clear(); this.fieldsOf = g.uuid; } const all = keys.map((k, i) => this.fields.get(k) || fieldOf(list[i], a.position.array, a.normal.array));
    this.fields.clear(); keys.forEach((k, i) => this.fields.set(k, all[i])); this.painted = key; this.putPaint(all);
  }
  putPaint(fields) {
    const g = this.body.skin.geometry, n = g.attributes.position.count; if (!g.attributes.paint) { if (!fields.length) return; g.setAttribute('paint', new THREE.BufferAttribute(new Uint8Array(n), 1, true)); }
    const out = g.attributes.paint.array; out.fill(0); for (const f of fields) for (let i = 0; i < n; i++) if (f[i] > out[i]) out[i] = f[i]; g.attributes.paint.needsUpdate = true; this.dirty = true;
  }
  /** cb.paintsOn() says which of the areas this stroke belongs to, or -1 for a new one. */
  startStroke(h, e) {
    const i = this.cb.paintsOn(), a = this.body.skin.geometry.attributes, own = i < 0 ? [] : this.areas[i], r = Math.round(Math.max(.007, Math.min(.04, BRUSH / this.scale(h.p) / 100)) * 1e4) / 1e4;
    this.stroke = { r, off: !!this.rubber, dabs: [], to: [], last: e, own, rest: this.areas.filter((_, k) => k !== i).map(x => this.fields.get(JSON.stringify(x))).filter(Boolean), field: Uint8Array.from(this.fields.get(JSON.stringify(own)) || new Uint8Array(a.position.count)) };
    this.renderer.domElement.setPointerCapture(e.pointerId); this.dabAt(h); this.putPaint([...this.stroke.rest, this.stroke.field]);
  }
  dabAt(h) { const s = this.stroke, a = this.body.skin.geometry.attributes, d = toDab(h), l = s.dabs.at(-1); if (l && Math.hypot(d[0] - l[0], d[1] - l[1], d[2] - l[2]) < s.r * .3) return false; s.dabs.push(d); dabOn(s.field, a.position.array, a.normal.array, d, s.r, s.off); return true; }
  /** Once per frame: paint along the way the finger went, a limited number of dabs at a time so the picture never waits. */
  brush(all) {
    const s = this.stroke; if (!s?.to.length) return; const step = BRUSH * .45, until = performance.now() + 7; let changed = false;
    while (s.to.length && (all || performance.now() < until)) { const t = s.to[0], x = t.clientX - s.last.clientX, y = t.clientY - s.last.clientY, l = Math.hypot(x, y), k = Math.min(1, step / (l || 1)); s.last = { clientX: s.last.clientX + x * k, clientY: s.last.clientY + y * k }; if (k === 1) s.to.shift(); const h = this.hit(s.last); if (h) changed = this.dabAt(h) || changed; }
    if (changed) this.putPaint([...s.rest, s.field]);
  }
  endStroke() { this.brush(true); const s = this.stroke; this.stroke = null; this.controls.enableRotate = true; const one = { r: s.r, ...(s.off ? { off: true } : {}), dabs: s.dabs }; this.fields.set(JSON.stringify([...s.own, one]), s.field); this.cb.onPaint(one); }

  /* the joints, and which side is which */
  moved() { this.still = performance.now(); this.queue = null; }
  /** When the camera has come to rest: which places can really be seen from here. A few per frame, because each one is a look through the whole skin. */
  findPoints() {
    if (!this.body || this.anim || this.stroke || this.held || performance.now() - this.still < 90) return; const cam = this.camera.position;
    if (!this.queue) { this.queue = []; this.found = []; this.settled = false; if (!this.whole && this.distance() < NEAR) for (const id in this.body.marks) for (const k in this.body.marks[id]) { const q = this.body.marks[id][k], s = this.screen(q); if (s && this.cut.distanceToPoint(V(q)) >= 0 && V(q.slice(3)).dot(cam.clone().sub(V(q)).normalize()) > .15) this.queue.push({ id, k, q, p: V(q) }); }
      if (this.queue.length > 60) { const n = this.queue.length / 60, key = this.queue.filter(o => this.isPoint(o)); this.queue = [...key.slice(0, 40), ...this.queue.filter((o, i) => !key.includes(o) && i % Math.ceil(n * 2) === 0)]; } }
    if (this.settled) return;
    for (const until = performance.now() + 4; this.queue.length && performance.now() < until;) { const o = this.queue.pop(), dir = o.p.clone().sub(cam), far = dir.length(); this.ray.set(cam, dir.normalize()); const h = this.first(); if (!h || h.distance > far - .008) this.found.push(o); }
    if (!this.queue.length) { this.settled = true; this.covered(cam); this.seen = this.found; this.dirty = true; }
  }
  isPoint(o) { return JOINT_REGIONS.includes(BY_ID[o.id].region) && POINTS.some(p => p[0] === o.id); }
  /** Where a place is on the screen, or null when it lies outside. */
  screen(q) { const w = this.el.clientWidth, h = this.el.clientHeight, v = V(q).project(this.camera), x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h; return v.z > 1 || x < 0 || y < 0 || x > w || y > h ? null : { x, y }; }
  /** The labelled place under a finger, if there is one: {id, k}. */
  pointAt(e) { const r = this.renderer.domElement.getBoundingClientRect(), max = e.pointerType === 'mouse' ? 11 : 16; let best = null; for (const d of this.drawn || []) { const l = Math.hypot(e.clientX - r.left - d.x, e.clientY - r.top - d.y); if (l < max && (!best || l < best.l)) best = { id: d.id, k: d.k, l }; } return best; }
  drawOver() {
    const g = this.over.getContext('2d'), k = this.renderer.getPixelRatio(), w = this.el.clientWidth, h = this.el.clientHeight, cam = this.camera.position; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); this.drawn = [];
    const near = !this.whole && this.distance() < NEAR, seen = near ? this.seen.filter(o => V(o.q.slice(3)).dot(cam.clone().sub(o.p).normalize()) > .05).map(o => ({ ...o, ...this.screen(o.q) })).filter(o => o.x !== undefined) : [];
    // Which side: a label above each limb or half of the body, always the patient's own side. It hangs on the body, so it can't be wrong while the body turns.
    const sides = ['R', 'L'].map(side => { const a = seen.filter(o => o.k === side); const top = a.sort((p, q) => p.y - q.y).slice(0, 3), mean = f => top.reduce((t, o) => t + f(o) / top.length, 0); return { side, n: a.length, x: mean(o => o.x), far: mean(o => o.p.distanceTo(cam)) }; }).filter(s => s.n > 1 && s.n > seen.length * .1), pill = 112, clamp = x => Math.max(60, Math.min(w - 60, x)); g.textBaseline = 'middle'; g.textAlign = 'center';
    // From the side one limb hides the other: only the near one gets its label. Side by side but close, the two labels move apart, together, so they never cover each other.
    if (sides.length === 2 && Math.abs(sides[0].x - sides[1].x) < pill) { if (Math.abs(sides[0].far - sides[1].far) > .07) sides.splice(sides[0].far > sides[1].far ? 0 : 1, 1); else { const m = Math.max(60 + pill / 2, Math.min(w - 60 - pill / 2, (sides[0].x + sides[1].x) / 2)), o = sides[0].x < sides[1].x ? -1 : 1; sides[0].x = m + o * pill / 2; sides[1].x = m - o * pill / 2; } }
    g.font = '600 14px -apple-system, "Segoe UI", Roboto, sans-serif'; const top = w < 480 ? 76 : 58; for (const s of sides) { s.x = clamp(s.x); g.fillStyle = '#13212ee0'; g.beginPath(); g.roundRect(s.x - 53, top - 13, 106, 26, 13); g.fill(); g.fillStyle = '#fff'; g.fillText(`${this.who} ${s.side === 'R' ? 'right' : 'left'}`, s.x, top + 1); }
    this.sides = sides.map(s => s.side).join(''); this.cb.onSides?.(this.sides);
    if (!this.dots || this.mode !== 'mark' || !['skin', 'muscles', 'bones'].includes(this.layer)) return;
    const busy = [...sides.map(s => [s.x - 56, top - 15, 112, 30])], hit = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3], mark = this.marks.children.filter(m => m.isSprite).map(m => this.screen(m.position.toArray())).filter(Boolean);
    for (const m of mark) busy.push([m.x - 16, m.y - 16, 32, 32]); busy.push([w / 2 - 76, h - 62, 152, 62]); /* the Spot and Paint switch */ g.font = '500 12.5px -apple-system, "Segoe UI", Roboto, sans-serif'; const list = POINTS.flatMap(p => seen.filter(o => o.id === p[0] && this.scale(o.q) > 13).map(o => ({ ...o, text: p[this.words === 'everyday' ? 2 : 1] }))).filter(o => !mark.some(m => Math.hypot(m.x - o.x, m.y - o.y) < 14));
    for (const o of list) busy.push([o.x - 5, o.y - 5, 10, 10]);
    for (const o of list) {
      this.drawn.push(o); g.beginPath(); g.arc(o.x, o.y, 4, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#13212e'; g.stroke();
      const t = g.measureText(o.text).width + 10, boxes = o.x < w / 2 ? [[o.x - t - 8, o.y - 9, t, 18], [o.x + 8, o.y - 9, t, 18]] : [[o.x + 8, o.y - 9, t, 18], [o.x - t - 8, o.y - 9, t, 18]]; boxes.push([o.x - t / 2, o.y - 27, t, 18], [o.x - t / 2, o.y + 9, t, 18], [o.x + 5, o.y - 26, t, 18], [o.x - t - 5, o.y - 26, t, 18], [o.x + 5, o.y + 8, t, 18], [o.x - t - 5, o.y + 8, t, 18]);
      const box = boxes.find(b => b[0] > 2 && b[0] + t < w - 2 && !busy.some(x => hit(b, x))); if (!box) continue; busy.push(box); g.fillStyle = '#ffffffd9'; g.beginPath(); g.roundRect(box[0], box[1], t, 18, 5); g.fill(); g.fillStyle = '#13212e'; g.fillText(o.text, box[0] + t / 2, box[1] + 9.5);
    }
  }
  setMode(m) { this.mode = m; if (m === 'paint') this.setAreas(this.areas); this.rubber = false; this.controls.enabled = m !== 'spread'; this.controls.enableRotate = true; this.renderer.domElement.style.cursor = m === 'mark' ? '' : 'crosshair'; this.dirty = true; }

  /** Closest point on the skin to a position, looking in along a direction. */
  snap(p, n) { const o = V(p).add(V(n).multiplyScalar(.06)); this.ray.set(o, V(n).negate().normalize()); const h = this.ray.intersectObject(this.body.touch)[0]; return h ? { p: h.point.toArray(), n: this.smoothNormal(h) } : { p, n }; }
  /** Names of the structures straight in from a point, nearest first. null until the detailed skin is there. */
  beneath(p, n) { const b = this.body; if (!b?.beneath) return null; const i = closest(b.corners.pos, b.corners.normal, p, n); return i < 0 ? [] : b.beneath.at(i); }

  /** Names of the muscles there, outermost first. null until they are known; empty where none is named. */
  muscles(p, n) { const b = this.body; if (!b?.muscleNames) return null; const i = closest(b.corners.pos, b.corners.normal, p, n); return i < 0 ? [] : b.muscleNames.at(i); }

  /** Show only these parts of the current layer, a little lit up, inside the glass body. The next show() brings the others back. */
  only(names) { const b = this.body; if (!b) return; for (const m of b.meshes) if (m !== b.skin && m.visible) { m.visible = names.includes(m.userData.name); if (m.visible) m.material.emissive.setHex(0x5a2a00); } this.dirty = true; }
  /** Soft patches on the skin: [{p, n, main}]. Drawn for where an organ's pain is felt (js/referred.js). */
  drawPads(list) {
    for (const o of [...this.pads.children]) { o.material.map.dispose(); o.material.dispose(); this.pads.remove(o); }
    for (const { p, n, main } of list) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), rgb = main ? '214,40,57' : '217,120,0', f = g.createRadialGradient(64, 64, 4, 64, 64, 62); f.addColorStop(0, `rgba(${rgb},.95)`); f.addColorStop(.55, `rgba(${rgb},.6)`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; g.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); m.position.set(...p); m.scale.setScalar(main ? .13 : .1); m.renderOrder = 8; m.userData.n = n; this.pads.add(m);
    } this.dirty = true;
  }

  /* marks */
  drawMarks(spots, active) {
    for (const o of [...this.marks.children]) { o.geometry?.dispose?.(); o.material?.dispose?.(); this.marks.remove(o); } this.moved();
    spots.forEach((s, i) => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = 'rgba(214,40,57,.24)'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, i === active ? 46 : 40, 0, 7); g.fill(); g.fillStyle = '#d62839'; g.beginPath(); g.arc(64, 64, i === active ? 39 : 34, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = '600 46px -apple-system, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, 64, 67);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true })); m.position.set(...s.p).addScaledVector(V(s.n), .003); m.scale.setScalar(.024); m.renderOrder = 10; m.userData.n = s.n; this.marks.add(m);
      if (s.path?.length > 1) this.addPath(s.path);
    }); this.dirty = true;
  }
  addPath(path) {
    const pts = path.map(h => V(h.p).addScaledVector(V(h.n), .004)), curve = new THREE.CatmullRomCurve3(pts), size = Math.min(.004, Math.max(.0018, this.distance() * .0022)), mat = new THREE.MeshBasicMaterial({ color: 0xd97800 });
    this.marks.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, pts.length * 3), size, 8), mat)); const cone = new THREE.Mesh(new THREE.ConeGeometry(size * 3.2, size * 8, 16), mat.clone()), end = pts.at(-1), dir = end.clone().sub(pts[Math.max(0, pts.length - 4)]).normalize();
    cone.position.copy(end); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); this.marks.add(cone);
  }
  render(cam = this.camera, t = this.controls.target, close = !this.whole && this.distance() < NEAR) { this.aside(cam.position, t, close); if (this.body?.labels?.visible) for (const m of this.body.labels.children) m.visible = V(m.userData.n).dot(cam.position.clone().sub(m.position).normalize()) > .3; for (const m of this.pads.children) m.material.opacity = V(m.userData.n).dot(cam.position.clone().sub(m.position).normalize()) > .12 ? 1 : 0; for (const m of this.marks.children) if (m.isSprite) { const away = m.userData.behind || V(m.userData.n).dot(cam.position.clone().sub(m.position)) < 0; m.material.opacity = away ? (cam === this.camera ? .28 : 0) : 1; m.scale.setScalar(cam === this.camera ? .024 : .05); } this.mix.fresh.clear(); this.paint(cam); }
  /** Draw the chosen layer, or the two views the slider stands between. While only the slider moves, their pictures are still right, so nothing but the fade is done again. */
  paint(cam = this.camera) {
    if (!this.body) return this.renderer.render(this.scene, cam); const { from, to, part } = STOPS.includes(this.layer) ? blend(this.depth) : { from: this.layer, part: 0 }, x = this.mix;
    if (!part || !this.has('muscles')) { this.dress(from); this.renderer.render(this.scene, cam); return; }
    x.uniforms.a.value = this.picture(from, cam); x.uniforms.b.value = this.picture(to, cam); x.uniforms.part.value = part; this.renderer.render(x.scene, x.cam);
  }
  /** What one view looks like from here, kept until something other than the slider changes. */
  picture(view, cam) {
    const x = this.mix, { x: w, y: h } = this.renderer.getDrawingBufferSize(new THREE.Vector2()); let t = x.pictures[view]; if (t && (t.image.width !== w || t.image.height !== h)) { t.dispose(); t = null; x.fresh.delete(view); }
    t ??= x.pictures[view] = new THREE.FramebufferTexture(w, h); if (!x.fresh.has(view)) { this.dress(view); this.renderer.render(this.scene, cam); this.renderer.copyFramebufferToTexture(t); x.fresh.add(view); } return t;
  }

  /** Pictures for the export sheet. Each view: {center, dist, dir} or 'front' / 'back' for the whole body. */
  shoot(views) {
    const size = this.renderer.getSize(new THREE.Vector2()), pr = this.renderer.getPixelRatio(), key = this.camera.children[0], out = []; this.renderer.setPixelRatio(1);
    for (const v of views) {
      const cam = new THREE.PerspectiveCamera(26, v.w / v.h, .02, 20), whole = v.dir && !v.center, t = whole ? new THREE.Vector3(MIDLINE[this.body.sex], this.body.sex === 'female' ? .04 : 0, -.02) : V(v.center), half = Math.tan(13 * Math.PI / 180), dist = whole ? Math.max(.97 / half, .56 / half / cam.aspect) : v.dist;
      cam.position.copy(t).addScaledVector(V(v.dir).normalize(), dist); cam.lookAt(t); cam.add(key); this.scene.add(cam); this.renderer.setSize(v.w, v.h, false); cam.updateMatrixWorld(); this.aside(cam.position, t, !whole); this.covered(cam.position); this.render(cam, t, !whole);
      const c = document.createElement('canvas'); c.width = v.w; c.height = v.h; const g = c.getContext('2d'); g.fillStyle = '#eef2f6'; g.fillRect(0, 0, v.w, v.h); g.drawImage(this.renderer.domElement, 0, 0);
      // The patient's sides, in every picture: in the corners, or on top when the picture shows one limb.
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion).x, say = (t, x, y, al) => { g.font = '600 26px Helvetica, Arial'; g.textAlign = al; g.fillStyle = '#13212e'; g.fillText(t, x, y); }; if (v.side) say(v.side, v.w / 2, 36, 'center'); else if (Math.abs(right) > .3) { say(right > 0 ? v.sides[0] : v.sides[1], 14, v.h - 16, 'left'); say(right > 0 ? v.sides[1] : v.sides[0], v.w - 14, v.h - 16, 'right'); }
      out.push(c); this.scene.remove(cam);
    }
    this.moved(); this.camera.add(key); this.renderer.setPixelRatio(pr); this.renderer.setSize(size.x, size.y, false); this.dirty = true; return out;
  }
}
