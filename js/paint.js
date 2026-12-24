// Painted areas: brush strokes on the skin, which part of the skin they cover, and which places that is. No drawing in here, so it can be tested on its own.
// An area is a list of strokes: {r: brush radius in metres, off: true for the eraser, dabs: [[x, y, z, nx, ny, nz], …]}.
import { describe, label, sideOf } from './anatomy.js';

const round = (v, k) => Math.round(v * k) / k;
/** One touch of the brush, short enough to keep in the case. */
export const toDab = h => [...h.p.map(v => round(v, 1e4)), ...h.n.map(v => round(v, 100))];
/** One dab on a field: 0 to 255 per corner of a skin, and 128 is the edge of the paint. Corners that face away are left out, so paint never comes through a hand or foot. */
export function dabOn(field, pos, normal, [x, y, z, a, b, c], r, off) {
  const reach = r * 2;
  for (let i = 0, k = 0; k < field.length; i += 3, k++) {
    const dy = pos[i + 1] - y; if (dy > reach || dy < -reach) continue; const dx = pos[i] - x, dz = pos[i + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > reach * reach) continue;
    const face = Math.max(0, Math.min(1, (normal[i] * a + normal[i + 1] * b + normal[i + 2] * c + .35) * 2.5)), v = (1 - Math.sqrt(d2) / reach) * 255 * face;
    if (off) { if (field[k] > 255 - v) field[k] = 255 - v; } else if (v > field[k]) field[k] = v;
  }
}
export function fieldOf(strokes, pos, normal) { const f = new Uint8Array(pos.length / 3); for (const s of strokes) for (const d of s.dabs) dabOn(f, pos, normal, d, s.r, s.off); return f; }

/** How much skin belongs to each corner. */
export function cornerSizes(pos, index) {
  const out = new Float32Array(pos.length / 3);
  for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], u = [0, 1, 2].map(k => pos[b + k] - pos[a + k]), v = [0, 1, 2].map(k => pos[c + k] - pos[a + k]), s = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 6; for (const k of [a, b, c]) out[k / 3] += s; }
  return out;
}
/** Do these directions go all the way round, with no gap wider than 70 degrees? */
const closed = t => { t.sort((a, b) => a - b); return t.length > 5 && t.every((v, i) => (i ? v - t[i - 1] : v + 2 * Math.PI - t.at(-1)) < 1.22); };
const LIMBS = ['arm', 'elbow', 'forearm', 'hand', 'thigh', 'knee', 'lower leg', 'foot'];
/**
 * What the paint covers: {p, n: the painted point closest to its middle, places: [{region, area, side}] largest first, side R, L, both or M, more: also some of its neighbours, round: goes all the way round a limb, box}.
 * null when nothing is left of it. skin: {pos, normal, size} of the simple skin.
 */
export function cover(strokes, skin, sex, marks) {
  const field = fieldOf(strokes, skin.pos, skin.normal), at = i => [skin.pos[i * 3], skin.pos[i * 3 + 1], skin.pos[i * 3 + 2]], facing = i => [skin.normal[i * 3], skin.normal[i * 3 + 1], skin.normal[i * 3 + 2]];
  // Where the brush touched and no eraser came after it. A small area can lie between the corners of the skin, so these count too.
  const dabs = strokes.flatMap((s, i) => s.off ? [] : s.dabs.filter(d => !strokes.slice(i + 1).some(o => o.off && o.dabs.some(e => Math.hypot(e[0] - d[0], e[1] - d[1], e[2] - d[2]) < o.r))).map(d => ({ p: d.slice(0, 3), n: d.slice(3), w: s.r * s.r })));
  let on = []; for (let i = 0; i < field.length; i++) if (field[i] >= 128) on.push({ p: at(i), n: facing(i), w: skin.size[i] }); if (!dabs.length && !on.length) return null; if (on.length < 60) on.push(...dabs);
  const total = on.reduce((t, o) => t + o.w, 0), mid = [0, 1, 2].map(k => on.reduce((t, o) => t + o.p[k] * o.w, 0) / total), far = o => Math.hypot(...o.p.map((v, k) => v - mid[k])), centre = (dabs.length ? dabs : on).reduce((a, b) => far(b) < far(a) ? b : a);
  const radius = Math.max(...on.map(far)), look = [0, 1, 2].map(k => on.reduce((t, o) => t + o.n[k] * o.w, 0) / total);
  // Naming a point takes a while, so a large area is named from about 500 points spread over it.
  if (on.length > 500) { const step = on.length / 500; on = Array.from({ length: 500 }, (_, i) => on[Math.floor(i * step)]); }
  const groups = {}, turns = {}; let all = 0;
  for (const o of on) {
    const d = describe(o.p, o.n, sex, marks), g = groups[`${d.region}|${d.area || ''}`] ??= { region: d.region, area: d.area || null, w: 0, R: 0, L: 0, M: 0 }; g.w += o.w; g[d.side] += o.w; all += o.w;
    if (LIMBS.includes(d.region) && Math.hypot(o.n[0], o.n[2]) > .6 && (d.region !== 'foot' || /ankle/.test(d.area))) (turns[d.side] ??= []).push(Math.atan2(o.n[0], o.n[2]));
  }
  const list = Object.values(groups).sort((a, b) => b.w - a.w), big = list.filter((g, i) => !i || g.w > all * .12).slice(0, 4), sum = g => g.R + g.L || 1;
  return { p: centre.p, n: centre.n, mid, radius, look, more: big.length < list.length, round: Object.values(turns).some(closed),
    places: big.map(g => ({ region: g.region, area: g.area, side: !(g.R + g.L) ? 'M' : Math.min(g.R, g.L) > sum(g) * .2 ? 'both' : g.R > g.L ? 'R' : 'L' })) };
}

export const listed = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
const named = g => `${{ R: 'right ', L: 'left ' }[g.side] || ''}${g.area || label(g.region)}`, allBoth = a => a.places.every(g => g.side === 'both');
/** The places in clinical words. "Roughly" belongs in front of it: nobody paints to the centimetre. */
export const areaPlaces = a => `${listed(a.places.map(g => `the ${named(g)}${g.side === 'both' && !allBoth(a) ? ' (both sides)' : ''}`))}${allBoth(a) ? ', on both sides' : ''}${a.more ? ', with small parts next to it' : ''}${a.round ? ', all the way around the limb' : ''}`;
export const areaTitle = a => `${named(a.places[0]).replace(/^./, c => c.toUpperCase())}${a.places[0].side === 'both' ? ', both sides' : ''}${a.places.length > 1 ? ' and nearby' : ''} (painted area)`;
/** Was this spot only painted, so that its number marks no exact point? */
export const onlyPainted = s => !!s.area?.own;
/** Every region the spots touch, painted ones included, for the symptoms and red flags to ask about. */
export const regionsOf = spots => [...new Set(spots.flatMap(s => [s.d.region, ...(s.area?.places || []).map(g => g.region)]))];
/** Where a dab goes on the other body: moved along with the landmarks around it, the closest ones counting most, so a stroke stays one stroke. */
export function carry(d, sex, from, to) {
  const side = sideOf(d[0], sex), sum = [0, 0, 0]; let all = 0;
  for (const id in from) for (const k in from[id]) { const a = from[id][k], b = to[id]?.[k]; if (!b || (k !== 'M' && k !== side)) continue; const w = 1 / ((d[0] - a[0]) ** 2 + (d[1] - a[1]) ** 2 + (d[2] - a[2]) ** 2 + 6e-4) ** 2; all += w; for (let c = 0; c < 3; c++) sum[c] += w * (b[c] - a[c]); }
  return { p: sum.map((v, c) => d[c] + v / all), n: d.slice(3), side };
}
