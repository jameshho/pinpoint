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

/**
 * Cut every edge longer than max in two, until none is left. The shape stays the same; the corners only get closer together, so paint has a clean edge.
 * Returns the new triangles, and for each added corner the two it lies between (added ones can lie between added ones). The old corners keep their numbers.
 */
export function refine(pos, index, max) {
  const n = pos.length / 3, P = Array.from(pos), pairs = []; let T = Array.from(index), mids;
  const long = (a, b) => { const x = P[a * 3] - P[b * 3], y = P[a * 3 + 1] - P[b * 3 + 1], z = P[a * 3 + 2] - P[b * 3 + 2]; return x * x + y * y + z * z > max * max; };
  const mid = (a, b) => { if (!long(a, b)) return -1; const k = a < b ? a * 4194304 + b : b * 4194304 + a; let m = mids.get(k); if (m === undefined) { m = n + pairs.length / 2; pairs.push(a, b); for (let c = 0; c < 3; c++) P.push((P[a * 3 + c] + P[b * 3 + c]) / 2); mids.set(k, m); } return m; };
  do {
    mids = new Map(); const out = [];
    for (let i = 0; i < T.length; i += 3) {
      const a = T[i], b = T[i + 1], c = T[i + 2], x = mid(a, b), y = mid(b, c), z = mid(c, a), cut = (x >= 0) + (y >= 0) + (z >= 0);
      if (!cut) out.push(a, b, c); else if (cut === 3) out.push(a, x, z, x, b, y, z, y, c, x, y, z);
      else if (cut === 1) x >= 0 ? out.push(a, x, c, x, b, c) : y >= 0 ? out.push(a, b, y, a, y, c) : out.push(a, b, z, z, b, c);
      else x < 0 ? out.push(c, z, y, a, b, z, b, y, z) : y < 0 ? out.push(a, x, z, x, b, c, x, c, z) : out.push(b, y, x, a, x, c, x, y, c);
    } T = out;
  } while (mids.size);
  return { index: Uint32Array.from(T), pairs };
}
/** Give the corners added by refine() their share of anything known per corner, size numbers each. */
export function spread(values, size, pairs) {
  const n = values.length / size, out = new values.constructor(values.length + pairs.length / 2 * size); out.set(values);
  for (let i = 0; i < pairs.length; i += 2) for (let c = 0; c < size; c++) out[(n + i / 2) * size + c] = (out[pairs[i] * size + c] + out[pairs[i + 1] * size + c]) / 2; return out;
}
