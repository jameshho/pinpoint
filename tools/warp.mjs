// The sums behind tools/build-muscles.mjs: bend one body onto another. Positions are flat arrays, x y z in metres. No files are read or written here.
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, mid = (a, b, k = .5) => a.map((v, i) => v + (b[i] - v) * k);
export const at = (pos, i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];

/** Points in a grid of small boxes, for quick neighbours. */
export class Points {
  constructor(pos, cell) {
    this.pos = pos; this.cell = cell; this.map = new Map();
    for (let i = 0; i < pos.length / 3; i++) { const k = this.key(Math.floor(pos[i * 3] / cell), Math.floor(pos[i * 3 + 1] / cell), Math.floor(pos[i * 3 + 2] / cell)), b = this.map.get(k); if (b) b.push(i); else this.map.set(k, [i]); }
  }
  key(x, y, z) { return ((x + 1024) * 2048 + y + 1024) * 2048 + z + 1024; }
  /** Calls fn(index, squared distance) for every point within r. */
  near(p, r, fn) {
    if ((2 * r / this.cell) ** 3 > this.pos.length) { const P = this.pos; for (let i = 0; i < P.length / 3; i++) { const q = (P[i * 3] - p[0]) ** 2 + (P[i * 3 + 1] - p[1]) ** 2 + (P[i * 3 + 2] - p[2]) ** 2; if (q <= r * r) fn(i, q); } return; } // far: quicker without the boxes
    const c = this.cell, P = this.pos, [x0, y0, z0] = p.map(v => Math.floor((v - r) / c)), [x1, y1, z1] = p.map(v => Math.floor((v + r) / c)), rr = r * r;
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const b = this.map.get(this.key(x, y, z)); if (b) for (const i of b) { const a = P[i * 3] - p[0], d = P[i * 3 + 1] - p[1], e = P[i * 3 + 2] - p[2], q = a * a + d * d + e * e; if (q <= rr) fn(i, q); } }
  }
  /** The closest point within r that passes the test, or -1. Looks close by first. */
  closest(p, r, ok) { for (let s = Math.min(r, this.cell); ; s = Math.min(r, s * 2)) { let best = -1, d = Infinity; this.near(p, s, (i, q) => { if (q < d && (!ok || ok(i))) { d = q; best = i; } }); if (best >= 0 || s >= r) return best; } }
}
/** Triangles sorted by where they fall when looking along one axis: for lines along that axis. */
export class Columns {
  constructor(pos, idx, axis, cell = .006) {
    Object.assign(this, { pos, idx, axis, cell, a: (axis + 1) % 3, b: (axis + 2) % 3, map: new Map() }); const { a, b } = this;
    for (let t = 0; t < idx.length; t += 3) { const i = idx[t] * 3, j = idx[t + 1] * 3, k = idx[t + 2] * 3, lo = c => Math.floor(Math.min(pos[i + c], pos[j + c], pos[k + c]) / cell), hi = c => Math.floor(Math.max(pos[i + c], pos[j + c], pos[k + c]) / cell), b0 = lo(b), b1 = hi(b), a1 = hi(a);
      for (let x = lo(a); x <= a1; x++) for (let y = b0; y <= b1; y++) { const q = (x + 4096) * 8192 + y + 4096, l = this.map.get(q); if (l) l.push(t); else this.map.set(q, [t]); } }
  }
  /** Where the line through p along the axis crosses the surface, lowest first. */
  crossings(p) {
    const { pos, idx, a, b, axis } = this, x = p[a] + 1.3e-7, y = p[b] + 1.7e-7, out = [];
    for (const t of this.map.get((Math.floor(x / this.cell) + 4096) * 8192 + Math.floor(y / this.cell) + 4096) || []) {
      const i = idx[t] * 3, j = idx[t + 1] * 3, k = idx[t + 2] * 3, ax = pos[i + a], ay = pos[i + b], bx = pos[j + a] - ax, by = pos[j + b] - ay, cx = pos[k + a] - ax, cy = pos[k + b] - ay, det = bx * cy - by * cx; if (!det) continue;
      const u = ((x - ax) * cy - (y - ay) * cx) / det, v = (bx * (y - ay) - by * (x - ax)) / det; if (u >= 0 && v >= 0 && u + v < 1) out.push(pos[i + axis] + u * (pos[j + axis] - pos[i + axis]) + v * (pos[k + axis] - pos[i + axis]));
    }
    return out.sort((m, n) => m - n);
  }
}
/** A closed surface you can ask: am I inside, and where does a line leave it? */
export class Solid {
  constructor(pos, idx) { this.pos = pos; this.idx = idx; this.cols = [0, 1, 2].map(a => new Columns(pos, idx, a)); }
  inside(p) { let yes = 0; for (const c of this.cols) { let n = 0; for (const v of c.crossings(p)) if (v > p[c.axis]) n++; yes += n % 2; } return yes > 1; }
  /** The outermost crossing of the line through p, towards +axis (s = 1) or -axis (s = -1). */
  outer(p, axis, s) { const c = this.cols[axis].crossings(p), v = s > 0 ? c.at(-1) : c[0]; if (v === undefined) return null; const q = [...p]; q[axis] = v; return q; }
  /** First crossing from an inside point in any direction, by small steps and halving. */
  exit(p, d, far = .35) { if (!this.inside(p)) return null; for (let a = 0, b = .003; b < far; a = b, b += .003) if (!this.inside(add(p, d, b))) { for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (this.inside(add(p, d, m))) a = m; else b = m; } return add(p, d, b); } return null; }
}

/** Solve A x = B (several right-hand sides). */
function solve(A, B) {
  const n = A.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; [B[i], B[p]] = [B[p], B[i]];
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; if (!f) continue; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; for (let c = 0; c < B[r].length; c++) B[r][c] -= f * B[i][c]; } }
  for (let i = n - 1; i >= 0; i--) for (let c = 0; c < B[i].length; c++) { let v = B[i][c]; for (let k = i + 1; k < n; k++) v -= A[i][k] * B[k][c]; B[i][c] = v / A[i][i]; } return B;
}
/** The smoothest bend that takes every from-point to its to-point (a thin-plate spline). pairs: [[from, to], ...] */
export function spline(pairs, loose = .002) {
  const n = pairs.length, A = [], B = []; for (let i = 0; i < n; i++) { const p = pairs[i][0]; A.push([...pairs.map(([q], j) => Math.hypot(...sub(p, q)) - (i === j ? loose : 0)), 1, ...p]); B.push([...pairs[i][1]]); }
  for (let k = 0; k < 4; k++) { A.push([...pairs.map(([q]) => k ? q[k - 1] : 1), 0, 0, 0, 0]); B.push([0, 0, 0]); }
  const w = solve(A, B); return p => { const o = [0, 0, 0]; for (let i = 0; i < n; i++) { const q = pairs[i][0], r = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), c = w[i]; o[0] += r * c[0]; o[1] += r * c[1]; o[2] += r * c[2]; } for (let k = 0; k < 4; k++) { const f = k ? p[k - 1] : 1, c = w[n + k]; for (let a = 0; a < 3; a++) o[a] += f * c[a]; } return o; };
}
/** The turn, shift and (if asked) size change that best takes one list of points to another. Returns a function on points. */
export function rigid(from, to, size = false) {
  const n = from.length, ca = [0, 0, 0], cb = [0, 0, 0]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { ca[k] += from[i][k] / n; cb[k] += to[i][k] / n; }
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let va = 0; for (let i = 0; i < n; i++) { const a = sub(from[i], ca), b = sub(to[i], cb); va += dot(a, a); for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) S[j][k] += a[j] * b[k]; }
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S, N = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, yy - xx - zz, yz + zy], [xy - yx, zx + xz, yz + zy, zz - xx - yy]];
  const lift = N.reduce((s, r) => Math.max(s, r.reduce((q, v) => q + Math.abs(v), 0)), 0); let q = [1, .01, .02, .03]; for (let i = 0; i < 4000; i++) { const r = N.map((row, j) => row.reduce((s, v, k) => s + v * q[k], lift * q[j])), l = Math.hypot(...r); q = r.map(v => v / l); }
  const [w, x, y, z] = q, R = [[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]];
  let k = 1; if (size) { let s = 0; for (let i = 0; i < n; i++) s += dot(sub(to[i], cb), R.map(r => dot(r, sub(from[i], ca)))); k = s / va; }
  return Object.assign(p => { const d = sub(p, ca); return [cb[0] + k * dot(R[0], d), cb[1] + k * dot(R[1], d), cb[2] + k * dot(R[2], d)]; }, { size: k });
}
/** Lay one bone on another: turn and shift only (and size if asked), by repeatedly pairing closest points. start: a first guess. Returns the function. */
export function settle(from, to, start, size = false, rounds = 40) {
  const grid = new Points(to, .01), pts = thin(from, .006).map(i => at(from, i)); let f = start;
  for (let r = 0; r < rounds; r++) { const a = [], b = [], d = []; for (const p of pts) { const q = f(p), j = grid.closest(q, .08); if (j < 0) continue; a.push(p); b.push(at(to, j)); d.push(Math.hypot(...sub(q, at(to, j)))); }
    const cut = [...d].sort((x, y) => x - y)[Math.floor(d.length * .85)], keep = d.map(v => v <= cut); f = rigid(a.filter((_, i) => keep[i]), b.filter((_, i) => keep[i]), size); } return f;
}
/** Move points by the average of the pulls around them. s: how far a pull reaches. Far from every pull nothing moves. */
export function follow(target, from, move, weight, s, strength = 1) {
  const grid = new Points(from, s * 1.25), k = -1 / (2 * s * s), floor = .35;
  for (let i = 0; i < target.length; i += 3) { let w = 0, x = 0, y = 0, z = 0; grid.near([target[i], target[i + 1], target[i + 2]], s * 2.5, (j, q) => { const g = Math.exp(q * k) * weight[j]; w += g; x += g * move[j * 3]; y += g * move[j * 3 + 1]; z += g * move[j * 3 + 2]; }); if (w) { const f = strength / (w + floor); target[i] += x * f; target[i + 1] += y * f; target[i + 2] += z * f; } }
}
/** Keep about one point per box of the given size. */
export function thin(pos, cell) { const seen = new Set(), out = []; for (let i = 0; i < pos.length / 3; i++) { const k = [0, 1, 2].map(a => Math.floor(pos[i * 3 + a] / cell)).join(); if (!seen.has(k)) { seen.add(k); out.push(i); } } return out; }
/** Median, 95th percentile and largest of a list, in millimetres. */
export function spread(list) { const a = Float64Array.from(list).sort(), q = k => a.length ? +(a[Math.min(a.length - 1, Math.floor(a.length * k))] * 1000).toFixed(1) : null; return { median: q(.5), p95: q(.95), max: q(1), n: a.length }; }
