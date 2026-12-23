// The other half of js/mesh.js: packs parts into one file.
/** parts: [{layer, name, pos (metres), idx, min, max}], vertices in the order the triangles first use them. */
export function pack(extra, parts) {
  const chunks = [], list = []; let at = 0;
  for (const p of parts) {
    const n = p.pos.length / 3, count = p.idx.length, wide = n > 65535, out = Buffer.alloc(n * 6 + count * (wide ? 3 : 2));
    for (let a = 0; a < 3; a++) { let last = 0; for (let i = 0; i < n; i++) { const v = Math.round((p.pos[i * 3 + a] - p.min[a]) / ((p.max[a] - p.min[a]) || 1) * 65535), d = (v - last) << 16 >> 16, z = (d << 1 ^ d >> 31) & 65535; last = v; out[a * n * 2 + i] = z; out[a * n * 2 + n + i] = z >> 8; } }
    let next = 0; for (let i = 0; i < count; i++) { const back = next - p.idx[i]; if (back < 0) throw new Error(`${p.name}: vertices are out of order`); if (!back) next++; for (let k = 0; k < (wide ? 3 : 2); k++) out[n * 6 + k * count + i] = back >> 8 * k; }
    list.push({ layer: p.layer, name: p.name, min: p.min, max: p.max, n, count, at }); chunks.push(out); at += out.length;
  }
  const head = Buffer.from(JSON.stringify({ ...extra, parts: list })), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  return Buffer.concat([len, head, ...chunks]);
}
