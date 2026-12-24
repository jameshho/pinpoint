// node --test tests/   The patient's simple mode: everyday words, and what the clinician sees when several places are marked.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { BY_ID, describe } from '../js/anatomy.js'; import { connections, RULES } from '../js/connections.js'; import { PLACE, PART, FEEL, placeName, plainSpot } from '../js/plain.js';
import { TYPES, ONSET, DURATION, PATTERN, say, summary, questions, linkText, dropFromLinks, symptomsFor } from '../js/clinical.js'; import { REGIONS } from '../js/landmarks.js';
const marks = JSON.parse(fs.readFileSync(new URL('../models/landmarks.json', import.meta.url)));
/** spots as 'id side' or 'id side type' */
const kase = (sex, list, more = {}) => ({ sex, age: '', symptoms: [], flags: [], links: { travel: null, start: null }, ...more, spots: list.map(t => { const [id, k = 'M', type] = t.split(' '), q = marks[sex][id][k]; return { p: q.slice(0, 3), n: q.slice(3), d: describe(q.slice(0, 3), q.slice(3), sex, marks[sex]), types: type ? [type] : [], severity: null, onset: '', duration: '', pattern: [], spread: null }; }) });
const ids = c => connections(c).map(x => (x.urgent ? '!' : '') + x.id);
const yes = s => ({ links: { travel: { a: 'yes', s }, start: null } });

test('every place, part and feeling has everyday words', () => {
  assert.deepEqual(Object.keys(PLACE).sort(), Object.keys(BY_ID).sort()); assert.deepEqual(Object.keys(PART).sort(), [...REGIONS].sort()); assert.deepEqual(FEEL.map(f => f[0]).sort(), [...TYPES].sort());
  for (const l of Object.values(BY_ID)) assert.equal(PLACE[l.id].includes('~'), !l.mid, `${l.id}: ~ only for places with two sides`);
  for (const k of ['L', 'R']) { const names = Object.values(BY_ID).filter(l => !l.mid).map(l => placeName(l.id, k)); assert.equal(new Set(names).size, names.length, 'two places have the same name'); for (const n of names) assert.match(n, k === 'L' ? /left/i : /right/i); }
});
test('the patient’s screen holds no clinical wording', () => {
  const said = [...Object.values(PLACE), ...Object.values(PART), ...FEEL.map(f => f[1])].join(' | '), code = fs.readFileSync(new URL('../js/patient.js', import.meta.url), 'utf8');
  for (const w of ['fossa', 'lateral', 'medial', 'anterior', 'posterior', 'proximal', 'distal', 'dermatome', 'abdomen', 'nerve', 'urgent', 'cauda', 'thrombosis', 'red flag']) assert.ok(!said.toLowerCase().includes(w), w);
  assert.ok(!/connections|clinical\.js|\.title|\.where|dermatome|flags/.test(code), 'js/patient.js must not reach for clinical text'); assert.equal(plainSpot(kase('male', ['patella R']).spots[0].d), 'Right kneecap');
});
test('the patient is asked when it started and what changes it, in the clinician’s own fields', () => {
  const page = fs.readFileSync(new URL('../js/patient.js', import.meta.url), 'utf8'), app = fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(page, /nav\('feel', 'began'\)/); assert.match(page, /nav\('bad', 'changes'/); assert.match(page, /nav\('began', 'more'/); assert.match(app, /onset: ONSET, duration: DURATION, pattern: PATTERN/);
  for (const v of [...ONSET, ...DURATION, ...PATTERN]) assert.ok(say(v), v);
  const c = kase('male', ['med-calf R']); Object.assign(c.spots[0], { onset: 'after injury', duration: '1 to 7 days', pattern: ['worse with movement'] }); for (const t of [summary(c), questions(c)[0][1]]) { assert.match(t, /after injury/); assert.match(t, /1 to 7 days/); assert.match(t, /worse with movement/); }
});
for (const sex of ['male', 'female']) test(`${sex}: connections that should be found`, () => {
  const want = [[['sternum', 'biceps L'], '!heart'], [['sternum', 'jaw-angle L'], '!heart'], [['nipple L', 'biceps R'], '!heart'], [['epigastrium', 'biceps L'], '!heart-upper'], [['sternum', 't4'], '!aorta-chest'], [['med-calf R', 'mcl5 R'], '!clot'], [['upper-quad L', 'ac L'], '!spleen'], [['l5', 'hamstring L', 'hamstring R'], '!both-legs'],
    [['temple R', 'tmj R'], 'temporal'], [['umbilicus', 'lower-quad R'], 'appendix'], [['epigastrium', 'l2'], 'aorta-belly'], [['upper-quad R', 'scap-angle R'], 'gallbladder'], [['cva L', 'inguinal L'], 'ureter'], [['groin L', 'patella L'], 'hip-knee'], [['suboccipital R', 'supraorbital R'], 'neck-head'], [['ear L', 'lower-teeth L'], 'ear'], [['cheek R', 'upper-teeth R'], 'sinus'], [['l5', 'buttock L'], 'back-buttock'],
    [['c7', 'thumb-tip R'], 'neck-root'], [['l5', 'midfoot L'], 'back-root'], [['t10', 'umbilicus'], 'aorta-belly'], [['med-joint R', 'pes R'], 'neighbours'], [['deltoid R', 'patella R'], 'same-side']];
  const bad = []; for (const [spots, id] of want) for (const list of [spots, [...spots].reverse()]) { const got = ids(kase(sex, list)); if (!got.includes(id)) bad.push(`${list.join(' + ')}: ${got.join(', ') || 'nothing'}, expected ${id}`); } assert.deepEqual(bad, []);
});
test('the nerve root is named from the app’s own dermatome map', () => {
  assert.match(connections(kase('male', ['c7', 'thumb-tip R']))[0].title, /^C6 nerve root, right$/); assert.match(connections(kase('male', ['l5', 'mt5-base L']))[0].title, /^S1 nerve root, left$/);
  assert.match(connections(kase('female', ['peroneals L', 'midfoot L']))[0].title, /^L5 nerve root, left$/); });
test('nothing is said when nothing fits', () => {
  for (const list of [['patella R'], ['patella R', 'lat-epi L'], ['great-toe L', 'ear R'], ['vertex', 'great-toe R']]) assert.deepEqual(ids(kase('male', list)), [], list.join(' + '));
  assert.deepEqual(ids(kase('male', ['groin L', 'patella R'])), [], 'opposite sides'); assert.ok(!ids(kase('male', ['sternum', 'scap-angle R'])).includes('!aorta-chest'), 'not between the shoulder blades'); assert.ok(!ids(kase('male', ['c7', 'thumb-tip R', 'patella L'])).includes('same-side')); });
test('sex, age, feeling and the patient’s answers change what is urgent', () => {
  assert.deepEqual(ids(kase('female', ['lower-quad L', 'ac R'])), ['!pelvic-blood']); assert.ok(!ids(kase('male', ['lower-quad L', 'ac R'])).includes('!pelvic-blood')); assert.deepEqual(ids(kase('male', ['testis R', 'lower-quad R'])), ['!testis']);
  assert.deepEqual(ids(kase('female', ['vulva M numbness', 'l5'])), ['!saddle']); assert.ok(!ids(kase('female', ['vulva', 'l5'])).includes('!saddle'));
  assert.deepEqual(ids(kase('male', ['epigastrium', 'l4'], { age: '65 or over' })), ['!aorta-belly']); assert.deepEqual(ids(kase('male', ['temple L', 'tmj L'], { age: '40 to 64' })), ['!temporal']); assert.deepEqual(ids(kase('male', ['temple L', 'tmj L'], { age: '18 to 39' })), ['temporal']);
  assert.deepEqual(ids(kase('male', ['umbilicus', 'lower-quad R'], yes([0, 1]))), ['!appendix']); assert.deepEqual(ids(kase('male', ['umbilicus', 'lower-quad R', 'great-toe L'], yes([0, 2]))), ['appendix']);
  assert.match(connections(kase('male', ['groin L', 'patella L'], { age: 'teen' }))[0].why, /epiphysis/); });
test('the list stays short, urgent first, and joins spots with the same reason', () => {
  const c = connections(kase('male', ['sternum', 'biceps L', 'jaw-angle L'])); assert.equal(c[0].id, 'heart'); assert.deepEqual(c[0].spots, [0, 1, 2]);
  const many = connections(kase('male', ['l5', 'midfoot L', 'groin L', 'patella L', 'c7', 'thumb-tip R', 'ear L', 'tmj L', 'cheek R', 'upper-teeth R', 'sternum'])); assert.ok(many.filter(x => !x.urgent).length <= 4); assert.ok(many.every((x, i) => !i || many[i - 1].urgent >= x.urgent)); });
test('red flags still cover every marked region together', () => { const { flags } = symptomsFor(kase('male', ['sternum', 'med-calf L']).spots.map(s => s.d.region), 'male'); for (const f of ['shortness of breath', 'one-sided calf swelling']) assert.ok(flags.includes(f)); });
test('every rule names its basis and stays careful', () => { for (const r of RULES) { assert.ok(r.basis.length > 10, r.id); assert.ok(r.title && r.why, r.id); } assert.equal(new Set(RULES.map(r => r.id)).size, RULES.length); });
test('what the patient said goes into the notes and the question, without the app’s ideas', () => {
  const c = kase('male', ['sternum', 'biceps L'], { links: { travel: { a: 'yes', s: [0, 1] }, start: { a: 'no', s: [0, 1] } } });
  assert.equal(linkText(c), 'The patient reports that the pain travels between areas 1 and 2 and that the pain in areas 1 and 2 did not start at the same time.');
  assert.match(summary(c), /The patient reports/); assert.match(questions(c)[0][1], /travels between the first and the second area/); assert.ok(!/heart/i.test(summary(c) + questions(c)[0][1]));
  assert.equal(linkText(kase('male', ['sternum', 'biceps L', 'ear L'], yes([]))), 'The patient reports that the pain travels between some of the marked areas.'); assert.equal(linkText(kase('male', ['sternum'], yes([0]))), ''); });
test('removing a spot keeps the answers on the right spots', () => {
  assert.deepEqual(dropFromLinks({ travel: { a: 'yes', s: [1, 2] }, start: null }, 0), { travel: { a: 'yes', s: [0, 1] }, start: null }); assert.deepEqual(dropFromLinks({ travel: { a: 'yes', s: [0, 1] }, start: { a: 'no', s: [0, 1, 2] } }, 1), { travel: null, start: { a: 'no', s: [0, 1] } }); });
