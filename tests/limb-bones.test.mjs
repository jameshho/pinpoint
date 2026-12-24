// node --test tests/   The bones of the feet, hands and arms: inside the skin, on the right side, and close to the places that are named after them.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { gzipSync } from 'node:zlib';
import { unpack } from '../js/mesh.js'; import { search } from '../js/anatomy.js'; import { LIMB_BONES, plainPart } from '../js/plain.js'; import { Solid } from '../tools/warp.mjs';
const root = new URL('../', import.meta.url), read = f => fs.readFileSync(new URL(f, root)), marks = JSON.parse(read('models/landmarks.json')), MID = { male: -.003, female: -.013 };
/** Landmark: the bones it is named after, and how far (mm) the skin there may be from the nearest of them. Measured on both bodies and both sides, then a few millimetres added. */
const NEAR = {
  'lat-mal': ['fibula', 16], 'med-mal': ['tibia', 16], 'med-mal-tip': ['tibia', 20], 'heel-back': ['calcaneus', 17], 'heel-pad': ['calcaneus', 13], 'plantar-heel': ['calcaneus', 15], 'heel-lat': ['calcaneus', 18], 'achilles-ins': ['calcaneus', 20], 'talar-head': ['talus', 19], cuboid: ['cuboid', 14], 'mt5-base': ['fifth metatarsal', 17], 'mt5-shaft': ['fifth metatarsal', 18], 'navicular-dors': ['navicular', 20],
  'mt1-base': ['first metatarsal', 9], midfoot: ['second metatarsal', 13], 'mt3-base': ['third metatarsal', 9], 'mt1-shaft': ['first metatarsal', 13], 'mt2-shaft': ['second metatarsal', 15], 'mt3-shaft': ['third metatarsal', 12], 'mt4-shaft': ['fourth metatarsal', 16], mtp2: ['second metatarsal', 14], mtp3: ['third metatarsal', 12], mtp4: ['fourth metatarsal', 14], mtp5: ['fifth metatarsal', 9], 'mtp1-dors': ['first metatarsal', 13], 'great-mtp': ['first metatarsal', 13],
  'mt1-head': ['sesamoid bones of the big toe', 17], 'mt5-head': ['fifth metatarsal', 13], 'great-toe': ['proximal phalanx of the big toe', 12], 'hallux-nail': ['distal phalanx of the big toe', 12],
  'lat-epi': ['humerus', 21], 'med-epi': ['humerus', 16], olecranon: ['ulna', 22], 'radial-head': ['radius', 22], 'radial-styloid': ['radius', 10], 'ulnar-styloid': ['ulna', 10], lister: ['radius', 13], snuffbox: ['scaphoid', 20], 'scaph-tub': ['scaphoid', 19], pisiform: ['pisiform', 14], hamate: ['hamate', 19], 'thumb-cmc': ['first metacarpal', 18], 'thumb-mcp': ['first metacarpal', 10], 'thumb-tip': ['distal phalanx of the thumb', 12],
  ...Object.fromEntries([['second', 'index'], ['third', 'middle'], ['fourth', 'ring'], ['fifth', 'little']].flatMap(([n, f], i) => [[`mcp${i + 2}`, [`${n} metacarpal`, 8]], [`pip${i + 2}`, [`middle phalanx of the ${f} finger`, 11]], [`tip${i + 2}`, [`distal phalanx of the ${f} finger`, 9]]])),
};
const SOURCE_FOOT = [['navicular', 0.333], ['cuboid', 0.31], ['medial cuneiform', 0.39], ['first metatarsal', 0.495], ['second metatarsal', 0.473], ['third metatarsal', 0.471], ['proximal phalanx of the big toe', 0.752]];
for (const sex of ['male', 'female']) {
  const file = unpack(read(`models/${sex}-limbbones.bin`)).parts, all = Object.fromEntries([...unpack(read(`models/${sex}-bones.bin`)).parts, ...file].filter(p => p.layer === 'bones').map(p => [p.name, p.pos])), skin = unpack(read(`models/${sex}-detail.bin`)).parts[0];
  test(`${sex}: every foot, hand and arm bone is there on both sides, on its own side, and has a name in everyday words`, () => {
    assert.deepEqual(file.map(p => p.name).sort(), Object.keys(LIMB_BONES).flatMap(n => [`Left ${n}`, `Right ${n}`]).sort());
    for (const p of file) { let x = 0; for (let i = 0; i < p.pos.length; i += 3) x += p.pos[i] / (p.pos.length / 3); assert.ok((x - MID[sex]) * (p.name.startsWith('Left') ? 1 : -1) > .05, p.name); assert.notEqual(plainPart(p.name), p.name); }
  });
  test(`${sex}: no foot, hand or arm bone sticks out of the skin`, () => {
    const solid = new Solid(skin.pos, skin.index), out = []; for (const p of file) for (let i = 0; i < p.pos.length; i += 3) if (!solid.inside([p.pos[i], p.pos[i + 1], p.pos[i + 2]])) { out.push(p.name); break; } assert.deepEqual(out, []);
  });
  test(`${sex}: each bony place is close to its own bone, left and right`, () => {
    const far = []; for (const [id, [bone, most]] of Object.entries(NEAR)) for (const [k, S] of [['L', 'Left'], ['R', 'Right']]) { const q = marks[sex][id][k], pos = all[`${S} ${bone}`]; let d = 9; for (let i = 0; i < pos.length; i += 3) d = Math.min(d, Math.hypot(pos[i] - q[0], pos[i + 1] - q[1], pos[i + 2] - q[2])); if (d * 1e3 > most) far.push(`${id} ${k}: ${(d * 1e3).toFixed(1)} mm from the ${bone}, at most ${most}`); } assert.deepEqual(far, []);
  });
  // A place on a shaft doesn't show whether a bone lies too far forward, so the joints of the foot are compared with the source man's own foot: from the back of the heel bone (0) to the tip of the big toe (1).
  test(`${sex}: the joints of the foot lie as far along it as in the foot the bones come from`, () => {
    for (const S of ['Left', 'Right']) { const pts = n => { const p = all[`${S} ${n}`], out = []; for (let i = 0; i < p.length; i += 3) out.push([p[i], p[i + 2]]); return out; }, mean = p => [0, 1].map(a => p.reduce((s, q) => s + q[a], 0) / p.length), a = mean(pts('calcaneus')), b = mean(pts('distal phalanx of the second toe')), l = Math.hypot(b[0] - a[0], b[1] - a[1]), along = n => pts(n).map(q => (q[0] * (b[0] - a[0]) + q[1] * (b[1] - a[1])) / l), lo = Math.min(...along('calcaneus')), hi = Math.max(...along('distal phalanx of the big toe'));
      for (const [n, want] of SOURCE_FOOT) { const got = (Math.min(...along(n)) - lo) / (hi - lo); assert.ok(Math.abs(got - want) < .08, `${S} ${n}: starts at ${got.toFixed(3)}, in the source at ${want}`); } }
  });
  test(`${sex}: they come with the Bones layer only, and stay small`, () => {
    assert.ok(gzipSync(read(`models/${sex}-limbbones.bin`)).length < 4e5); assert.ok(!unpack(read(`models/${sex}-simple.bin`)).catalog.some(c => c[2] === 'limbbones')); assert.ok(!/limbbones/.test(read('index.html').toString()));
  });
}
test('the search finds them by both names', () => {
  const parts = Object.keys(LIMB_BONES).flatMap(n => ['Left', 'Right'].map(s => ({ name: `${s} ${n}`, layer: 'bones' }))); assert.ok(search('left talus', 'male', parts).some(h => h.name === 'Left talus')); assert.ok(search('right scaphoid', 'male', parts).some(h => h.name === 'Right scaphoid')); assert.ok(search('heel bone', 'male', parts, true, plainPart).some(h => /calcaneus/.test(h.name)));
});
