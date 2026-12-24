// The export sheet, laid out once and written as a PNG or as a PDF with real, selectable text.
const W = 612, H = 792, M = 40; // US Letter, in points
const measure = (() => { const g = document.createElement('canvas').getContext('2d'); return (t, size, bold) => { g.font = `${bold ? 'bold ' : ''}${size}px Helvetica, Arial`; return g.measureText(t).width; }; })();
function wrap(text, width, size, bold) { const out = []; for (const para of text.split('\n')) { let line = ''; for (const w of para.split(' ')) { const next = line ? `${line} ${w}` : w; if (measure(next, size, bold) <= width) { line = next; continue; } if (line) out.push(line); line = w; /* a word longer than the line, such as a link */ while (measure(line, size, bold) > width) { let n = line.length; while (n > 1 && measure(line.slice(0, n), size, bold) > width) n--; out.push(line.slice(0, n)); line = line.slice(n); } } out.push(line); } return out; }

/** ops: {t:'text'|'img'|'rule', page, x, y, ...}; y runs down from the top. */
export function layout({ title, date, views, sections, footer }, onePage) {
  const ops = []; let page = 0, y = M; const foot = wrap(footer, W - 2 * M, 7.5), room = h => { if (!onePage && y + h > H - M - 4 - foot.length * 10) { page++; y = M; } };
  const text = (s, size, bold, color = '#13212e', gap = 1.38) => { for (const l of wrap(s, W - 2 * M, size, bold)) { room(size * gap); ops.push({ t: 'text', page, x: M, y: y + size, s: l, size, bold, color }); y += size * gap; } };
  text(title, 18, true); text(date, 9.5, false, '#566878'); y += 8;
  let x = M, row = 0; for (const v of views) { const names = wrap(v.label, v.w, 8.5); if (names.length > 2) names.splice(1, names.length, fit(names.slice(1).join(' '), v.w)); if (x + v.w > W - M + 1) { x = M; y += row + 26; row = 0; } if (!onePage && y + v.h + 26 > H - M - 4 - foot.length * 10) { page++; y = M; x = M; row = 0; } ops.push({ t: 'img', page, x, y, w: v.w, h: v.h, canvas: v.canvas }, ...names.map((s, i) => ({ t: 'text', page, x, y: y + v.h + 12 + i * 10.5, s, size: 8.5, color: '#566878' }))); x += v.w + 12; row = Math.max(row, v.h + (names.length - 1) * 10.5); } y += row + 30;
  for (const s of sections) { if (!s.body) continue; room(44); text(s.head, 11.5, true); y += 2; text(s.body, 10.5, false); y += 11; }
  const pages = page + 1, height = onePage ? y + 30 + foot.length * 10 : H; for (let i = 0; i < pages; i++) foot.forEach((s, l) => ops.push({ t: 'text', page: i, x: M, y: height - 24 - (foot.length - 1 - l) * 10, s, size: 7.5, color: '#566878' }));
  return { ops, pages, height };
}
const fit = (t, w) => { if (measure(t, 8.5) <= w) return t; while (t && measure(`${t}...`, 8.5) > w) t = t.slice(0, -1); return `${t.trim()}...`; };

export function toCanvas({ ops, pages, height }, k = 2.5) {
  const c = document.createElement('canvas'); c.width = W * k; c.height = height * k * pages; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.scale(k, k);
  for (const o of ops) { const y = o.y + o.page * height; if (o.t === 'img') g.drawImage(o.canvas, o.x, y, o.w, o.h); else { g.fillStyle = o.color; g.font = `${o.bold ? 'bold ' : ''}${o.size}px Helvetica, Arial`; g.fillText(o.s, o.x, y); } } return c;
}
export function toPdf({ ops, pages }) {
  const enc = new TextEncoder(), chunks = [], at = []; let pos = 0, count = 0; const add = b => { b = typeof b === 'string' ? enc.encode(b) : b; chunks.push(b); pos += b.length; };
  const obj = (id, body, bytes) => { at[id] = pos; count = Math.max(count, id); add(`${id} 0 obj\n${body}\n`); if (bytes) { add('stream\n'); add(bytes); add('\nendstream\n'); } add('endobj\n'); };
  // Standard PDF fonts cover Latin text; octal escapes keep the file plain ASCII.
  const esc = s => [...s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')].map(ch => { const c = ch.codePointAt(0); return '()\\'.includes(ch) ? `\\${ch}` : c < 127 ? ch : c >= 160 && c < 256 ? `\\${c.toString(8)}` : '?'; }).join('');
  const rgb = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
  add('%PDF-1.4\n'); const imgs = ops.filter(o => o.t === 'img'), first = 5 + pages * 2; imgs.forEach((o, i) => { o.id = first + i; });
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, `<< /Type /Pages /Count ${pages} /Kids [${Array.from({ length: pages }, (_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`);
  for (const [id, f] of [[3, 'Helvetica'], [4, 'Helvetica-Bold']]) obj(id, `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`);
  for (let p = 0; p < pages; p++) {
    const s = ops.filter(o => o.page === p).map(o => o.t === 'img' ? `q ${o.w} 0 0 ${o.h} ${o.x} ${(H - o.y - o.h).toFixed(2)} cm /I${o.id} Do Q` : `BT ${rgb(o.color)} rg /${o.bold ? 'F2' : 'F1'} ${o.size} Tf ${o.x} ${(H - o.y).toFixed(2)} Td (${esc(o.s)}) Tj ET`).join('\n'), b = enc.encode(s);
    obj(5 + p * 2, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${6 + p * 2} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${imgs.map(o => `/I${o.id} ${o.id} 0 R`).join(' ')} >> >> >>`); obj(6 + p * 2, `<< /Length ${b.length} >>`, b);
  }
  for (const o of imgs) { const bin = atob(o.canvas.toDataURL('image/jpeg', .9).split(',')[1]), b = Uint8Array.from(bin, c => c.charCodeAt(0)); obj(o.id, `<< /Type /XObject /Subtype /Image /Width ${o.canvas.width} /Height ${o.canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${b.length} >>`, b); }
  const x = pos; add(`xref\n0 ${count + 1}\n0000000000 65535 f \n${at.slice(1).map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${count + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`);
  return new Blob(chunks, { type: 'application/pdf' });
}
