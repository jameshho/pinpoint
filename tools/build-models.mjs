// Turns the two Human Reference Atlas bodies in models-src/ into small web files in models/.
// Each file: uint32 header length, JSON header, then per part uint16 positions (padded to 4) and uint32 indices.
// Usage: node --max-old-space-size=8000 tools/build-models.mjs
import fs from 'node:fs';
import { MeshoptSimplifier as MS } from 'three/addons/libs/meshopt_simplifier.module.js';
import { readGlb } from './glb.mjs';
await MS.ready;

const SKIP = /spongy|mammary|muscles_of_eye|muscles_of_larynx|nerves_of_eye|placenta|lymph_node|renal_column|pyramid|papilla|calyx|calyces|hilum_of_kidney|outer_cortex|valve|sphincter|ampulla_of_hep|hepatopancreatic|prostatic_utricle|seminal_colliculus|prostate_duct|ejaculatory|ureteral_orifice|_os$|ostium|abdominal_ostium|ophthalmic|opthalmic|retinal|ciliary|segment_R|cartilage_of_the|_basal|apical_bronchus|lingula|anterior_bronchus|posterior_bronchus|superior_bronchus|lateral_bronchus|medial_bronchus|bronchus$(?<!main_bronchus)|condyl|perichond|enthesis|fossa|trochlear|patellar_surface|uterovesical|broad_ligament|mesosalpinx|mesovarium|cardinal_lig|uterosacral|suspensory|round_lig|ovarian_lig|cystic_artery|cystic_vein/;
const side = (n, c) => /(^|_)(left)(_|$)|_L(_|$)/.test(n) ? 'Left ' : /(^|_)(right)(_|$)|_R(_|$)/.test(n) ? 'Right ' : '';
const words = n => n.replace(/^VH_[MF]_?/, '').replace(/^(left|right)_/, '').replace(/_(L|R)$/, '').replace(/_(a|b|c)$/, '').replace(/(_1|\d)$/, '').replace(/_+/g, ' ').trim();
const cap = s => s[0].toUpperCase() + s.slice(1);

/** Which layer a mesh belongs to, and the name a clinician would read. null = leave out. */
function classify(node) {
  const p = node.path.join('/').replace(/VH_[MF]_/g, ''), leaf = node.name.replace(/^VH_[MF]_?/, '');
  const S = side(leaf) || side(p.split('/').at(-2) || '');
  if (/integumentary_system\/skin/.test(p)) return ['skin', 'Skin'];
  if (/Allen_brain/.test(p)) return ['organs', 'Brain'];
  if (/liver/.test(p) && !/ducts|blood/.test(p)) return /liver_capsule|capsule_of_the_liver/.test(leaf) ? ['organs', 'Liver'] : null;
  if (/_system\/lungs/.test(p)) { const l = p.match(/(upper|middle|lower)_lobe/); return l && !/hilum/.test(leaf) ? ['organs', `${/lungs_R|R_lung/.test(p) ? 'Right' : 'Left'} lung, ${l[1]} lobe`] : null; }
  if (SKIP.test(leaf) || /mammary|placenta|lymph_node|muscles_of_eye|muscles_of_larynx|nerves_of_eye|valve/.test(p)) return null;
  if (/_eyes\/|\/eyes/.test(p)) return ['organs', /_L\b|_L\/|left/.test(p) ? 'Left eye' : 'Right eye'];
  if (/spinal_cord/.test(p)) return ['nerves', 'Spinal cord'];
  if (/skeletal_system/.test(p)) {
    if (/ligaments_of_knee/.test(p)) {
      const n = /tibial_coll/.test(p) ? 'medial (tibial) collateral ligament' : /fibular_coll/.test(p) ? 'lateral (fibular) collateral ligament' : /anterior_cruc/.test(p) ? 'anterior cruciate ligament' : /posterior_cruc/.test(p) ? 'posterior cruciate ligament' : /anterolat/.test(p) ? 'anterolateral ligament' : 'patellar ligament';
      return ['joints', cap(`${S.toLowerCase()}${n}`)];
    }
    if (/meniscus/.test(leaf)) return ['joints', `${S}menisci`];
    if (/cartilage_of_knee/.test(leaf)) return ['joints', `${S}knee cartilage`];
    const v = leaf.match(/(cervical|thoracic|lumbar)_vertebra_(\d+)/); if (v) return ['bones', `${v[1][0].toUpperCase()}${v[2]} vertebra${v[1] === 'lumbar' && v[2] === '6' ? ' (this person had an extra one)' : ''}`];
    const h = leaf.match(/(ilium|ischium|pubis)/); if (h) return ['bones', `${S}${h[1]}`];
    return ['bones', cap(S + words(leaf))];
  }
  if (/muscles_of_knee/.test(p)) return ['joints', `${S}${/tendon/.test(leaf) ? 'quadriceps tendon' : 'rectus femoris'}`];
  if (/blood_vasculature/.test(p)) {
    const w = words(leaf).replace(/^hepatic portal/, 'portal');
    const paired = /^(descending aorta|inferior vena|brachiocephalic artery|sigmoid)/.test(w) ? '' : S;
    if (/hepatic artery|hepatic artery branch/.test(w)) return ['arteries', 'Hepatic artery'];
    if (/^diagonal branch/.test(w)) return ['arteries', 'Diagonal branch of the left anterior descending artery'];
    if (/pulmonary vein/.test(w)) return ['veins', `${/ L /.test(w + ' ') ? 'Left' : 'Right'} pulmonary veins`];
    if (/of left (atrium|ventricle)|^posterior left ventricular|^(great|small)/.test(w)) return [/vein/.test(w) ? 'veins' : 'arteries', cap(w)];
    if (/posterior descending branch of circ/.test(w)) return ['arteries', 'Left circumflex artery'];
    if (w === 'marginal artery') return ['arteries', 'Right marginal artery'];
    if (w === 'marginal branch') return ['arteries', 'Left marginal artery'];
    const name = w === 'descending aorta' ? 'Descending aorta' : cap(`${paired}${paired ? w : w}`);
    return [/vein|vena|sinus/.test(leaf) ? 'veins' : 'arteries', name];
  }
  if (/ducts_of/.test(p)) return ['organs', /pancreatic_duct/.test(leaf) ? 'Pancreatic duct' : 'Bile ducts'];
  if (/pancreas/.test(p)) return ['organs', 'Pancreas'];
  if (/tracheobronchial/.test(p)) return ['organs', /main_bronchus/.test(leaf) ? `${S}main bronchus` : 'Trachea'];
  if (/larynx/.test(p)) return ['organs', 'Larynx'];
  if (/heart/.test(p)) return ['organs', 'Heart'];
  if (/spleen/.test(p)) return ['organs', 'Spleen'];
  if (/kidney_capsule/.test(leaf)) return ['organs', `${S}kidney`];
  if (/renal_pelvis/.test(leaf)) return ['organs', `${S}renal pelvis`];
  if (/ureter/.test(leaf)) return ['organs', `${S}ureter`];
  if (/bladder/.test(p) && /urinary/.test(p)) return ['organs', 'Urinary bladder'];
  if (/urethra/.test(p)) return ['organs', 'Urethra'];
  if (/duodenum/.test(p)) return ['organs', 'Duodenum'];
  if (/jejunum|jejenum/.test(p)) return ['organs', 'Jejunum'];
  if (/ileum/.test(p)) return ['organs', 'Ileum'];
  if (/caecum/.test(leaf)) return ['organs', 'Cecum'];
  if (/appendix/.test(leaf)) return ['organs', 'Appendix'];
  if (/flexure/.test(leaf)) return ['organs', /hep/.test(leaf) ? 'Hepatic flexure of colon' : 'Splenic flexure of colon'];
  if (/prostate/.test(p)) return ['organs', 'Prostate'];
  if (/seminal_ves/.test(leaf)) return ['organs', 'Seminal vesicles'];
  if (/vas_def/.test(leaf)) return ['organs', `${S}vas deferens`];
  if (/fallopian/.test(p)) return ['organs', /tube_L/.test(p) ? 'Left uterine tube' : 'Right uterine tube'];
  if (/ovary$/.test(leaf)) return ['organs', `${S}ovary`];
  if (/uterus/.test(p)) return ['organs', /cervix/.test(p) ? 'Cervix' : 'Uterus'];
  if (/vagina/.test(p)) return ['organs', 'Vagina'];
  if (/tonsil/.test(p)) return ['organs', `${S}palatine tonsil`];
  if (/thymus/.test(p)) return ['organs', 'Thymus'];
  return ['organs', cap(S + words(leaf))];
}

/** Merge vertices that sit in the same place so simplifying keeps surfaces closed. */
function weld(pos, idx, grid = 2e4) {
  const seen = new Map(), P = [], map = new Uint32Array(pos.length / 3);
  for (let i = 0; i < map.length; i++) { const k = `${Math.round(pos[i * 3] * grid)},${Math.round(pos[i * 3 + 1] * grid)},${Math.round(pos[i * 3 + 2] * grid)}`;
    let j = seen.get(k); if (j === undefined) { j = P.length / 3; seen.set(k, j); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } map[i] = j; }
  const I = []; for (let i = 0; i < idx.length; i += 3) { const a = map[idx[i]], b = map[idx[i + 1]], c = map[idx[i + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); }
  return { pos: new Float32Array(P), idx: new Uint32Array(I) };
}
const BUDGET = { skin: [170000, .0005], organs: [9000, .004], bones: [5000, .004], joints: [1400, .006], arteries: [1100, .008], veins: [1100, .008], nerves: [2500, .006] };
const MORE = { Brain: 26000, Liver: 9000, Heart: 16000, Jejunum: 12000, Ileum: 12000 };

fs.mkdirSync('models', { recursive: true });
for (const sex of ['male', 'female']) {
  const glb = readGlb(`models-src/${sex}.glb`), groups = new Map();
  for (const node of glb.nodes) { const c = classify(node); if (!c) continue; const k = c.join('|'); if (!groups.has(k)) groups.set(k, { layer: c[0], name: c[1], pos: [], idx: [] });
    const g = groups.get(k), { pos, idx } = glb.geometry(node), base = g.pos.length / 3; for (const v of pos) g.pos.push(v); for (const i of idx) g.idx.push(base + i); }
  const parts = [], chunks = []; let off = 0, total = 0;
  for (const g of [...groups.values()].sort((a, b) => a.layer.localeCompare(b.layer) || a.name.localeCompare(b.name))) {
    let { pos, idx } = weld(g.pos, g.idx); const [cap, err] = BUDGET[g.layer], target = Math.min(idx.length, (MORE[g.name] || cap) * 3);
    if (target < idx.length) idx = MS.simplify(idx, pos, 3, Math.floor(target / 3) * 3, err)[0];
    const used = new Map(), P = [], I = new Uint32Array(idx.length); idx.forEach((v, i) => { let j = used.get(v); if (j === undefined) { j = used.size; used.set(v, j); P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } I[i] = j; });
    if (!I.length) continue;
    const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]; P.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3], v); max[i % 3] = Math.max(max[i % 3], v); });
    const Q = new Uint16Array(P.length); P.forEach((v, i) => { const a = i % 3; Q[i] = Math.round((v - min[a]) / ((max[a] - min[a]) || 1) * 65535); });
    const n = P.length / 3, small = n < 65536, idxArr = small ? new Uint16Array(I) : I;
    const pb = Buffer.from(Q.buffer), pad = b => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)]), ib = Buffer.from(idxArr.buffer), a = pad(pb), b = pad(ib);
    parts.push({ layer: g.layer, name: g.name, min: min.map(v => +v.toFixed(5)), max: max.map(v => +v.toFixed(5)), pos: off, n, idx: off + a.length, count: I.length, wide: !small }); chunks.push(a, b); off += a.length + b.length; total += I.length / 3;
  }
  const head = Buffer.from(JSON.stringify({ sex, parts })), padded = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, 32)]), len = Buffer.alloc(4); len.writeUInt32LE(padded.length);
  fs.writeFileSync(`models/${sex}.bin`, Buffer.concat([len, padded, ...chunks]));
  console.log(sex, parts.length, 'parts', Math.round(total), 'triangles', (fs.statSync(`models/${sex}.bin`).size / 1e6).toFixed(1), 'MB'); 
  for (const l of Object.keys(BUDGET)) console.log(' ', l, parts.filter(p => p.layer === l).map(p => p.name).join(', '));
}
