// node --test tests/   The muscles sit where they should, are named right, and never reach the patient's screen.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { gzipSync } from 'node:zlib';
import { unpack, normals } from '../js/mesh.js'; import { search, describe } from '../js/anatomy.js'; import { summary } from '../js/clinical.js'; import { Solid } from '../tools/warp.mjs'; import { parseStl } from '../tools/muscle-sources.mjs';
const root = new URL('../', import.meta.url), read = f => fs.readFileSync(new URL(f, root)), marks = JSON.parse(read('models/landmarks.json'));
const names = sex => { const f = read(`models/${sex}-musclenames.bin`), l = f.readUInt32LE(0), h = JSON.parse(f.subarray(4, 4 + l)), b = f.subarray(4 + l), n = b.length / 2; return { ...h, n, at: i => h.lists[b[i] | b[n + i] << 8].map(k => h.names[k]) }; };
/** What each landmark's own text (or plain anatomy) says lies there. first: the outermost one. Checked left and right on both bodies. */
const WANT = { forehead: ['first', /frontalis/], temple: ['first', /temporalis/], mastoid: ['some', /sternocleidomastoid/], 'jaw-angle': ['first', /masseter/], suboccipital: ['some', /rectus capitis/], scm: ['some', /sternocleidomastoid/], 'neck-para': ['some', /splenius capitis/], 'post-triangle': ['some', /levator scapulae/], trap: ['first', /upper trapezius/], c7: ['some', /trapezius/],
  deltoid: ['first', /deltoid/], 'gh-post': ['some', /infraspinatus/], coracoid: ['first', /pectoralis major/], bicipital: ['some', /deltoid/], infraspinatus: ['first', /infraspinatus/], rhomboid: ['first', /trapezius/], 'scap-angle': ['first', /latissimus/], biceps: ['first', /biceps brachii/], triceps: ['first', /triceps/], olecranon: ['first', /triceps/], 'cubital-fossa': ['some', /brachialis/],
  'volar-forearm': ['first', /flexor carpi radialis|palmaris|flexor digitorum/], 'dorsal-forearm': ['first', /^extensor/], 'volar-wrist': ['first', /^flexor|palmaris/], 'dorsal-wrist': ['some', /extensor digitorum/], hypothenar: ['first', /digiti minimi/], palm: ['first', /palmaris longus/], costochondral: ['first', /pectoralis major/], 'lower-ribs': ['first', /external oblique/],
  'upper-quad': ['first', /rectus abdominis/], flank: ['first', /external oblique/], 'lower-quad': ['first', /rectus abdominis/], t7: ['some', /spinalis/], l4: ['some', /multifidus/], cva: ['some', /iliocostalis/], 'lumbar-para': ['first', /erector spinae/], groin: ['some', /iliacus/], buttock: ['first', /gluteus maximus/], quad: ['first', /rectus femoris/], itb: ['first', /vastus lateralis/], hamstring: ['first', /biceps femoris|semitendinosus/],
  'med-calf': ['first', /gastrocnemius \(medial head\)/], 'lat-calf': ['some', /gastrocnemius \(lateral head\)/], soleus: ['first', /soleus/], peroneals: ['some', /fibularis longus/] };
/** The fit isn't good enough there: nothing may be named, or it must be right. Fingertips have no muscle bellies, and no foot muscles were fitted. */
const NOT = /^(pip|tip|thumb-tip)|^(ant-ankle|lat-mal|atfl|med-mal|tarsal-tunnel|achilles|achilles-ins|navicular|mt5-base|midfoot|great-mtp|great-toe|lesser-toes|plantar-heel|arch|mt[135]-head)$/, RIGHT = { 'lat-epi': /^extensor/, 'med-epi': /pronator teres|^flexor/, 'cubital-tunnel': /flexor carpi ulnaris/, 'radial-styloid': /pollicis (longus|brevis)/, thenar: /pollicis/, adductors: /adductor|gracilis|pectineus/, nipple: /pectoralis major/ };
for (const sex of ['male', 'female']) {
  const N = names(sex), parts = unpack(read(`models/${sex}-muscles.bin`)).parts, skin = unpack(read(`models/${sex}-detail.bin`)).parts[0], normal = normals(skin.pos, skin.index);
  const under = q => { let b = -1, d = 9; for (let i = 0; i < skin.pos.length; i += 3) { const e = (skin.pos[i] - q[0]) ** 2 + (skin.pos[i + 1] - q[1]) ** 2 + (skin.pos[i + 2] - q[2]) ** 2; if (e < d && normal[i] * q[3] + normal[i + 1] * q[4] + normal[i + 2] * q[5] > .3) { d = e; b = i / 3; } } return N.at(b); };
  test(`${sex}: the muscle files belong together and stay small`, () => {
    assert.equal(N.n, skin.pos.length / 3); assert.deepEqual(N.parts, parts.map(p => p.name)); assert.ok(parts.every(p => p.layer === 'muscles')); assert.ok(gzipSync(read(`models/${sex}-muscles.bin`)).length < 2.5e6); assert.ok(gzipSync(read(`models/${sex}-musclenames.bin`)).length < 1e5);
    for (const p of parts) { const twin = p.name.replace(/^(Left|Right)/, s => s === 'Left' ? 'Right' : 'Left'); assert.ok(twin === p.name || N.parts.includes(twin), p.name); const mid = p.pos.reduce((s, v, i) => i % 3 ? s : s + v, 0) / (p.pos.length / 3) - (sex === 'male' ? -.003 : -.013); if (twin !== p.name) assert.ok(mid * (p.name.startsWith('Left') ? 1 : -1) > -.004, `${p.name} is on the wrong side (${mid})`); /* the ones along the spine lie within millimetres of the midline */ }
  });
  test(`${sex}: the muscle under each landmark is the one its text names, left and right`, () => {
    const bad = []; let n = 0; for (const id in WANT) for (const k in marks[sex][id]) { const got = under(marks[sex][id][k]), [how, re] = WANT[id]; n++; if (!(how === 'first' ? got.slice(0, 1) : got).some(m => re.test(m))) bad.push(`${id} ${k}: ${got.join(', ') || 'nothing'}`); } assert.deepEqual(bad, [], `${bad.length} of ${n}`);
    for (const id in marks[sex]) for (const k in marks[sex][id]) { const got = under(marks[sex][id][k]); if (NOT.test(id)) assert.deepEqual(got, [], `${id} ${k}`); if (RIGHT[id] && got.length) assert.ok(got.some(m => RIGHT[id].test(m)), `${id} ${k}: ${got}`); }
  });
  test(`${sex}: no muscle pokes through the skin`, () => {
    const solid = new Solid(skin.pos, skin.index); let out = 0, n = 0; for (const p of parts) for (let i = 0; i < p.pos.length; i += 9) { n++; if (!solid.inside([p.pos[i], p.pos[i + 1], p.pos[i + 2]])) out++; } console.log(`${sex}: ${out} of ${n} sampled corners outside the skin`); assert.ok(out <= n * .001, `${out} of ${n}`);
  });
  test(`${sex}: the thigh muscle that came with the body lies where the new one was fitted`, () => {
    for (const side of ['Left', 'Right']) { const mid = f => { const p = unpack(read(`models/${sex}-${f}.bin`)).parts.find(p => p.name.toLowerCase() === `${side} rectus femoris`.toLowerCase()), o = [0, 0, 0]; p.pos.forEach((v, i) => { o[i % 3] += v / (p.pos.length / 3); }); return o; }, a = mid('bones'), b = mid('muscles'); assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) < .035, `${side} ${a} ${b}`); }
  });
}
test('search finds muscles, by everyday names too, after the places to mark', () => {
  const parts = names('male').parts.map(name => ({ name, layer: 'muscles' })), hit = q => search(q, 'male', parts); assert.equal(hit('left supraspinatus')[0].name, 'Left supraspinatus'); assert.ok(hit('hamstrings').some(h => /semitendinosus/.test(h.name))); assert.ok(hit('rotator cuff left').some(h => h.name === 'Left infraspinatus')); assert.equal(hit('left biceps')[0].kind, 'spot');
});
test('the notes name the muscles; a spot without them reads as before', () => {
  const q = marks.male.biceps.L, d = describe(q.slice(0, 3), q.slice(3), 'male', marks.male), c = m => ({ sex: 'male', age: '', symptoms: [], flags: [], links: {}, spots: [{ d, types: [], severity: null, onset: '', duration: '', pattern: [], muscles: m }] });
  assert.match(summary(c(['biceps brachii', 'brachialis'])), /Muscles there \(from a 3D model, approximate\): biceps brachii, brachialis\./); assert.equal(summary(c([])), summary(c(null))); assert.ok(!/Muscles/.test(summary(c([]))));
});
test('the patient’s screen names no muscles, and the credits are there', () => {
  assert.ok(!/muscle/i.test(read('js/patient.js').toString())); const app = read('js/app.js').toString();
  assert.ok(app.includes('Test version, not reviewed by a clinician. Not for patient care. For describing and looking up pain, not for diagnosis. Body models: Human Reference Atlas,')); assert.equal(app.split('BodyParts3D, © The Database Center for Life Science licensed under').length, 3); assert.equal(app.split('10.1038/s41597-022-01905-2').length, 4);
});
test('muscles are not in the first files, so the first tap stays as fast', () => { for (const sex of ['male', 'female']) assert.ok(!unpack(read(`models/${sex}-simple.bin`)).catalog.some(c => c[1] === 'muscles')); assert.ok(!/muscle[^<]*\.bin/.test(read('index.html').toString())); });
test('STL files are read in both forms, and a broken one is refused', () => {
  const tri = [[0, 0, 0], [1, 0, 0], [0, 1, 0]], bin = Buffer.alloc(134); bin.writeUInt32LE(1, 80); tri.flat().forEach((v, i) => bin.writeFloatLE(v, 96 + i * 4)); const text = Buffer.from(`solid x\nfacet normal 0 0 1\nouter loop\n${tri.map(v => `vertex ${v.join(' ')}`).join('\n')}\nendloop\nendfacet\nendsolid x\n`);
  for (const b of [bin, text]) assert.equal([...parseStl(b).idx].length, 3); assert.throws(() => parseStl(bin.subarray(0, 120))); assert.throws(() => parseStl(Buffer.from(text.toString().replace(/vertex 0 1 0\n/, ''))));
});
test('without the source files the builder stops with a clear message and writes nothing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pinpoint-')); fs.mkdirSync(path.join(dir, 'models')); fs.copyFileSync(new URL('models/landmarks.json', root), path.join(dir, 'models/landmarks.json')); try { let e; try { execFileSync(process.execPath, [new URL('tools/build-muscles.mjs', root).pathname, '--cache', path.join(dir, 'cache')], { cwd: dir, stdio: 'pipe' }); } catch (x) { e = x; } assert.ok(e); const said = `${e.stdout}${e.stderr}`; console.log(said.trim().split('\n')[0]); assert.match(said, /Stopped, nothing was written.*missing/s); assert.deepEqual(fs.readdirSync(path.join(dir, 'models')), ['landmarks.json']); } finally { fs.rmSync(dir, { recursive: true }); }
});
