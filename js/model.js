// Fetches the body files made by tools/build-models.mjs and turns them into three.js shapes.
import * as THREE from 'three';
import { unpack, normals } from './mesh.js';

export async function fetchFile(sex, file, onProgress) {
  const res = await fetch(new URL(`../models/${sex}-${file}.bin`, import.meta.url));
  if (!res.ok) throw new Error(`The ${sex} model could not be loaded (${res.status})`);
  const chunks = [], reader = res.body.getReader(); let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onProgress?.(got); }
  const all = new Uint8Array(got); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; } return all;
}
export function shapes(bytes) {
  const file = unpack(bytes);
  for (const p of file.parts) {
    const g = p.geometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normals(p.pos, p.index), 3));
    g.setIndex(new THREE.BufferAttribute(p.index, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  }
  return file;
}
/** Every part at once, for tools/views.html. */
export async function loadBody(sex) { const all = await Promise.all(['detail', 'bones', 'organs', 'heart', 'vessels'].map(f => fetchFile(sex, f))); return all.flatMap(b => shapes(b).parts); }

/** What lies straight in from each corner of the detailed skin: made by tools/build-beneath.mjs. */
export function readBeneath(bytes) {
  const len = new DataView(bytes.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + len))), ids = bytes.subarray(4 + len), n = ids.length / 2;
  return { ...head, at: i => head.lists[ids[i] | ids[n + i] << 8].map(k => head.names[k]) };
}
/** The corner of the skin closest to a point, on the side that faces the same way. */
export function closest(pos, normal, p, n) {
  let best = -1, near = Infinity;
  for (let i = 0; i < pos.length; i += 3) { const x = pos[i] - p[0], y = pos[i + 1] - p[1], z = pos[i + 2] - p[2], d = x * x + y * y + z * z; if (d < near && normal[i] * n[0] + normal[i + 1] * n[1] + normal[i + 2] * n[2] > .3) { near = d; best = i / 3; } }
  return best;
}
