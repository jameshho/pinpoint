// node --test tests/   What pain at a place often goes with: real places, both kinds of words, a source for each, and never a diagnosis.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { COMMON, commonAt } from '../js/common.js'; import { BY_ID } from '../js/anatomy.js'; import { PLACE, placeName } from '../js/plain.js';
const ids = (...a) => commonAt(...a).map(x => x.id);
test('every entry has real places, both wordings and a reliable page', () => {
  assert.equal(new Set(COMMON.map(c => c.id)).size, COMMON.length, 'an id is used twice');
  for (const c of COMMON) {
    assert.ok(c.at.length && c.at.every(id => BY_ID[id]), `${c.id}: unknown place`); assert.equal(new Set(c.at).size, c.at.length, c.id);
    for (const pair of [c.name, c.when]) assert.ok(pair.length === 2 && pair.every(s => s && !/[.~]$|undefined|'/.test(s)), c.id);
    assert.match(c.source.url, /^https:\/\/(www\.orthoinfo\.org|www\.nhs\.uk|my\.clevelandclinic\.org|www\.merckmanuals\.com\/professional|www\.nhslanarkshire\.scot\.nhs\.uk|www\.cht\.nhs\.uk)\//, c.id); assert.ok(c.source.title, c.id);
  } });
test('the words never diagnose, and the look-alikes come first', () => {
  for (const id of new Set(COMMON.flatMap(c => c.at))) for (const mode of ['medical', 'everyday']) {
    const got = commonAt(id, { mode }); assert.ok(got.length && got.length <= 6, `${id}: ${got.length}`);
    for (const x of got) assert.match(x.text, x.urgent ? /^Can look the same: .+\. Clues: .+\.$/ : /^Often goes with .+\. Typical: .+\.$/);
    assert.deepEqual(got.map(x => x.urgent), got.map(x => x.urgent).sort((a, b) => b - a), id);
  } });
test('an emergency is one in both wordings', () => { for (const c of COMMON) for (const w of [/emergency/, /urgent/]) if (w.test(c.when[0])) assert.match(c.when[1], w, c.id); });
test('the well-known ones are found', () => {
  assert.ok(ids('patella').includes('patellofemoral')); assert.equal(ids('med-calf')[0], 'clot'); assert.ok(ids('lat-epi').includes('tennis-elbow')); assert.ok(ids('plantar-heel').includes('plantar-fasciitis')); assert.equal(ids('snuffbox')[0], 'scaphoid');
  assert.match(commonAt('patella', { mode: 'everyday' })[0].text, /runner’s knee/); });
test('side and sex leave out what does not fit', () => {
  assert.deepEqual(ids('lower-quad', { side: 'R' }), ['appendicitis']); assert.deepEqual(ids('lower-quad', { side: 'L' }), []); assert.deepEqual(ids(placeName('lower-quad', 'L')), []);
  assert.ok(ids('pubis', { sex: 'female' }).includes('pelvic-girdle')); assert.deepEqual(ids('pubis', { sex: 'male' }), []); });
test('a place is found by its id and by both its names', () => {
  for (const id of new Set(COMMON.flatMap(c => c.at))) { const want = ids(id); assert.deepEqual(ids(BY_ID[id].term), want, id); assert.deepEqual(ids(`right ${BY_ID[id].term}`), want, id); if (PLACE[id].includes('~')) assert.deepEqual(ids(placeName(id, 'R')), want, id); }
  for (const x of ['vertex', 'nowhere', '', undefined, null, 'constructor']) assert.deepEqual(commonAt(x), []); });
test('the patient’s mode never loads it', () => assert.doesNotMatch(String(fs.readFileSync(new URL('../js/patient.js', import.meta.url))), /common\.js/));
