// What several marked spots could have in common. Shown to the clinician only, as things to consider, never as a diagnosis.
// Each rule is either plain anatomy from the app's own dermatome map or a widely taught pattern, named in its `basis`. A rule that isn't here isn't guessed at.

const ARM = ['shoulder', 'arm', 'elbow', 'forearm', 'hand'], LEG = ['thigh', 'knee', 'lower leg', 'foot'];
const is = (...ids) => d => ids.includes(d.id), region = (...r) => d => r.includes(d.region), any = (...f) => d => f.some(g => g(d)), but = (f, ...ids) => d => f(d) && !ids.includes(d.id), on = (side, f) => d => d.side === side && f(d);
const chest = but(region('chest'), 'lower-ribs'), jaw = is('jaw-angle', 'lower-teeth', 'chin', 'tmj'), throat = is('larynx', 'notch', 'scm'), tip = is('clavicle', 'ac', 'trap', 'scap-spine', 'subacromial'), blade = is('scap-angle', 'infraspinatus', 'rhomboid');
const lowBack = is('l2', 'l4', 'l5', 'lumbar-para', 'si'), neckBack = is('c4', 'c7', 'neck-para', 'post-triangle'), calf = is('med-calf', 'lat-calf', 'soleus', 'popliteal'), older = c => c.age === '65 or over', numb = s => s.types?.some(t => t === 'numbness' || t === 'tingling');
const SIDE = { L: 'left ', R: 'right ', M: '' }, sideWord = (a, b) => SIDE[a.side === 'M' ? b.side : a.side];
/** On the same side, or one of them on the midline. */
const level = (a, b) => a.side === b.side || a.side === 'M' || b.side === 'M' || a.k === 'M' || b.k === 'M';

/**
 * a and b: what each of the two spots must be. same: they must be on the same side. urgent: true, or a test on the case.
 * Order matters: the first rule that fits a pair is the one shown.
 */
export const RULES = [
  { id: 'heart', a: chest, b: any(region(...ARM), jaw, throat), urgent: true, title: 'Pain referred from the heart', why: 'Chest pain with arm, shoulder, neck or jaw pain is a recognised cardiac pattern.', basis: 'Referred cardiac pain: heart afferents enter the cord at about T1 to T5 with those of the chest wall and inner arm; radiation to either arm or the jaw is taught as a feature of acute coronary syndrome.' },
  { id: 'heart-upper', a: is('epigastrium'), b: any(on('L', region(...ARM)), jaw, throat), urgent: true, title: 'Pain referred from the heart', why: 'Upper abdominal pain with left arm, neck or jaw pain can be cardiac.', basis: 'As above: inferior myocardial infarction is taught as presenting with epigastric pain.' },
  { id: 'aorta-chest', a: chest, b: is('t4', 't7', 't10', 'rhomboid'), urgent: true, title: 'Aortic dissection', why: 'Chest pain with pain between the shoulder blades is its recognised pattern. Ask about a sudden, tearing onset.', basis: 'Classical teaching for thoracic aortic dissection; also the app’s existing chest red flag “tearing pain to the back”.' },
  { id: 'clot', a: calf, b: region('chest'), urgent: true, title: 'Deep vein thrombosis with pulmonary embolism', why: 'Calf pain with chest pain: assess both together.', basis: 'Signs of DVT are a criterion of the Wells score for pulmonary embolism.' },
  { id: 'spleen', a: on('L', is('upper-quad', 'lower-ribs', 'flank')), b: on('L', tip), urgent: true, title: 'Irritation of the left diaphragm, including the spleen', why: 'Left upper abdominal pain felt at the left shoulder tip (phrenic nerve, C3 to C5).', basis: 'Kehr’s sign.' },
  { id: 'pelvic-blood', sex: 'female', a: is('lower-quad', 'suprapubic'), b: tip, urgent: true, title: 'Bleeding in the abdomen, including ectopic pregnancy', why: 'Lower abdominal pain with shoulder tip pain: blood can irritate the diaphragm (phrenic nerve, C3 to C5).', basis: 'Shoulder tip pain is a taught sign of ruptured ectopic pregnancy.' },
  { id: 'saddle', a: s => numb(s) && (['vulva', 'testis'].includes(s.id) || ['S3', 'S4'].includes(s.dermatome)), b: any(lowBack, region(...LEG)), urgent: true, title: 'Cauda equina', why: 'Numbness in the saddle area with back or leg pain. Ask about bladder, bowel and sexual function.', basis: 'Saddle sensory loss (S3 to S5) is a cauda equina red flag; the app already lists “saddle numbness”.' },
  { id: 'testis', sex: 'male', same: true, a: is('testis'), b: is('lower-quad', 'suprapubic', 'umbilicus'), urgent: true, title: 'Testicular torsion', why: 'The testis and the lower abdomen share a nerve supply (T10 to L1), so torsion can be felt in both.', basis: 'Referred pain from the testis; examining the testes in any male with lower abdominal pain is standard teaching.' },
  { id: 'temporal', same: true, a: is('temple', 'parietal'), b: is('tmj', 'jaw-angle', 'upper-teeth', 'lower-teeth'), urgent: c => older(c) || c.age === '40 to 64', title: 'Jaw joint or temporal artery', why: 'Temple with jaw pain: the jaw joint and temporalis, or over age 50 giant cell arteritis. Ask about jaw claudication and vision.', basis: 'Temporomandibular disorder refers to the temple; headache with jaw claudication over 50 is the taught pattern of giant cell arteritis. The app’s age group 40 to 64 spans 50, so it counts as urgent.' },
  { id: 'appendix', a: is('umbilicus', 'epigastrium'), b: on('R', is('lower-quad')), urgent: (c, i, j) => c.links?.travel?.a === 'yes' && (c.links.travel.s.length < 2 || [i, j].every(x => c.links.travel.s.includes(x))), title: 'Appendix', why: 'Pain that starts around the umbilicus and moves to the right iliac fossa is its recognised pattern.', basis: 'Visceral midgut pain (T10) followed by local peritoneal pain. Urgent only when the patient says the pain travels between the two.' },
  { id: 'aorta-belly', a: is('epigastrium', 'umbilicus'), b: any(lowBack, is('cva', 't7', 't10')), urgent: older, title: 'Pancreas, duodenum or abdominal aorta', why: 'These lie behind the abdomen and are felt through to the back. Check for a pulsating mass, above all from age 65.', basis: 'Retroperitoneal organs refer to the back: pancreatitis, posterior duodenal ulcer, and abdominal aortic aneurysm. Urgent in the age group 65 or over.' },
  { id: 'gallbladder', a: any(on('R', is('upper-quad', 'lower-ribs')), is('epigastrium')), b: on('R', any(tip, blade)), title: 'Gallbladder or liver', why: 'Upper abdominal pain felt at the right shoulder or shoulder blade (phrenic nerve, C3 to C5, and T7 to T9).', basis: 'Referred biliary and diaphragmatic pain.' },
  { id: 'ureter', same: true, a: is('cva', 'flank'), b: is('groin', 'inguinal', 'testis', 'vulva', 'lower-quad'), title: 'Kidney or ureter', why: 'Loin to groin is the recognised path of ureteric pain (T11 to L2).', basis: 'Referred ureteric (renal colic) pain.' },
  { id: 'hip-knee', same: true, a: is('groin', 'gt'), b: any(is('quad', 'adductors'), but(region('knee'), 'popliteal', 'fib-head')), title: 'Hip joint', why: c => `Hip pain is often felt in the thigh and knee (obturator and femoral nerves).${['child', 'teen'].includes(c.age) ? ' At this age, consider a slipped upper femoral epiphysis.' : ''}`, basis: 'Hilton’s law: the obturator and femoral nerves supply both joints. “Knee pain, examine the hip” is standard teaching.' },
  { id: 'neck-head', same: true, a: any(neckBack, is('suboccipital', 'trap')), b: is('occiput', 'vertex', 'parietal', 'temple', 'forehead', 'supraorbital', 'eye'), title: 'Upper neck', why: 'The upper neck (C1 to C3) can refer pain to the head: cervicogenic headache.', basis: 'Convergence of C1 to C3 afferents with the trigeminal nucleus; cervicogenic headache.' },
  { id: 'ear', same: true, a: is('ear'), b: any(is('tmj', 'jaw-angle', 'upper-teeth', 'lower-teeth'), throat), title: 'Referred ear pain', why: 'Teeth, jaw joint and throat share nerves with the ear (V3, IX, X), so look there if the ear is normal.', basis: 'Referred otalgia.' },
  { id: 'sinus', same: true, a: is('cheek'), b: is('upper-teeth'), title: 'Maxillary sinus or upper teeth', why: 'Both are supplied by the maxillary nerve (V2), so either can be felt in the other.', basis: 'Shared superior alveolar and infraorbital nerve supply.' },
  { id: 'back-buttock', same: true, a: lowBack, b: is('buttock', 'gt', 'ischial'), title: 'Lumbar spine or sacroiliac joint', why: 'Discs, facet joints and the sacroiliac joint often refer pain to the buttock.', basis: 'Somatic referred pain from the lumbar spine and sacroiliac joint.' },
  { id: 'neck-root', same: true, a: neckBack, b: s => ARM.includes(s.region) && /^(C[5-8]|T1)$/.test(s.dermatome), key: (a, b) => b.side + b.dermatome, title: (a, b) => `${b.dermatome} nerve root, ${SIDE[b.side].trim()}`, why: (c, a, b) => `Neck pain with pain in the ${SIDE[b.side]}${b.dermatome} dermatome.`, basis: 'Cervical radicular pain, with the app’s dermatome map (ASIA key points).' },
  { id: 'back-root', same: true, a: lowBack, b: s => LEG.includes(s.region) && /^[LS]/.test(s.dermatome), key: (a, b) => b.side + b.dermatome, title: (a, b) => `${b.dermatome} nerve root, ${SIDE[b.side].trim()}`, why: (c, a, b) => `Low back pain with pain in the ${SIDE[b.side]}${b.dermatome} dermatome.`, basis: 'Lumbosacral radicular pain (sciatica, femoral), with the app’s dermatome map (ASIA key points).' },
];
const apart = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]), named = d => d.under.split(/, | and /).map(x => x.trim());

/** [{id, urgent, spots: [index], title, why}], urgent first, at most four besides the urgent ones. Empty when nothing fits. */
export function connections(c) {
  const spots = c.spots.map(s => ({ ...s.d, p: s.p, types: s.types })), out = new Map(), used = new Set(), n = spots.length, pair = (i, j) => `${Math.min(i, j)}-${Math.max(i, j)}`;
  const add = (key, item, group) => { const o = out.get(key) || { ...item, spots: [] }; o.urgent ||= item.urgent; for (const i of group) if (!o.spots.includes(i)) o.spots.push(i); o.spots.sort((a, b) => a - b); out.set(key, o); for (const i of group) for (const j of group) if (i !== j) used.add(pair(i, j)); };
  if (n < 2) return [];
  // Low back pain with both legs is a pattern of three spots. Basis: bilateral sciatica is a taught red flag for cauda equina syndrome.
  const back = spots.findIndex(lowBack), leg = k => spots.findIndex(d => d.side === k && (LEG.includes(d.region) || d.id === 'buttock'));
  if (back >= 0 && leg('L') >= 0 && leg('R') >= 0) add('both-legs', { id: 'both-legs', urgent: true, title: 'Cauda equina', why: 'Back pain with pain in both legs. Ask about saddle numbness, bladder, bowel and sexual function.' }, [back, leg('L'), leg('R')]);
  for (const r of RULES) {
    if (r.sex && r.sex !== c.sex) continue; const mine = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const a = spots[i], b = spots[j]; if (i === j || !r.a(a) || !r.b(b) || (r.same && !level(a, b))) continue;
      const urgent = typeof r.urgent === 'function' ? !!r.urgent(c, i, j) : !!r.urgent; if (used.has(pair(i, j)) && !urgent) continue; mine.push([i, j, urgent]);
    }
    for (const [i, j, urgent] of mine) { const a = spots[i], b = spots[j]; add(r.id + (r.key ? r.key(a, b) : ''), { id: r.id, urgent, title: typeof r.title === 'function' ? r.title(a, b) : r.title, why: typeof r.why === 'function' ? r.why(c, a, b) : r.why }, [i, j]); }
  }
  const pairs = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (!used.has(pair(i, j)) && level(spots[i], spots[j])) pairs.push([i, j, spots[i], spots[j], apart(spots[i], spots[j])]);
  for (const [i, j, a, b, d] of pairs) if (a.dermatome === b.dermatome && d > .1) { const w = sideWord(a, b), t = a.dermatome;
    add(`derm${w}${t}`, { id: 'dermatome', urgent: false, title: t[0] === 'V' ? `Trigeminal nerve, ${w}${t}` : `${t} nerve root${w ? `, ${w.trim()}` : ''}`, why: `All in the ${w}${t} ${t[0] === 'V' ? 'territory' : 'dermatome'}.${t[0] === 'T' && t !== 'T1' ? ' Shingles follows such a band: look for a rash.' : ''}` }, [i, j]); }
  for (const [i, j, a, b, d] of pairs) if (!used.has(pair(i, j)) && d <= .1) { const both = named(a).filter(x => named(b).includes(x));
    add(`near${i}-${j}`, { id: 'neighbours', urgent: false, title: both.length ? `Shared structure: ${both[0]}` : 'Neighbouring structures', why: `About ${Math.max(1, Math.round(d * 100))} cm apart, so one local cause could explain both.` }, [i, j]); }
  const all = [...out.values()];
  if (!all.length && spots.every(d => d.side === spots[0].side && d.side !== 'M')) all.push({ id: 'same-side', urgent: false, spots: spots.map((_, i) => i), title: `All on the ${SIDE[spots[0].side].trim()} side`, why: 'No shared nerve root or recognised referral pattern found.' });
  return [...all.filter(x => x.urgent), ...all.filter(x => !x.urgent).slice(0, 4)];
}
