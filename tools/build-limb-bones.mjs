// Lays real bones in the feet, hands and arms, which the app's bodies don't have, and writes models/{sex}-limbbones.bin. The page fetches it with the Bones layer.
// Usage: node --max-old-space-size=8000 tools/build-limb-bones.mjs [--cache folder] [--sex male|female] [--only foot|arm], after build-models.mjs and build-landmarks.mjs.
// Source: BodyParts3D, the same man as the upper muscles. His foot or arm is bent onto the app's body by what can be seen on both; then every bone goes to its place in one piece,
// turned, moved and resized but never bent, so it keeps its real form. What sticks out of the skin or lies far from its landmark is reported, and tests/limb-bones.test.mjs fails.
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { pack } from './pack.mjs';
import { normals } from '../js/mesh.js';
import { limbParts, FOOT_BONES, ARM_BONES, GUIDE } from './muscle-sources.mjs';
import { app, outside, lighten, compact, cached, upperSource, fitUpper, marks } from './build-muscles.mjs';
import { sub, add, dot, unit, mid, at, Points, Solid, spline, settle, rigid, follow, thin, spread } from './warp.mjs';

const arg = k => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? null : process.argv[i + 1]; }, SEXES = arg('sex') ? [arg('sex')] : ['male', 'female'], ONLY = arg('only');
const all = pos => Array.from({ length: pos.length / 3 }, (_, i) => at(pos, i)), most = (pts, f) => pts.reduce((b, p) => f(p) > f(b) ? p : b), mean = pts => pts.reduce((s, p) => add(s, p, 1 / pts.length), [0, 0, 0]);
const flat = v => unit([v[0], 0, v[2]]), UP = [0, 1, 0], neg = v => v.map(x => -x);
const source = () => cached('limb-source', () => { const p = limbParts(); return Object.fromEntries(Object.entries(p).map(([k, m]) => [k, k === 'skin' ? lighten(outside(m), .0003, 120000) : compact({ pos: new Float32Array(m.pos), idx: new Uint32Array(m.idx) })])); });

/* ── the foot ── */
/** Points that can be found on both feet, by the same rule: from the bones and skin of the source, and on the app's body from its own shin bones, its skin and the landmarks that can be seen or felt from outside. */
function footPairs(src, solid, body, S, Q) {
  const s = S === 'Left' ? 1 : -1, b = k => all(src[`${S} ${k}`].pos), m = marks[body.sex], k = S[0], from = {}, to = {};
  const fwd = flat(sub(mean(b('distal phalanx of the second toe')), mean(b('calcaneus')))), out = unit([fwd[2] * s, 0, -fwd[0] * s]);
  const put = (id, p, d) => { const q = solid.exit(p, unit(d), .06); if (q) { from[id] = q; to[id] = m[id][k].slice(0, 3); } };
  const low = (pts, d) => { const y = Math.min(...pts.map(p => p[1])); return pts.filter(p => p[1] < y + d); }, along = (pts, f, a, c) => { const v = pts.map(p => dot(p, f)), lo = Math.min(...v), hi = Math.max(...v); return pts.filter((p, i) => v[i] >= lo + (hi - lo) * a && v[i] <= lo + (hi - lo) * c); };
  const fib = low(b('fibula'), .025), tib = low(b('tibia'), .02), heel = b('calcaneus');
  put('lat-mal', most(fib, p => dot(p, out)), out); put('med-mal', most(tib, p => -dot(p, out)), neg(out)); put('heel-back', most(heel, p => -dot(p, fwd)), neg(fwd)); put('heel-pad', most(along(heel, fwd, 0, .4), p => -p[1]), [0, -1, 0]);
  const ORD = ['first', 'second', 'third', 'fourth', 'fifth'], TOE = ['big', 'second', 'third', 'fourth', 'little'];
  ORD.forEach((o, i) => { const head = along(b(`${o} metatarsal`), fwd, .8, 1); put(`mt${i + 1}-head`, mean(head), [0, -1, 0]); put(i ? `mtp${i + 1}` : 'mtp1-dors', mean(head), UP); });
  put('great-mtp', mean(along(b('first metatarsal'), fwd, .8, 1)), neg(out));
  // The tips of the toes: the furthest skin in front of each.
  const skin = body.g.skin, heelTo = m['heel-back'][k], fwdTo = flat(sub(m.toe2[k], heelTo)), outTo = unit([fwdTo[2] * s, 0, -fwdTo[0] * s]), near = new Points(skin.pos, .01);
  TOE.forEach((t, i) => { const tip = most(b(`distal phalanx of the ${t === 'big' ? 'big' : t} toe`), p => dot(p, fwd)), q = solid.exit(mid(tip, mean(b(`distal phalanx of the ${t} toe`)), .3), fwd, .04), c = m[i ? `toe${i + 1}` : 'hallux-nail'][k]; if (!q) return; let best = null; near.near(c, .035, j => { const p = at(skin.pos, j); if (Math.abs(dot(sub(p, c), outTo)) < .006 && (!best || dot(p, fwdTo) > dot(best, fwdTo))) best = p; }); from[`tip${i + 1}`] = q; to[`tip${i + 1}`] = best; });
  // The shin bones are in both: their lower ends and the skin around them.
  for (const b2 of ['tibia', 'fibula']) { const G = src[`${S} ${b2}`], T = body.g[`${S} ${b2}`], cut = (p, h) => { const y = Math.min(...p.map(q => q[1])); return new Float32Array(p.filter(q => q[1] < y + h).flat()); }, A = cut(all(G.pos), .09), B = cut(all(T.pos), .1), ma = mean(low(all(A), .02)), mb = mean(low(all(B), .02)), f = settle(A, B, p => add(mb, sub(p, ma)), true, 40); Q[`${S} ${b2}`] = f.size; for (const i of thin(A, .018)) { from[`${b2} ${i}`] = at(A, i); to[`${b2} ${i}`] = f(at(A, i)); } }
  return { from, to };
}
/** Bend one foot of the source onto the body's: matching points first, then again and again a little closer to its skin. Returns where every corner of every bone goes. */
function fitFoot(src, solid, body, S, log) {
  const { from, to } = footPairs(src, solid, body, S, log), keys = Object.keys(from).filter(k => to[k]), bend = spline(keys.map(k => [from[k], to[k]]), .003), s = S === 'Left' ? 1 : -1;
  const skin = all(src.skin.pos).map((p, i) => i).filter(i => src.skin.pos[i * 3 + 1] < .14 && src.skin.pos[i * 3] * s > 0), names = [...Object.keys(FOOT_BONES), 'tibia', 'fibula'].map(n => `${S} ${n}`), part = {}, sizes = [['skin', skin.length * 3], ...names.map(n => [n, src[n].pos.length])], P = new Float32Array(sizes.reduce((t, [, n]) => t + n, 0));
  let o = 0; for (const [k, n] of sizes) { part[k] = P.subarray(o, o + n); o += n; const A = k === 'skin' ? skin.flatMap(i => at(src.skin.pos, i)) : src[k].pos; for (let i = 0; i < n; i += 3) part[k].set(bend([A[i], A[i + 1], A[i + 2]]), i); }
  const local = new Map(skin.map((v, i) => [v, i])), idx = []; for (let t = 0; t < src.skin.idx.length; t += 3) { const q = [0, 1, 2].map(e => local.get(src.skin.idx[t + e])); if (q.every(v => v !== undefined)) idx.push(...q); }
  const T = body.g.skin.pos, N = body.normal, grid = new Points(T, .006), use = thin(part.skin, .003), bones = ['tibia', 'fibula'].map(n => ({ n: `${S} ${n}`, grid: new Points(body.g[`${S} ${n}`].pos, .006), use: thin(part[`${S} ${n}`], .006).filter(i => src[`${S} ${n}`].pos[i * 3 + 1] < .13) }));
  for (const [r, reach] of [[.03, .03], [.025, .025], [.02, .02], [.016, .016], [.012, .012], [.01, .01], [.01, .01]]) {
    const n = normals(part.skin, idx), F = [], M = [], W = [], pull = (p, q, w) => { F.push(...p); M.push(...sub(q, p)); W.push(w); };
    for (const i of use) { const p = at(part.skin, i), v = at(n, i), j = grid.closest(p, reach, c => dot(at(N, c), v) > .6); if (j >= 0) pull(p, at(T, j), 1); }
    for (const b of bones) for (const i of b.use) { const p = at(part[b.n], i), j = b.grid.closest(p, reach); if (j >= 0) pull(p, at(b.grid.pos, j), 1.5); }
    follow(P, F, M, W, r);
  }
  const left = []; for (const i of use) { const j = grid.closest(at(part.skin, i), .05); if (j >= 0) left.push(Math.hypot(...sub(at(T, j), at(part.skin, i)))); } log[`${S} skin`] = spread(left);
  return Object.fromEntries(names.map(n => [n, Float32Array.from(part[n])]));
}

/* ── the arm ── */
/** The skin alone leaves the elbow too deep, as this arm is thicker than the source's. The olecranon lies just under the skin and can be felt there: the elbow moves back to it, and the humerus and forearm turn with it about the shoulder and the wrist, which stay. */
function seat(bent, body, S, log) {
  const pts = n => all(bent[`${S} ${n}`]), ulna = pts('ulna'), hum = pts('humerus'), top = most(ulna, p => p[1])[1], y = most(ulna.filter(p => p[1] > top - .03), p => -p[2]), m = marks[body.sex].olecranon[S[0]];
  const back = Math.max(0, y[2] - m[2] - ELBOW_DEPTH), head = most(hum, p => p[1])[1] - .02, wrist = -most(ulna, p => -p[1])[1]; log[`${S} elbow moved back`] = +(back * 1e3).toFixed(1);
  for (const n of ['humerus', 'radius', 'ulna']) { const q = bent[`${S} ${n}`]; for (let i = 0; i < q.length; i += 3) { const h = q[i + 1], w = h > y[1] ? (head - h) / (head - y[1]) : (h + wrist) / (y[1] + wrist); q[i + 2] -= back * Math.max(0, Math.min(1, w)); } }
}
const ELBOW_DEPTH = .01;

/* ── every bone in one piece ── */
/** The turn, move and size that fit the bent bone best. The skin has the last word: a bone that pokes out is moved in. */
function place(src, bent, body, log, name) {
  const a = all(src.pos), b = all(bent), f = rigid(a, b, true); let p = a.map(f); log[name] = { size: +f.size.toFixed(2), bent: spread(p.map((q, i) => Math.hypot(...sub(q, b[i])))).p95 };
  const skin = body.near ??= new Points(body.g.skin.pos, .008), N = body.normal, depth = q => { const j = skin.closest(q, .06); return j < 0 ? -.06 : dot(sub(q, at(skin.pos, j)), at(N, j)); };
  let moved = [0, 0, 0]; for (let r = 0; r < 40; r++) { let worst = -.0015, dir = null; for (const q of p) { const j = skin.closest(q, .03); if (j < 0) continue; const d = dot(sub(q, at(skin.pos, j)), at(N, j)); if (d > worst) { worst = d; dir = at(N, j); } } if (!dir) break; const step = dir.map(v => v * -(worst + .0018) * .7); p = p.map(q => add(q, step)); moved = add(moved, step); }
  log[name].moved = +(Math.hypot(...moved) * 1e3).toFixed(1); log[name].out = +(Math.max(...p.map(depth)) * 1e3).toFixed(1);
  return { pos: new Float32Array(p.flat()), idx: src.idx };
}

const src = source(), solid = new Solid(src.skin.pos, src.skin.idx);
for (const sex of SEXES) {
  const body = app(sex), log = {}, done = [];
  if (ONLY !== 'arm') for (const S of ['Left', 'Right']) { const bent = fitFoot(src, solid, body, S, log); for (const n of Object.keys(FOOT_BONES)) done.push({ name: `${S} ${n}`, ...place(src[`${S} ${n}`], bent[`${S} ${n}`], body, log, `${S} ${n}`) }); }
  if (ONLY !== 'foot') { const up = upperSource(), arms = ['Left', 'Right'].flatMap(S => Object.keys(ARM_BONES).map(n => `${S} ${n}`)), bent = cached(`limb-arm-${sex}`, () => { const g = fitUpper({ guide: { ...up.guide, ...Object.fromEntries(arms.map(n => [`limb ${n}`, src[n]])) }, muscles: [] }, body).guide; return Object.fromEntries(arms.map(n => [n, g[`limb ${n}`].pos])); });
    for (const S of ['Left', 'Right']) seat(bent, body, S, log);
    for (const n of arms) done.push({ name: n, ...place(src[n], bent[n], body, log, n) }); }
  const box = m => { const min = [9, 9, 9], max = [-9, -9, -9]; m.pos.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3], v); max[i % 3] = Math.max(max[i % 3], v); }); return { min: min.map(v => Math.floor(v * 1e5) / 1e5), max: max.map(v => Math.ceil(v * 1e5) / 1e5) }; };
  const parts = done.map(m => ({ layer: 'bones', name: m.name, ...box(m), ...compact(m) })).sort((a, b) => a.name.localeCompare(b.name)), file = pack({ sex }, parts); fs.writeFileSync(`models/${sex}-limbbones.bin`, file);
  console.log(`${sex}: ${parts.length} bones, ${(file.length / 1e3).toFixed(0)} KB, ${(gzipSync(file).length / 1e3).toFixed(0)} KB zipped`); if (process.argv.includes('--log')) for (const k in log) console.log(' ', k, JSON.stringify(log[k]));
}
