import { readGlb } from './glb.mjs';
import fs from 'node:fs';
for (const s of ['male', 'female']) { const r = readGlb(`models-src/${s}.glb`); const top = {}; const lines = [];
  for (const n of r.nodes) { const { pos } = r.geometry(n); let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i++) { const c = i % 3; a[c] = Math.min(a[c], pos[i]); b[c] = Math.max(b[c], pos[i]); }
    const k = n.path.slice(0, -1).slice(0, 3).join(' > '); (top[k] ??= { n: 0, t: 0 }).n++; top[k].t += r.tris(n); lines.push([n.path.join(' > '), Math.round(r.tris(n)), a.map(x => x.toFixed(3)), b.map(x => x.toFixed(3))].join(' | ')); }
  fs.writeFileSync(`models-src/${s}.txt`, lines.join('\n')); console.log('==', s, r.nodes.length, 'ext', r.g.extensionsUsed); for (const k in top) console.log(top[k].n, Math.round(top[k].t), k); }
