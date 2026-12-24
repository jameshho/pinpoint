// The slider from skin through muscle to bone: 0 is the Skin button's view, 1 Muscles, 2 Bones. Only the sums; js/viewer.js draws it and js/app.js has the control.
export const STOPS = ['skin', 'muscles', 'bones'];
const NAMES = ['skin', 'muscle', 'bone'];

/** A place on the slider. Close to a stop it is that stop, so the slider and the layer button show the very same picture. */
export function settle(v) { const d = Math.min(2, Math.max(0, +v || 0)), s = Math.round(d); return Math.abs(d - s) < .04 ? s : d; }
/** The layer button that goes with a place on the slider. */
export const layerAt = d => STOPS[Math.round(d)];
/** Which two views fade into each other there, and how far: 0 is all of the first. */
export function blend(d) { const i = Math.min(1, Math.floor(d)); return d === 2 ? { from: 'bones', to: 'bones', part: 0 } : { from: STOPS[i], to: STOPS[i + 1], part: d - i }; }
/** One step of the picture towards the slider, `ms` after the last one: quick, but never a jump. */
export function follow(depth, goal, ms) { const d = goal + (depth - goal) * Math.exp(-Math.min(50, ms) / 50); return Math.abs(d - goal) < .004 ? goal : d; }
/** What a screen reader says. */
export function sayDepth(d) { const { from, to, part } = blend(d), a = NAMES[STOPS.indexOf(from)], b = NAMES[STOPS.indexOf(to)]; return part ? `${Math.round(part * 100)}% from ${a} to ${b}` : a[0].toUpperCase() + a.slice(1); }
