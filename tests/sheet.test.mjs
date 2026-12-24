// node --test tests/   The picture and the PDF: no text runs off the page, however long it is.
import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.document = { createElement: () => ({ getContext: () => ({ measureText(t) { return { width: t.length * parseFloat(this.font.replace('bold ', '')) * .5 }; } }) }) };
const { layout } = await import('../js/sheet.js'), word = 'https://example.org/'.repeat(20), body = `Pain for weeks.\n${'It began after a long walk and got worse. '.repeat(120)}\n${word} and then`;
for (const onePage of [true, false]) test(`a long summary and a word longer than the line stay on the ${onePage ? 'picture' : 'PDF pages'}, and nothing is lost`, () => {
  const { ops, pages, height } = layout({ title: 'T', date: 'D', views: [], footer: 'F', sections: [{ head: 'Summary', body }] }, onePage), lines = ops.filter(o => o.t === 'text' && o.size === 10.5);
  for (const o of ops) { assert.ok(o.s.length * o.size * .5 <= 612 - 80, o.s); assert.ok(o.y <= height); } assert.equal(pages > 1, !onePage);
  assert.equal(lines.map(o => o.s).join('').replace(/\s/g, ''), body.replace(/\s/g, ''));
});
