// The simple mode a patient fills in: tap where it hurts, how it feels, how bad it is, when it started, what makes it better or worse. Everyday words only; nothing clinical is put on the page here.
import { REGIONS, BY_ID } from './anatomy.js';
import { PART, FEEL, placeName, areaName, plainSpot, plainSpotOf, strength } from './plain.js';

const KEY = 'pinpoint-patient', FRESH = { on: false, step: 'where', cur: null, list: null };
const SIDES = [['R', 'Right side'], ['L', 'Left side'], ['M', 'Middle']];
const ASK = { travel: 'Does the pain travel from one to the other?', start: 'Did they start at the same time?' };
const ASK_MANY = { travel: 'Does the pain travel from one place to another?', start: 'Did any of them start at the same time?' };

/** app: what this page may ask of js/app.js: {state, change, place, mark, remove, look, home, moved, announce, painting, asks, leave, esc, credit}. */
export function createPatient(app) {
  const head = document.getElementById('phead'), body = document.getElementById('pbody'), root = document.querySelector('.app'), { esc } = app;
  let hand = { ...FRESH }; try { hand = { ...FRESH, ...JSON.parse(sessionStorage.getItem(KEY)) }; } catch { /* start fresh */ }
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(hand)); } catch { /* private mode */ } };
  // The warning always shows. The long credit for the body models opens with a tap, so the body gets the room.
  const at = app.credit.indexOf('Body models:'), credit = `<div class="note credit">${app.credit.slice(0, at)}<details><summary>Body models and licences</summary>${app.credit.slice(at)}</details></div>`;
  const spots = () => app.state().spots, spot = () => spots()[hand.cur];
  const btn = (act, text, cls = '', more = '') => `<button class="big ${cls}" data-p="${act}" ${more}>${text}</button>`;
  const nav = (back, next, text = 'Next') => `<div class="pnav">${back ? btn('go', 'Back', '', `data-to="${back}"`) : ''}${next ? btn('go', text, 'primary', `data-to="${next}"`) : ''}</div>`;
  const item = (s, i) => `<b class="num">${i + 1}</b><span>${esc(plainSpotOf(s))}</span>`;

  /** What was chosen on the two pages that can be skipped, in the words of their buttons. */
  const told = s => ['duration', 'onset', 'pattern'].flatMap(k => app.asks[k].filter(([v]) => k === 'pattern' ? s.pattern.includes(v) : s[k] === v).map(([, t]) => `${k === 'onset' ? 'started ' : ''}${t[0].toLowerCase()}${t.slice(1)}`));

  const PAGES = {
    where() {
      const s = spot(), l = hand.list, back = s || spots().length ? 'more' : '';
      if (l) {
        const all = Object.values(BY_ID).filter(m => m.region === l.region && (!m.sex || m.sex === app.state().sex)), sides = SIDES.filter(([k]) => all.some(m => !!m.mid === (k === 'M'))), here = all.filter(m => !!m.mid === (l.side === 'M')), areas = [...new Set(here.map(m => m.area))];
        if (!l.region) return ['Which part hurts?', '', `<div class="pgrid">${REGIONS.map(r => btn('part', PART[r], '', `data-v="${r}"`)).join('')}</div><div class="pnav">${btn('list', 'Back to the body')}</div>`];
        if (!l.side) return [PART[l.region], 'Which side? Your own right or left.', `<div class="pgrid">${sides.map(([k, t]) => btn('side', t, '', `data-v="${k}"`)).join('')}</div><div class="pnav">${btn('listback', 'Back')}</div>`];
        // The joints have many places, so they are grouped: first the smaller area, then the place.
        if (areas.length > 1 && !l.area) return [PART[l.region], 'Which part of it?', `<div class="pgrid">${areas.map(a => btn('area', esc(areaName(a, l.side)), '', `data-v="${esc(a)}"`)).join('')}</div><div class="pnav">${btn('listback', 'Back')}</div>`];
        return ['Which place is closest?', '', `<div class="pgrid">${here.filter(m => !l.area || m.area === l.area).map(m => btn('place', esc(placeName(m.id, l.side)), '', `data-v="${m.id}"`)).join('')}</div><div class="pnav">${btn('listback', 'Back')}</div>`];
      }
      return ['Show where it hurts', s ? app.painting() ? 'Paint more, or press Next.' : 'Not quite right? Tap again to move it.' : 'Tap the exact spot, or paint a larger area.',
        `${s ? `<p class="pplace">${item(s, hand.cur)}</p>` : ''}<div class="pnav">${back && !s ? btn('go', 'Back', '', 'data-to="more"') : ''}${btn('list', 'Choose from a list')}${s ? btn('go', 'Next', 'primary', 'data-to="feel"') : ''}</div>`];
    },
    feel() { const s = spot(); return ['How does it feel?', 'Pick as many as you like.', `<p class="pplace">${item(s, hand.cur)}</p><div class="pgrid">${FEEL.map(([v, t]) => btn('feel', t, 'pick', `data-v="${v}" aria-pressed="${s.types.includes(v)}"`)).join('')}</div>${nav('where', 'bad')}`]; },
    bad() { const s = spot(), n = s.severity; return ['How bad is it?', '0 is no pain. 10 is the worst pain you can imagine.', `<p class="pplace">${item(s, hand.cur)}</p><div class="pscale" role="group" aria-label="How bad, from 0 to 10">${Array.from({ length: 11 }, (_, i) => btn('bad', i, 'pick', `data-v="${i}" aria-pressed="${n === i}" aria-label="${i}: ${strength(i)}"`)).join('')}</div><p class="pword">${n === null ? '&nbsp;' : strength(n)}</p>${nav('feel', 'began')}`]; },
    began() { const s = spot(), q = (k, title) => `<fieldset><legend>${title}</legend><div class="pgrid">${app.asks[k].map(([v, t]) => btn('one', esc(t), 'pick', `data-k="${k}" data-v="${esc(v)}" aria-pressed="${s[k] === v}"`)).join('')}</div></fieldset>`; return ['When did it start?', 'You can skip this.', `<p class="pplace">${item(s, hand.cur)}</p>${q('duration', 'How long have you had it?')}${q('onset', 'How did it start?')}${nav('bad', 'changes', s.duration || s.onset ? 'Next' : 'Skip')}`]; },
    changes() { const s = spot(); return ['What makes it better or worse?', 'Pick as many as you like, or skip this.', `<p class="pplace">${item(s, hand.cur)}</p><div class="pgrid">${app.asks.pattern.map(([v, t]) => btn('changes', esc(t), 'pick', `data-v="${esc(v)}" aria-pressed="${s.pattern.includes(v)}"`)).join('')}</div>${nav('began', 'more', s.pattern.length ? 'Next' : 'Skip')}`]; },
    more() { return ['Does it hurt anywhere else?', '', `<ul class="plist">${spots().map((s, i) => `<li><p class="pplace">${item(s, i)}</p><p class="psay">${esc([...FEEL.filter(([v]) => s.types.includes(v)).map(([, t]) => t), s.severity === null ? '' : `${s.severity} out of 10`, ...told(s)].filter(Boolean).join(', '))}</p><div>${btn('edit', 'Change', '', `data-v="${i}" aria-label="Change place ${i + 1}"`)}${btn('drop', 'Remove', '', `data-v="${i}" aria-label="Remove place ${i + 1}"`)}</div></li>`).join('')}</ul>
      <div class="pnav col">${btn('another', 'Yes, mark another place')}${btn('go', 'No, that’s all', 'primary', `data-to="${spots().length > 1 ? 'together' : 'done'}"`)}</div>`]; },
    together() {
      const n = spots().length, links = app.state().links;
      const q = k => { const a = links[k]; return `<fieldset><legend>${(n > 2 ? ASK_MANY : ASK)[k]}</legend><div class="p3">${[['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']].map(([v, t]) => btn('link', t, 'pick', `data-k="${k}" data-v="${v}" aria-pressed="${a?.a === v}"`)).join('')}</div>${n > 2 && a?.a === 'yes' ? `<p class="lead" id="w${k}">Which ones?</p><div class="p3" role="group" aria-labelledby="w${k}">${spots().map((s, i) => btn('which', i + 1, 'pick', `data-k="${k}" data-v="${i}" aria-pressed="${a.s.includes(i)}" aria-label="${i + 1}: ${esc(plainSpotOf(s))}"`)).join('')}</div>` : ''}</fieldset>`; };
      return ['Do these pains belong together?', '', `<ul class="plist">${spots().map((s, i) => `<li><p class="pplace">${item(s, i)}</p></li>`).join('')}</ul>${q('travel')}${q('start')}${nav('more', 'done')}`];
    },
    done() { return ['Thank you. Please hand this back now.', '', `<div class="pnav col">${btn('leave', 'For the clinician: show the notes', 'primary')}${btn('go', 'Go back to my answers', '', `data-to="${spots().length ? 'more' : 'where'}"`)}</div>`]; },
  };
  const STEP = { where: 1, feel: 2, bad: 3, began: 4, changes: 5 };

  /** focus: move to the new heading, so a screen reader reads the new step. */
  function draw(focus) {
    if ((hand.cur !== null && !spot()) || (['feel', 'bad', 'began', 'changes'].includes(hand.step) && !spot())) { hand.cur = null; hand.step = spots().length ? 'more' : 'where'; }
    if (['more', 'together'].includes(hand.step) && !spots().length) hand.step = 'where';
    const kept = !focus && document.activeElement?.closest('#pbody') && document.activeElement.dataset, [title, lead, html] = PAGES[hand.step]();
    root.classList.toggle('pfull', hand.step !== 'where' || !!hand.list);
    head.innerHTML = `<div class="ptop"><span>${STEP[hand.step] ? `Step ${STEP[hand.step]} of 5` : ''}</span>${hand.step === 'done' ? '' : '<button class="btn" data-p="go" data-to="done">Hand back</button>'}</div><h2 tabindex="-1">${esc(title)}</h2>${lead ? `<p class="lead">${esc(lead)}</p>` : ''}`;
    body.innerHTML = `${html}${credit}`; save();
    if (focus) { head.querySelector('h2').focus({ preventScroll: true }); body.scrollTop = 0; scrollTo(0, 0); }
    else if (kept) [...body.querySelectorAll(`[data-p="${kept.p}"]`)].find(b => b.dataset.v === kept.v && b.dataset.k === kept.k && b.dataset.to === kept.to)?.focus({ preventScroll: true });
  }
  const go = (step, more = {}) => { Object.assign(hand, { step, list: null }, more); draw(true); app.moved(step); };

  const DO = {
    go(b) { const to = b.dataset.to; if (to === 'more' || to === 'done') hand.cur = null; go(to); },
    list() { hand.list = hand.list ? null : { region: '', side: '', area: '' }; draw(true); app.moved('where'); },
    listback() { if (hand.list.area) hand.list.area = ''; else if (hand.list.side) hand.list.side = ''; else hand.list.region = ''; draw(true); },
    part(b) { hand.list = { region: b.dataset.v, side: '', area: '' }; draw(true); },
    side(b) { hand.list.side = b.dataset.v; draw(true); },
    area(b) { const l = hand.list, one = Object.values(BY_ID).filter(m => m.region === l.region && m.area === b.dataset.v); if (one.length === 1) return DO.place({ dataset: { v: one[0].id } }); l.area = b.dataset.v; draw(true); },
    place(b) { const k = hand.list.side; hand.list = null; app.mark(b.dataset.v, k); draw(); (body.querySelector('[data-to=feel]') || head.querySelector('h2')).focus({ preventScroll: true }); },
    feel(b) { const v = b.dataset.v; app.change(() => { const s = spot(); s.types = s.types.includes(v) ? s.types.filter(x => x !== v) : [...s.types, v]; }); },
    bad(b) { const v = +b.dataset.v; app.change(() => { const s = spot(); s.severity = s.severity === v ? null : v; }); },
    one(b) { const { k, v } = b.dataset; app.change(() => { const s = spot(); s[k] = s[k] === v ? '' : v; }); },
    changes(b) { const v = b.dataset.v; app.change(() => { const s = spot(); s.pattern = s.pattern.includes(v) ? s.pattern.filter(x => x !== v) : [...s.pattern, v]; }); },
    edit(b) { const i = +b.dataset.v; go('where', { cur: i }); app.look(spots()[i]); },
    drop(b) { app.remove(+b.dataset.v); draw(true); },
    another() { go('where', { cur: null }); app.home(); },
    link(b) { const { k, v } = b.dataset; app.change(() => { const l = app.state().links, n = spots().length, all = spots().map((_, i) => i); l[k] = l[k]?.a === v ? null : { a: v, s: n > 2 && v === 'yes' ? [] : all }; }); },
    which(b) { const { k } = b.dataset, i = +b.dataset.v; app.change(() => { const q = app.state().links[k]; q.s = q.s.includes(i) ? q.s.filter(x => x !== i) : [...q.s, i].sort((a, c) => a - c); }); },
    leave() { hand = { ...FRESH }; save(); root.classList.remove('patient', 'pfull'); head.hidden = body.hidden = true; head.innerHTML = body.innerHTML = ''; app.leave(); },
  };
  for (const el of [head, body]) el.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) DO[b.dataset.p](b); });
  const show = () => { root.classList.add('patient'); head.hidden = body.hidden = false; };
  return {
    get on() { return hand.on; }, get hand() { return hand; }, draw,
    enter() { hand = { ...FRESH, on: true, step: spots().length ? 'more' : 'where' }; show(); draw(true); },
    /** After a reload the patient stays in the simple mode. */
    resume() { if (hand.on) { show(); draw(); } },
    /** A tap close up: put the current place there, or start a new one. */
    /** After a stroke of paint: which place it belongs to, or null when nothing is left of it. */
    painted(i) { const had = hand.cur; hand.cur = i; draw(); if (i !== null && had === null) app.announce(`Place ${i + 1}. ${plainSpotOf(spot())}`); },
    tap(h) {
      if (hand.step !== 'where') return; app.place(h, hand.cur); if (hand.cur === null) hand.cur = spots().length - 1; draw(); app.announce(`Place ${hand.cur + 1} marked. ${plainSpotOf(spot())}`);
    },
  };
}
