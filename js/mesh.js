// Unpacks the body files made by tools/build-models.mjs. No drawing in here, so the tools and tests can use it too.
// File: uint32 header length, JSON header, then per part its numbers as differences, split into low and high bytes, which gzip shrinks well.

/** Undo the packing of one part: positions in metres and triangle corners. */
function unpackPart(bytes, at, p) {
  const n = p.n, pos = new Float32Array(n * 3), wide = n > 65535, index = new (wide ? Uint32Array : Uint16Array)(p.count);
  for (let a = 0; a < 3; a++) { const lo = at + a * n * 2, hi = lo + n, k = (p.max[a] - p.min[a]) / 65535; let v = 0;
    for (let i = 0; i < n; i++) { const z = bytes[lo + i] | bytes[hi + i] << 8; v = (v + (z >>> 1 ^ -(z & 1))) & 65535; pos[i * 3 + a] = p.min[a] + v * k; } }
  const lo = at + n * 6, hi = lo + p.count, top = hi + p.count; let next = 0; // each corner counts back from the newest vertex so far
  for (let i = 0; i < p.count; i++) { const back = bytes[lo + i] | bytes[hi + i] << 8 | (wide ? bytes[top + i] << 16 : 0); index[i] = next - back; if (!back) next++; }
  return { layer: p.layer, name: p.name, pos, index };
}
export function unpack(bytes) {
  const len = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + len)));
  return { ...head, parts: head.parts.map(p => unpackPart(bytes, 4 + len + p.at, p)) };
}
/** Smooth normals: each corner gets the average of the triangles around it, larger ones counting more. */
export function normals(pos, index) {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3, x = pos[a], y = pos[a + 1], z = pos[a + 2];
    const ux = pos[c] - pos[b], uy = pos[c + 1] - pos[b + 1], uz = pos[c + 2] - pos[b + 2], vx = x - pos[b], vy = y - pos[b + 1], vz = z - pos[b + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) { out[k] += nx; out[k + 1] += ny; out[k + 2] += nz; }
  }
  for (let i = 0; i < out.length; i += 3) { const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1; out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
  return out;
}
