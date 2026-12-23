// node --test tests/   Checks the wording and the dermatome map against known anatomy.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { describe, BY_ID, search, MIDLINE } from '../js/anatomy.js'; import { summary, questions, symptomsFor } from '../js/clinical.js';
const marks = JSON.parse(fs.readFileSync(new URL('../models/landmarks.json', import.meta.url)));
const at = (sex, id, k, off = [0, 0, 0]) => { const q = marks[sex][id][k]; return describe(q.slice(0, 3).map((v, i) => v + off[i]), q.slice(3), sex, marks[sex]); };

for (const sex of ['male', 'female']) {
  test(`${sex}: every landmark is placed and describes itself, on the right side`, () => {
    for (const l of Object.values(BY_ID)) { if (l.sex && l.sex !== sex) continue; const sides = l.mid ? ['M'] : ['R', 'L']; assert.deepEqual(Object.keys(marks[sex][l.id]).sort(), [...sides].sort(), l.id);
      for (const k of sides) { const d = at(sex, l.id, k); assert.equal(d.id, l.id); assert.ok(d.over); if (k !== 'M') { assert.equal(d.side, k); assert.match(d.title, k === 'R' ? /^Right / : /^Left /); assert.equal(marks[sex][l.id][k][0] > MIDLINE[sex], k === 'L', `${l.id} ${k}`); } } } });
  test(`${sex}: dermatomes match the ASIA key points`, () => {
    const want = { clavicle: 'C4', deltoid: 'C5', 'radial-styloid': 'C6', 'thumb-tip': 'C6', tip3: 'C7', tip5: 'C8', nipple: /T[456]/, xiphoid: /T[67]/, umbilicus: 'T10', inguinal: 'L1', quad: /L[23]/, 'med-fem-epi': 'L3', 'med-mal': 'L4', midfoot: 'L5', 'mt5-base': 'S1', 'achilles-ins': 'S1', popliteal: 'S2', occiput: 'C2', forehead: 'V1', cheek: 'V2', chin: 'V3' }, bad = [];
    for (const id in want) for (const k in marks[sex][id]) { const d = at(sex, id, k).dermatome; if (!(want[id] instanceof RegExp ? want[id].test(d) : want[id] === d)) bad.push(`${id} ${k}: ${d}, expected ${want[id]}`); } assert.deepEqual(bad, []); });
}
test('directions use the right words', () => {
  assert.match(at('male', 'shin', 'R', [0, -.03, 0]).where, /about 3 cm distal to the right/); assert.match(at('male', 'shin', 'L', [0, .03, 0]).where, /proximal to the left/);
  assert.match(at('male', 'umbilicus', 'M', [-.045, 0, 0]).where, /to the right of the periumb/); assert.match(at('male', 'umbilicus', 'M', [.045, 0, 0]).where, /to the left of the periumb/);
  assert.match(at('male', 'quad', 'R', [.03, 0, 0]).where, /medial to the right/); assert.match(at('male', 'quad', 'L', [.03, 0, 0]).where, /lateral to the left/); });
test('sex-specific content stays with that body', () => { assert.ok(!search('scrotum', 'female', []).length); assert.ok(search('scrotum', 'male', []).length); assert.ok(symptomsFor(['abdomen'], 'female').flags.includes('possible pregnancy')); assert.ok(!symptomsFor(['abdomen'], 'male').flags.includes('possible pregnancy')); });
test('search understands everyday words and sides', () => { assert.equal(search('left kneecap', 'male', [])[0].k, 'L'); assert.equal(search('kneecap', 'male', [])[0].id, 'patella'); assert.equal(search('tennis elbow', 'male', [])[0].id, 'lat-epi'); });
test('summary and questions read properly', () => { const c = { sex: 'female', age: '18 to 39', symptoms: ['nausea'], flags: [], spots: [{ d: at('female', 'lower-quad', 'R'), types: ['sharp'], severity: 0, onset: 'sudden', duration: 'hours', pattern: [], spread: null }] };
  assert.equal(summary(c), 'Female adult aged 18 to 39.\nSharp pain over the right iliac fossa (lower quadrant), 0/10 in severity, sudden in onset, present for hours.\nAssociated symptoms: nausea.'); assert.match(questions(c)[0][1], /for a female adult aged 18 to 39 with sharp pain over the right iliac fossa/); });
