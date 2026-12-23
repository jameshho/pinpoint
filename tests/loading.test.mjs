// node --test tests/   The simple body gives the same wording as the detailed one, and the files are what they should be.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as THREE from '../vendor/three.module.js';
import { unpack, normals } from '../js/mesh.js'; import { pack } from '../tools/pack.mjs'; import { describe, MIDLINE } from '../js/anatomy.js';
const file = (sex, f) => fs.readFileSync(new URL(`../models/${sex}-${f}.bin`, import.meta.url)), marks = JSON.parse(fs.readFileSync(new URL('../models/landmarks.json', import.meta.url)));
const mesh = p => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normals(p.pos, p.index), 3)); g.setIndex(new THREE.BufferAttribute(p.index, 1)); return new THREE.Mesh(g, new THREE.MeshBasicMaterial()); };
/** The same sum as Viewer.hit in js/viewer.js. */
const ray = new THREE.Raycaster(), tap = (m, o, d) => { ray.set(o, d); const h = ray.intersectObject(m)[0]; if (!h) return null; const n = m.geometry.attributes.normal, v = new THREE.Vector3(), w = h.barycoord; for (const [i, k] of [[h.face.a, w.x], [h.face.b, w.y], [h.face.c, w.z]]) v.addScaledVector(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i)), k); return { p: h.point.toArray(), n: v.normalize().toArray() }; };

test('packing and unpacking gives back the same shape', () => {
  const min = [-1, 0, 2], max = [1, 3, 5], pos = new Float32Array(300).map((_, i) => min[i % 3] + (i * 7919 % 65536) / 65535 * (max[i % 3] - min[i % 3])), idx = new Uint32Array(300).map((_, i) => i < 100 ? i : i * 31 % 100);
  const q = unpack(new Uint8Array(pack({ sex: 'x' }, [{ layer: 'skin', name: 'Skin', pos, idx, min, max }]))).parts[0]; assert.deepEqual([...q.index], [...idx]); q.pos.forEach((v, i) => assert.ok(Math.abs(v - pos[i]) < 1e-4));
});
for (const sex of ['male', 'female']) {
  const simple = unpack(file(sex, 'simple')), detail = unpack(file(sex, 'detail')).parts[0];
  test(`${sex}: the first file is small and lists every part in the later files`, () => {
    assert.ok(file(sex, 'simple').length < 3e5); const inner = ['bones', 'organs', 'heart', 'vessels'].flatMap(f => unpack(file(sex, f)).parts.map(p => [p.name, p.layer, f].join('|')));
    assert.deepEqual(simple.catalog.map(c => c.join('|')).sort(), inner.sort()); assert.ok(inner.length > 150); });
  test(`${sex}: every corner of the simple skin is a corner of the detailed skin`, () => {
    const all = new Set(), key = (p, i) => [0, 1, 2].map(a => Math.round(p[i + a] * 1e6)).join(); for (let i = 0; i < detail.pos.length; i += 3) all.add(key(detail.pos, i)); const p = simple.parts[0].pos; for (let i = 0; i < p.length; i += 3) assert.ok(all.has(key(p, i))); });
  // Taps from a close camera (2 cm off for the landmarks, or the other knee would be in the way), at points spread over the whole skin and at every landmark. The page measures every tap on the simple skin, before and after the detail
  // arrives, so its wording cannot change. This checks that measuring there is right: the same words as the detailed skin, or a border case less than 1 mm away.
  test(`${sex}: 700 taps and every landmark: same wording as on the detailed skin`, () => {
    const S = mesh(simple.parts[0]), D = mesh(detail), n = D.geometry.attributes.normal, taps = []; let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (const id in marks[sex]) for (const k in marks[sex][id]) { const q = marks[sex][id][k]; taps.push({ at: q.slice(0, 3), n: q.slice(3), id }); }
    const area = [], P = detail.pos, I = detail.index; let sum = 0; for (let i = 0; i < I.length; i += 3) { const v = [0, 1, 2].map(e => new THREE.Vector3().fromArray(P, I[i + e] * 3)); sum += v[1].sub(v[0]).cross(v[2].sub(v[0])).length(); area.push(sum); }
    for (let i = 0; i < 700; i++) { const r = rnd() * sum; let lo = 0, hi = area.length - 1; while (lo < hi) { const m = lo + hi >> 1; area[m] < r ? lo = m + 1 : hi = m; } const v = I[lo * 3]; taps.push({ at: [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], n: [n.getX(v), n.getY(v) * .5, n.getZ(v)].map(x => x + (rnd() - .5) * .6) }); }
    let same = 0, seen = 0, border = 0; const far = [], bad = [];
    for (const t of taps) {
      const out = new THREE.Vector3(...t.n).normalize(), o = new THREE.Vector3(...t.at).addScaledVector(out, t.id ? .02 : .5), dir = out.clone().negate(), a = tap(S, o, dir), b = tap(D, o, dir); if (!a && !b) continue; seen++;
      if (!a || !b || Math.hypot(...a.p.map((v, i) => v - b.p[i])) > .003) { far.push(t.at); continue; } // the ray grazes an edge
      const words = h => { const d = describe(h.p, h.n, sex, marks[sex]); return [d.title, d.where, d.dermatome, d.region, d.side].join('|'); }, A = words(a), B = words(b); if (A === B) { same++; continue; }
      if (t.id && describe(a.p, a.n, sex, marks[sex]).id !== describe(b.p, b.n, sex, marks[sex]).id) bad.push(t.id);
      // A border case: moving a hair along the detailed skin gives the simple skin's words too.
      const near = [.0005, .001, .002].some(e => [...Array(12)].some((_, i) => { const u = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(.3, 1, .2)).normalize().applyAxisAngle(dir, i * Math.PI / 6), h = tap(D, o.clone().addScaledVector(u, e), dir); return h && words(h) === A; }));
      if (near) border++; else bad.push(`${A}  /  ${B}`);
    }
    console.log(`${sex}: ${seen} taps, ${same} word for word the same (${(same / seen * 100).toFixed(1)} %), ${border} on a border, ${far.length} grazing an edge, ${bad.length} different`, bad);
    assert.ok(far.length <= seen * .003, `${far.length} edge taps`); assert.ok(same >= seen * .96, `${same} of ${seen}`); assert.ok(bad.length <= seen * .003, bad.join('\n')); assert.deepEqual(bad.filter(x => marks[sex][x]), [], 'landmarks that change');
  });
}
