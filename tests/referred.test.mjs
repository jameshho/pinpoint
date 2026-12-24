// node --test tests/   Every organ's pain pattern has a source, real places on both bodies, both kinds of words, and parts that exist in the models.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { ORGANS, organsFor, organOf, places } from '../js/referred.js'; import { unpack } from '../js/mesh.js';
const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url)), marks = JSON.parse(read('models/landmarks.json'));
for (const sex of ['male', 'female']) test(`${sex}: every organ is in the model and every place is on the body`, () => {
  const parts = unpack(read(`models/${sex}-simple.bin`)).catalog.map(c => c[0]);
  for (const o of organsFor(sex)) {
    for (const p of o.parts) assert.ok(parts.includes(p), `${o.id}: ${p}`);
    const want = [o.main, o.also].flatMap(x => Array.isArray(x) ? x : x[sex]), got = places(o, sex, marks[sex]); assert.equal(got.length, want.length, `${o.id}: a place is missing`); assert.ok(got.some(x => x.main), o.id);
    for (const x of got) assert.ok(x.everyday && !/~|undefined/.test(x.everyday + x.medical), `${o.id}: ${x.everyday}`);
  } });
test('every pattern names its page and has both wordings', () => { for (const o of ORGANS) { assert.match(o.source.url, /^https:\/\/www\.merckmanuals\.com\/professional\//); assert.ok(o.why && o.plain && (!o.urgent || o.urgent.length === 2), o.id); } });
test('a searched part finds its organ, on either side', () => { assert.equal(organOf('Left kidney', 'male').id, 'kidney'); assert.equal(organOf('Gallbladder', 'female').id, 'gallbladder'); assert.equal(organOf('Uterus', 'male'), undefined); assert.equal(organOf('Spleen', 'male').id, 'spleen'); });
test('the patient’s mode never loads it', () => assert.doesNotMatch(String(read('js/patient.js')), /referred/));
