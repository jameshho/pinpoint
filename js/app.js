import { Viewer } from './viewer.js';
import { BY_ID, REGIONS, describe, dermatome, label, cap, search, sideOf } from './anatomy.js';
import { TYPES, ONSET, DURATION, PATTERN, AGES, symptomsFor, summary, plainSummary, questions, regionTitle, linkText, dropFromLinks, say, ASKING } from './clinical.js';
import { connections } from './connections.js';
import { organsFor, organOf, places } from './referred.js';
import { createPatient } from './patient.js';
import { plainSpot, PART, plainSpotOf, plainArea, plainAreaTitle, plainTitle, plainWhere, plainWhat, plainNerve, plainMuscles, plainPart, LIMB_BONES } from './plain.js';
import { cover, carry, toDab, areaPlaces, areaTitle, onlyPainted, regionsOf } from './paint.js';
import { commonAt } from './common.js';
import { settle, sayDepth, STOPS } from './depth.js';
import { layout, toCanvas, toPdf } from './sheet.js';

const $ = id => document.getElementById(id), KEY = 'pinpoint-case', OE = 'https://www.openevidence.com/';
const DIRS = { front: [0, 0, 1], back: [0, 0, -1], right: [-1, 0, 0], left: [1, 0, 0] };
// How close to stand for each region, and which way to look first.
const LOOK = { head: [.62, 'front'], neck: [.55, 'front'], shoulder: [.62, 'front'], arm: [.6, 'front'], elbow: [.42, 'front'], forearm: [.55, 'front'], hand: [.48, 'front'], chest: [.85, 'front'], 'upper back': [.95, 'back'], abdomen: [.95, 'front'], 'lower back': [.85, 'back'], hip: [.85, 'front'], thigh: [.85, 'front'], knee: [.52, 'front'], 'lower leg': [.8, 'front'], foot: [.55, 'front'] };
const blank = () => ({ sex: 'female', age: '', spots: [], active: 0, symptoms: [], flags: [], summaryEdit: null, question: 0, questionEdit: null, links: { travel: null, start: null } });

let state = blank(), marks = {}, viewer, undo = [], moving = false, patient, organ = null;   // organ: the one whose pain is shown, or null. Never part of the case
try { const s = JSON.parse(sessionStorage.getItem(KEY)); if (s?.spots) state = { ...blank(), ...s }; } catch { /* start fresh */ }
const LIMB_PARTS = Object.keys(LIMB_BONES).flatMap(n => ['Left', 'Right'].map(side => ({ name: `${side} ${n}`, layer: 'bones' })));
const M = () => marks[state.sex], parts = () => [...(viewer.body?.catalog || []).map(([name, layer]) => ({ name, layer })), ...LIMB_PARTS, ...(viewer.body?.muscleNames?.parts || []).map(name => ({ name, layer: 'muscles' }))];
// The words of this page: medical, or everyday. Only what is shown changes; the case itself always keeps the medical words.
const WORDS = 'pinpoint-words'; let words = 'medical'; try { if (sessionStorage.getItem(WORDS) === 'everyday') words = 'everyday'; } catch { /* medical */ }
const plain = () => words === 'everyday', T = (medical, everyday) => plain() ? everyday : medical, titleOf = d => T(d.title, plainTitle(d)), nameOf = s => onlyPainted(s) ? T(areaTitle(s.area), plainAreaTitle(s.area)) : titleOf(s.d), notes = () => T(summary, plainSummary)(state);
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ } };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let toastTimer; const toast = t => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 3200); };
/** Keep a copy before every change, so Undo always works. */
function change(fn, keepText) { undo.push(JSON.stringify(state)); if (undo.length > 60) undo.shift(); fn(); if (!keepText) { state.questionEdit = null; state.summaryEdit = null; } save(); draw(); }

/* ── spots ── */
function makeSpot(h) { const d = describe(h.p, h.n, state.sex, M()); return { p: h.p, n: h.n, d, inside: viewer.beneath(h.p, h.n), muscles: viewer.muscles(h.p, h.n), types: [], severity: null, onset: '', duration: '', pattern: [], path: null, spread: null, area: null }; }
/** Mark a new spot, or move spot number `at` here. Its paint stays: the spot then says exactly where in it. */
function putSpot(h, at = null) { const s = makeSpot(h), o = state.spots[at]; if (o) Object.assign(o, { p: s.p, n: s.n, d: s.d, inside: s.inside, muscles: s.muscles, path: null, spread: null, area: o.area && { ...o.area, own: false } }); else state.spots.push(s); state.active = o ? at : state.spots.length - 1; prune(); }
function placeSpot(h) { change(() => { putSpot(h, moving ? state.active : null); moving = false; }); hint(); }
function removeSpot(i) { state.spots.splice(i, 1); state.links = dropFromLinks(state.links, i); state.active = Math.max(0, Math.min(state.active, state.spots.length - 1)); prune(); }
/** Drop symptoms that no longer belong to any marked region. */
function prune() { const a = symptomsFor(regionsOf(state.spots), state.sex); state.symptoms = state.symptoms.filter(x => a.symptoms.includes(x)); state.flags = state.flags.filter(x => a.flags.includes(x)); state.question = 0; }

/* ── painting an area ── */
let paintAt = null;   // the spot that the next stroke belongs to, or null for a new one
/** Work out again what the area of spot i covers. A spot that was only painted gets its number in the middle of it, and goes when nothing is left. */
function setArea(i, strokes) {
  const s = state.spots[i], c = cover(strokes, viewer.skinOf(viewer.body), state.sex, M()); if (!c) { if (onlyPainted(s)) { removeSpot(i); paintAt = null; } else s.area = null; prune(); return; }
  if (!s.area || s.area.own) { const own = !!s.area?.own; if (own) { const n = makeSpot({ p: c.p, n: c.n }); Object.assign(s, { p: n.p, n: n.n, d: n.d, inside: n.inside, muscles: n.muscles }); if (s.path) s.path = [{ p: s.p, n: s.n }, ...s.path.slice(1)]; } s.area = { own }; }
  Object.assign(s.area, { strokes, places: c.places, more: c.more, round: c.round, view: { c: c.mid, r: c.radius, dir: c.look } }); prune();
}
const strokesOf = i => state.spots[i]?.area?.strokes || [], paintsOn = () => paintAt !== null && strokesOf(paintAt).length ? state.spots.filter(s => s.area).indexOf(state.spots[paintAt]) : -1;
function onPaint(stroke) {
  if (stroke.off && !strokesOf(paintAt).length) { toast('Nothing is painted here yet.'); viewer.setAreas(viewer.areas, true); return; }
  change(() => { if (paintAt === null || !state.spots[paintAt]) { putSpot({ p: stroke.dabs[0].slice(0, 3), n: stroke.dabs[0].slice(3) }); paintAt = state.active; state.spots[paintAt].area = { own: true, strokes: [] }; } setArea(paintAt, [...strokesOf(paintAt), stroke]); if (paintAt !== null) state.active = paintAt; });
  if (patient.on) patient.painted(paintAt); hint();
}
/** m: 'mark' or 'paint'. at: the spot to paint for, or null for a new one. */
function chooseTool(m, at = null) { moving = false; paintAt = m === 'paint' ? at : null; viewer.setMode(m); draw(); hint(); }
function paintBar() { const on = viewer?.mode === 'paint', some = strokesOf(paintAt).length > 0; press('tool', on ? 'paint' : 'mark'); for (const id of ['rub', 'unstroke']) $(id).hidden = !on || !some; $('rub').setAttribute('aria-pressed', !!viewer?.rubber); $('pbar').hidden = !!organ && !patient?.on; }
function markLandmark(id, k) { const q = M()[id]?.[k]; if (!q) return; const h = { p: q.slice(0, 3), n: q.slice(3) }; look(BY_ID[id].region, k, h); if (patient.on) patient.tap(h); else placeSpot(h); }
function look(region, k = 'R', at = null) {
  const pts = Object.entries(M()).filter(([id]) => BY_ID[id].region === region).flatMap(([, v]) => Object.entries(v).filter(([s]) => s === k || s === 'M' || k === 'M').map(([, q]) => q)), [dist, dir] = LOOK[region];
  const mid = [0, 1, 2].map(i => { const v = pts.map(q => q[i]); return (Math.min(...v) + Math.max(...v)) / 2; });
  if (at) { const n = at.n, flat = Math.abs(n[1]) > .8 ? [n[0] * .5, n[1] * .8, .7] : [n[0], n[1] * .3, n[2]]; viewer.fly(mid.map((v, i) => (v + at.p[i]) / 2), dist, flat); } else viewer.fly(mid, dist, DIRS[dir]);
}

/* ── stage ── */
// At the joints two places can be a centimetre apart. Where a centimetre is too small on this screen to hit with a finger, the first tap comes closer and the next one marks.
const FINE = ['shoulder', 'elbow', 'hand', 'knee', 'foot'], ENOUGH = 22, CLOSE = 32;
function hint(t) { paintBar(); $('hint').textContent = t || (viewer?.mode === 'paint' ? (viewer.rubber ? 'Rub over the paint to take it away.' : patient?.on ? 'Drag beside the body to turn it.' : 'Paint where it hurts. Drag beside it to turn.') : organ && !patient?.on ? (places(organ, state.sex, M()).some(x => x.q[5] < -.3) ? 'Some places are on the back. Drag to turn the body.' : 'Drag to turn the body, or choose a place in the list.') : !patient?.on && !moving && viewer?.mode !== 'spread' && !viewer?.whole && state.spots.length ? '' : patient?.on ? (viewer?.whole ? 'Tap a body part. Drag to turn the body.' : 'Tap the exact spot.') : moving ? 'Tap the new place for this spot.' : viewer?.mode === 'spread' ? 'Drag on the body from the spot to where the pain goes.' : viewer?.whole ? 'Drag to rotate. Tap a body part to zoom in.' : 'Tap the exact spot. Drag to rotate, pinch or scroll to zoom.'); }
function onTap(h, point) { if (organ && !patient.on) { toast('Close the organ first to mark a spot.'); return; } if (patient.on && patient.hand.step !== 'where') return; if (viewer.whole || viewer.distance() > 1.9) { const d = describe(h.p, h.n, state.sex, M()); const [dist] = LOOK[d.region]; viewer.fly(h.p, dist * 1.05, [h.n[0] * .4, 0, h.n[2] < 0 ? -1 : 1]); setTimeout(hint, 30); return; }
  if (viewer.scale(h.p) < ENOUGH && FINE.includes(describe(h.p, h.n, state.sex, M()).region)) { const f = viewer.facing(), up = Math.abs(h.n[1]) > .8; viewer.fly(h.p, Math.max(.18, viewer.scale(h.p, 1) / CLOSE), up ? [h.n[0], h.n[1], f.z * .4] : [f.x + h.n[0], (f.y + h.n[1]) / 2, f.z + h.n[2]], true); setTimeout(() => hint('Closer now. Tap the exact spot.'), 30); return; }
  // On a labelled dot, the finger means that place exactly.
  const q = point && M()[point.id]?.[point.k]; if (q) h = { p: q.slice(0, 3), n: q.slice(3) }; if (patient.on) patient.tap(h); else placeSpot(h); }
function onHover(h, e) { const t = $('tip'); if (!h || !M()) { t.classList.remove('on'); return; } const d = describe(h.p, h.n, state.sex, M()), r = $('canvas').getBoundingClientRect(); t.textContent = patient.on ? (viewer.whole ? PART[d.region] : plainSpot(d)) : viewer.whole ? T(`${d.side === 'M' ? '' : (d.side === 'R' ? 'Right ' : 'Left ')}${d.side === 'M' ? regionTitle(d.region) : label(d.region)}`, PART[d.region]) : viewer.layer === 'derm' ? `${d.dermatome}: ${titleOf(d)}` : titleOf(d); t.style.left = `${Math.min(r.width - 90, Math.max(90, e.clientX - r.left))}px`; t.style.top = `${e.clientY - r.top}px`; t.classList.add('on'); }
function onView(f) {
  const l = $('tagL'), r = $('tagR'), who = patient?.on ? 'Your' : 'Patient’s'; [l.textContent, r.textContent] = f.right > .5 ? [`${who} right`, `${who} left`] : f.right < -.5 ? [`${who} left`, `${who} right`] : f.x > 0 ? ['Front', 'Back'] : ['Back', 'Front'];
  onSides(viewer?.sides || '');
  const near = Math.abs(f.x) > Math.abs(f.z) ? (f.x > 0 ? 'left' : 'right') : f.z > 0 ? 'front' : 'back'; press('turn', near);
}
/** Close up, the labels on the body say left and right, so the corners don't have to. */
function onSides(some) { for (const id of ['tagL', 'tagR']) $(id).hidden = !!some && !/Front|Back/.test($(id).textContent); }
const press = (id, v) => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v); };
function onSpread(path) { viewer.setMode('mark'); const s = state.spots[state.active]; if (path.length < 3 || !s) { hint(); toast('Drag a little further to show the spread.'); draw(); return; }
  const end = path.at(-1); change(() => { s.path = [{ p: s.p, n: s.n }, ...path]; const d = describe(end.p, end.n, state.sex, M()); s.spread = { where: d.where, title: d.title, dermatome: d.dermatome, d }; }); hint(); }
async function setSex(sex, keep) {
  const old = state.sex, from = marks[old]; $('loading').hidden = false; $('progress').value = 0;
  try { await viewer.setBody(sex, marks[sex], got => { $('progress').value = Math.min(99, got / 2.3e3); }); } catch (e) { $('loading').innerHTML = `<p>${esc(e.message)}. Check the connection, then reload the page.</p>`; return; }
  $('loading').hidden = true; press('sex', sex); if (STOPS.includes(viewer.layer) && viewer.goal % 1) slideTo(viewer.goal); else chooseLayer(viewer.layer);
  if (sex !== old && !keep) { if (state.spots.some(s => s.path || s.area)) toast(`Spots moved to the other body. ${state.spots.some(s => s.path) ? 'Draw the spread again.' : 'Check the painted area.'}`); if (viewer.mode === 'paint') chooseTool('mark');
   change(() => { state.sex = sex;
    for (let i = state.spots.length - 1; i >= 0; i--) if (!marks[sex][state.spots[i].d.id]) removeSpot(i);
    state.spots = state.spots.map(s => { const a = from[s.d.id][s.d.k], b = marks[sex][s.d.id][s.d.k], h = viewer.snap(s.p.map((v, i) => v - a[i] + b[i]), s.n), n = makeSpot(h); return { ...s, p: n.p, n: n.n, d: n.d, inside: n.inside, muscles: n.muscles, path: null, spread: null }; });
    // Every dab of paint goes to the same place on the other body; one that would land on the other side or far off is left out.
    state.spots.map((s, i) => i).reverse().forEach(i => { const st = strokesOf(i); if (st.length) setArea(i, st.map(k => ({ ...k, dabs: k.dabs.map(d => { const c = carry(d, old, from, marks[sex]), h = viewer.snap(c.p, c.n); return sideOf(h.p[0], sex) === c.side && Math.hypot(...h.p.map((v, j) => v - c.p[j])) < .05 ? toDab(h) : null; }).filter(Boolean) })).filter(k => k.dabs.length)); });
    state.active = Math.min(state.active, Math.max(0, state.spots.length - 1)); prune(); }); }
}

/* ── panel ── */
/** The switch between medical and everyday words. */
const wordSwitch = () => `<div class="seg words" role="group" aria-label="Words">${[['everyday', 'Everyday'], ['medical', 'Medical']].map(([v, t]) => `<button data-words="${v}" aria-pressed="${words === v}">${t}</button>`).join('')}</div>`;
function chooseWords(v) { words = v; try { sessionStorage.setItem(WORDS, v); } catch { /* private mode */ } stageWords(); draw(); $('panel').querySelector(`[data-words="${v}"]`)?.focus({ preventScroll: true }); }
function stageWords() { for (const [v, m, e] of [['vessels', 'Vessels', 'Blood vessels'], ['derm', 'Dermatomes', 'Nerve areas']]) $('layer').querySelector(`[data-v=${v}]`).textContent = T(m, e); aboutLayer(); }
/** One line under the layers on where these models come from. */
function aboutLayer(l = viewer.layer) { $('about').hidden = l !== 'muscles' && l !== 'bones'; $('about').textContent = l === 'bones' ? T('Arm, hand and foot bones: one man’s, fitted, approximate.', 'Arm, hand and foot bones: from one man, approximate.') : T('Muscles above the hips: one man’s, reshaped.', 'Muscles above the hips: from one man, fitted.'); }
const chips = (name, all, on, cls = '') => `<div class="chips ${cls}" data-chips="${name}">${all.map(x => `<button aria-pressed="${on.includes(x)}" data-v="${esc(x)}">${esc(cap(T(x, say(x, name))))}</button>`).join('')}</div>`;
/** What lies beneath, for spots marked before the detailed body had arrived. */
function fill() { if (viewer?.body?.sex === state.sex) for (const s of state.spots) { s.inside ??= viewer.beneath(s.p, s.n); s.muscles ??= viewer.muscles(s.p, s.n); } }
/** The facts about a spot. What lies beneath is filled in as soon as the detailed body has arrived. */
let deeper = false;   // once opened, it stays open for the next spots
function facts(s) {
  const all = (a, b) => `<div id="facts"><dl>${a}</dl>${b ? `<details class="deeper" ${deeper ? 'open' : ''}><summary>Muscles and what lies beneath</summary><dl>${b}</dl></details>` : ''}</div>`, row = (t, d) => `<dt>${t}</dt><dd>${esc(d)}</dd>`, has = l => l?.length, only = onlyPainted(s), area = s.area ? row('Painted area', `${T('Roughly ', 'Roughly: ')}${T(areaPlaces, plainArea)(s.area)}`) : '';
  if (plain()) return all(area + row(only ? 'At the number' : s.d.over ? 'What is here' : 'What is nearby', cap(plainWhat(s.d))) + row('Feeling', `${cap(plainNerve(s.d.dermatome))} (roughly)`) + (s.spread ? row('Spreads to', s.spread.d ? cap(plainTitle(s.spread.d)) : s.spread.title) : ''),
    (has(s.muscles) ? row('Muscles', `${cap(plainMuscles(s.muscles))} (from the skin inwards, roughly)`) : '') + (has(s.inside) ? row('Deeper in', s.inside.map(plainPart).join(', ')) : ''));
  return all(area + row(only ? 'At the number' : s.d.over ? 'Structures here' : 'Structures nearby', cap(s.d.under)) + row('Dermatome', `${s.d.dermatome} (approximate)`) + (s.spread ? row('Spreads to', `${s.spread.title} (${s.spread.dermatome})`) : ''),
    (has(s.muscles) ? row('Muscles here', `${cap(s.muscles.join(', '))} (outermost first, approximate)`) : '') + (has(s.inside) ? row('Beneath, in the model', s.inside.join(', ')) : '')); }
/** What pain at this exact place often goes with (js/common.js). Only for a tap right on a place, never for one nearby or an area. */
function common(s) {
  const list = s.d.over && !onlyPainted(s) ? commonAt(s.d.id, { side: s.d.k, mode: words, sex: state.sex }) : []; if (!list.length) return '';
  const part = (urgent, head, clue) => { const some = list.filter(x => x.urgent === urgent); return some.length ? `<section${urgent ? ' class="look"' : ''}><h3>${head}</h3><ul>${some.map(x => `<li><b>${esc(cap(x.name.replace(/^an? /, '')))}.</b> ${clue}: ${esc(x.when)}. <a href="${esc(x.source.url)}" target="_blank" rel="noopener noreferrer" title="${esc(x.source.title)}" aria-label="Source: ${esc(x.source.title)}">${esc(x.source.title.split(':')[0])}</a></li>`).join('')}</ul></section>` : ''; };
  return `<div class="common">${part(true, 'Can look the same', 'Clues')}${part(false, 'Often goes with', 'Typical')}<p class="note">Common patterns, not a diagnosis.</p></div>`;
}
function onDetail() { fill(); save(); const s = state.spots[state.active], el = $('facts'), t = $('summary'); if (s && el) el.outerHTML = facts(s); if (t && state.summaryEdit === null) t.value = notes(); if (box.value) results(); }
/** A question that can wait: one row that says what was chosen, and opens to the choices. Red flags are never folded. */
const open = new Set(), fold = (id, title, chosen, body) => `<details class="fold" data-fold="${id}" ${open.has(id) ? 'open' : ''}><summary><b>${title}</b><span>${esc(chosen.filter(Boolean).join(', ')) || 'Add'}</span></summary>${body}</details>`;
const picked = (list, name) => list.filter(Boolean).map((x, i) => { const t = T(x, say(x, name)); return i ? t : cap(t); });
const nums = a => a.map(i => i + 1).join(', ').replace(/, (\d+)$/, ' and $1');
/** What several spots could have in common, for the clinician. Urgent ones go above everything else. */
function together(found) {
  const told = linkText(state), rest = found.filter(x => !x.urgent); if (!told && !rest.length) return '';
  return `<section class="links" aria-labelledby="linksh"><h3 id="linksh">Do the spots belong together?</h3>${told ? `<p>${esc(told)}</p>` : ''}${rest.length ? `<ul>${rest.map(x => `<li><b>Spots ${nums(x.spots)}: ${esc(T(x.title, x.plain[0]))}</b><span>${esc(T(x.why, x.plain[1]))}</span></li>`).join('')}</ul><p class="note">Things to consider, not a diagnosis.</p>` : ''}</section>`;
}
/* ── from an organ to where its pain is felt ── */
const ORGAN = o => T(o.name, o.everyday || o.name);
async function showOrgan(o) { organ = o; moving = false; paintAt = null; viewer.setMode('mark'); draw(); $('panel').scrollTop = 0; $('panel').focus({ preventScroll: true }); scrollTo(0, 0); viewer.home(DIRS.front); hint(); await chooseLayer(o.layer); }
function closeOrgan() { if (!organ) return; organ = null; viewer.drawPads([]); chooseLayer('skin'); draw(); hint(); }
function organPanel() {
  const o = organ, all = places(o, state.sex, M()), [here, there] = o.heads || ['Felt here', 'Can also be felt here'], list = (main, title) => { const some = all.filter(x => x.main === main); return some.length ? `<h3 class="felt ${main ? '' : 'also'}">${title}</h3><div class="parts">${some.map(x => `<button data-place="${all.indexOf(x)}">${esc(cap(T(x.medical, x.everyday)))}</button>`).join('')}</div>` : ''; };
  return `<button class="btn" data-act="closeorgan">Back</button>${wordSwitch()}<h2 class="organh">Where ${esc(ORGAN(o).toLowerCase())} pain is felt</h2>${o.urgent ? `<p class="warn">${esc(T(...o.urgent))}</p>` : ''}<p class="desc">${esc(T(o.why, o.plain))}</p>
    ${list(true, here)}${list(false, there)}
    <p class="note">The typical pattern, not a diagnosis: pain can be felt elsewhere, or not at all. Not reviewed by a clinician. Source: ${[o.source, o.more].filter(Boolean).map(x => `<a href="${x.url}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a>`).join(', ')}.</p>
    <h3>Another organ</h3>${organChips()}<p class="note credit">${CREDIT}</p>`;
}
const organChips = () => `<div class="chips" data-organs>${organsFor(state.sex).map(o => `<button data-organ="${o.id}" aria-pressed="${organ === o}">${esc(ORGAN(o))}</button>`).join('')}</div>`;
let rung = ''; // read out only when the warnings change, not on every tap
function alarms(found) { const now = found.filter(x => x.urgent), ids = now.map(x => x.id + x.spots).join(), fresh = ids !== rung; rung = ids; return now.map(x => `<p class="warn alarm" tabindex="-1"${fresh ? ' role="alert"' : ''}><b>Spots ${nums(x.spots)}. Consider: ${esc(T(x.title, x.plain[0]))}.</b> ${esc(T(x.why, x.plain[1]))} ${T('Consider urgent assessment before looking anything up.', 'Consider getting this checked urgently, before looking anything up.')}</p>`).join(''); }
/** Whose words the labels on the body use. The patient never sees medical ones. */
function voice() { if (viewer) { viewer.words = patient?.on ? 'everyday' : words; viewer.who = patient?.on ? 'Your' : 'Patient’s'; viewer.dirty = true; } }
function draw() {
  fill();
  viewer?.setAreas(state.spots.filter(s => s.area).map(s => s.area.strokes)); voice(); paintBar();
  viewer?.drawMarks(state.spots, state.active); if (patient?.on) { patient.draw(); return; } const el = $('panel'), top = el.scrollTop, s = state.spots[state.active];
  if (organ?.sex && organ.sex !== state.sex) { closeOrgan(); return; }
  if (organ && M()) { viewer.drawPads(places(organ, state.sex, M()).map(x => ({ p: x.q.slice(0, 3), n: x.q.slice(3), main: x.main }))); el.innerHTML = organPanel(); el.scrollTop = top; return; }
  if (!s) {
    el.innerHTML = `${wordSwitch()}<h2>Where does it hurt?</h2><p class="lead">Tap the body, search, or choose a part.</p><div class="parts">${REGIONS.map(r => `<button data-region="${r}">${esc(T(regionTitle(r), PART[r]))}</button>`).join('')}</div>
      <h3>Or start from an organ</h3><p class="note first">See where its pain is typically felt.</p>${organChips()}
      ${undo.length ? '<div class="row"><button class="btn" data-act="undo">Undo</button></div>' : ''}<p class="note credit">${CREDIT}</p>`; return;
  }
  const opts = symptomsFor(regionsOf(state.spots), state.sex), qs = questions(state), q = qs[Math.min(state.question, qs.length - 1)], found = connections(state);
  el.innerHTML = `
    <div class="spots"><span>${state.spots.length > 1 ? `${state.spots.length} spots marked` : 'Tap to add another'}</span>${wordSwitch()}</div>
    ${state.spots.length > 1 ? `<div class="slist" role="group" aria-label="Spots">${state.spots.map((x, i) => `<button data-spot="${i}" aria-pressed="${i === state.active}"><b>${i + 1}</b><span>${esc(nameOf(x))}</span>${x.severity === null ? '' : `<small>${x.severity}/10</small>`}</button>`).join('')}</div>` : ''}
    ${alarms(found)}
    <h2>${esc(nameOf(s))}</h2>
    ${onlyPainted(s) ? '<p class="desc">Painted by hand, so its edges are rough. The number only marks its middle.</p>' : plain() ? `<p class="med">Medical: ${esc(s.d.title)}</p>${s.d.over ? '' : `<p class="desc">${esc(cap(plainWhere(s.d)))}.</p>`}` : s.d.over ? '' : `<p class="desc">Pain ${esc(s.d.where)}.</p>`}
    ${common(s)}${facts(s)}
    <div class="row acts"><button class="btn ${viewer.mode === 'spread' ? 'on' : ''}" data-act="spread">${s.path ? 'Redraw spread' : 'Draw spread'}</button>${s.path ? '<button class="btn" data-act="clearspread">Clear spread</button>' : ''}<button class="btn ${viewer.mode === 'paint' && paintAt === state.active ? 'on' : ''}" data-act="paint">${s.area ? 'Paint more' : 'Paint area'}</button>${s.area ? '<button class="btn" data-act="clearpaint">Clear paint</button>' : ''}<button class="btn ${moving ? 'on' : ''}" data-act="move">Move</button><button class="btn" data-act="remove">Remove</button><button class="btn" data-act="undo" ${undo.length ? '' : 'disabled'}>Undo</button></div>
    ${together(found)}
    <h3>${T('Type of pain', 'How it feels')}</h3>${chips('types', TYPES, s.types)}
    <h3 id="sevl">${T('Severity, 0 to 10', 'How bad it is, 0 to 10')}</h3><div class="sev" role="group" aria-labelledby="sevl">${Array.from({ length: 11 }, (_, i) => `<button data-sev="${i}" aria-pressed="${s.severity === i}">${i}</button>`).join('')}</div>
    <h3>${T('Red flags', 'Warning signs')}</h3>${chips('flags', opts.flags, state.flags, 'flags')}
    ${state.flags.length ? `<p class="warn">${T('A red flag is selected. Consider urgent assessment before looking anything up.', 'A warning sign is selected. Consider getting this checked urgently, before looking anything up.')}</p>` : ''}
    <div class="folds">${fold('time', 'How it started and how long', picked([s.onset, s.duration]), `<h3>How it started</h3>${chips('onset', ONSET, [s.onset])}<h3>How long</h3>${chips('duration', DURATION, [s.duration])}`)}
    ${fold('pattern', T('Pattern', 'When it is better or worse'), picked(s.pattern), chips('pattern', PATTERN, s.pattern))}
    ${fold('symptoms', T('Other symptoms', 'Anything else'), picked(state.symptoms), chips('symptoms', opts.symptoms, state.symptoms))}
    ${fold('age', T('Age group', 'Age'), picked([state.age]), chips('age', AGES, [state.age]))}</div>
    <h3><label for="summary">Summary for the notes</label></h3><textarea id="summary">${esc(state.summaryEdit ?? notes())}</textarea>
    <div class="row acts"><button class="btn" data-act="copysum">Copy summary</button><button class="btn" data-act="png">Save image</button><button class="btn" data-act="pdf">Save PDF</button><button class="btn" data-act="resetsum" ${state.summaryEdit === null ? 'hidden' : ''}>Undo my edits</button></div>
    <hr class="sep"><h3><label for="question">Ask OpenEvidence</label></h3><div class="chips" data-chips="question">${qs.map(([n], i) => `<button aria-pressed="${n === q[0]}" data-v="${i}">${esc(T(n, ASKING[n]))}</button>`).join('')}</div>
    <textarea id="question">${esc(state.questionEdit ?? q[1])}</textarea>
    <div class="row"><a class="btn primary" id="ask" href="${OE}" target="_blank" rel="noopener noreferrer">Copy question and open OpenEvidence</a></div>
    ${plain() ? '<p class="note">The question stays in medical words, because OpenEvidence is written for clinicians.</p>' : ''}<p class="note">OpenEvidence can’t receive a question through a link, so paste it in when the page opens. Leave out names and other identifying details.</p>
    <div class="folds">${fold('organ', 'Look up an organ’s pain', ['See where it is felt'], `<p class="note first">Your spots stay as they are.</p>${organChips()}`)}</div>
    <div class="row end"><button class="btn" data-act="new">Start over</button></div><p class="note credit">${CREDIT}</p>`;
  el.scrollTop = top;
}
const CREDIT = 'Test version, not reviewed by a clinician. Not for patient care. For describing and looking up pain, not for diagnosis. Body models: Human Reference Atlas, <a href="https://humanatlas.io" target="_blank" rel="noopener noreferrer">HuBMAP</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>, simplified. Bones of the feet, hands and arms, and muscles of the head, trunk and arms: BodyParts3D, © The Database Center for Life Science licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC Attribution 4.0 International</a>, changed. Muscles of the hips and legs: Andreassen, T. E., Hume, D. R., Hamilton, L. D., Walker, K. E., Higinbotham, S. E., &amp; Shelburne, K. B. “Three-dimensional lower extremity musculoskeletal geometry of the Visible Human Female and Male.” Scientific Data, 2022. doi: <a href="https://doi.org/10.1038/s41597-022-01905-2" target="_blank" rel="noopener noreferrer">10.1038/s41597-022-01905-2</a>, CC BY 4.0, changed.';
function copy(text, ok) {
  // The older way first: it runs inside the click, so it also works where the clipboard API is blocked.
  const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.append(t); t.select(); let done = false; try { done = document.execCommand('copy'); } catch { /* try the new way */ } t.remove();
  if (done) return toast(ok); const no = () => toast('Copying was blocked. Select the text and copy it yourself.');
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast(ok), no); else no();
}

function sheet(onePage) {
  const views = [{ dir: DIRS.front, w: 496, h: 680, label: 'Front' }, { dir: DIRS.back, w: 496, h: 680, label: 'Back' }, ...state.spots.map((s, i) => { const v = s.area?.view, n = v && Math.hypot(...v.dir) > .3 ? v.dir : s.n, dist = LOOK[s.d.region][0] * .95, side = s.area ? s.area.places.some(g => g.side !== s.d.side) ? '' : s.d.side : s.d.side;   // a painted area is shown whole
    return { center: v ? v.c : s.p, dist: v ? Math.max(dist, v.r * 6.5) : dist, dir: Math.abs(n[1]) > .8 * Math.hypot(...n) ? [n[0], n[1], .4] : [n[0], n[1] * .3, n[2]], side: { R: 'Patient’s right', L: 'Patient’s left' }[BY_ID[s.d.id].mid ? '' : side], w: 496, h: 680, label: `${i + 1}. ${nameOf(s)}` }; })].map(v => ({ ...v, sides: ['Right', 'Left'] }));
  const shots = viewer.shoot(views).map((canvas, i) => ({ canvas, label: views[i].label, w: 124, h: 170 })), body = $('summary')?.value ?? notes();
  return layout({ title: 'Pain location', date: new Date().toLocaleString([], { dateStyle: 'long', timeStyle: 'short' }), views: shots, footer: 'Made with Pinpoint, a test version not reviewed by a clinician. Not for diagnosis. Positions are measured on a reference body and are approximate. Models: Human Reference Atlas, HuBMAP, CC BY 4.0, simplified. Bones of the feet, hands and arms, and muscles of the head, trunk and arms: BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International (creativecommons.org/licenses/by/4.0), changed. Muscles of the hips and legs: Andreassen et al., Scientific Data 2022, doi.org/10.1038/s41597-022-01905-2, CC BY 4.0, changed.',
    sections: [{ head: 'Summary', body }, { head: T('Structures', 'What is there'), body: state.spots.map((s, i) => onlyPainted(s) ? `${i + 1}. ${T(areaTitle, plainAreaTitle)(s.area)}: ${T(`roughly ${areaPlaces(s.area)}`, `roughly: ${plainArea(s.area)}`)}. Painted by hand, so no exact structures are listed.` : T(`${i + 1}. ${s.d.title}: ${s.d.under}. ${s.muscles?.length ? `Muscles in the model, outermost first: ${s.muscles.join(', ')}. ` : ''}Dermatome ${s.d.dermatome} (approximate).`, `${i + 1}. ${plainTitle(s.d)}: ${plainWhat(s.d)}. ${s.muscles?.length ? `Muscles in the model, from the skin inwards: ${plainMuscles(s.muscles)}. ` : ''}${cap(plainNerve(s.d.dermatome))} (roughly).`)).join('\n') }, { head: 'Question for OpenEvidence (openevidence.com)', body: $('question')?.value ?? '' }] }, onePage);
}
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const stamp = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ACT = {
  undo() { if (!undo.length) return; const s = JSON.parse(undo.pop()), sex = s.sex; state = s; moving = false; if (!state.spots[paintAt]) paintAt = null; save(); if (viewer.body.sex !== sex) setSex(sex, true).then(draw); draw(); hint(); },
  spread() { moving = false; viewer.setMode(viewer.mode === 'spread' ? 'mark' : 'spread'); draw(); hint(); if (viewer.mode === 'spread' && viewer.whole === false && viewer.distance() < .7) { const s = state.spots[state.active]; viewer.fly(s.p, .95, [s.n[0], 0, s.n[2] || 1]); } },
  clearspread() { change(() => { const s = state.spots[state.active]; s.path = s.spread = null; }); },
  paint() { if (viewer.mode === 'paint' && paintAt === state.active) return chooseTool('mark'); chooseTool('paint', state.active); },
  clearpaint() { change(() => { const s = state.spots[state.active]; if (onlyPainted(s)) removeSpot(state.active); else { s.area = null; prune(); } paintAt = null; }); viewer.setMode('mark'); draw(); hint(); },
  move() { moving = !moving; viewer.setMode('mark'); draw(); hint(); },
  remove() { change(() => { const i = state.active; removeSpot(i); state.active = Math.max(0, i - 1); moving = false; }); viewer.setMode('mark'); hint(); },
  new() { change(() => { state = { ...blank(), sex: state.sex }; moving = false; }); viewer.setMode('mark'); viewer.home(); hint(); $('panel').scrollTop = 0; },
  closeorgan() { closeOrgan(); },
  copysum() { copy($('summary').value, 'Summary copied.'); }, resetsum() { change(() => { state.summaryEdit = null; }, true); },
  png() { toCanvas(sheet(true)).toBlob(b => { download(b, `pain-location-${stamp()}.png`); toast('Image saved.'); }, 'image/png'); },
  pdf() { download(toPdf(sheet()), `pain-location-${stamp()}.pdf`); toast('PDF saved.'); },
};
$('panel').addEventListener('click', e => {
  const b = e.target.closest('button, a'); if (!b) return; const s = state.spots[state.active], v = b.dataset.v, group = b.parentElement.dataset.chips;
  if (b.id === 'ask') { copy($('question').value, 'Question copied. Paste it into OpenEvidence.'); return; }
  if (b.dataset.words) { if (b.dataset.words !== words) chooseWords(b.dataset.words); return; }
  if (b.dataset.act) return ACT[b.dataset.act]();
  if (b.dataset.organ) return showOrgan(organsFor(state.sex).find(o => o.id === b.dataset.organ));
  if (b.dataset.place) { scrollTo(0, 0); const x = places(organ, state.sex, M())[+b.dataset.place]; look(BY_ID[x.id].region, x.k, { p: x.q.slice(0, 3), n: x.q.slice(3) }); return; }
  if (b.dataset.region) { look(b.dataset.region); hint(); return; }
  if (b.dataset.spot) { state.active = +b.dataset.spot; if (viewer.mode === 'paint') paintAt = state.active; save(); draw(); const t = state.spots[state.active]; look(t.d.region, t.d.k, t); hint(); return; }
  if (b.dataset.sev) return change(() => { s.severity = s.severity === +b.dataset.sev ? null : +b.dataset.sev; });
  if (!group) return; const flip = a => a.includes(v) ? a.filter(x => x !== v) : [...a, v];
  if (group === 'question') { state.question = +v; state.questionEdit = null; save(); draw(); return; }
  change(() => { if (group === 'types' || group === 'pattern') s[group] = flip(s[group]); else if (group === 'onset' || group === 'duration') s[group] = s[group] === v ? '' : v; else if (group === 'age') state.age = state.age === v ? '' : v; else state[group] = flip(state[group]); });
  $('panel').querySelector(`[data-chips="${group}"] [data-v="${CSS.escape(v)}"]`)?.focus({ preventScroll: true });
});
$('tool').addEventListener('click', e => { const v = e.target.dataset.v; if (v && v !== (viewer.mode === 'paint' ? 'paint' : 'mark')) chooseTool(v, v === 'paint' && patient.on ? patient.hand.cur : null); });
$('rub').addEventListener('click', () => { viewer.rubber = !viewer.rubber; hint(); });
$('unstroke').addEventListener('click', () => { change(() => setArea(paintAt, strokesOf(paintAt).slice(0, -1))); if (patient.on) patient.painted(paintAt); hint(); });
$('panel').addEventListener('input', e => { if (e.target.id === 'summary') { state.summaryEdit = e.target.value; $('panel').querySelector('[data-act=resetsum]').hidden = false; } if (e.target.id === 'question') state.questionEdit = e.target.value; save(); });

/* ── search ── */
let found = [], pick = -1; const box = $('search'), res = $('results');
function results() { found = search(box.value, state.sex, parts(), plain(), plainPart); pick = found.length ? 0 : -1; res.hidden = !box.value.trim(); box.setAttribute('aria-expanded', !res.hidden); res.innerHTML = found.length ? found.map((f, i) => `<li role="option" id="r${i}" aria-selected="${i === pick}" data-i="${i}"><span>${esc(f.text)}</span><small>${f.kind === 'spot' ? 'Mark' : 'Show'}</small></li>`).join('') : '<li class="none">Nothing found. Try a simpler word, like “knee”.</li>'; }
function choose(i) { const f = found[i]; if (!f) return; box.value = ''; res.hidden = true; box.blur(); if (f.kind === 'spot') { closeOrgan(); moving = false; markLandmark(f.id, f.k); } else if (!patient.on && organOf(f.name, state.sex)) showOrgan(organOf(f.name, state.sex)); else { closeOrgan(); chooseLayer({ muscles: 'muscles', organs: 'organs', arteries: 'vessels', veins: 'vessels' }[f.layer] || 'bones').then(ok => { if (!ok) return; viewer.highlight(f.name); toast(`${f.text} is highlighted.`); setTimeout(hint, 30); }); } }
box.addEventListener('input', results); box.addEventListener('focus', () => { if (box.value) results(); }); box.addEventListener('blur', () => setTimeout(() => { res.hidden = true; }, 150));
box.addEventListener('keydown', e => { if (e.key === 'Escape') { box.value = ''; res.hidden = true; } if (e.key === 'Enter') choose(pick); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); pick = (pick + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % (found.length || 1); [...res.children].forEach((li, i) => li.setAttribute('aria-selected', i === pick)); box.setAttribute('aria-activedescendant', `r${pick}`); } });
res.addEventListener('pointerdown', e => { const li = e.target.closest('[data-i]'); if (li) { e.preventDefault(); choose(+li.dataset.i); } });

/* ── start ── */
/** Show a layer, fetching its models the first time. Resolves to true once it is on screen. */
async function chooseLayer(l) {
  $('about').hidden = true; press('layer', l); const done = viewer.setLayer(l); showDepth(); const wait = !viewer.has(l), body = viewer.body; if (wait) hint(`Loading the ${l}…`);
  try { await done; } catch { if (viewer.layer === l && viewer.body === body) { viewer.setLayer('skin'); press('layer', 'skin'); showDepth(); hint(); toast(`The ${l} couldn’t be loaded. Check the connection and try again.`); } return false; }
  if (viewer.layer !== l || viewer.body !== body) return false; aboutLayer(l); if (organ && organ.layer === l) viewer.only(organ.parts); if (wait) hint(); return true;
}
/** The slider follows the layer buttons. Organs, vessels and dermatomes are not on it: there it waits at the skin. */
function showDepth() { const s = $('depth'), on = STOPS.includes(viewer.layer), d = on ? viewer.goal : 0; s.value = d * 100; s.parentElement.classList.toggle('off', !on); s.setAttribute('aria-valuetext', on ? sayDepth(d) : 'Not in use with this layer'); }
/** Fetch the muscles and bones at the first touch of the slider, with a quiet word under it. False when they could not be loaded. */
let loads = 0;
async function loadDepth() {
  const mine = ++loads, body = viewer.body, wait = !viewer.has('muscles'), say = $('depthsay'); if (wait) { say.textContent = 'Loading muscles and bones…'; say.classList.add('wait'); }
  try { await viewer.fetchLayer('muscles'); } catch { if (viewer.body === body && STOPS.includes(viewer.layer)) { viewer.setLayer('skin'); press('layer', 'skin'); showDepth(); aboutLayer(); toast('The muscles and bones couldn’t be loaded. Check the connection and try again.'); } return false; }
  finally { if (mine === loads) { say.textContent = 'Muscle'; say.classList.remove('wait'); } }
  return viewer.body === body;
}
async function slideTo(v) { const load = viewer.slide(settle(v)); load.catch(() => { /* loadDepth says so */ }); press('layer', viewer.layer); showDepth(); if (viewer.has('muscles')) aboutLayer(); else { $('about').hidden = true; if (await loadDepth()) aboutLayer(); } }
$('depth').addEventListener('pointerdown', loadDepth);
$('depth').addEventListener('input', e => slideTo(e.target.value / 100));
$('depth').addEventListener('keydown', e => { const by = { ArrowRight: 10, ArrowDown: 10, ArrowLeft: -10, ArrowUp: -10, PageDown: 50, PageUp: -50 }[e.key]; if (by) { e.preventDefault(); e.target.value = +e.target.value + by; slideTo(e.target.value / 100); } });
$('layer').addEventListener('click', e => { if (e.target.dataset.v) chooseLayer(e.target.dataset.v); });
$('turn').addEventListener('click', e => { if (e.target.dataset.v) viewer.turn(DIRS[e.target.dataset.v]); });
$('sex').addEventListener('click', e => { if (e.target.dataset.v) setSex(e.target.dataset.v); });
$('panel').addEventListener('toggle', e => { if (e.target.classList?.contains('deeper')) deeper = e.target.open; const f = e.target.dataset?.fold; if (f) open[e.target.open ? 'add' : 'delete'](f); }, true);
$('home').addEventListener('click', () => { viewer.home(viewer.facing().back ? DIRS.back : DIRS.front); hint(); });
$('ptools').addEventListener('click', e => { const v = e.target.dataset.v; if (v === 'whole') { viewer.home(viewer.facing().back ? DIRS.back : DIRS.front); hint(); } if (v === 'turn') viewer.turn(viewer.facing().back ? DIRS.front : DIRS.back); });
$('hand').addEventListener('click', () => { organ = null; paintAt = null; viewer.drawPads([]); moving = false; viewer.setMode('mark'); chooseLayer('skin'); $('panel').innerHTML = ''; $('tip').classList.remove('on'); patient.enter(); voice(); viewer.home(DIRS.front); onView(viewer.facing()); hint(); });
patient = createPatient({ state: () => state, change, esc, credit: CREDIT, home: () => { viewer.home(DIRS.front); hint(); }, announce: hint, painting: () => viewer?.mode === 'paint', asks: Object.fromEntries(Object.entries({ onset: ONSET, duration: DURATION, pattern: PATTERN }).map(([k, l]) => [k, l.map(v => [v, cap(say(v, k))])])), mark: markLandmark, look: s => { look(s.d.region, s.d.k, s); hint(); },
  // A place added later isn't covered by an earlier "no" or "not sure".
  place: (h, at) => change(() => { putSpot(h, at); if (at === null) for (const k in state.links) if (state.links[k]?.a !== 'yes') state.links[k] = null; }), remove: i => change(() => removeSpot(i)),
  moved: () => { if (viewer.mode === 'paint') chooseTool('mark'); else hint(); },
  leave: () => { state.active = 0; paintAt = null; viewer.setMode('mark'); save(); viewer.home(DIRS.front); onView(viewer.facing()); draw(); hint(); $('panel').scrollTop = 0; ($('panel').querySelector('.alarm') || $('panel')).focus({ preventScroll: true }); $('panel').scrollIntoView(); } });
try {
  viewer = new Viewer($('canvas'), { onDetail, onPaint, paintsOn, onSides, onTap, onHover, onView, onSpread, onSpreadMove: p => { viewer.drawMarks(state.spots.map((s, i) => i === state.active ? { ...s, path: [{ p: s.p, n: s.n }, ...p] } : s), state.active); } });
  marks = await (await fetch('models/landmarks.json')).json(); patient.resume(); for (const s of state.spots) if (!s.d.dirs) s.d = describe(s.p, s.n, state.sex, M()); stageWords(); draw(); press('layer', 'skin'); await setSex(state.sex, true); viewer.home(DIRS.front, true); onView(viewer.facing()); hint(); draw();
  window.pinpoint = { viewer, get state() { return state; }, marks, describe, dermatome, sheet, toPdf, toCanvas, sideOf, connections, patient };
} catch (e) { console.error(e); $('loading').hidden = false; $('loading').innerHTML = '<p>This page needs 3D graphics (WebGL), and this browser couldn’t start it. Try a current version of Chrome, Safari, Edge or Firefox.</p>'; }
