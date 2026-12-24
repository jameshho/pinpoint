// Where bone lies close under the skin, so the joints can be shaded to show it: node tools/build-shape.mjs [male|female]   (about 10 s)
// Writes models/{sex}-shape.bin: one byte per corner of the detailed skin, how much closer the bone is there than around it (128 is level, 20 steps are a millimetre).
// The source has no bones in the arms and its kneecap lies deep, so the bony points that a clinician can feel are raised a little as well, at their own landmarks.
// The page only uses it for light and colour (js/viewer.js, shape). The skin itself, and so every tap, stays where it is.
import fs from 'node:fs';
import { unpack } from '../js/mesh.js';
import { BY_ID } from '../js/anatomy.js';

const read = (sex, f) => unpack(fs.readFileSync(new URL(`../models/${sex}-${f}.bin`, import.meta.url))), marks = JSON.parse(fs.readFileSync(new URL('../models/landmarks.json', import.meta.url)));
/** place id, how wide and how high the bump is, in millimetres. */
const BUMPS = [['lat-mal', 14, 6.5], ['med-mal', 14, 6.5], ['achilles', 7, 2], ['achilles-ins', 8, 2], ['navicular', 8, 2], ['mt5-base', 8, 2.5], ['great-mtp', 9, 2], ['patella', 19, 5], ['tib-tub', 10, 3.5], ['fib-head', 10, 3], ['med-fem-epi', 14, 2], ['lat-fem-epi', 14, 2], ['olecranon', 11, 5], ['lat-epi', 9, 4], ['med-epi', 9, 4.5], ['radial-head', 7, 1.5], ['ulnar-styloid', 7, 4], ['radial-styloid', 7, 2.5], ['lister', 6, 1.2], ['mcp2', 6, 1.5], ['mcp3', 6, 1.5], ['mcp4', 6, 1.5], ['mcp5', 6, 1.5], ['ac', 9, 2.5], ['acromion-post', 9, 2.5], ['coracoid', 8, 1.5], ['clavicle', 9, 2], ['clavicle-med', 9, 2], ['clavicle-lat', 9, 2]];
const JOINTS = ['shoulder', 'elbow', 'hand', 'knee', 'foot'], CELL = .01, FAR = .04, key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512, cell = v => Math.floor(v / CELL);

/** Average over the neighbouring corners, a number of times. */
function smooth(v, index, times) {
  for (let t = 0; t < times; t++) { const sum = Float32Array.from(v), n = new Uint16Array(v.length).fill(1); for (let i = 0; i < index.length; i += 3) for (let e = 0; e < 3; e++) { const a = index[i + e], b = index[i + (e + 1) % 3]; sum[a] += v[b]; n[a]++; } v = sum.map((x, i) => x / n[i]); } return v;
}
for (const sex of process.argv[2] ? [process.argv[2]] : ['male', 'female']) {
  const skin = read(sex, 'detail').parts[0], grid = new Map(), P = skin.pos, n = P.length / 3;
  const put = (x, y, z) => { const k = key(cell(x), cell(y), cell(z)); grid.has(k) ? grid.get(k).push(x, y, z) : grid.set(k, [x, y, z]); };
  // Points spread over every bone, at most 2 mm apart.
  for (const { layer, pos, index } of read(sex, 'bones').parts) if (layer === 'bones') for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(e => pos.subarray(index[i + e] * 3, index[i + e] * 3 + 3)), long = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2])), m = Math.max(1, Math.ceil(long / .002));
    for (let u = 0; u <= m; u++) for (let v = 0; v <= m - u; v++) put(...[0, 1, 2].map(k => a[k] + (b[k] - a[k]) * u / m + (c[k] - a[k]) * v / m));
  }
  const near = Object.entries(marks[sex]).flatMap(([id, v]) => Object.values(v).map(q => [q, BY_ID[id].region])), r = Math.ceil(FAR / CELL); let h = new Float32Array(n), weight = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = P.subarray(i * 3, i * 3 + 3); let best = FAR * FAR, joint = 9, other = 9, head = 9;
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) { const g = grid.get(key(cell(x) + a, cell(y) + b, cell(z) + c)); if (g) for (let j = 0; j < g.length; j += 3) best = Math.min(best, (g[j] - x) ** 2 + (g[j + 1] - y) ** 2 + (g[j + 2] - z) ** 2); }
    for (const [q, region] of near) { const d = Math.hypot(q[0] - x, q[1] - y, q[2] - z); if (JOINTS.includes(region)) joint = Math.min(joint, d); else if (region === 'head') head = Math.min(head, d); else other = Math.min(other, d); }
    const w = head < Math.min(joint, other) ? 0 : Math.max(.35, Math.min(1, 1.6 - joint / .05)); // full at the joints, soft elsewhere, none on the face
    weight[i] = w; h[i] = -Math.sqrt(best) * 1000;
  }
  h = smooth(h, skin.index, 14); const wide = smooth(h, skin.index, 90), out = new Uint8Array(n);
  let up = h.map((v, i) => weight[i] * 1.6 * Math.tanh((v - wide[i]) * .22));
  // Each bump has a shallow groove around it, as round a real malleolus or kneecap.
  for (const [id, size, high] of BUMPS) for (const q of Object.values(marks[sex][id])) for (let i = 0; i < n; i++) { const d = Math.hypot(P[i * 3] - q[0], P[i * 3 + 1] - q[1], P[i * 3 + 2] - q[2]) * 1000 / size; if (d < 4) up[i] += high * (Math.exp(-d * d) - .28 * Math.exp(-(((d - 1.9) / .6) ** 2))); }
  up = smooth(up, skin.index, 2); for (let i = 0; i < n; i++) out[i] = Math.max(0, Math.min(255, Math.round(128 + up[i] * 20)));
  fs.writeFileSync(new URL(`../models/${sex}-shape.bin`, import.meta.url), out); console.log(sex, out.length);
}
