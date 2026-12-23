// Pain words, symptoms, red flags, and the sentences and questions built from them.
import { label, cap } from './anatomy.js';

export const TYPES = ['sharp', 'dull', 'aching', 'burning', 'stabbing', 'throbbing', 'cramping', 'shooting', 'electric', 'pressure', 'tingling', 'numbness', 'stiffness', 'itching'];
export const ONSET = ['sudden', 'gradual', 'after injury', 'after overuse', 'after surgery'];
export const DURATION = ['hours', '1 to 7 days', '1 to 6 weeks', '6 to 12 weeks', 'over 3 months'];
export const PATTERN = ['constant', 'intermittent', 'worse at night', 'worse in the morning', 'worse with movement', 'worse at rest', 'worse with pressure', 'better with rest', 'better with movement'];
export const AGES = ['child', 'teen', '18 to 39', '40 to 64', '65 or over'];

const limb = ['swelling', 'redness', 'warmth', 'bruising', 'stiffness', 'weakness', 'numbness', 'reduced range of motion'];
const G = {
  head: { s: ['nausea', 'vomiting', 'light sensitivity', 'sound sensitivity', 'visual aura', 'nasal congestion', 'tooth pain', 'jaw clicking', 'hearing change', 'dizziness'], f: ['worst headache of life, peak within a minute', 'new neurological deficit', 'fever with neck stiffness', 'recent head injury', 'vision loss', 'jaw claudication'] },
  neck: { s: ['stiffness', 'arm numbness', 'arm weakness', 'headache', 'sore throat', 'neck lump', 'pain on swallowing'], f: ['recent trauma', 'fever with neck stiffness', 'gait disturbance or clumsy hands', 'difficulty breathing or drooling', 'new neurological deficit'] },
  chest: { s: ['cough', 'palpitations', 'heartburn', 'pain on deep breath', 'tender to touch', 'nausea', 'rash', 'breast lump'], f: ['shortness of breath', 'sweating', 'fainting', 'tearing pain to the back', 'coughing blood', 'exertional pain'] },
  abdomen: { s: ['nausea', 'vomiting', 'diarrhea', 'constipation', 'bloating', 'loss of appetite', 'painful urination', 'urinary frequency', 'jaundice', 'fever'], f: ['rigid abdomen or guarding', 'vomiting blood', 'black or bloody stool', 'fainting', 'unable to pass stool or gas', 'pulsating mass'],
    female: { s: ['vaginal bleeding', 'vaginal discharge', 'missed period', 'pain with periods', 'pain with intercourse'], f: ['possible pregnancy'] }, male: { s: ['testicular pain', 'weak urine stream'], f: ['sudden severe testicular pain'] } },
  back: { s: ['leg numbness', 'leg weakness', 'morning stiffness', 'muscle spasm', 'pain with coughing', 'painful urination'], f: ['saddle numbness', 'new bladder or bowel dysfunction', 'progressive leg weakness', 'fever', 'history of cancer', 'unexplained weight loss', 'significant trauma'] },
  hip: { s: ['limp', 'clicking or catching', 'stiffness', 'leg numbness', 'groin lump', 'reduced range of motion', 'painful urination'], f: ['unable to bear weight', 'fever', 'recent fall', 'irreducible groin lump'],
    female: { s: ['vaginal bleeding', 'pain with periods', 'pain with intercourse'], f: ['possible pregnancy'] }, male: { s: ['testicular swelling'], f: ['sudden severe testicular pain'] } },
  arm: { s: [...limb, 'night pain', 'clicking or catching', 'weak grip'], f: ['visible deformity', 'fever with a hot joint', 'cold or pale limb', 'recent trauma'] },
  leg: { s: [...limb, 'locking', 'giving way', 'popping at injury', 'limp'], f: ['unable to bear weight', 'fever with a hot joint', 'one-sided calf swelling', 'cold or pale limb', 'pain out of proportion', 'visible deformity'] },
};
const GROUP = { head: 'head', neck: 'neck', chest: 'chest', abdomen: 'abdomen', 'upper back': 'back', 'lower back': 'back', hip: 'hip', shoulder: 'arm', arm: 'arm', elbow: 'arm', forearm: 'arm', hand: 'arm', thigh: 'leg', knee: 'leg', 'lower leg': 'leg', foot: 'leg' };
export function symptomsFor(regions, sex) {
  const s = new Set(), f = new Set();
  for (const r of regions) { const g = G[GROUP[r]]; for (const src of [g, g[sex]]) { src?.s.forEach(x => s.add(x)); src?.f.forEach(x => f.add(x)); } }
  s.add('fever'); f.forEach(x => s.delete(x)); if ([...f].some(x => x.startsWith('fever'))) f.delete('fever'); if (f.has('fever')) s.delete('fever');
  return { symptoms: [...s], flags: [...f] };
}

const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
export const ageText = { child: 'child', teen: 'adolescent', '18 to 39': 'adult aged 18 to 39', '40 to 64': 'adult aged 40 to 64', '65 or over': 'adult aged 65 or over' };
export const person = c => `${c.sex} ${c.age ? ageText[c.age] : 'patient'}`;

export function painText(s) {
  const kind = list(s.types), bits = [];
  let t = `${kind ? `${kind} ` : ''}pain ${s.d.where}`;
  if (s.severity !== null) bits.push(`${s.severity}/10 in severity`);
  if (s.onset) bits.push(s.onset.startsWith('after') ? `starting ${s.onset}` : `${s.onset} in onset`);
  if (s.duration) bits.push(s.duration === 'over 3 months' ? 'present for over 3 months' : `present for ${s.duration}`);
  if (s.pattern.length) bits.push(list(s.pattern));
  if (bits.length) t += `, ${bits.join(', ')}`;
  if (s.spread) t += `; it spreads to the area ${s.spread.where}`;
  return t;
}
const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
/** What the patient answered about several places belonging together. links: {travel, start}, each null or {a: 'yes' | 'no' | 'unsure', s: [the spots it is about]}. */
export function linkText(c, inWords) {
  const l = c.links, bits = []; if (!l || c.spots.length < 2) return '';
  const name = i => inWords ? `the ${NTH[i] || i + 1}` : i + 1, which = q => q.s.length < 2 ? 'some of the marked areas' : `${inWords ? '' : 'areas '}${list(q.s.map(name))}${inWords ? ' area' : ''}`;
  const say = (q, yes, no, unsure) => { if (q) bits.push(q.a === 'yes' ? yes(which(q)) : q.a === 'no' ? no(which(q)) : unsure(which(q))); };
  say(l.travel, w => `the pain travels between ${w}`, w => `the pain does not travel between ${w}`, w => `it is unclear whether the pain travels between ${w}`);
  say(l.start, w => `the pain in ${w} started at the same time`, w => `the pain in ${w} did not start at the same time`, w => `it is unclear whether the pain in ${w} started at the same time`);
  return bits.length ? `The patient reports that ${bits.join(' and that ')}.` : '';
}
/** Keep the answers pointing at the right spots after one is taken away. */
export function dropFromLinks(links, i) {
  const fix = q => { if (!q) return null; const s = q.s.filter(x => x !== i).map(x => x > i ? x - 1 : x); return q.s.length >= 2 && s.length < 2 ? null : { ...q, s }; };
  return { travel: fix(links.travel), start: fix(links.start) };
}
export function summary(c) {
  if (!c.spots.length) return '';
  const lines = c.spots.map((s, i) => `${c.spots.length > 1 ? `${i + 1}. ` : ''}${cap(painText(s))}.${s.muscles?.length ? ` Muscles there (from a 3D model, approximate): ${s.muscles.slice(0, 3).join(', ')}.` : ''}`);
  const head = `${cap(person(c))}.`, sym = c.symptoms.length ? `Associated symptoms: ${list(c.symptoms)}.` : '', fl = c.flags.length ? `Red flags reported: ${list(c.flags)}.` : '';
  return [head, ...lines, linkText(c), sym, fl].filter(Boolean).join('\n');
}

// Named decision tools worth asking about, by region.
const TOOLS = {
  head: ['Red flags', 'Which red flags (for example the SNNOOP10 list) should prompt urgent imaging or referral'], neck: ['Imaging rule', 'How do the Canadian C-Spine Rule and NEXUS criteria apply to imaging decisions'],
  shoulder: ['Rotator cuff tests', 'Which physical examination tests best detect a rotator cuff tear, and how accurate are they'], hand: ['Fracture check', 'When is imaging needed to exclude a scaphoid or other occult fracture'],
  chest: ['Cardiac risk', 'How should acute coronary syndrome, pulmonary embolism and aortic dissection be risk-stratified (for example with the HEART and Wells scores)'], abdomen: ['Surgical causes', 'Which surgical and other time-critical causes must be excluded, and how'],
  'lower back': ['Imaging criteria', 'Which red flags justify early lumbar spine imaging'], 'upper back': ['Red flags', 'Which red flags in thoracic back pain need urgent investigation'], hip: ['Occult fracture', 'When should an occult hip fracture or referred pain be suspected, and what is the best imaging'],
  knee: ['Ottawa rule', 'How do the Ottawa Knee Rules apply to the decision to image'], foot: ['Ottawa rule', 'How do the Ottawa Ankle and Foot Rules apply to the decision to image'], 'lower leg': ['DVT risk', 'How should deep vein thrombosis be assessed (for example with the Wells score and D-dimer)'],
};
export function questions(c) {
  if (!c.spots.length) return [];
  const pains = c.spots.map(painText), extra = [...c.symptoms, ...c.flags], who = `a ${person(c)} with ${pains.join('; and with ')}`.replace(/^a (a|e|i|o|u)/, 'an $1');
  const told = linkText(c, true), feat = `${told ? ` ${told}` : ''}${extra.length ? ` Associated features: ${list(extra)}.` : ''}`;
  const q = [['Causes', `What is the differential diagnosis for ${who}?${feat} Please rank by likelihood and list the diagnoses that must not be missed.`], ['Examination', `Which history questions and physical examination tests best narrow the diagnosis in ${who}?${feat}`]];
  const seen = new Set(); for (const s of c.spots) { const t = TOOLS[s.d.region]; if (t && !seen.has(t[0])) { seen.add(t[0]); q.push([t[0], `${t[1]} in ${who}?${feat}`]); } }
  q.push(['Tests', `What imaging and laboratory tests are recommended for ${who}?${feat}`], ['Treatment', `What is the evidence-based first-line management for ${who}, and when should they be referred?${feat}`]);
  return q;
}
export const regionTitle = r => cap(label(r));
