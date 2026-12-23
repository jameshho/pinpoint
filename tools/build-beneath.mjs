// Works out which bones, organs and vessels lie straight in from every point of the skin, so the page can name them without loading them.
// Writes models/{sex}-beneath.bin: uint32 header length, JSON {names, lists}, then for each corner of the detailed skin the number of its list (low bytes, high bytes).
// Usage: node tools/build-beneath.mjs, after build-models.mjs and build-landmarks.mjs.
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { unpack, normals } from '../js/mesh.js';
import { describe } from '../js/anatomy.js';

const DEPTH = { head: .06, neck: .06, chest: .13, abdomen: .14, 'upper back': .12, 'lower back': .12, hip: .09 }, CELL = .01, STEP = .004;
const marks = JSON.parse(fs.readFileSync('models/landmarks.json')), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512, cell = v => Math.floor(v / CELL);
for (const sex of ['male', 'female']) {
  const read = f => unpack(fs.readFileSync(`models/${sex}-${f}.bin`)).parts, inner = ['bones', 'organs', 'heart', 'vessels'].flatMap(read), skin = read('detail')[0], normal = normals(skin.pos, skin.index);
  const tri = [], owner = [], grid = new Map(), names = [...new Set(inner.map(p => p.name))];
  for (const p of inner) { const id = names.indexOf(p.name); for (let i = 0; i < p.index.length; i += 3) {
    const t = [0, 1, 2].map(e => Array.from(p.pos.subarray(p.index[i + e] * 3, p.index[i + e] * 3 + 3))), lo = [0, 1, 2].map(a => cell(Math.min(t[0][a], t[1][a], t[2][a]))), hi = [0, 1, 2].map(a => cell(Math.max(t[0][a], t[1][a], t[2][a])));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(tri.length); }
    tri.push([t[0], t[1].map((v, a) => v - t[0][a]), t[2].map((v, a) => v - t[0][a])]); owner.push(id); } }
  /** Nearest crossing with each structure along a short ray, added to seen. */
  const cast = (o, d, far, seen) => { const cells = new Set(), tried = new Set(); let last = null;
    for (let s = 0; s <= far + STEP; s += STEP) { const c = [0, 1, 2].map(a => cell(o[a] + d[a] * s)), id = c.join(); if (id === last) continue; last = id; // the cells around the path too, so no corner is skipped
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (Math.abs(x) + Math.abs(y) + Math.abs(z) < 2) cells.add(key(c[0] + x, c[1] + y, c[2] + z)); }
    for (const k of cells) for (const i of grid.get(k) || []) { if (tried.has(i)) continue; tried.add(i); const [a, e1, e2] = tri[i], h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-14) continue;
      const s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = dot(s, h) / det; if (u < 0 || u > 1) continue; const q = cross(s, e1), v = dot(d, q) / det; if (v < 0 || u + v > 1) continue;
      const t = dot(e2, q) / det; if (t >= 0 && t <= far && !(seen.get(owner[i]) <= t)) seen.set(owner[i], t); } };
  const n = skin.pos.length / 3, lists = [], found = new Map(), out = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const p = Array.from(skin.pos.subarray(i * 3, i * 3 + 3)), nn = Array.from(normal.subarray(i * 3, i * 3 + 3)), dir = nn.map(v => -v), far = DEPTH[describe(p, nn, sex, marks[sex]).region] || .05, seen = new Map();
    const side = unit(cross(dir, Math.abs(dir[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), up = cross(side, dir);
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) cast(p.map((v, k) => v + side[k] * a * .008 + up[k] * b * .008), dir, far, seen);
    const list = [...seen].sort((a, b) => a[1] - b[1]).slice(0, 7).map(x => x[0]), k = list.join(); if (!found.has(k)) { found.set(k, lists.length); lists.push(list); }
    const id = found.get(k); out[i] = id; out[n + i] = id >> 8;
  }
  if (lists.length > 65535) throw new Error('Too many lists');
  const head = Buffer.from(JSON.stringify({ sex, names, lists })), len = Buffer.alloc(4); len.writeUInt32LE(head.length); const b = Buffer.concat([len, head, out]);
  fs.writeFileSync(`models/${sex}-beneath.bin`, b); console.log(sex, lists.length, 'lists,', (b.length / 1e3).toFixed(0), 'KB,', (gzipSync(b).length / 1e3).toFixed(0), 'KB zipped');
}
