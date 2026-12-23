// Minimal GLB reader for the build step: every mesh node as world-space triangles.
import fs from 'node:fs';
import { Matrix4, Vector3, Quaternion } from 'three';
export function readGlb(file) {
  const b = fs.readFileSync(file); const jl = b.readUInt32LE(12);
  const g = JSON.parse(b.subarray(20, 20 + jl)); const bin = b.subarray(20 + jl + 8);
  const comp = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] };
  const read = i => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], [T, s] = comp[a.componentType], k = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const off = (v.byteOffset || 0) + (a.byteOffset || 0), st = v.byteStride || s * k, out = new T(a.count * k), dv = new DataView(bin.buffer, bin.byteOffset);
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    for (let n = 0; n < a.count; n++) for (let c = 0; c < k; c++) out[n * k + c] = dv[get](off + n * st + c * s, true); return out; };
  const nodes = [];
  const walk = (i, m, path) => { const nd = g.nodes[i]; const l = nd.matrix ? new Matrix4().fromArray(nd.matrix) : new Matrix4().compose(new Vector3(...(nd.translation || [0, 0, 0])), new Quaternion(...(nd.rotation || [0, 0, 0, 1])), new Vector3(...(nd.scale || [1, 1, 1])));
    const w = m.clone().multiply(l), p = [...path, nd.name || '?']; if (nd.mesh !== undefined) nodes.push({ name: nd.name, path: p, mesh: nd.mesh, world: w }); (nd.children || []).forEach(c => walk(c, w, p)); };
  (g.scenes[g.scene || 0].nodes).forEach(i => walk(i, new Matrix4(), []));
  return { g, nodes, tris: n => { let t = 0; for (const p of g.meshes[n.mesh].primitives) t += g.accessors[p.indices ?? p.attributes.POSITION].count / 3; return t; },
    geometry(n) { const pos = [], idx = []; const v = new Vector3(); for (const p of g.meshes[n.mesh].primitives) { const P = read(p.attributes.POSITION), base = pos.length / 3; for (let i = 0; i < P.length; i += 3) { v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(n.world); pos.push(v.x, v.y, v.z); }
      if (p.indices !== undefined) for (const x of read(p.indices)) idx.push(base + x); else for (let i = 0; i < P.length / 3; i++) idx.push(base + i); } return { pos: new Float32Array(pos), idx: new Uint32Array(idx) }; } };
}
