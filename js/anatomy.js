// Turns a point on the skin into clinical words. No drawing in here, so it can be tested on its own.
import { LANDMARKS } from './landmarks.js';
export { REGIONS } from './landmarks.js';

export const BY_ID = Object.fromEntries(LANDMARKS.map(l => [l.id, l]));
export const MIDLINE = { male: -.003, female: -.013 };
export const REGION_LABEL = { arm: 'upper arm', hand: 'hand and wrist', hip: 'hip and pelvis', foot: 'ankle and foot' };
export const label = r => REGION_LABEL[r] || r;
export const cap = s => s && s[0].toUpperCase() + s.slice(1);
const SIDE = { R: 'right', L: 'left', M: '' };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a);

export const sideOf = (x, sex) => x - MIDLINE[sex] > 0 ? 'L' : 'R';
/** How far from a landmark still counts as "over" it, in metres. */
const near = r => ({ hand: .009, head: .014, foot: .014, elbow: .016, neck: .016 })[r] || .02;

/** The closest landmark, preferring ones on the same face of the body. */
export function nearest(p, n, sex, marks) {
  const side = sideOf(p[0], sex); let best = null;
  for (const id in marks) for (const k in marks[id]) {
    if (k !== 'M' && k !== side) continue;
    const q = marks[id][k], d = len(sub(p, q)), facing = 1 - (n[0] * q[3] + n[1] * q[4] + n[2] * q[5]), score = d + facing * (['hand', 'elbow', 'forearm'].includes(BY_ID[id].region) ? .02 : .035);
    if (!best || score < best.score) best = { id, k, d, score, at: q };
  }
  return { ...best, side };
}
const unit = v => { const l = len(v) || 1; return v.map(x => x / l); };

/** Direction words from landmark to point, using the terms that belong to that part of the body. */
function direction(v, hit, sex, marks) {
  const r = BY_ID[hit.id].region, out = hit.side === 'L' ? 1 : -1, arm = ['arm', 'elbow', 'forearm', 'hand'].includes(r);
  let axes;
  if (arm) {
    const a = marks[r === 'hand' ? 'volar-wrist' : 'subacromial'][hit.side], b = marks[r === 'hand' ? 'tip3' : 'volar-wrist'][hit.side];
    const down = unit([b[0] - a[0], b[1] - a[1], 0]), lat = [-down[1] * out, down[0] * out, 0];
    axes = [[down, 'distal', 'proximal'], [lat, r === 'hand' ? 'radial' : 'lateral', r === 'hand' ? 'ulnar' : 'medial'], [[0, 0, 1], r === 'hand' || r === 'forearm' ? 'volar' : 'anterior', r === 'hand' || r === 'forearm' ? 'dorsal' : 'posterior']];
  } else {
    const leg = ['thigh', 'knee', 'lower leg'].includes(r);
    axes = [[[0, -1, 0], leg ? 'distal' : 'inferior', leg ? 'proximal' : 'superior'],
      [[out, 0, 0], hit.k === 'M' ? `${SIDE[hit.side]}` : 'lateral', hit.k === 'M' ? `${SIDE[hit.side]}` : 'medial'], [[0, 0, 1], 'anterior', 'posterior']];
  }
  const parts = axes.map(([a, plus, minus]) => { const c = dot(v, a); return [Math.abs(c), c > 0 ? plus : minus]; }).sort((a, b) => b[0] - a[0]);
  const words = parts.filter((q, i) => i < 2 && q[0] > parts[0][0] * .42).map(q => q[1]);
  const lr = words.find(w => w === 'left' || w === 'right'), rest = words.filter(w => w !== lr);
  return rest.length ? `${rest.join(' and ')} to${lr ? ` and to the ${lr} of` : ''}` : `to the ${lr} of`;
}

/** Everything the panel says about a point. */
export function describe(p, n, sex, marks) {
  const hit = nearest(p, n, sex, marks), l = BY_ID[hit.id], over = hit.d <= near(l.region), s = SIDE[hit.side], midline = hit.k === 'M';
  const named = midline ? l.term : `${s} ${l.term}`, cm = Math.max(1, Math.round(hit.d * 100));
  const where = over ? `over the ${named}` : `about ${cm} cm ${direction(sub(p, hit.at), hit, sex, marks)} the ${named}`;
  const under = typeof l.under === 'string' ? l.under : l.under[hit.side] || l.under[sex] || l.under.M;
  return { id: hit.id, k: hit.k, side: midline && over ? 'M' : hit.side, region: l.region, over, title: cap(over ? named : `${midline ? '' : s + ' '}${label(l.region)}, near the ${l.term}`), where, under, dermatome: dermatome(p, n, sex, marks) };
}

/* ── Dermatomes: an approximate map after the usual ASIA key points ── */
const lerp = (y, table) => { // table: [y, level] from top to bottom
  if (y >= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) if (y >= table[i][0]) { const [a, la] = table[i - 1], [b, lb] = table[i]; return la + (a - y) / (a - b) * (lb - la); }
  return table.at(-1)[1];
};
const T = v => v < 13 ? `T${Math.max(2, Math.floor(v))}` : `L${Math.min(5, Math.floor(v) - 12)}`;
const cache = new WeakMap();
function anchors(sex, marks) {
  if (cache.has(marks)) return cache.get(marks);
  const y = id => marks[id].M?.[1] ?? marks[id].R[1], z = id => (marks[id].M ?? marks[id].R)[2];
  const a = { frontT: [[y('sc') - .025, 2], [y('nipple') + .02, 4], [y('xiphoid'), 6], [y('umbilicus') + .02, 10], [y('asis') - .02, 12], [y('inguinal') + .02, 13]],
    backT: [[y('c7') - .02, 2], [y('t4') - .02, 4], [y('t7') - .02, 7], [y('t10') - .02, 10], [y('l2'), 13.5], [y('l4'), 15.4], [y('l5'), 16.4], [y('si') - .02, 17.9]], y, z,
    arm: { x0: sex === 'male' ? .185 : .165, y0: sex === 'male' ? .44 : .39 } };
  cache.set(marks, a); return a;
}
export function onArm(p, sex, a) { const x = Math.abs(p[0] - MIDLINE[sex]); return p[1] < a.y('ac') && p[1] > -.09 && x > a.arm.x0 + Math.max(0, a.arm.y0 - p[1]) * .42; }
export function dermatome(p, n, sex, marks) {
  const a = anchors(sex, marks), side = sideOf(p[0], sex), x = Math.abs(p[0] - MIDLINE[sex]), [, y, z] = p, m = id => marks[id][side] || marks[id].M;
  // Head and neck
  if (x < .13 && y > (z > m('ear')[2] + .03 ? a.y('chin') - .012 : a.y('jaw-angle') - .005)) {
    if (z < m('ear')[2] + .002) return y > a.y('occiput') - .05 ? 'C2' : 'C3';
    if (y > a.y('eye') + .004 || (z < m('temple')[2] - .02 && y > a.y('temple') + .03)) return 'V1';
    if (y > a.y('upper-teeth') - .008 && z > m('tmj')[2] + .035 - (y - a.y('upper-teeth')) * -.2) return 'V2';
    return 'V3';
  }
  if (onArm(p, sex, a)) {
    const line = ['subacromial', 'cubital-fossa', 'volar-wrist', 'tip3'].map(id => m(id)), out = side === 'L' ? 1 : -1; let best;
    for (let i = 0; i < 3; i++) { const A = line[i], B = line[i + 1], dx = B[0] - A[0], dy = B[1] - A[1], t = Math.max(0, Math.min(1, ((p[0] - A[0]) * dx + (y - A[1]) * dy) / (dx * dx + dy * dy))), ex = p[0] - A[0] - dx * t, ey = y - A[1] - dy * t, d = Math.hypot(ex, ey);
      if (!best || d < best.d) best = { d, i, t, s: (ex * -dy + ey * dx) * out / Math.hypot(dx, dy) }; }
    if (best.i === 0) return best.s > -.012 ? 'C5' : best.t < .5 ? 'T2' : 'T1';
    if (best.i === 1) return n[2] < -.3 && Math.abs(best.s) < .014 ? 'C7' : best.s > 0 ? 'C6' : best.t > .6 ? 'C8' : 'T1';
    return best.s > .01 + .02 * best.t ? 'C6' : best.s < -.008 - .012 * best.t ? 'C8' : 'C7';
  }
  const crease = Math.min(a.y('asis'), a.y('pubis') - .02 + Math.max(0, x - .02) * .85); // the inguinal ligament, rising sideways
  const back = n[2] < 0 && z < a.z('gt');
  // Trunk
  if (y > crease || (back && y > a.y('ischial') + .02)) {
    if (y > a.y('sc') + .015 && n[1] < .97) return x < .06 && y > a.y('larynx') - .02 ? 'C3' : 'C4';
    if (y > a.y('sc') - .025 && !back) return 'C4';
    if (back && y < a.y('si') + .005) { const r = Math.hypot(x, (y - a.y('buttock') + .01) * .8); return r < .035 ? 'S4' : r < .062 ? 'S3' : y + x * .5 > a.y('buttock') + .08 ? 'L3' : 'S2'; }
    if (back && y > a.y('c7') - .02) return 'C4';
    const f = lerp(y, a.frontT), b = lerp(y + x * .22, a.backT), k = Math.max(0, Math.min(1, (z - a.z('t7')) / (a.z('epigastrium') - a.z('t7'))));
    return T(b + (f - b) * k);
  }
  // Legs
  const cx = x - Math.abs(m(y > a.y('patella') ? 'quad' : y > a.y('shin') ? 'patella' : 'shin')[0] - MIDLINE[sex]), knee = a.y('patella'), ankle = a.y('lat-mal');
  if (y < ankle + .01) {
    const heel = m('achilles-ins')[2] + .045, fx = x - Math.abs(m('great-toe')[0] - MIDLINE[sex]);
    if (n[0] * (side === 'L' ? 1 : -1) < -.45 && n[2] < .6 && z > heel - .04 && z < m('navicular')[2] + .01) return 'L4'; if (z < heel) return 'S1';
    return fx > .035 ? 'S1' : 'L5';
  }
  if (n[2] < -.35) return y > knee - .06 ? 'S2' : cx < -.01 ? 'S2' : 'S1';
  if (y > knee + .02) { const t = (a.y('groin') - y) / (a.y('groin') - knee); return y > crease - .035 ? 'L1' : t + cx * 1.5 < .58 ? 'L2' : 'L3'; }
  if (y > knee - .035) return cx > .03 ? 'L5' : cx < -.02 ? 'L3' : 'L4';
  return cx > .008 ? 'L5' : 'L4';
}
export const DERM_COLOR = d => { const g = d[0], k = +d.slice(1); // neighbours alternate in lightness so borders show
  const [h, s] = { V: [265, 42], C: [208, 62], T: [152, 42], L: [38, 74], S: [345, 58] }[g]; return [h + (k % 3) * 10 - 10, s, k % 2 ? 76 : 55]; };

/* ── Search ── */
/** Everyday and older names of muscles. */
const ALSO = [[/biceps femoris|semitendinosus|semimembranosus/, 'hamstrings'], [/rectus femoris|vastus/, 'quadriceps quads'], [/supraspinatus|infraspinatus|teres minor|subscapularis/, 'rotator cuff'], [/gastrocnemius|soleus/, 'calf triceps surae'], [/gluteus/, 'glutes buttock'], [/latissimus/, 'lats'], [/trapezius/, 'traps'], [/fibularis/, 'peroneus peroneal'], [/rectus abdominis/, 'abs'], [/iliacus|psoas/, 'iliopsoas hip flexor'], [/sternocleidomastoid/, 'scm'], [/adductor (longus|brevis|magnus)|gracilis|pectineus/, 'groin inner thigh']];
export function search(q, sex, parts) {
  const t = q.toLowerCase().split(/\s+/).filter(Boolean); if (!t.length) return [];
  const want = t.find(w => w === 'left' || w === 'right'), words = t.filter(w => w !== want), hits = [];
  for (const l of LANDMARKS) { if (l.sex && l.sex !== sex) continue; const term = l.term.toLowerCase(), all = `${term} ${l.also} ${l.region} ${label(l.region)} ${typeof l.under === 'string' ? l.under : Object.values(l.under).join(' ')}`.toLowerCase();
    if (!words.every(w => all.includes(w))) continue; const score = words.reduce((s, w) => s + (term.startsWith(w) ? 5 : term.includes(w) ? 3 : l.also.startsWith(w) ? 2.5 : l.also.includes(w) ? 2 : 0), 0);
    for (const k of l.mid ? ['M'] : want ? [want === 'left' ? 'L' : 'R'] : ['R', 'L']) hits.push({ kind: 'spot', id: l.id, k, text: cap(`${SIDE[k]} ${l.term}`.trim()), score }); }
  // A place to mark comes before a muscle to look at, unless only the muscle is called that.
  for (const p of parts) { const base = p.name.toLowerCase(), name = p.layer === 'muscles' ? `${base} ${ALSO.filter(a => a[0].test(base)).map(a => a[1]).join(' ')}` : base; if (p.layer !== 'skin' && t.every(w => name.includes(w))) hits.push({ kind: 'part', name: p.name, layer: p.layer, text: p.name, score: p.layer === 'muscles' ? (t.every(w => base.includes(w)) ? 1.6 : 1) : name.startsWith(t[0]) ? 3.5 : 1.5 }); }
  return hits.sort((a, b) => b.score - a.score).slice(0, 9);
}
