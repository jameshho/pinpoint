// Turns a point on the skin into clinical words. No drawing in here, so it can be tested on its own.
import { LANDMARKS, OVER } from './landmarks.js';
import { PLACE, AREA } from './plain.js';
export { REGIONS } from './landmarks.js';

export const BY_ID = Object.fromEntries(LANDMARKS.map(l => [l.id, l]));
export const MIDLINE = { male: -.003, female: -.013 };
export const REGION_LABEL = { arm: 'upper arm', hand: 'hand and wrist', hip: 'hip and pelvis', foot: 'ankle and foot' };
export const label = r => REGION_LABEL[r] || r;
export const cap = s => s && s[0].toUpperCase() + s.slice(1);
const SIDE = { R: 'right', L: 'left', M: '' };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a);

const unit = v => { const l = len(v) || 1; return v.map(x => x / l); };

export const sideOf = (x, sex) => x - MIDLINE[sex] > 0 ? 'L' : 'R';
/** How far from a landmark still counts as "over" it, in metres. */
export const near = l => l.over || OVER[l.region] || .02;

const ARM = ['arm', 'elbow', 'forearm', 'hand'], TRUNK = ['chest', 'abdomen', 'hip', 'upper back', 'lower back'];
/** The closest landmark, preferring ones on the same face of the body. */
export function nearest(p, n, sex, marks) {
  const side = sideOf(p[0], sex), arm = onArm(p, sex, anchors(sex, marks)); let best = null;
  for (const id in marks) for (const k in marks[id]) {
    if (k !== 'M' && k !== side) continue;
    if (arm ? TRUNK.includes(BY_ID[id].region) : ARM.includes(BY_ID[id].region)) continue; // the side of the chest is not the elbow, however close they hang
    const q = marks[id][k], d = len(sub(p, q)), facing = 1 - (n[0] * q[3] + n[1] * q[4] + n[2] * q[5]), score = d + facing * (['hand', 'elbow', 'forearm'].includes(BY_ID[id].region) ? .02 : .035);
    if (!best || score < best.score) best = { id, k, d, score, at: q };
  }
  return { ...best, side };
}

const JOINT = ['shoulder', 'elbow', 'hand', 'knee', 'foot'];
/** The ankle and the back of the heel are described along the leg, the rest of the foot along the foot. */
const alongLeg = l => /ankle$/.test(l.area || '') || ['achilles-ins', 'heel-back'].includes(l.id);

/** Which way the point lies from the landmark, as one or two words that belong to that part of the body: ['distal', 'medial']. */
function heading(v, hit, sex, marks) {
  const l = BY_ID[hit.id], r = l.region, out = hit.side === 'L' ? 1 : -1, arm = ARM.includes(r); let axes;
  if (arm) {
    const a = marks[r === 'hand' ? 'volar-wrist' : 'subacromial'][hit.side], b = marks[r === 'hand' ? 'tip3' : 'volar-wrist'][hit.side];
    const down = unit([b[0] - a[0], b[1] - a[1], 0]), lat = [-down[1] * out, down[0] * out, 0];
    axes = [[down, 'distal', 'proximal'], [lat, r === 'hand' ? 'radial' : 'lateral', r === 'hand' ? 'ulnar' : 'medial'], [[0, 0, 1], r === 'hand' || r === 'forearm' ? 'volar' : 'anterior', r === 'hand' || r === 'forearm' ? 'dorsal' : 'posterior']];
  } else if (r === 'foot') {
    const a = marks['heel-pad'][hit.side], b = marks['mt2-head'][hit.side], toes = unit([b[0] - a[0], 0, b[2] - a[2]]), lat = [toes[2] * out, 0, -toes[0] * out];
    axes = alongLeg(l) ? [[[0, -1, 0], 'distal', 'proximal'], [lat, 'lateral', 'medial'], [toes, 'anterior', 'posterior']] : [[toes, 'distal', 'proximal'], [lat, 'lateral', 'medial'], [[0, -1, 0], 'plantar', 'dorsal']];
  } else {
    const leg = ['thigh', 'knee', 'lower leg'].includes(r);
    axes = [[[0, -1, 0], leg ? 'distal' : 'inferior', leg ? 'proximal' : 'superior'],
      [[out, 0, 0], hit.k === 'M' ? `${SIDE[hit.side]}` : 'lateral', hit.k === 'M' ? `${SIDE[hit.side]}` : 'medial'], [[0, 0, 1], 'anterior', 'posterior']];
  }
  // Close to a joint the skin curves away: straight in or out from the landmark is depth, not a direction to name.
  const flat = JOINT.includes(r) ? axes.filter(([a]) => Math.abs(dot(a, hit.at.slice(3))) < .8) : axes;
  const along = list => list.map(([a, plus, minus]) => { const c = dot(v, a); return [Math.abs(c), c > 0 ? plus : minus]; }).sort((a, b) => b[0] - a[0]);
  let parts = along(flat); if (parts[0][0] < len(v) * .35) parts = along(axes);
  return parts.filter((q, i) => i < 2 && q[0] > parts[0][0] * .42).map(q => q[1]);
}
function direction(words) {
  const lr = words.find(w => w === 'left' || w === 'right'), rest = words.filter(w => w !== lr);
  return rest.length ? `${rest.join(' and ')} to${lr ? ` and to the ${lr} of` : ''}` : `to the ${lr} of`;
}

/** Well above a joint the point belongs to the next part up: [its region, the smaller area]. */
const ABOVE = { foot: ['lower leg', 'distal lower leg'], knee: ['thigh', 'distal thigh'], elbow: ['arm', 'distal upper arm'] };
/** Everything the panel says about a point. cm and dirs are what js/plain.js needs to say the same in everyday words. */
export function describe(p, n, sex, marks) {
  const hit = nearest(p, n, sex, marks), l = BY_ID[hit.id], over = hit.d <= near(l), s = SIDE[hit.side], midline = hit.k === 'M';
  const named = midline ? l.term : `${s} ${l.term}`, cm = hit.d < .0095 ? 0 : Math.round(hit.d * 100), dirs = over ? [] : heading(sub(p, hit.at), hit, sex, marks);
  const where = over ? `over the ${named}` : `${cm ? `about ${cm} cm` : 'just'} ${direction(dirs)} the ${named}`;
  const under = typeof l.under === 'string' ? l.under : l.under[hit.side] || l.under[sex] || l.under.M;
  const [region, area] = hit.d > .045 && dirs.includes('proximal') && ABOVE[l.region] || [l.region, l.area];
  return { id: hit.id, k: hit.k, side: midline && over ? 'M' : hit.side, region, over, cm, dirs, area, leg: alongLeg(l), title: cap(over ? named : `${midline ? '' : s + ' '}${area || label(l.region)}${area === l.term ? '' : `, near the ${l.term}`}`), where, under, dermatome: dermatome(p, n, sex, marks) };
}

/* ── Dermatomes: an approximate map after the usual ASIA key points ── */
const lerp = (y, table) => { // table: [y, level] from top to bottom
  if (y >= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) if (y >= table[i][0]) { const [a, la] = table[i - 1], [b, lb] = table[i]; return la + (a - y) / (a - b) * (lb - la); }
  return table.at(-1)[1];
};
const T = v => v < 13 ? `T${Math.max(2, Math.floor(v))}` : `L${Math.min(5, Math.floor(v) - 12)}`;
/** Where the map is pinned to the limbs. Kept apart from the landmarks, so that moving or adding a landmark never moves a dermatome. */
export const DERM_ANCHORS = {
  male: { 'cubital-fossa': { R: [-.273, .31, .0313], L: [.267, .31, .031] }, 'volar-wrist': { R: [-.391, .12, .0186], L: [.39, .12, .0186] }, 'patella': { R: [-.146, -.383, .0686], L: [.14, -.383, .0681] }, 'lat-mal': { R: [-.2478, -.82, -.1], L: [.2477, -.82, -.1] }, 'achilles-ins': { R: [-.193, -.85, -.1596], L: [.187, -.85, -.1595] }, 'great-toe': { R: [-.207, -.893, .0865], L: [.201, -.893, .0868] }, 'navicular': { R: [-.1777, -.855, -.03], L: [.1777, -.855, -.03] } },
  female: { 'cubital-fossa': { R: [-.248, .31, -.0318], L: [.222, .31, -.0399] }, 'volar-wrist': { R: [-.369, .105, -.0226], L: [.355, .105, -.0229] }, 'patella': { R: [-.145, -.353, .0077], L: [.119, -.353, .0045] }, 'lat-mal': { R: [-.186, -.715, -.105], L: [.1648, -.715, -.105] }, 'achilles-ins': { R: [-.146, -.745, -.1448], L: [.12, -.745, -.1655] }, 'great-toe': { R: [-.138, -.768, .1062], L: [.112, -.768, .0917] }, 'navicular': { R: [-.127, -.748, -.03], L: [.1052, -.748, -.03] } },
};
const cache = new WeakMap();
function anchors(sex, marks) {
  if (cache.has(marks)) return cache.get(marks);
  const at = id => DERM_ANCHORS[sex][id] || marks[id], y = id => (at(id).M ?? at(id).R)[1], z = id => (at(id).M ?? at(id).R)[2];
  const a = { frontT: [[y('sc') - .025, 2], [y('nipple') + .02, 4], [y('xiphoid'), 6], [y('umbilicus') + .02, 10], [y('asis') - .02, 12], [y('inguinal') + .02, 13]],
    backT: [[y('c7') - .02, 2], [y('t4') - .02, 4], [y('t7') - .02, 7], [y('t10') - .02, 10], [y('l2'), 13.5], [y('l4'), 15.4], [y('l5'), 16.4], [y('si') - .02, 17.9]], at, y, z,
    armX: sex === 'male' ? .185 : .165 };
  cache.set(marks, a); return a;
}
export function onArm(p, sex, a) { const x = Math.abs(p[0] - MIDLINE[sex]); return p[1] < a.y('ac') && p[1] > -.09 && x > a.armX + Math.max(0, .38 - p[1]) * .3; } // the line runs halfway across the gap between arm and body
export function dermatome(p, n, sex, marks) {
  const a = anchors(sex, marks), side = sideOf(p[0], sex), x = Math.abs(p[0] - MIDLINE[sex]), [, y, z] = p, m = id => a.at(id)[side] || a.at(id).M;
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
    const heel = m('achilles-ins')[2] + .056, fx = x - Math.abs(m('great-toe')[0] - MIDLINE[sex]);
    if (n[0] * (side === 'L' ? 1 : -1) < -.45 && n[2] < .6 && z > heel - .04 && z < m('navicular')[2] + .01) return 'L4'; if (z < heel) return 'S1';
    return fx > .035 ? 'S1' : 'L5';
  }
  if (n[2] < (cx > .025 && y < knee ? -.75 : -.35)) return y > knee - .06 ? 'S2' : cx < -.01 ? 'S2' : 'S1';
  if (y > knee + .02) { const t = (a.y('groin') - y) / (a.y('groin') - knee); return y > crease - .035 ? 'L1' : t + cx * 1.5 < .58 ? 'L2' : 'L3'; }
  if (y > knee - .035) return cx > .03 ? 'L5' : cx < -.02 ? 'L3' : 'L4';
  return cx > .008 ? 'L5' : 'L4';
}
export const DERM_COLOR = d => { const g = d[0], k = +d.slice(1); // neighbours alternate in lightness so borders show
  const [h, s] = { V: [265, 42], C: [208, 62], T: [152, 42], L: [38, 74], S: [345, 58] }[g]; return [h + (k % 3) * 10 - 10, s, k % 2 ? 76 : 55]; };

/* ── Search ── */
const plainWords = l => flatten(PLACE[l.id].replace('~ ', '')), SMALL = /^(the|of|a|an|my|in|on|at|to|and|pain|hurts?|ache|right|left)$/;
/** What people most often mean by a word that fits many places. */
const FIRST = { shoulder: 'subacromial', elbow: 'lat-epi', wrist: 'dorsal-wrist', hand: 'palm', knee: 'patella', ankle: 'lat-mal', 'outer ankle': 'lat-mal', 'inner ankle': 'med-mal', 'ankle sprain': 'atfl', 'sprained ankle': 'atfl', foot: 'midfoot', 'top foot': 'midfoot', heel: 'heel-pad', 'plantar fasciitis': 'plantar-heel', 'ball foot': 'mt2-head', 'big toe': 'great-toe', collarbone: 'clavicle', meniscus: 'med-joint', 'mortons neuroma': 'web3-sole', bunion: 'great-mtp', 'under kneecap': 'pat-tendon', 'below kneecap': 'pat-tendon', 'behind knee': 'popliteal', 'back knee': 'popliteal', 'back elbow': 'olecranon', 'behind elbow': 'olecranon', 'behind shoulder': 'gh-post', 'back head': 'occiput', 'behind ankle': 'achilles', 'back ankle': 'achilles' };
const flatten = x => x.toLowerCase().replace(/['’]/g, '');
/** How well one word fits: the whole word beats its beginning, and that beats the middle of a longer word. */
const fit = (w, text) => { const i = text.indexOf(w); if (i < 0) return 0; const list = text.split(/[^a-z0-9]+/); return list.includes(w) ? 1 : list.some(x => x.startsWith(w)) ? .8 : .3; };
/** Everyday and older names of muscles. */
const ALSO = [[/biceps femoris|semitendinosus|semimembranosus/, 'hamstrings'], [/rectus femoris|vastus/, 'quadriceps quads'], [/supraspinatus|infraspinatus|teres minor|subscapularis/, 'rotator cuff'], [/gastrocnemius|soleus/, 'calf triceps surae'], [/gluteus/, 'glutes buttock'], [/latissimus/, 'lats'], [/trapezius/, 'traps'], [/fibularis/, 'peroneus peroneal'], [/rectus abdominis/, 'abs'], [/iliacus|psoas/, 'iliopsoas hip flexor'], [/sternocleidomastoid/, 'scm'], [/adductor (longus|brevis|magnus)|gracilis|pectineus/, 'groin inner thigh']];
/** Every word a model part can be found by. */
const partWords = (p, shown) => flatten(`${p.name} ${shown} ${p.layer === 'muscles' ? ALSO.filter(a => a[0].test(p.name.toLowerCase())).map(a => a[1]).join(' ') : ''}`);
const wordsOf = l => [l.term, plainWords(l), l.also, typeof l.under === 'string' ? l.under : Object.values(l.under).join(' '), `${l.region} ${label(l.region)} ${l.area || ''} ${AREA[l.area] || ''}`].map(flatten), TEXT = LANDMARKS.map(l => wordsOf(l).join(' '));
/** Places and model parts for what someone typed, best first. Medical and everyday words both work; everyday says which of the two to show. */
export function search(q, sex, parts, everyday = false, partName = x => x) {
  const t = flatten(q).split(/[\s,]+/).filter(Boolean); if (!t.length) return [];
  const want = t.find(w => w === 'left' || w === 'right'), some = t.filter(w => !SMALL.test(w)), hits = []; let words = some.length ? some : t.filter(w => w !== want);
  const asked = words.join(' '), known = words.filter(w => TEXT.some(x => x.includes(w)) || parts.some(p => partWords(p, partName(p.name)).includes(w))); if (known.length) words = known; // a word that fits nothing doesn't spoil the rest
  const phrase = words.join(' ');
  for (const l of LANDMARKS) {
    if (l.sex && l.sex !== sex) continue;
    const [term, plain, also, under, part] = wordsOf(l);
    let score = 0, all = true; for (const w of words) { const best = Math.max(5 * fit(w, term), 4.5 * fit(w, plain), 4 * fit(w, also), 1.6 * fit(w, part), 1.2 * fit(w, under)); if (!best) { all = false; break; } score += best; }
    const first = (FIRST[asked] || FIRST[phrase]) === l.id; if (!all && !first) continue; score /= words.length || 1;
    for (const [text, plus] of [[term, 3], [plain, 2.6], [also, 1.6]]) if (phrase && text.includes(phrase)) { score += (text === phrase ? 2 : text.startsWith(phrase) ? 1 : .5) * plus / 2; }
    score -= Math.min(term.length, 60) * .006; // of two equal fits, the plainer name first
    if (first) score += 6;
    const side = want && !l.mid ? [want === 'left' ? 'L' : 'R'] : l.mid ? ['M'] : ['R', 'L'];
    for (const k of side) hits.push({ kind: 'spot', id: l.id, k, text: everyday ? cap(PLACE[l.id].replace('~', SIDE[k])) : cap(`${SIDE[k]} ${l.term}`.trim()), score });
  }
  // A place to mark comes before a muscle to look at, unless only the muscle is called that.
  for (const p of parts) { const name = p.name.toLowerCase(), plainName = partName(p.name), shown = everyday ? plainName : p.name; if (p.layer === 'skin' || !t.every(w => partWords(p, plainName).includes(w))) continue; const own = flatten(`${name} ${plainName}`);
    hits.push({ kind: 'part', name: p.name, layer: p.layer, text: shown, score: p.layer === 'muscles' ? (t.every(w => own.includes(w)) ? 1.6 : 1) + ([name, plainName].some(n => flatten(n).replace(/^\W*(left|right) /, '').trim().startsWith(t.filter(w => !/^(left|right)$/.test(w)).join(' '))) ? .2 : 0) : name.startsWith(t[0]) ? 3.5 : 1.5 }); }
  const looser = t.filter(w => !/^(under|below|above|near|behind|beside)$/.test(w)); if (!hits.length && looser.length && looser.length < t.length) return search(looser.join(' '), sex, parts, everyday, partName);
  return hits.sort((a, b) => b.score - a.score).slice(0, 10);
}
