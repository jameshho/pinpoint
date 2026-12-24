// Fits muscles into the two bodies and writes models/{sex}-muscles.bin (the shapes) and models/{sex}-musclenames.bin (what a tap on the skin finds).
// Usage: node --max-old-space-size=8000 tools/build-muscles.mjs [--cache folder] [--sex male|female], after build-models.mjs and build-landmarks.mjs. Steps already in the cache are reused.
// Two sources, each with its own reader (tools/muscle-sources.mjs) and its own fit below:
//   upper body: BodyParts3D, one man. Bent onto each body by what they have in common: skin, vertebrae, pelvis, lungs, joints.
//   hips and legs: University of Denver, the same two people as the app's bodies. Each bone is laid on the app's own bone, and the muscles go along.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import v8 from 'node:v8';
import { gzipSync } from 'node:zlib';
import { MeshoptSimplifier as MS } from 'three/addons/libs/meshopt_simplifier.module.js';
import { unpack, normals } from '../js/mesh.js';
import { describe } from '../js/anatomy.js';
import { pack } from './pack.mjs';
import { bodyParts, denver, Missing, WHOLE } from './muscle-sources.mjs';
import { sub, add, dot, cross, unit, mid, at, Points, Solid, spline, settle, rigid, follow, thin, spread } from './warp.mjs';
await MS.ready;

const arg = k => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? null : process.argv[i + 1]; }, CACHE = arg('cache') || path.join(os.tmpdir(), 'pinpoint-muscles'), SEXES = arg('sex') ? [arg('sex')] : ['male', 'female'];
fs.mkdirSync(CACHE, { recursive: true });
const cached = (name, make) => { const f = path.join(CACHE, `${name}.v8`); if (fs.existsSync(f)) return v8.deserialize(fs.readFileSync(f)); const t = Date.now(), r = make(); fs.writeFileSync(f, v8.serialize(r)); console.log(`${name}: ${((Date.now() - t) / 1e3).toFixed(1)} s`); return r; };
const fails = f => { try { return f(); } catch (e) { if (e instanceof Missing) { console.error(`Stopped, nothing was written. ${e.message}`); process.exit(1); } throw e; } };

/* ── shapes ── */
function weld(m, grid = 2e4) {
  const seen = new Map(), P = [], map = new Uint32Array(m.pos.length / 3); for (let i = 0; i < map.length; i++) { const q = at(m.pos, i), k = q.map(v => Math.round(v * grid)).join(); let j = seen.get(k); if (j === undefined) { j = seen.size; seen.set(k, j); P.push(...q); } map[i] = j; }
  const I = []; for (let i = 0; i < m.idx.length; i += 3) { const a = map[m.idx[i]], b = map[m.idx[i + 1]], c = map[m.idx[i + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); } return { pos: new Float32Array(P), idx: new Uint32Array(I) };
}
function compact({ pos, idx }) { const used = new Map(), P = [], I = new Uint32Array(idx.length); idx.forEach((v, i) => { let j = used.get(v); if (j === undefined) { j = used.size; used.set(v, j); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } I[i] = j; }); return { pos: new Float32Array(P), idx: I }; }
/** Loose pieces of a shape, each a list of triangles. */
function pieces({ pos, idx }) { const p = Int32Array.from({ length: pos.length / 3 }, (_, i) => i), top = i => { while (p[i] !== i) { p[i] = p[p[i]]; i = p[i]; } return i; }; for (let i = 0; i < idx.length; i += 3) { p[top(idx[i])] = top(idx[i + 1]); p[top(idx[i + 1])] = top(idx[i + 2]); } const m = new Map(); for (let i = 0; i < idx.length; i += 3) { const r = top(idx[i]); if (!m.has(r)) m.set(r, []); m.get(r).push(idx[i], idx[i + 1], idx[i + 2]); } return [...m.values()]; }
/** Fewer triangles: no more than the budget, and no further from the original than err (metres) unless the budget asks for it. Crumbs go. */
function lighten(m, err, most) { const w = weld(m), keep = pieces(w).filter((p, _, all) => p.length > 90 || all.length === 1 || p.length * 20 > w.idx.length).flat(), idx = new Uint32Array(keep.length ? keep : w.idx); let out = MS.simplify(idx, w.pos, 3, 3, err, ['ErrorAbsolute'])[0]; if (out.length > most * 3) out = MS.simplify(idx, w.pos, 3, most * 3, .003, ['ErrorAbsolute'])[0]; return compact({ pos: w.pos, idx: out }); }
const join = list => { const pos = [], idx = []; for (const m of list) { const b = pos.length / 3; for (const v of m.pos) pos.push(v); for (const i of m.idx) idx.push(b + i); } return { pos: new Float32Array(pos), idx: new Uint32Array(idx) }; };
const all = pos => Array.from({ length: pos.length / 3 }, (_, i) => at(pos, i)), most = (pts, f) => pts.reduce((b, p) => f(p) > f(b) ? p : b), mean = pts => pts.reduce((s, p) => add(s, p, 1 / pts.length), [0, 0, 0]);

/* ── the app's own bodies ── */
const marks = JSON.parse(fs.readFileSync('models/landmarks.json')), CENTRE = { male: -.003, female: -.013 };
function app(sex) {
  const read = f => unpack(fs.readFileSync(`models/${sex}-${f}.bin`)).parts.map(p => ({ name: p.name, layer: p.layer, pos: p.pos, idx: p.index })), bones = read('bones'), organs = [...read('organs'), ...read('heart')], one = (list, re) => join(list.filter(p => re.test(p.name))), g = {};
  for (const p of bones) { const v = p.name.match(/^([CTL]\d+) vertebra/); if (v) g[v[1]] = p; } g.sacrum = one(bones, /^Sacrum/); g.hyoid = one(bones, /^Hyoid/); g.eyes = one(organs, /eye$/); g.heart = one(organs, /^Heart$/); g.liver = one(organs, /^Liver$/);
  for (const S of ['Left', 'Right']) { g[`${S} hip`] = g[`${S} pelvis`] = one(bones, new RegExp(`^${S} (ilium|ischium|pubis)`)); g[`${S} lung`] = one(organs, new RegExp(`^${S} lung`)); g[`${S} kidney`] = one(organs, new RegExp(`^${S} kidney`)); for (const b of ['femur', 'patella', 'tibia', 'fibula']) g[`${S} ${b}`] = one(bones, new RegExp(`^${S} ${b}$`)); }
  g.skin = read('detail')[0]; const flat = sex === 'female' ? level(g.skin, ['L', 'R'].map(k => marks.female.nipple[k].slice(0, 3))) : g.skin.pos;
  return { sex, g, bones, organs, solid: new Solid(g.skin.pos, g.skin.idx), normal: normals(g.skin.pos, g.skin.idx), flat, flatNormal: normals(flat, g.skin.idx), flatSolid: new Solid(flat, g.skin.idx) };
}

/** The skin with the breasts smoothed away, as the muscles lie under them and not in them: like a sheet stretched over the hole. */
function level(skin, tops) {
  const pos = Float32Array.from(skin.pos), free = new Map(); for (let i = 0; i < pos.length / 3; i++) { const p = at(pos, i); if (tops.some(t => Math.hypot(...sub(p, t)) < .095 && p[2] > t[2] - .1)) free.set(i, new Set()); }
  for (let t = 0; t < skin.idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = skin.idx[t + e]; if (free.has(a)) { free.get(a).add(skin.idx[t + (e + 1) % 3]); free.get(a).add(skin.idx[t + (e + 2) % 3]); } }
  for (let r = 0; r < 1500; r++) for (const [i, n] of free) for (let a = 0; a < 3; a++) { let v = 0; for (const j of n) v += pos[j * 3 + a]; pos[i * 3 + a] += 1.8 * (v / n.size - pos[i * 3 + a]); } return pos;
}

/* ── upper body: matching places on both bodies ── */
/** Names a point for each place that can be found on both bodies. x, y come from bones (source) or landmarks (app); depth is always read from the skin. */
function places(solid, g, x0, joints, levels) {
  const out = {}, put = (k, p) => { if (p) out[k] = p; }, deep = ([x, y]) => { const f = solid.outer([x, y, 0], 2, 1), b = solid.outer([x, y, 0], 2, -1); return f && b && mid(f, b); };
  const wide = (joints.Left.acromion[0] - joints.Right.acromion[0]) / 2; // half the width of the shoulders
  // The spine: front, tip and both sides of every vertebra.
  for (const [k, v] of Object.entries(levels)) for (const e in v) put(`${k} ${e}`, v[e]);
  // Rings around the trunk, neck and head: where the skin is in twelve directions.
  const ring = (k, c, u, w, angles, far = .3) => { if (!c) return; const ray = a => solid.exit(c, add(u.map(v => v * Math.cos(a * Math.PI / 180)), w, Math.sin(a * Math.PI / 180)), far); for (let r = 0; r < 2; r++) { const e = [0, 90, 180, 270].map(ray); if (e.every(Boolean)) c = mid(mid(e[0], e[2]), mid(e[1], e[3])); } for (const a of angles) put(`${k} ${a}`, ray(a)); };
  const round = Array.from({ length: 12 }, (_, i) => i * 30);
  for (const k of ['T10', 'T11', 'T12', 'L1', 'L2', 'L3', 'L4', 'L5']) ring(`${k} skin`, deep([x0, levels[k].body[1]]), [1, 0, 0], [0, 0, 1], round);
  for (const k of ['T2', 'T4', 'T6', 'T8']) { const y = levels[k].body[1]; put(`${k} back`, solid.outer([x0, y, 0], 2, -1)); if (k !== 'T2') put(`${k} chest`, solid.outer([x0, y, 0], 2, 1)); for (const s of [-1, 1]) put(`${k} back ${s}`, solid.outer([x0 + s * wide * .4, y, 0], 2, -1)); }
  for (const k of ['C3', 'C5']) ring(`${k} skin`, deep([x0, levels[k].body[1]]), [1, 0, 0], [0, 0, 1], round);
  const e = mean(all(g.eyes.pos).filter(p => p[0] > x0)), f = mean(all(g.eyes.pos).filter(p => p[0] < x0)), brow = (e[1] + f[1]) / 2; put('eye L', e); put('eye R', f); ring('head skin', deep([x0, brow + .035]), [1, 0, 0], [0, 0, 1], round);
  put('crown', most(all(solid.pos).filter(p => Math.abs(p[0] - x0) < .02), p => p[1])); if (g.hyoid.pos.length) put('hyoid', most(all(g.hyoid.pos), p => p[2])); put('nose', most(all(solid.pos).filter(p => Math.abs(p[0] - x0) < .015 && p[1] < brow && p[1] > brow - .07), p => p[2]));
  for (const S of ['Left', 'Right']) { const h = all(g[`${S} hip`].pos), s = S === 'Left' ? 1 : -1, y = h.map(p => p[1]), low = Math.min(...y), high = Math.max(...y); put(`${S} crest`, most(h, p => p[1])); put(`${S} asis`, most(h.filter(p => p[1] > low + (high - low) * .6), p => p[2])); put(`${S} sit bone`, most(h, p => -p[1])); put(`${S} pubis`, most(h.filter(p => Math.abs(p[0] - x0) < .02), p => p[2])); put(`${S} hip side`, most(h, p => p[0] * s));
    const l = all(g[`${S} lung`].pos); put(`${S} lung top`, most(l, p => p[1])); }
  // The palms face forward in all three bodies, so "outwards" at elbow and wrist is taken in the frontal plane: depth at the edge of an arm is too uncertain to turn it by.
  // Joints of the arm, then rings along it. Each joint is {x, y}, in the middle between front and back skin.
  for (const S of ['Left', 'Right']) {
    const j = joints[S], c = Object.fromEntries(Object.entries(j).map(([k, p]) => [k, deep(p)])); for (const k in j) for (const [w, s] of [['front', 1], ['back', -1]]) if (!/shoulder|epi|styloid/i.test(k) && !(s < 0 && /clavicle/.test(k))) put(`${S} ${k} ${w}`, solid.outer([j[k][0], j[k][1], 0], 2, s));
    const elbow = mid(c.lateralEpi, c.medialEpi), wrist = mid(c.radialStyloid, c.ulnarStyloid), across = (a, b, axis) => { const d = [a[0] - b[0], a[1] - b[1], 0], k = dot(d, axis); return unit(add(d, axis, -k)); }, ax1 = unit(sub(elbow, c.shoulder)), ax2 = unit(sub(wrist, elbow)), u1 = across(c.lateralEpi, c.medialEpi, ax2), u2 = across(c.radialStyloid, c.ulnarStyloid, ax2);
    for (const t of [.45, .6, .75, .9]) { const u = across(c.lateralEpi, c.medialEpi, ax1); ring(`${S} upper arm ${t}`, mid(c.shoulder, elbow, t), u, cross(u, ax1).map(v => v * (cross(u, ax1)[2] < 0 ? -1 : 1)), round, .075); }
    for (const t of [0, .15, .3, .45, .6, .75, .9, 1]) { const u = across(mid(u1, u2, t), [0, 0, 0], ax2), w = cross(u, ax2); ring(`${S} forearm ${t}`, mid(elbow, wrist, t), u, w[2] < 0 ? w.map(v => -v) : w, round, .065); }
  }
  return out;
}
const vertebra = m => { const p = all(m.pos), z = p.map(q => q[2]), f = Math.max(...z), b = Math.min(...z), body = mean(p.filter(q => q[2] > f - (f - b) * .4)); return { body, tip: most(p, q => -q[2]), left: most(p, q => q[0]), right: most(p, q => -q[0]) }; };
function sourcePlaces(src) {
  const g = src.guide, levels = {}; for (const k in g) if (/^[CTL]\d+$/.test(k)) levels[k] = vertebra(g[k]);
  const joints = {}; for (const S of ['Left', 'Right']) { const s = S === 'Left' ? 1 : -1, b = k => all(g[`${S} ${k}`].pos), end = (k, up, d) => { const p = b(k), y = most(p, q => q[1] * up)[1]; return p.filter(q => Math.abs(q[1] - y) < d); }, h = end('humerus', -1, .03);
    joints[S] = { shoulder: mean(end('humerus', 1, .035)), lateralEpi: most(h, q => q[0] * s), medialEpi: most(h, q => -q[0] * s), radialStyloid: most(end('radius', -1, .015), q => q[0] * s), ulnarStyloid: most(end('ulna', -1, .015), q => -q[0] * s), acromion: most(b('clavicle'), q => q[0] * s), clavicleEnd: mean(b('clavicle').filter(q => Math.abs(q[0]) < .03)), clavicleMiddle: mean(b('clavicle').filter(q => Math.abs(Math.abs(q[0]) - .08) < .006)), thumbBase: mean(end('mc1', 1, .006)), thumbKnuckle: mean(end('mc1', -1, .008)), thumbTip: mean(end('dp1', -1, .006)),
      ...Object.fromEntries([2, 3, 4, 5].flatMap(i => [[`knuckle${i}`, mean(end(`mc${i}`, -1, .008))], [`middle${i}`, mean(end(`pp${i}`, -1, .006))], [`tip${i}`, mean(end(`dp${i}`, -1, .006))]])) }; }
  return places(new Solid(g.skin.pos, g.skin.idx), g, 0, joints, levels);
}
function appPlaces(body) {
  const { g, sex, flatSolid } = body, m = marks[sex], x0 = CENTRE[sex], levels = {}; for (const k in g) if (/^[CTL]\d+$/.test(k)) levels[k] = vertebra(g[k]);
  // Six lumbar vertebrae against five: spread the five evenly over the six, so the last one still meets the sacrum.
  if (levels.L6) { const six = [1, 2, 3, 4, 5, 6].map(i => levels[`L${i}`]); delete levels.L6; for (let i = 0; i < 5; i++) { const t = i * 1.25, a = Math.min(4, Math.floor(t)); levels[`L${i + 1}`] = Object.fromEntries(Object.keys(six[0]).map(e => [e, mid(six[a][e], six[a + 1][e], t - a)])); } }
  const joints = {}; for (const S of ['Left', 'Right']) { const q = id => m[id][S[0]], s = S === 'Left' ? 1 : -1; joints[S] = { shoulder: [(q('ac')[0] * 2 + q('subacromial')[0]) / 3, q('subacromial')[1] - .005], lateralEpi: q('lat-epi'), medialEpi: q('med-epi'), radialStyloid: q('radial-styloid'), ulnarStyloid: q('ulnar-styloid'), acromion: q('ac'), clavicleEnd: q('sc'), clavicleMiddle: q('clavicle'), thumbBase: q('thumb-cmc'), thumbKnuckle: q('thumb-mcp'), thumbTip: q('thumb-tip'),
    ...Object.fromEntries([2, 3, 4, 5].flatMap(i => [[`knuckle${i}`, q(`mcp${i}`)], [`middle${i}`, q(`pip${i}`)], [`tip${i}`, q(`tip${i}`)]])) }; }
  return places(flatSolid, g, x0, joints, levels);
}

/** The outside of the source's skin, which is a shell with an inner wall. */
function outside(m) { const w = weld(m, 1e5), wide = p => p.reduce((b, i) => Math.max(b, w.pos[i * 3]), -9); return compact({ pos: w.pos, idx: new Uint32Array(pieces(w).sort((a, b) => wide(b) - wide(a))[0]) }); }
/** A part drawn as one shape for both sides, cut into left and right by its loose pieces. */
function halves(m) { const w = weld(m), side = { Left: [], Right: [] }; for (const p of pieces(w)) { let x = 0; for (const i of p) x += w.pos[i * 3]; side[x > 0 ? 'Left' : 'Right'].push(...p); } return Object.entries(side).map(([s, idx]) => ({ ...m, side: s, ...compact({ pos: w.pos, idx: new Uint32Array(idx) }) })); }

/**
 * The flat tendons of the side muscles run over the rectus abdominis, and those of the latissimus and the serratus posterior inferior over the lower back. They are drawn as part of those muscles, which would hide
 * the muscle that is really there and name the wrong one first. So they are cut away: at every height, inside the outer edge of what they cover.
 */
function trim(muscles, waist) {
  const edge = list => { const e = new Map(); for (const m of list) for (let i = 0; i < m.pos.length; i += 3) { const k = Math.round(m.pos[i + 1] / .006); e.set(k, Math.max(e.get(k) || 0, Math.abs(m.pos[i]))); } return y => { const k = Math.round(y / .006); return Math.max(e.get(k) || 0, Math.min(e.get(k - 1) || 0, e.get(k + 1) || 0)); }; };
  const cut = (m, gone) => ({ ...m, ...(() => { const idx = []; for (let i = 0; i < m.idx.length; i += 3) { const c = mean([0, 1, 2].map(e => at(m.pos, m.idx[i + e]))); if (!gone(c)) idx.push(m.idx[i], m.idx[i + 1], m.idx[i + 2]); } return { pos: m.pos, idx }; })() });
  return muscles.map(m => { const same = re => muscles.filter(o => o.side === m.side && re.test(o.name)); if (/oblique$|^transversus abdominis/.test(m.name)) { const e = edge(same(/^rectus abdominis/)); return cut(m, ([x, y, z]) => z > .09 && Math.abs(x) < e(y) + .001); } if (m.name === 'latissimus dorsi') { const e = edge(same(/erector spinae|multifidus/)); return cut(m, ([x, y]) => y < waist && Math.abs(x) < e(y)); } if (m.name === 'serratus posterior inferior') { const e = edge(same(/erector spinae/)); return cut(m, ([x, y]) => Math.abs(x) < e(y) * .8); } return m; });
}
const SHEET = /oblique|intercostal|transversus abd|latissimus|diaphragm|serratus|platysma/;
const upperSource = () => cached('upper-source', () => {
  const s = fails(bodyParts), guide = {}; for (const k in s.guide) guide[k] = k === 'skin' ? lighten(outside(s.guide.skin), .0004, 60000) : lighten(s.guide[k], .0003, 6000);
  const muscles = trim(s.muscles, mean(all(s.guide.T12.pos))[1]).flatMap(m => m.side || WHOLE.has(m.name) ? [m] : halves(m)).map(m => ({ name: m.name, side: m.side, ...lighten(m, .0005, SHEET.test(m.name) ? 5200 : 2600) })); return { guide, muscles };
});
const lowerSource = sex => cached(`lower-source-${sex}`, () => { const s = fails(() => denver(sex)); return { guide: Object.fromEntries(Object.entries(s.guide).map(([k, m]) => [k, lighten(m, .0003, 8000)])), muscles: s.muscles.map(m => ({ name: m.name, side: m.side, ...lighten(m, .0005, 2600) })) }; });

// Little crosses all through the source body. After bending, the volume they span says how much the space there was squeezed or stretched; below zero it folded over.
const probe = skin => { const s = new Solid(skin.pos, skin.idx), out = [], h = .002; for (let x = -.33; x < .33; x += .012) for (let y = .8; y < 1.64; y += .012) for (let z = -.05; z < .24; z += .012) if (s.inside([x, y, z])) out.push(x, y, z, x + h, y, z, x, y + h, z, x, y, z + h); return { pos: new Float32Array(out) }; };
const stretch = pos => { const v = []; for (let i = 0; i < pos.length / 3; i += 4) { const [a, b, c, d] = [0, 1, 2, 3].map(k => at(pos, i + k)); v.push(dot(sub(b, a), cross(sub(c, a), sub(d, a))) / .002 ** 3); } v.sort((a, b) => a - b); const q = k => +v[Math.floor((v.length - 1) * k)].toFixed(2); return { n: v.length, folded: v.filter(x => x <= 0).length, least: q(0), p1: q(.01), median: q(.5), p99: q(.99) }; };

/** Bend the upper body: first by matching places, then again and again a little closer to the skin, spine, pelvis and lungs of the body. */
function fitUpper(src, body) {
  const A = sourcePlaces(src), B = appPlaces(body), keys = Object.keys(A).filter(k => B[k]), bend = spline(keys.map(k => [A[k], B[k]]), .004), { g, sex } = body, wide = sex === 'female';
  const probes = probe(src.guide.skin), shapes = { probes, ...src.guide, ...Object.fromEntries(src.muscles.map((m, i) => [`m${i}`, m])) }, sizes = Object.entries(shapes).map(([k, m]) => [k, m.pos.length]), P = new Float32Array(sizes.reduce((s, [, n]) => s + n, 0)), part = {}; let o = 0;
  for (const [k, n] of sizes) { part[k] = P.subarray(o, o + n); for (let i = 0; i < n; i += 3) part[k].set(bend(Array.from(shapes[k].pos.subarray(i, i + 3))), i); o += n; }
  const S = body.flat, skin = new Points(S, .008), N = body.flatNormal, idx = src.guide.skin.idx, use = thin(part.skin, .006).filter(i => src.guide.skin.pos[i * 3 + 1] > .62);
  const inner = [...Object.keys(g).filter(k => /^[CT]\d+$/.test(k) || (!wide && /^L\d$/.test(k)) || k === 'sacrum' || / (hip|lung)$/.test(k))].map(k => ({ k, grid: new Points(g[k].pos, .008), use: thin(part[k], .006), w: / lung/.test(k) ? .7 : 1.4 }));
  const L = wide ? ['L1', 'L2', 'L3', 'L4', 'L5'] : [];
  const spots = L.flatMap(k => { const v = vertebra(src.guide[k]), P0 = all(src.guide[k].pos); return ['tip', 'left', 'right'].map(e => ({ k, i: P0.findIndex(p => p.every((x, a) => x === v[e][a])), to: B[`${k} ${e}`] })); });
  for (const [s, reach] of [[.06, .06], [.05, .05], [.04, .04], [.04, .03], [.03, .03], [.03, .025], [.024, .02], [.022, .02], [.02, .015], [.02, .015]]) {
    const n = normals(part.skin, idx), from = [], move = [], weight = [], pull = (p, q, w) => { from.push(...p); move.push(...sub(q, p)); weight.push(w); };
    for (const i of use) { const p = at(part.skin, i), m = at(n, i); const j = skin.closest(p, reach, c => N[c * 3] * m[0] + N[c * 3 + 1] * m[1] + N[c * 3 + 2] * m[2] > .55); if (j < 0) continue; const v = at(N, j), d = dot(sub(at(S, j), p), v), q = add(p, v, d); pull(p, Math.hypot(...sub(q, at(S, j))) < .008 ? q : at(S, j), 1); }
    for (const t of inner) for (const i of t.use) { const p = at(part[t.k], i), j = t.grid.closest(p, reach); if (j >= 0) pull(p, at(t.grid.pos, j), t.w); }
    for (const t of spots) pull(at(part[t.k], t.i), t.to, 3);
    follow(P, from, move, weight, s);
  }
  const done = {}; for (const [k] of sizes) done[k] = Float32Array.from(part[k]); return { guide: Object.fromEntries(Object.keys(src.guide).map(k => [k, { pos: done[k], idx: src.guide[k].idx }])), muscles: src.muscles.map((m, i) => ({ ...m, pos: done[`m${i}`] })), places: keys.length, stretch: stretch(done.probes) };
}

/** Hips and legs: lay each bone on the app's bone, then let every muscle corner follow the bones nearest to it. */
function fitLower(src, body) {
  const f = {}, bones = {}, size = {}; for (const S of ['Left', 'Right']) {
    const G = k => src.guide[`${S} ${k}`], T = k => body.g[`${S} ${k}`], ends = m => { const p = all(m.pos), y = p.map(q => q[1]), hi = Math.max(...y), lo = Math.min(...y), d = (hi - lo) * .12; return [mean(p.filter(q => q[1] > hi - d)), mean(p.filter(q => q[1] < lo + d)), mean(p.filter(q => Math.abs(q[1] - (hi + lo) / 2) < d))]; };
    // Lay the ends on each other, then try a few turns around the long axis and keep the closest fit.
    const first = k => { const a = ends(G(k)), b = ends(T(k)), u = unit(sub(b[0], b[1])), base = rigid(a.slice(0, 2), b.slice(0, 2)), spin = r => q => { const v = sub(q, b[2]), c = Math.cos(r), n = Math.sin(r); return add(add(add(b[2], v, c), cross(u, v), n), u, dot(u, v) * (1 - c)); }, to = new Points(T(k).pos, .008), probe = thin(G(k).pos, .012).map(i => at(G(k).pos, i));
      let best = null; for (let r = 0; r < 24; r++) { const go = settle(G(k).pos, T(k).pos, q => spin(r * Math.PI / 12)(base(q)), false, 6), e = probe.reduce((s, q) => { const v = go(q), j = to.closest(v, .3); return s + Math.min(.05, Math.hypot(...sub(v, at(to.pos, j)))); }, 0); if (!best || e < best.e) best = { e, go }; } return best.go; };
    for (const k of ['pelvis', 'femur', 'tibia', 'patella']) f[`${S} ${k}`] = settle(G(k).pos, T(k).pos, first(k)); f[`${S} fibula`] = settle(G('fibula').pos, T('fibula').pos, f[`${S} tibia`]);
    for (const k of ['pelvis', 'femur', 'tibia', 'patella', 'fibula']) { bones[`${S} ${k}`] = { pos: Float32Array.from(all(G(k).pos).flatMap(f[`${S} ${k}`])), idx: G(k).idx }; size[`${S} ${k}`] = settle(G(k).pos, T(k).pos, f[`${S} ${k}`], true, 15).size; }
  }
  const near = Object.fromEntries(Object.keys(f).map(k => { const p = src.guide[k].pos; return [k, new Points(Float32Array.from(thin(p, .006).flatMap(i => at(p, i))), .02)]; }));
  const muscles = src.muscles.map(m => { const pos = new Float32Array(m.pos.length), keys = ['pelvis', 'femur', 'tibia', 'fibula'].map(k => `${m.side} ${k}`); for (let i = 0; i < pos.length; i += 3) { const p = Array.from(m.pos.subarray(i, i + 3)); let w = 0, o = [0, 0, 0]; for (const k of keys) { const j = near[k].closest(p, 2), d = Math.hypot(...sub(p, at(near[k].pos, j))), g = 1 / (d + .012) ** 3; w += g; o = add(o, f[k](p), g); } pos.set(o.map(v => v / w), i); } return { ...m, pos }; });
  return { guide: bones, muscles, size };
}

/** Move whatever pokes out to just under the skin, together with its surroundings so the shape stays smooth. Returns how many corners were out before. */
function tuck(muscles, body, under) {
  const skin = new Points(body.g.skin.pos, .008), N = body.normal; let out = 0, n = 0;
  for (const m of muscles) { const P = m.pos; for (let i = 0; i < P.length; i += 3) { n++; if (!body.solid.inside([P[i], P[i + 1], P[i + 2]])) out++; }
    for (let r = 0; r < 14; r++) { const from = [], move = [], w = []; for (let i = 0; i < P.length; i += 3) { const p = [P[i], P[i + 1], P[i + 2]], j = skin.closest(p, .05); if (j < 0) continue; const v = at(N, j), d = dot(sub(p, at(skin.pos, j)), v); if (d > -under) { from.push(...p); move.push(...v.map(x => x * (-under - .0004 - d))); w.push(1); } }
      if (!from.length) break; if (r < 9) follow(P, from, move, w, .006, 1.1); else for (let i = 0, k = 0; k < w.length; k++) { while (P[i] !== Math.fround(from[k * 3]) || P[i + 1] !== Math.fround(from[k * 3 + 1])) i += 3; for (let a = 0; a < 3; a++) P[i + a] += move[k * 3 + a]; i += 3; } } }
  return { out, n };
}

/* ── how well it fits ── */
const gap = (a, b, step = .004) => { const g = new Points(b, .008), d = []; for (const i of thin(a, step)) { const p = at(a, i), j = g.closest(p, .2); if (j >= 0) d.push(Math.hypot(...sub(p, at(b, j)))); } return d; };
function report(sex, body, up, low, tucked) {
  const g = body.g, U = up.guide, centre = m => { let w = 0, c = [0, 0, 0]; const i = m.idx; for (let t = 0; t < i.length; t += 3) { const [a, b, d] = [0, 1, 2].map(e => at(m.pos, i[t + e])), k = Math.hypot(...cross(sub(b, a), sub(d, a))); w += k; c = add(c, add(add(a, b), d), k / 3); } return c.map(v => v / w); }, shift = k => +(Math.hypot(...sub(centre(U[k]), centre(g[k]))) * 1e3).toFixed(1), r = { places: up.places, stretch: up.stretch, spine: {}, organs: {}, bones: {}, tucked };
  for (const k of Object.keys(U)) if (/^[CT]\d+$/.test(k) || (sex === 'male' && /^L\d$/.test(k)) || k === 'sacrum') r.spine[k] = { ...spread(gap(U[k].pos, g[k].pos)), centre: shift(k) };
  for (const k of ['Left lung', 'Right lung', 'heart', 'liver', 'Left kidney', 'Right kidney', 'Left hip', 'Right hip']) r.organs[k] = { ...spread(gap(U[k].pos, g[k].pos)), centre: shift(k) };
  const near = new Points(body.flat, .008), region = {}; for (const i of thin(U.skin.pos, .008)) { const p = at(U.skin.pos, i), j = near.closest(p, .2); if (j < 0 || p[1] < .1) continue; const d = Math.abs(dot(sub(p, at(body.flat, j)), at(body.flatNormal, j))), k = describe(at(g.skin.pos, j), at(body.normal, j), sex, marks[sex]).region; (region[k] ??= []).push(d); } r.skin = Object.fromEntries(Object.entries(region).map(([k, v]) => [k, spread(v)]));
  for (const k in low.guide) r.bones[k] = { ...spread(gap(g[k].pos, low.guide[k].pos)), size: +low.size[k].toFixed(3) };
  return r;
}

/* ── what a tap finds ── */
// How deep to look, by region (metres). Bone and organs end the search too.
const DEPTH = { head: .03, neck: .05, shoulder: .05, arm: .05, elbow: .03, forearm: .035, hand: .018, chest: .05, 'upper back': .06, abdomen: .07, 'lower back': .08, hip: .1, thigh: .075, knee: .035, 'lower leg': .055 };
const REACH = { hand: .006, head: .01, neck: .011, forearm: .006, elbow: .007, 'lower leg': .012 };
// No muscle bellies there, only tendons: fingertips get no names. Feet get none either, because no foot muscles are fitted.
const NONE = /^(pip|tip|thumb-tip)/;
// A wrong muscle is worse than none. Around these places the fit is the least sure, so names are kept only when they agree with what the place itself is known for:
// one of the muscles found (some) or the outermost one (first) must be among these. Otherwise nothing is named there.
const AGREE = { 'jaw-angle': ['first', /masseter|platysma/], scm: ['some', /sternocleidomastoid/], axilla: ['first', /serratus anterior|latissimus|pectoralis|teres major|coracobrachialis/], nipple: ['some', /pectoralis major/], mcl5: ['some', /pectoralis major|intercostals/],
  'lat-epi': ['some', /^extensor/], 'med-epi': ['some', /pronator teres|^flexor|palmaris/], 'cubital-tunnel': ['some', /flexor carpi ulnaris/], 'radial-head': ['some', /supinator|^extensor/], 'radial-styloid': ['some', /abductor pollicis longus|extensor pollicis brevis/], 'ulnar-styloid': ['some', /extensor carpi ulnaris/], snuffbox: ['first', /pollicis (longus|brevis)|carpi radialis/],
  'thumb-cmc': ['first', /pollicis/], thenar: ['first', /abductor pollicis brevis|flexor pollicis brevis|opponens pollicis/], adductors: ['first', /adductor|gracilis|pectineus/], deltoid: ['first', /deltoid/], ceo: ['some', /^extensor/], cfo: ['some', /pronator teres|flexor carpi radialis/], olecranon: ['first', /triceps/], fcr: ['some', /flexor carpi radialis/], fcu: ['some', /flexor carpi ulnaris/], 'volar-wrist': ['first', /^flexor|palmaris/], 'carpal-tunnel': ['first', /^flexor (digitorum|carpi|pollicis longus)|palmaris/], pisiform: ['some', /flexor carpi ulnaris|digiti minimi/], hamate: ['first', /digiti minimi/],
  lister: ['some', /extensor pollicis longus|extensor carpi radialis/], scapholunate: ['some', /extensor (carpi radialis|digitorum|indicis|pollicis longus)/], druj: ['some', /digiti minimi|extensor carpi ulnaris/], 'first-comp': ['some', /abductor pollicis longus|extensor pollicis brevis/], tfcc: ['some', /extensor carpi ulnaris/], ecu: ['some', /extensor carpi ulnaris/], mc5: ['first', /^extensor|interossei/],
  'fib-neck': ['some', /fibularis/], 'ham-med': ['some', /semitendinosus|semimembranosus|gracilis/], 'ham-lat': ['some', /biceps femoris/], peroneals: ['some', /fibularis/], 'fib-head': ['some', /fibularis|biceps femoris/], shin: ['first', /tibialis anterior/], 'lat-calf': ['some', /gastrocnemius/] };
/** For each corner of the detailed skin: the muscles straight in from it, outermost first. */
function names(sex, body, muscles, stops) {
  const skin = body.g.skin, N = body.normal, CELL = .008, grid = new Map(), tri = [], own = [], list = [...new Set(muscles.map(m => m.name))], key = (x, y, z) => ((x + 512) * 1024 + y + 512) * 1024 + z + 512, cell = v => Math.floor(v / CELL);
  const put = (m, id) => { for (let i = 0; i < m.idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map(e => at(m.pos, m.idx[i + e])), lo = [0, 1, 2].map(k => cell(Math.min(a[k], b[k], c[k]))), hi = [0, 1, 2].map(k => cell(Math.max(a[k], b[k], c[k]))); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(tri.length); } tri.push([a, sub(b, a), sub(c, a)]); own.push(id); } };
  for (const m of muscles) put(m, list.indexOf(m.name)); for (const m of stops) put(m, -1);
  /** Muscles along one line, nearest first, up to the first bone or organ. */
  const line = (o, d, far) => { const cells = new Set(), tried = new Set(), hit = new Map(); let stop = far; for (let s = 0; s <= far; s += .003) { const c = [0, 1, 2].map(a => cell(o[a] + d[a] * s)); for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (Math.abs(x) + Math.abs(y) + Math.abs(z) < 2) cells.add(key(c[0] + x, c[1] + y, c[2] + z)); }
    for (const k of cells) for (const i of grid.get(k) || []) { if (tried.has(i)) continue; tried.add(i); const [a, e1, e2] = tri[i], h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-14) continue; const s = sub(o, a), u = dot(s, h) / det; if (u < 0 || u > 1) continue; const q = cross(s, e1), v = dot(d, q) / det; if (v < 0 || u + v > 1) continue; const t = dot(e2, q) / det; if (t < -.001 || t > far) continue; if (own[i] < 0) stop = Math.min(stop, t); else if (!(hit.get(own[i]) <= t)) hit.set(own[i], t); }
    return [...hit].filter(h => h[1] <= stop + .001).sort((a, b) => a[1] - b[1]); };
  // Straight in means square to the skin around the spot, not to one wrinkle or crease. Under a breast it starts from the chest wall.
  const S = body.flat, M = body.flatNormal, some = thin(S, .006), around = new Points(Float32Array.from(some.flatMap(i => at(S, i))), .012), inward = (p, m, r) => { let o = [0, 0, 0]; around.near(p, r, j => { const q = at(M, some[j]); if (dot(q, m) > .2) o = add(o, q); }); return Math.hypot(...o) ? unit(o) : m; };
  const n = skin.pos.length / 3, lists = [[]], found = new Map([['', 0]]), ids = new Uint16Array(n), held = {}; let named = 0;
  for (let i = 0; i < n; i++) {
    const p = at(skin.pos, i), nn = at(N, i), d = describe(p, nn, sex, marks[sex]), far = DEPTH[d.region]; if (!far || NONE.test(d.id)) continue;
    const o = at(S, i), dir = inward(o, at(M, i), d.region === 'hand' ? .007 : /head|elbow|forearm|neck/.test(d.region) ? .014 : .025).map(v => -v), side = unit(cross(dir, Math.abs(dir[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), up = cross(side, dir), r = REACH[d.region] || .008;
    // The line itself decides what is outermost; eight lines around it add what it only just misses. The fit is no better than that, and neither is a fingertip.
    const main = line(o, dir, far), votes = new Map(); for (let e = 0; e < 8; e++) for (const [m, t] of line(add(add(o, side, r * Math.cos(e * Math.PI / 4)), up, r * Math.sin(e * Math.PI / 4)), dir, far)) { const v = votes.get(m) || [0, 0]; v[0]++; v[1] += t; votes.set(m, v); }
    const extra = [...votes].filter(([m, v]) => v[0] > 2 && !main.some(h => h[0] === m)).map(([m, v]) => [m, v[1] / v[0]]), first = main.shift(), out = [...(first ? [first] : []), ...[...main, ...extra].sort((a, b) => a[1] - b[1])].slice(0, 7).map(h => h[0]), k = out.join(), rule = AGREE[d.id];
    if (!out.length) continue; if (rule && !(rule[0] === 'first' ? out.slice(0, 1) : out).some(m => rule[1].test(list[m]))) { held[d.id] = (held[d.id] || 0) + 1; continue; } named++;
    if (!found.has(k)) { found.set(k, lists.length); lists.push(out); } ids[i] = found.get(k);
  }
  return { list, lists, ids, counts: { corners: n, named, held } };
}

export { names, outside, lighten, compact, sourcePlaces, appPlaces, app, upperSource, lowerSource, fitUpper, fitLower, tuck, report, cached, join, CACHE, SEXES, marks };
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const upper = upperSource(), lower = Object.fromEntries(SEXES.map(s => [s, lowerSource(s)])); console.log('sources:', upper.muscles.length, 'parts,', upper.muscles.reduce((s, m) => s + m.idx.length / 3, 0), 'triangles;', SEXES.map(s => `${s} legs ${lower[s].muscles.reduce((t, m) => t + m.idx.length / 3, 0)}`).join(', '));
  const fit = {}; for (const sex of SEXES) {
    const body = app(sex), up = cached(`upper-${sex}`, () => fitUpper(upper, body)), low = cached(`lower-${sex}`, () => fitLower(lower[sex], body)), muscles = [...up.muscles, ...low.muscles].map(m => ({ ...m, pos: Float32Array.from(m.pos) }));
    const tucked = tuck(muscles, body, .0012), g = body.g, box = m => { const min = [9, 9, 9], max = [-9, -9, -9]; m.pos.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3], v); max[i % 3] = Math.max(max[i % 3], v); }); return { min: min.map(v => Math.floor(v * 1e5) / 1e5), max: max.map(v => Math.ceil(v * 1e5) / 1e5) }; }; // rounded outwards, so no corner falls outside its box
    const parts = muscles.map(m => ({ layer: 'muscles', name: `${m.side} ${m.name}`.trim().replace(/^./, c => c.toUpperCase()), ...box(m), ...compact(m) })).sort((a, b) => a.name.localeCompare(b.name)), file = pack({ sex }, parts); fs.writeFileSync(`models/${sex}-muscles.bin`, file);
    // Bones and organs end the search. Ribs don't: what lies between and under them still counts. The app has no skull, shoulder or arm bones, so those come from the fitted source.
    const stops = [...body.bones.filter(p => p.layer === 'bones' && !/Hyoid/.test(p.name)), ...body.organs.filter(p => !/Thymus|Larynx|Trachea|eye|tonsil|testis|vas def/.test(p.name)), ...Object.entries(up.guide).filter(([k]) => /skull|scapula|humerus|radius|ulna|sternum|clavicle| mc\d/.test(k)).map(([, m]) => m)];
    const t = names(sex, body, muscles, stops), head = Buffer.from(JSON.stringify({ sex, names: t.list, lists: t.lists, parts: parts.map(p => p.name) })), len = Buffer.alloc(4), n = t.ids.length, low8 = Buffer.alloc(n * 2); len.writeUInt32LE(head.length); t.ids.forEach((v, i) => { low8[i] = v; low8[n + i] = v >> 8; }); const nb = Buffer.concat([len, head, low8]); fs.writeFileSync(`models/${sex}-musclenames.bin`, nb);
    fit[sex] = { ...report(sex, body, up, low, tucked), names: t.counts }; console.log(`${sex}: ${parts.length} muscles, ${parts.reduce((k, p) => k + p.idx.length / 3, 0)} triangles, ${(file.length / 1e6).toFixed(2)} MB, ${(gzipSync(file).length / 1e6).toFixed(2)} MB zipped; names ${t.lists.length} lists, ${(nb.length / 1e3).toFixed(0)} KB, ${(gzipSync(nb).length / 1e3).toFixed(0)} KB zipped; ${tucked.out} of ${tucked.n} corners were outside the skin before tucking; withheld ${JSON.stringify(t.counts)}`); fs.writeFileSync(path.join(CACHE, `report-${sex}.json`), JSON.stringify(fit[sex], null, 1));
  }
}
