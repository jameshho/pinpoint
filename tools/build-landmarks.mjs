// Places every landmark in js/landmarks.js on the skin of both bodies and writes models/landmarks.json.
// `node tools/build-landmarks.mjs check` writes nothing: it lists the closest pairs and how far the bony points are from the bones.
import fs from 'node:fs';
import * as THREE from 'three';
import { LANDMARKS } from '../js/landmarks.js';
import { unpack } from '../js/mesh.js';
const MID = { male: -.003, female: -.013 }, out = {};
// The two arms are not held quite the same way: small sideways corrections.
const ARM = { male: { R: .004, L: .001 }, female: { R: .002, L: .010 } };
// Heights of the elbow and wrist, and of a slice above and below each, for the direction of the arm. The arm's bones aren't in the models this tool reads.
const ELBOW = { male: { y: .322, up: .40, down: .24, x: [.262, .24, .325] }, female: { y: .322, up: .40, down: .24, x: [.232, .215, .295] } };
const WRIST = { male: { y: .118, up: .19, x: [.392, .35] }, female: { y: .104, up: .175, x: [.357, .32] } };
const V = (...a) => new THREE.Vector3(...a), rad = d => d * Math.PI / 180;

/** The frames of the joints on one side: a middle, a direction down the limb, the front and the outer side. Everything comes from the model itself, so left and right each get their own. */
export function frames(sex, side, skinPos, bones) {
  const s = side === 'R' ? -1 : 1, name = side === 'R' ? 'Right' : 'Left', mid = MID[sex], bone = n => bones.find(b => b.name === `${name} ${n}`).pos, F = {};
  const box = (pos, ok) => { const b = new THREE.Box3(), v = V(); for (let i = 0; i < pos.length; i += 3) { v.set(pos[i], pos[i + 1], pos[i + 2]); if (ok(v)) b.expandByPoint(v); } return b; };
  const centre = b => b.getCenter(V()), lowest = pos => { let k = 0; for (let i = 0; i < pos.length; i += 3) if (pos[i + 1] < pos[k + 1]) k = i; return V(pos[k], pos[k + 1], pos[k + 2]); };
  const frame = (at, down, front) => { down.normalize(); front.addScaledVector(down, -front.dot(down)).normalize(); const out = V().crossVectors(down, front); if (out.x * s < 0) out.negate(); return { at, down, front, out }; };
  // Foot: outline seen from below, along a line from the middle of the heel to the middle of the ball.
  const fib = lowest(bone('fibula')), tib = lowest(bone('tibia')), pts = []; for (let i = 0; i < skinPos.length; i += 3) if ((skinPos[i] - mid) * s > 0 && skinPos[i + 1] < fib.y - .012) pts.push(V(skinPos[i], skinPos[i + 1], skinPos[i + 2]));
  let dir = V(0, 0, 1), foot; for (let k = 0; k < 6; k++) {
    const o = V(-dir.z, 0, dir.x); if (o.x * s < 0) o.negate(); let a = 9, b = -9; for (const p of pts) { const t = p.dot(dir); a = Math.min(a, t); b = Math.max(b, t); }
    const edge = t => { let lo = 9, hi = -9; for (const p of pts) if (Math.abs((p.dot(dir) - a) / (b - a) - t) < .02) { const w = p.dot(o); lo = Math.min(lo, w); hi = Math.max(hi, w); } return [lo, hi]; };
    foot = { dir, out: o, back: a, length: b - a, edge }; const m = t => { const [lo, hi] = edge(t); return dir.clone().multiplyScalar(a + t * (b - a)).addScaledVector(o, (lo + hi) / 2); }; dir = m(.68).sub(m(.16)).setY(0).normalize();
  }
  F.foot = foot;
  const med = box(bone('tibia'), v => v.y < tib.y + .008), lat = box(bone('fibula'), v => v.y < fib.y + .012), a = centre(med).add(centre(lat)).multiplyScalar(.5).setY(tib.y + .015);
  F.A = frame(a, V(0, -1, 0), foot.dir.clone());
  const k = centre(box(bone('menisci'), () => true)), pat = centre(box(bone('patella'), () => true)); F.K = frame(k, V(0, -1, 0), pat.clone().sub(k).setY(0));
  // Arm: the middle of slices through the skin.
  const slice = (y, x) => centre(box(skinPos, v => Math.abs(v.y - y) < .006 && Math.abs((v.x - mid) * s - x) < .062));
  const e = ELBOW[sex], w = WRIST[sex], up = slice(e.up, e.x[1]), low = slice(e.down, e.x[2]), el = slice(e.y, e.x[0]); F.E = frame(el, low.sub(up), V(0, 0, 1));
  const hi = slice(w.up, w.x[1]), wr = slice(w.y, w.x[0]), down = wr.clone().sub(hi).normalize();
  // The wrist is flat: its thin direction is the way the palm faces.
  let best = null; const side0 = V().crossVectors(down, V(0, 0, 1)).normalize(), near = []; for (let i = 0; i < skinPos.length; i += 3) { const v = V(skinPos[i], skinPos[i + 1], skinPos[i + 2]).sub(wr); if (v.length() < .06 && Math.abs(v.dot(down)) < .006) near.push(v); }
  for (let g = -50; g <= 50; g += 2) { const d = side0.clone().cross(down).normalize(); if (d.z < 0) d.negate(); d.applyAxisAngle(down, rad(g)); let lo = 9, hi = -9; for (const v of near) { const t = v.dot(d); lo = Math.min(lo, t); hi = Math.max(hi, t); } if (!best || hi - lo < best.w) best = { w: hi - lo, d, g }; }
  F.W = frame(wr, down, best.d); F.W.turn = best.g; return F;
}

export function load(sex) {
  const read = f => unpack(fs.readFileSync(`models/${sex}-${f}.bin`)).parts, bones = read('bones'), p = read('detail')[0];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setIndex(new THREE.BufferAttribute(p.index, 1));
  const skin = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(); skin.updateMatrixWorld();
  const cast = (o, d) => { ray.set(o.isVector3 ? o : V(...o), d.isVector3 ? d.clone().normalize() : V(...d)); const h = ray.intersectObject(skin)[0]; if (!h) return; const n = h.face.normal.clone(); return { p: h.point, n, away: n.dot(ray.ray.direction) }; };
  return { bones, pos: p.pos, cast, F: { R: frames(sex, 'R', p.pos, bones), L: frames(sex, 'L', p.pos, bones) } };
}

function build() {
  for (const sex of ['male', 'female']) {
    const { bones, cast, F, pos } = load(sex), mid = MID[sex]; out[sex] = {};
    for (const l of LANDMARKS) {
      const at = sex === 'male' ? l.at[0] : l.at[1] === undefined ? l.at[0] : l.at[1]; if (!at) continue; const [v, a, b] = at.split(' '), A = +a, B = +b; out[sex][l.id] = {};
      for (const [side, s] of l.mid ? [['M', -1]] : [['R', -1], ['L', 1]]) {
        const arm = ['forearm', 'hand'].includes(l.region) ? ARM[sex][side] : 0, x = mid + arm + s * A, f = F[side === 'M' ? 'R' : side]; let p;
        if (v === 'f') p = cast([x, B, 1], [0, 0, -1]); if (v === 'b') p = cast([x, B, -1], [0, 0, 1]);
        if (v === 'o') p = cast([mid + s * (B > .6 ? .2 : .32), B, A], [-s, 0, 0]);
        if (v === 'i') p = cast([mid + s * .005, B, A], [s, 0, 0]);
        if (v === 'u') p = cast([x, -1.2, B], [0, 1, 0]); if (v === 't') p = cast([x, 1.2, B], [0, -1, 0]);
        if (v === 's') { const m = bones.find(q => q.name.startsWith(a) && q.layer === 'bones').pos; let k = 0; for (let i = 0; i < m.length; i += 3) if (m[i + 2] < m[k + 2]) k = i; p = cast([m[k], m[k + 1], -1], [0, 0, 1]); }
        if ('AKEW'.includes(v)) { const q = f[v], o = q.at.clone().addScaledVector(q.down, A / 1000), d = q.front.clone().multiplyScalar(Math.cos(rad(B))).addScaledVector(q.out, Math.sin(rad(B))); p = cast(o, d); if (p && p.away < 0) p.n.negate(); }
        if ('SDIO'.includes(v)) {
          const t = A / 100, { dir, out: o, back, length, edge } = f.foot, [lo, hi] = edge(t), w = v === 'I' ? .5 : v === 'O' ? .5 : B / 100, q = dir.clone().multiplyScalar(back + t * length).addScaledVector(o, lo + w * (hi - lo)); let sole = cast([q.x, -1.2, q.z], [0, 1, 0]).p.y;
          if (v === 'S') p = cast([q.x, -1.2, q.z], [0, 1, 0]); if (v === 'D') p = cast([q.x, sole + .012, q.z], [0, 1, 0]); if (v === 'I' || v === 'O') p = cast(q.clone().setY(sole + B / 1000), o.clone().multiplyScalar(v === 'I' ? -1 : 1));
          if (p && v !== 'S') { if (p.away < 0) p.n.negate(); }
        }
        if (p && 'fboiuts'.includes(v) || v === 'S') if (p && p.away > 0) p.n.negate();
        if (!p) { console.log('MISSED', sex, l.id, side); continue; }
        out[sex][l.id][side] = [...p.p.toArray(), ...p.n.toArray()].map(q => +q.toFixed(4));
      }
    }
  }
}
if (process.argv[1].endsWith('build-landmarks.mjs')) {
  build();
  if (process.argv[2] === 'check') {
    for (const sex in out) { const m = out[sex], ids = Object.keys(m), pairs = []; ids.forEach((a, i) => { for (const b of ids.slice(i + 1)) for (const k in m[a]) if (m[b][k]) pairs.push([Math.hypot(...[0, 1, 2].map(e => m[a][k][e] - m[b][k][e])), a, b, k]); }); console.log(sex, pairs.sort((a, b) => a[0] - b[0]).slice(0, 30).map(([d, a, b, k]) => `${(d * 1000).toFixed(1)} ${a} ${b} ${k}`).join('\n   ')); }
  } else fs.writeFileSync('models/landmarks.json', JSON.stringify(out));
  console.log(Object.keys(out.male).length, Object.keys(out.female).length);
}
