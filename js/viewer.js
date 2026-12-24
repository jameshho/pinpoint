// The 3D stage: loading, layers, camera moves, tapping, drawing spread, and pictures for export.
import * as THREE from 'three';
import { OrbitControls } from './../vendor/OrbitControls.js';
import { fetchFile, shapes, readBeneath, closest } from './model.js';
import { dermatome, DERM_COLOR, MIDLINE } from './anatomy.js';

const ORGAN = [[/lung/i, 0xe7a5a0], [/liver/i, 0x8e4436], [/gallbladder|bile/i, 0x6f9148], [/colon|cecum|rectum|appendix/i, 0xd59a7c], [/ileum|jejunum|duodenum/i, 0xe3b194], [/pancrea/i, 0xe0bf72], [/spleen/i, 0x7b3b56], [/kidney/i, 0x9c4a3c], [/renal pelvis|ureter|bladder|urethra/i, 0xdcc165], [/heart/i, 0xb23a3a], [/brain/i, 0xe2b9ae], [/uter|ovary|cervix|vagina/i, 0xcf7f92], [/prostate|vesicle|deferens/i, 0xbf8a9d], [/trachea|bronchus|larynx/i, 0xa9c3cf], [/eye/i, 0xf4f4f0]];
const COLOR = { bones: 0xf1e9d8, joints: 0x7db2c4, arteries: 0xc3363a, veins: 0x4a6fb5, nerves: 0xe2b93b, skin: 0xe6bfa8 };
const SHOW = { skin: [], derm: [], muscles: ['muscles', 'bones'], bones: ['bones', 'joints', 'nerves'], organs: ['organs'], vessels: ['arteries', 'veins'] };
// The model files each layer needs. They are fetched the first time the layer is chosen.
const FILES = { muscles: ['muscles', 'bones'], bones: ['bones'], organs: ['organs', 'heart'], vessels: ['vessels', 'heart'] };
/** Reds that differ enough to tell neighbouring muscles apart. Left and right get the same one. */
const tones = {}, muscleColor = name => tones[name = name.replace(/^(Left|Right) /, '').toLowerCase()] ??= (i => new THREE.Color().setHSL((.985 + i * .618 % 1 * .04) % 1, .36 + i * .382 % 1 * .2, .37 + i * .755 % 1 * .2).getHex())(Object.keys(tones).length + 1);
const V = a => new THREE.Vector3(a[0], a[1], a[2]);

export class Viewer {
  constructor(el, cb) {
    this.el = el; this.cb = cb; this.bodies = {}; this.layer = 'skin'; this.mode = 'mark'; this.later = []; this.held = 0;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); el.append(r.domElement);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(26, 1, .02, 20); this.scene.add(this.camera);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9fb0c0, 1.55));
    const key = new THREE.DirectionalLight(0xffffff, 2); key.position.set(-1.2, 1.6, 5.4); key.target.position.copy(key.position).negate(); key.add(key.target); this.camera.add(key);   // shines where the camera looks, so a close-up is lit like the whole body
    this.marks = new THREE.Group(); this.scene.add(this.marks); this.pads = new THREE.Group(); this.scene.add(this.pads);
    const c = this.controls = new OrbitControls(this.camera, r.domElement); c.enableDamping = true; c.dampingFactor = .12; c.minDistance = .16; c.maxDistance = 6; c.zoomToCursor = true; c.addEventListener('change', () => { this.dirty = true; cb.onView?.(this.facing()); });
    this.ray = new THREE.Raycaster(); this.dirty = true;
    new ResizeObserver(() => this.resize()).observe(el); this.resize(); this.bindPointer();
    const loop = () => { requestAnimationFrame(loop); this.step(); if (this.controls.enabled) this.controls.update(); if (this.dirty) { this.dirty = false; this.render(); } }; loop();
  }
  resize() { const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.dirty = true; if (this.whole) this.camera.position.copy(this.wholePose().pos); }
  /** Show a body. The simple skin comes first and can be tapped at once; the detailed one replaces it when it arrives. */
  async setBody(sex, marks, onProgress) {
    if (!this.bodies[sex]) {
      const file = shapes(await fetchFile(sex, 'simple', onProgress)), body = { group: new THREE.Group(), meshes: [], sex, marks, catalog: file.catalog, files: {}, ready: new Set() };
      body.skin = body.touch = this.addPart(body, file.parts[0]); this.bodies[sex] = body; this.scene.add(body.group); this.addDetail(body);
    }
    this.body = this.bodies[sex]; for (const k in this.bodies) this.bodies[k].group.visible = k === sex;
    this.show();
  }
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
      body.group.remove(body.touch); body.group.add(m); body.meshes[body.meshes.indexOf(body.touch)] = m; body.skin = m; body.beneath = readBeneath(under); if (this.body === body) this.show(); this.cb.onDetail?.(); this.addMuscleNames(body);
    });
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
  async setLayer(layer) { this.layer = layer; this.show(); const b = this.body; if (!b || this.has(layer)) return; await Promise.all(FILES[layer].map(f => this.file(b, f))); if (this.body === b) this.show(); }
  paintDermatomes(body) {
    const g = body.skin.geometry, p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color(), memo = {};
    for (let i = 0; i < p.count; i++) { const d = dermatome([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], body.sex, body.marks); if (!memo[d]) { const [h, s, l] = DERM_COLOR(d); memo[d] = c.setHSL(((h + 360) % 360) / 360, s / 100, l / 100).toArray(); } col.set(memo[d], i * 3); }
    // Soften the borders: they are approximate, and vertex edges would look jagged up close.
    const ix = g.index.array, sum = new Float32Array(col.length), cnt = new Uint16Array(p.count);
    for (let pass = 0; pass < 5; pass++) { sum.set(col); cnt.fill(1); for (let i = 0; i < ix.length; i += 3) for (let e = 0; e < 3; e++) { const a = ix[i + e], b = ix[i + (e + 1) % 3]; for (let k = 0; k < 3; k++) sum[a * 3 + k] += col[b * 3 + k]; cnt[a]++; } for (let i = 0; i < col.length; i++) col[i] = sum[i] / cnt[i / 3 | 0]; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  show() {
    const layer = this.layer, b = this.body; if (!b) return; const see = this.has(layer) ? SHOW[layer] : [], solid = !see.length, m = b.skin.material;
    if (layer === 'derm' && !b.skin.geometry.attributes.color) this.paintDermatomes(b);
    for (const x of b.meshes) if (x !== b.skin) { x.visible = see.includes(x.userData.layer) || (layer === 'vessels' && see.length > 0 && x.userData.name === 'Heart'); x.material.emissive.setHex(0); if (x.userData.layer === 'muscles') this.fade(x, false); }
    m.vertexColors = layer === 'derm'; m.color.setHex(layer === 'derm' ? 0xffffff : COLOR.skin); m.transparent = !solid; m.opacity = solid ? 1 : .17; m.depthWrite = solid; m.needsUpdate = true; b.skin.renderOrder = solid ? 0 : 2; if (layer === 'derm' && !b.labels) this.labelDermatomes(b); if (b.labels) b.labels.visible = layer === 'derm'; this.dirty = true;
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
    // A deep muscle would stay hidden behind the others, so those turn to glass until a layer is chosen again.
    if (m.userData.layer === 'muscles') { for (const x of this.body.meshes) if (x.userData.layer === 'muscles') { x.material.emissive.setHex(0); this.fade(x, x !== m); } m.material.emissive.setHex(0x7a3a00); const c = m.geometry.boundingSphere; this.fly(c.center.toArray(), Math.max(.55, c.radius * 5), this.sideOf(c.center)); this.dirty = true; return; }
    m.visible = true; m.material.emissive.setHex(0x9a5a00); m.geometry.boundingBox || m.geometry.computeBoundingBox(); const c = m.geometry.boundingSphere; this.fly(c.center.toArray(), Math.max(.55, c.radius * 6), this.facing().back && /vertebra|Sacrum|Coccyx/.test(name) ? [0, 0, -1] : /vertebra|Sacrum|Coccyx|kidney/.test(name) ? [0, 0, -1] : [0, 0, 1]); }

  /* camera */
  wholePose(dir = null) { const d = dir ? V(dir) : this.camera.position.clone().sub(this.controls.target).normalize(), t = new THREE.Vector3(MIDLINE[this.body?.sex || 'male'], this.body?.sex === 'female' ? .06 : .02, -.02), half = Math.tan(this.camera.fov * Math.PI / 360), dist = Math.max(.97 / half, .58 / half / this.camera.aspect) * 1.13; return { target: t, pos: t.clone().add(d.multiplyScalar(dist)) }; }
  home(dir = [0, 0, 1], now = false) { const p = this.wholePose(dir); this.whole = true; this.go(p.target, p.pos, now); }
  /** exact: stand at just that distance, also on a narrow screen. */
  fly(center, dist, dir, exact) { this.whole = false; const t = V(center); this.go(t, t.clone().add(V(dir).normalize().multiplyScalar(exact ? dist : dist * Math.max(1, .8 / this.camera.aspect)))); }
  /** Look at the same place from the front, back, left or right. */
  turn(dir) { if (this.whole) return this.home(dir); const t = this.anim?.t1 || this.controls.target, d = (this.anim?.p1 || this.camera.position).distanceTo(t); this.go(t.clone(), t.clone().add(V(dir).multiplyScalar(d))); }
  go(t1, p1, now) {
    if (now || matchMedia('(prefers-reduced-motion: reduce)').matches) { this.anim = null; this.controls.target.copy(t1); this.camera.position.copy(p1); this.camera.lookAt(t1); this.controls.update(); this.dirty = true; return; }
    this.anim = { t0: this.controls.target.clone(), t1, s0: new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target)), s1: new THREE.Spherical().setFromVector3(p1.clone().sub(t1)), p1, at: performance.now() };
    const a = this.anim; let dt = a.s1.theta - a.s0.theta; if (dt > Math.PI) a.s1.theta -= 2 * Math.PI; if (dt < -Math.PI) a.s1.theta += 2 * Math.PI; this.controls.enabled = false;
  }
  step() {
    const a = this.anim; if (!a) return; const k = Math.min(1, (performance.now() - a.at) / 650), e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, mix = (x, y) => x + (y - x) * e;
    const s = new THREE.Spherical(mix(a.s0.radius, a.s1.radius), Math.max(.02, Math.min(Math.PI - .02, mix(a.s0.phi, a.s1.phi))), mix(a.s0.theta, a.s1.theta));
    this.controls.target.lerpVectors(a.t0, a.t1, e); this.camera.position.setFromSpherical(s).add(this.controls.target); this.camera.lookAt(this.controls.target); this.dirty = true;
    if (k === 1) { this.anim = null; this.controls.enabled = this.mode !== 'spread'; this.cb.onView?.(this.facing()); }
  }
  /** How many screen pixels one centimetre of skin takes up at this point, from here or from `dist` metres away. */
  scale(p, dist = this.camera.position.distanceTo(V(p))) { return this.el.clientHeight / (2 * Math.tan(this.camera.fov * Math.PI / 360) * dist) / 100; }
  distance() { return this.camera.position.distanceTo(this.controls.target); }
  facing() { const d = this.camera.position.clone().sub(this.controls.target).normalize(), right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion); return { x: d.x, y: d.y, z: d.z, back: d.z < 0, right: right.x, rz: right.z }; }

  /* pointer */
  hit(e) {
    const r = this.renderer.domElement.getBoundingClientRect(), q = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    this.ray.setFromCamera(q, this.camera); const h = this.body && this.ray.intersectObject(this.body.touch)[0]; if (!h) return null;
    return { p: h.point.toArray(), n: this.smoothNormal(h) };
  }
  smoothNormal(h) { const n = this.body.touch.geometry.attributes.normal, v = new THREE.Vector3(), w = h.barycoord; for (const [i, k] of [[h.face.a, w.x], [h.face.b, w.y], [h.face.c, w.z]]) v.addScaledVector(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)), k); return v.normalize().toArray(); }
  bindPointer() {
    const d = this.renderer.domElement; let down = null, path = null; const active = new Set();
    d.addEventListener('pointerdown', e => { active.add(e.pointerId); this.held = active.size; if (this.anim) return; down = active.size === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
      if (this.mode === 'spread' && down) { const h = this.hit(e); if (h) { path = [h]; d.setPointerCapture(e.pointerId); } } });
    d.addEventListener('pointermove', e => { if (path) { const h = this.hit(e), last = path.at(-1); if (h && Math.hypot(...h.p.map((v, i) => v - last.p[i])) > .006) { path.push(h); this.cb.onSpreadMove?.(path); } return; }
      if (e.pointerType === 'mouse' && !e.buttons) this.cb.onHover?.(this.anim ? null : this.hit(e), e); });
    d.addEventListener('pointerleave', () => this.cb.onHover?.(null));
    const up = e => { active.delete(e.pointerId); this.held = active.size; if (path) { const p = path; path = null; down = null; this.cb.onSpread?.(p); return; }
      if (down && e.type === 'pointerup' && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7) { const h = this.hit(e); if (h) this.cb.onTap?.(h); } else if (down) this.whole = this.whole && this.distance() > 2.6; down = null; };
    d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up); d.addEventListener('wheel', () => { this.whole = false; }, { passive: true });
  }
  setMode(m) { this.mode = m; this.controls.enabled = m !== 'spread'; this.renderer.domElement.style.cursor = m === 'spread' ? 'crosshair' : ''; }

  /** Closest point on the skin to a position, looking in along a direction. */
  snap(p, n) { const o = V(p).add(V(n).multiplyScalar(.06)); this.ray.set(o, V(n).negate().normalize()); const h = this.ray.intersectObject(this.body.touch)[0]; return h ? { p: h.point.toArray(), n: this.smoothNormal(h) } : { p, n }; }
  /** Names of the structures straight in from a point, nearest first. null until the detailed skin is there. */
  beneath(p, n) { const b = this.body; if (!b?.beneath) return null; const a = b.skin.geometry.attributes, i = closest(a.position.array, a.normal.array, p, n); return i < 0 ? [] : b.beneath.at(i); }

  /** Names of the muscles there, outermost first. null until they are known; empty where none is named. */
  muscles(p, n) { const b = this.body; if (!b?.muscleNames) return null; const a = b.skin.geometry.attributes, i = closest(a.position.array, a.normal.array, p, n); return i < 0 ? [] : b.muscleNames.at(i); }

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
    for (const o of [...this.marks.children]) { o.geometry?.dispose?.(); o.material?.dispose?.(); this.marks.remove(o); }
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
  render(cam = this.camera) { if (this.body?.labels?.visible) for (const m of this.body.labels.children) m.visible = V(m.userData.n).dot(cam.position.clone().sub(m.position).normalize()) > .3; for (const m of this.pads.children) m.material.opacity = V(m.userData.n).dot(cam.position.clone().sub(m.position).normalize()) > .12 ? 1 : 0; for (const m of this.marks.children) if (m.isSprite) { const away = V(m.userData.n).dot(cam.position.clone().sub(m.position)) < 0; m.material.opacity = away ? (cam === this.camera ? .28 : 0) : 1; m.scale.setScalar(cam === this.camera ? .024 : .05); } this.renderer.render(this.scene, cam); }

  /** Pictures for the export sheet. Each view: {center, dist, dir} or 'front' / 'back' for the whole body. */
  shoot(views) {
    const size = this.renderer.getSize(new THREE.Vector2()), pr = this.renderer.getPixelRatio(), key = this.camera.children[0], out = []; this.renderer.setPixelRatio(1);
    for (const v of views) {
      const cam = new THREE.PerspectiveCamera(26, v.w / v.h, .02, 20), whole = v.dir && !v.center, t = whole ? new THREE.Vector3(MIDLINE[this.body.sex], this.body.sex === 'female' ? .04 : 0, -.02) : V(v.center), half = Math.tan(13 * Math.PI / 180), dist = whole ? Math.max(.97 / half, .56 / half / cam.aspect) : v.dist;
      cam.position.copy(t).addScaledVector(V(v.dir).normalize(), dist); cam.lookAt(t); cam.add(key); this.scene.add(cam); this.renderer.setSize(v.w, v.h, false); cam.updateMatrixWorld(); this.render(cam);
      const c = document.createElement('canvas'); c.width = v.w; c.height = v.h; const g = c.getContext('2d'); g.fillStyle = '#eef2f6'; g.fillRect(0, 0, v.w, v.h); g.drawImage(this.renderer.domElement, 0, 0); out.push(c); this.scene.remove(cam);
    }
    this.camera.add(key); this.renderer.setPixelRatio(pr); this.renderer.setSize(size.x, size.y, false); this.dirty = true; return out;
  }
}
