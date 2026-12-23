// Places every landmark in js/landmarks.js on the skin of both bodies and writes models/landmarks.json.
import fs from 'node:fs';
import * as THREE from 'three';
import { LANDMARKS } from '../js/landmarks.js';
const MID = { male: -.003, female: -.013 }, out = {};
// The two arms are not held quite the same way: small sideways corrections.
const ARM = { male: { R: .004, L: .001 }, female: { R: .002, L: .010 } };
for (const sex of ['male', 'female']) {
  const buf = fs.readFileSync(`models/${sex}.bin`), len = buf.readUInt32LE(0), head = JSON.parse(buf.subarray(4, 4 + len)), base = 4 + len;
  const get = p => { const g = new THREE.BufferGeometry(), a = new Float32Array(p.n * 3); for (let i = 0; i < a.length; i++) a[i] = p.min[i % 3] + buf.readUInt16LE(base + p.pos + i * 2) / 65535 * (p.max[i % 3] - p.min[i % 3]);
    const ix = new Uint32Array(p.count); for (let i = 0; i < p.count; i++) ix[i] = p.wide ? buf.readUInt32LE(base + p.idx + i * 4) : buf.readUInt16LE(base + p.idx + i * 2);
    g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); };
  const skin = get(head.parts.find(p => p.layer === 'skin')), mid = MID[sex], ray = new THREE.Raycaster(); skin.updateMatrixWorld();
  const cast = (o, d) => { ray.set(new THREE.Vector3(...o), new THREE.Vector3(...d)); const h = ray.intersectObject(skin)[0]; if (!h) return; const n = h.face.normal.clone(); if (n.dot(ray.ray.direction) > 0) n.negate(); return [...h.point.toArray(), ...n.toArray()]; };
  out[sex] = {};
  for (const l of LANDMARKS) {
    const at = l.at[sex === 'male' ? 0 : 1]; if (!at) continue; const [v, a, b] = at.split(' '), A = +a, B = +b; out[sex][l.id] = {};
    for (const [side, s] of l.mid ? [['M', -1]] : [['R', -1], ['L', 1]]) {
      const arm = ['forearm', 'hand'].includes(l.region) ? ARM[sex][side] : 0, x = mid + arm + s * A; let p;
      if (v === 'f') p = cast([x, B, 1], [0, 0, -1]); if (v === 'b') p = cast([x, B, -1], [0, 0, 1]);
      if (v === 'o') p = cast([mid + s * (B > .6 ? .2 : .32), B, A], [-s, 0, 0]);
      if (v === 'i') p = cast([mid + s * .005, B, A], [s, 0, 0]);
      if (v === 'u') p = cast([x, -1.2, B], [0, 1, 0]); if (v === 't') p = cast([x, 1.2, B], [0, -1, 0]);
      if (v === 's') { const m = get(head.parts.find(q => q.name.startsWith(a) && q.layer === 'bones')).geometry.attributes.position; let k = 0; for (let i = 0; i < m.count; i++) if (m.getZ(i) < m.getZ(k)) k = i; p = cast([m.getX(k), m.getY(k), -1], [0, 0, 1]); }
      if (!p) { console.log('MISSED', sex, l.id, side); continue; }
      out[sex][l.id][side] = p.map(q => +q.toFixed(4));
    }
  }
}
fs.writeFileSync('models/landmarks.json', JSON.stringify(out)); console.log(Object.keys(out.male).length, Object.keys(out.female).length);
