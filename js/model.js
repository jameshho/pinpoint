// Reads the packed body files made by tools/build-models.mjs.
import * as THREE from 'three';

export async function loadBody(sex, onProgress) {
  const res = await fetch(new URL(`../models/${sex}.bin`, import.meta.url));
  if (!res.ok) throw new Error(`The ${sex} model could not be loaded (${res.status})`);
  const chunks = [], reader = res.body.getReader(); let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onProgress?.(got); }
  const all = new Uint8Array(got); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  const len = new DataView(all.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + len))), base = 4 + len;
  return head.parts.map(p => {
    const q = new Uint16Array(all.buffer, base + p.pos, p.n * 3), pos = new Float32Array(p.n * 3);
    for (let i = 0; i < q.length; i++) { const a = i % 3; pos[i] = p.min[a] + q[i] / 65535 * (p.max[a] - p.min[a]); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(new (p.wide ? Uint32Array : Uint16Array)(all.buffer, base + p.idx, p.count), 1));
    g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
    return { layer: p.layer, name: p.name, geometry: g };
  });
}
