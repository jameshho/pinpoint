// Where the muscles come from: one reader and one list of names per source. tools/build-muscles.mjs does the fitting. Text inside the source files is only ever read as data.
// Each part comes back as {name, side: 'Left' | 'Right' | '', pos, idx} in metres, +x the person's left, +y up, +z front.
import fs from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';

export class Missing extends Error {}
const need = (file, what) => { if (!fs.existsSync(file)) throw new Missing(`${what} is missing: ${file}`); return file; };

/* ── BodyParts3D: one man, a zip of OBJ files named by organ number. Millimetres, y towards the back, z up. Used for head, trunk and arms. ── */
export const BP3D = 'models-src/bodyparts3d';
/** Name in the app: the parts it is made of. ~ stands for left or right; without ~ the part is cut down the middle, except the ones in WHOLE. */
export const UPPER = {
  frontalis: '~ frontalis', occipitalis: '~ occipitalis', temporalis: '~ temporalis', masseter: 'superficial part of ~ masseter|deep part of ~ masseter', 'medial pterygoid': '~ medial pterygoid', 'lateral pterygoid': 'upper head of ~ lateral pterygoid|lower head of ~ lateral pterygoid',
  'orbicularis oculi': 'orbital part of ~ orbicularis oculi|palpebral part of ~ orbicularis oculi', 'corrugator supercilii': '~ corrugator supercilii', procerus: '~ procerus', nasalis: '~ nasalis', 'orbicularis oris': 'orbicularis oris', buccinator: '~ buccinator', 'zygomaticus major': '~ zygomaticus major', 'zygomaticus minor': '~ zygomaticus minor', risorius: '~ risorius',
  'levator labii superioris': '~ levator labii superioris|~ levator labii superioris alaeque nasi', 'levator anguli oris': '~ levator anguli oris', 'depressor anguli oris': '~ depressor anguli oris', 'depressor labii inferioris': '~ depressor labii inferioris', mentalis: '~ mentalis',
  platysma: '~ platysma', sternocleidomastoid: '~ sternocleidomastoid', digastric: 'anterior belly of ~ digastric|posterior belly of ~ digastric|~ intermediate tendon', mylohyoid: '~ mylohyoid', geniohyoid: '~ geniohyoid', stylohyoid: '~ stylohyoid', sternohyoid: '~ sternohyoid', sternothyroid: '~ sternothyroid', thyrohyoid: '~ thyrohyoid', omohyoid: '~ omohyoid',
  'anterior scalene': '~ scalenus anterior', 'middle scalene': '~ scalenus medius', 'posterior scalene': '~ scalenus posterior', 'longus colli': 'superior oblique part of ~ longus colli|inferior oblique part of ~ longus colli|vertical intermediate part of ~ longus colli', 'longus capitis': '~ longus capitis',
  'rectus capitis posterior major': '~ rectus capitis posterior major', 'rectus capitis posterior minor': '~ rectus capitis posterior minor', 'obliquus capitis superior': '~ obliquus capitis superior', 'obliquus capitis inferior': '~ obliquus capitis inferior', 'splenius capitis': '~ splenius capitis', 'splenius cervicis': '~ splenius cervicis',
  'semispinalis capitis': '~ semispinalis capitis', 'semispinalis cervicis': '~ semispinalis cervicis', 'semispinalis thoracis': '~ semispinalis thoracis', multifidus: '~ multifidus',
  'iliocostalis (erector spinae)': '~ iliocostalis lumborum|~ iliocostalis thoracis|~ iliocostalis cervicis', 'longissimus (erector spinae)': '~ longissimus thoracis|~ longissimus cervicis|~ longissimus capitis', 'spinalis (erector spinae)': '~ spinalis thoracis|~ spinalis cervicis',
  'upper trapezius': 'descending part of ~ trapezius', 'middle trapezius': 'transverse part of ~ trapezius', 'lower trapezius': 'ascending part of ~ trapezius', 'levator scapulae': '~ levator scapulae', 'rhomboid major': '~ rhomboid major', 'rhomboid minor': '~ rhomboid minor', 'latissimus dorsi': '~ latissimus dorsi',
  'serratus posterior superior': '~ serratus posterior superior', 'serratus posterior inferior': '~ serratus posterior inferior', 'quadratus lumborum': '~ quadratus lumborum',
  'pectoralis major': 'clavicular part of ~ pectoralis major|sternocostal part of ~ pectoralis major|abdominal part of ~ pectoralis major', 'pectoralis minor': '~ pectoralis minor', subclavius: '~ subclavius', 'serratus anterior': '~ serratus anterior', 'external intercostals': 'external intercostal muscle', 'internal intercostals': 'internal intercostal muscle', 'transversus thoracis': '~ transversus thoracis', diaphragm: 'diaphragm',
  'rectus abdominis': '~ rectus abdominis', pyramidalis: '~ pyramidalis', 'external oblique': '~ external oblique', 'internal oblique': '~ internal oblique', 'transversus abdominis': '~ transversus abdominis',
  'anterior deltoid': 'clavicular part of ~ deltoid', 'middle deltoid': 'acromial part of ~ deltoid', 'posterior deltoid': 'spinal part of ~ deltoid', supraspinatus: '~ supraspinatus', infraspinatus: '~ infraspinatus muscle', subscapularis: '~ subscapularis', 'teres major': '~ teres major', 'teres minor': '~ teres minor',
  coracobrachialis: '~ coracobrachialis', 'biceps brachii': 'long head of ~ biceps brachii|short head of ~ biceps brachii', brachialis: '~ brachialis', 'triceps brachii': 'long head of ~ triceps brachii|lateral head of ~ triceps brachii|medial head of ~ triceps brachii', anconeus: '~ anconeus',
  brachioradialis: '~ brachioradialis', 'pronator teres': 'humeral head of ~ pronator teres|ulnar head of ~ pronator teres', 'pronator quadratus': '~ pronator quadratus', supinator: '~ supinator', 'flexor carpi radialis': '~ flexor carpi radialis', 'palmaris longus': '~ palmaris longus', 'flexor carpi ulnaris': 'humeral head of ~ flexor carpi ulnaris|ulnar head of ~ flexor carpi ulnaris',
  'flexor digitorum superficialis': 'humeroulnar head of ~ flexor digitorum superficialis|radial head of ~ flexor digitorum superficialis', 'flexor digitorum profundus': '~ flexor digitorum profundus', 'flexor pollicis longus': '~ flexor pollicis longus',
  'extensor carpi radialis longus': '~ extensor carpi radialis longus', 'extensor carpi radialis brevis': '~ extensor carpi radialis brevis', 'extensor digitorum': '~ extensor digitorum', 'extensor digiti minimi': '~ extensor digiti minimi', 'extensor carpi ulnaris': 'humeral head of ~ extensor carpi ulnaris|ulnar head of ~ extensor carpi ulnaris',
  'abductor pollicis longus': '~ abductor pollicis longus', 'extensor pollicis brevis': '~ extensor pollicis brevis', 'extensor pollicis longus': '~ extensor pollicis longus', 'extensor indicis': '~ extensor indicis',
  'abductor pollicis brevis': '~ abductor pollicis brevis', 'flexor pollicis brevis': 'superficial head of ~ flexor pollicis brevis|deep head of ~ flexor pollicis brevis', 'opponens pollicis': '~ opponens pollicis', 'adductor pollicis': 'oblique head of ~ adductor pollicis|transverse head of ~ adductor pollicis',
  'abductor digiti minimi of the hand': 'abductor digiti minimi of ~ hand', 'flexor digiti minimi brevis of the hand': 'flexor digiti minimi brevis of ~ hand', 'opponens digiti minimi': 'opponens digiti minimi of ~ hand', 'lumbricals of the hand': 'set of lumbricals of ~ hand', 'dorsal interossei of the hand': 'set of dorsal interossei of ~ hand', 'palmar interossei': 'set of palmar interossei of ~ hand',
};
export const WHOLE = new Set(['diaphragm', 'orbicularis oris']);
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
/** Bones, organs and skin of the same man, used to find his place in the app's bodies. */
export const GUIDE = { skin: 'skin', C1: 'atlas', C2: 'axis', ...Object.fromEntries([3, 4, 5, 6, 7].map(i => [`C${i}`, `${ORD[i - 1]} cervical vertebra`])), ...Object.fromEntries(ORD.map((o, i) => [`T${i + 1}`, `${o} thoracic vertebra`])), ...Object.fromEntries(ORD.slice(0, 5).map((o, i) => [`L${i + 1}`, `${o} lumbar vertebra`])),
  sacrum: 'sacrum', mandible: 'mandible', hyoid: 'hyoid bone', ear: 'ear', eyes: 'eyeball', heart: 'wall of heart', liver: 'liver', manubrium: 'manubrium', xiphoid: 'xiphoid process', skull: 'frontal bone|occipital bone|left parietal bone|right parietal bone|left temporal bone|right temporal bone|left zygomatic bone|right zygomatic bone|left maxilla|right maxilla|mandible', sternum: 'manubrium|body of sternum',
  ...Object.fromEntries(['Left', 'Right'].flatMap(S => { const s = S.toLowerCase(), f = ['index', 'middle', 'ring', 'little']; return [['lung', S === 'Left' ? 'upper lobe of left lung|lower lobe of left lung' : 'upper lobe of right lung|middle lobe of lung|lower lobe of right lung'], ['hip', `${s} hip bone`], ['kidney', `${s} kidney`], ['clavicle', `${s} clavicle`], ['scapula', `${s} scapula`], ['humerus', `${s} humerus`], ['radius', `${s} radius`], ['ulna', `${s} ulna`],
    ...[1, 2, 3, 4, 5].map(i => [`mc${i}`, `${s} ${ORD[i - 1]} metacarpal bone`]), ['pp1', `proximal phalanx of ${s} thumb`], ['dp1', `distal phalanx of ${s} thumb`], ...f.flatMap((n, i) => ['proximal', 'middle', 'distal'].map(k => [`${k[0]}p${i + 2}`, `${k} phalanx of ${s} ${n} finger`]))].map(([k, v]) => [`${S} ${k}`, v]); })) };

/** The files in a zip, by name, unpacked when asked for. */
function zip(file) {
  const fd = fs.openSync(file), size = fs.fstatSync(fd).size, read = (at, n) => { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, at); return b; }, tail = read(Math.max(0, size - 65557), Math.min(size, 65557)), end = tail.lastIndexOf(Buffer.from('PK\x05\x06')); if (end < 0) throw new Error(`${file} is not a complete zip file`);
  const dir = read(tail.readUInt32LE(end + 16), tail.readUInt32LE(end + 12)), all = new Map(); for (let o = 0; o + 46 <= dir.length && dir.readUInt32LE(o) === 0x02014b50;) { const n = dir.readUInt16LE(o + 28), name = dir.toString('utf8', o + 46, o + 46 + n); all.set(path.basename(name), { how: dir.readUInt16LE(o + 10), packed: dir.readUInt32LE(o + 20), at: dir.readUInt32LE(o + 42) }); o += 46 + n + dir.readUInt16LE(o + 30) + dir.readUInt16LE(o + 32); }
  return name => { const e = all.get(name); if (!e) return null; const h = read(e.at, 30), b = read(e.at + 30 + h.readUInt16LE(26) + h.readUInt16LE(28), e.packed); return e.how ? inflateRawSync(b) : b; };
}
function parseObj(text) {
  const pos = [], idx = []; for (const l of text.split('\n')) if (l.startsWith('v ')) { const a = l.trim().split(/\s+/); pos.push(a[1] / 1e3, a[3] / 1e3, -a[2] / 1e3); } else if (l.startsWith('f ')) { const a = l.trim().split(/\s+/).slice(1).map(s => parseInt(s, 10) - 1); for (let i = 2; i < a.length; i++) idx.push(a[0], a[i - 1], a[i]); }
  return { pos, idx };
}
function partReader() {
  const file = zip(need(path.join(BP3D, 'BodyParts3D_3.0_obj_99.zip'), 'The BodyParts3D muscle set')), ids = new Map(fs.readFileSync(need(path.join(BP3D, 'parts_list_e.txt'), 'The BodyParts3D list of parts'), 'utf8').split('\n').map(l => l.trim().split('\t').reverse()));
  const read = names => { const pos = [], idx = []; for (const n of names.split('|')) { const id = ids.get(n), text = id && file(`${id}.obj`); if (!text) throw new Missing(`BodyParts3D has no "${n}"`); const p = parseObj(text.toString('latin1')), base = pos.length / 3; for (const v of p.pos) pos.push(v); for (const i of p.idx) idx.push(base + i); } return { pos, idx }; };
  return read;
}
/** The bones of the foot, hand and arm that the app's bodies don't have: name in the app: name in the source. ~ stands for left or right. Laid in place by tools/build-limb-bones.mjs. */
const FINGERS = ['index', 'middle', 'ring', 'little'], TOES = ['second', 'third', 'fourth', 'little'];
export const FOOT_BONES = { talus: '~ talus', calcaneus: '~ calcaneus', navicular: 'navicular bone of ~ foot', cuboid: '~ cuboid bone', 'medial cuneiform': '~ medial cuneiform bone', 'intermediate cuneiform': '~ intermediate cuneiform bone', 'lateral cuneiform': '~ lateral cuneiform bone', ...Object.fromEntries([1, 2, 3, 4, 5].map(i => [`${ORD[i - 1]} metatarsal`, `~ ${ORD[i - 1]} metatarsal bone`])),
  'proximal phalanx of the big toe': 'proximal phalanx of ~ big toe', 'distal phalanx of the big toe': 'distal phalanx of ~ big toe', ...Object.fromEntries(TOES.flatMap(t => ['proximal', 'middle', 'distal'].map(k => [`${k} phalanx of the ${t} toe`, `${k} phalanx of ~ ${t} toe`]))), 'sesamoid bones of the big toe': 'sesamoid bone of ~ foot' };
export const ARM_BONES = { humerus: '~ humerus', radius: '~ radius', ulna: '~ ulna', ...Object.fromEntries(['scaphoid', 'lunate', 'triquetral', 'pisiform', 'trapezium', 'trapezoid', 'capitate', 'hamate'].map(b => [b === 'triquetral' ? 'triquetrum' : b, `~ ${b}`])), ...Object.fromEntries([1, 2, 3, 4, 5].map(i => [`${ORD[i - 1]} metacarpal`, `~ ${ORD[i - 1]} metacarpal bone`])),
  'proximal phalanx of the thumb': 'proximal phalanx of ~ thumb', 'distal phalanx of the thumb': 'distal phalanx of ~ thumb', ...Object.fromEntries(FINGERS.flatMap(t => ['proximal', 'middle', 'distal'].map(k => [`${k} phalanx of the ${t} finger`, `${k} phalanx of ~ ${t} finger`]))) };
/** Those bones, with the skin and the lower leg of the same man to find their place by: { 'Left talus': {pos, idx}, … }. */
export function limbParts() { const read = partReader(), out = { skin: read('skin') }; for (const S of ['Left', 'Right']) for (const [k, v] of Object.entries({ ...FOOT_BONES, ...ARM_BONES, tibia: '~ tibia', fibula: '~ fibula' })) out[`${S} ${k}`] = read(v.replace('~', S.toLowerCase())); return out; }
export function bodyParts() {
  const read = partReader(), muscles = []; for (const [name, from] of Object.entries(UPPER)) if (from.includes('~')) for (const side of ['Left', 'Right']) muscles.push({ name, side, ...read(from.replaceAll('~', side.toLowerCase())) }); else muscles.push({ name, side: '', ...read(from) });
  return { muscles, guide: Object.fromEntries(Object.entries(GUIDE).map(([k, v]) => [k, read(v)])) };
}

/* ── University of Denver: hips and legs of the two Visible Human people themselves, STL files. Millimetres, in the frame of the scans. ── */
const LEG = { AdductorBrevis: 'adductor brevis', AdductorLongus: 'adductor longus', AdductorMagnus: 'adductor magnus', 'BicepsFemorisLong(us|Head)?': 'biceps femoris (long head)', 'BicepsFemorisShort(Head)?': 'biceps femoris (short head)', ExtensorDigitorumLongus: 'extensor digitorum longus', 'ExtensorHal[a-z]*Longus': 'extensor hallucis longus', FlexorDigitorumLongus: 'flexor digitorum longus', 'FlexorHal[a-z]*Longus': 'flexor hallucis longus', GastrocnemiusLateral: 'gastrocnemius (lateral head)', GastrocnemiusMedial: 'gastrocnemius (medial head)',
  GluteusMaximus: 'gluteus maximus', GluteusMedius: 'gluteus medius', GluteusMinimus: 'gluteus minimus', Gracilis: 'gracilis', 'Ill?iacus': 'iliacus', InferiorGemellus: 'inferior gemellus', ObturatorExternus: 'obturator externus', ObturatorInternus: 'obturator internus', Pectineus: 'pectineus', PeroneusLongus: 'fibularis longus', Piriformis: 'piriformis', Plantaris: 'plantaris', Popliteus: 'popliteus', PsoasMajor: 'psoas major', 'Quadrat[iu]sFemoris': 'quadratus femoris',
  RectusFemoris: 'rectus femoris', Sartorius: 'sartorius', Semimembranosus: 'semimembranosus', 'Semitend[io]nosus': 'semitendinosus', Soleus: 'soleus', SuperiorGemellus: 'superior gemellus', TensorFasciaeLatae: 'tensor fasciae latae', TibialisAnterior: 'tibialis anterior', TibialisPosterior: 'tibialis posterior', VastusIntermedius: 'vastus intermedius', VastusLateralis: 'vastus lateralis', VastusMedialis: 'vastus medialis' };
export const LOWER = Object.values(LEG);
// The woman's scan counts x towards her right; the man's counts z towards his feet.
const FRAME = { female: v => [-v[0] / 1e3, v[2] / 1e3, v[1] / 1e3], male: v => [v[0] / 1e3, -v[2] / 1e3, v[1] / 1e3] };
/** Both kinds of STL. The size tells them apart; the first word doesn't, as binary files may start with "solid" too. */
export function parseStl(b, turn = v => v) {
  const pos = [], n = b.length >= 84 ? b.readUInt32LE(80) : -1;
  if (b.length === 84 + n * 50) for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const o = 96 + t * 50 + k * 12; pos.push(...turn([b.readFloatLE(o), b.readFloatLE(o + 4), b.readFloatLE(o + 8)])); }
  else { const text = b.toString('latin1'), facets = (text.match(/^\s*facet\s/gm) || []).length; for (const m of text.matchAll(/^\s*vertex\s+(\S+)\s+(\S+)\s+(\S+)/gm)) pos.push(...turn([+m[1], +m[2], +m[3]])); if (!facets || pos.length !== facets * 9) throw new Error(`Not a whole STL file: ${facets} facets, ${pos.length / 3} corners`); }
  if (!pos.every(Number.isFinite)) throw new Error('An STL file holds a corner that is not a number'); return { pos, idx: Array.from({ length: pos.length / 3 }, (_, i) => i) };
}
export function denver(sex) {
  const root = `models-src/denver-${sex}`, muscles = [], guide = {};
  for (const side of ['Left', 'Right']) {
    const dir = need(path.join(root, side), `The University of Denver set (${sex}, ${side.toLowerCase()} leg)`), files = fs.readdirSync(dir), read = f => { try { return parseStl(fs.readFileSync(path.join(dir, f)), FRAME[sex]); } catch (e) { throw new Error(`${f}: ${e.message}`); } };
    const find = (kind, stem) => files.find(f => new RegExp(`_${kind}_${stem}_smooth\\.stl$`).test(f));
    for (const [stem, name] of Object.entries(LEG)) { const f = find('Muscle', stem); if (!f) throw new Missing(`The University of Denver set (${sex}) has no ${side.toLowerCase()} ${name} in ${dir}`); muscles.push({ name, side, ...read(f) }); }
    for (const b of ['Pelvis', 'Femur', 'Patella', 'Tibia', 'Fibula']) { const f = find('Bone', b); if (!f) throw new Missing(`The University of Denver set (${sex}) has no ${side.toLowerCase()} ${b} in ${dir}`); guide[`${side} ${b.toLowerCase()}`] = read(f); }
  }
  return { muscles, guide };
}
