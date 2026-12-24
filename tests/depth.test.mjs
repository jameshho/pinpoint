// node --test tests/   The slider from skin through muscle to bone: its stops are the layer buttons' own views, the way between has no jumps, and it never lies over the body or on the patient's screen.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { STOPS, settle, layerAt, blend, follow, sayDepth } from '../js/depth.js';
const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('at each stop the slider shows exactly the view of that layer button', () => STOPS.forEach((l, i) => { for (const off of [-.03, 0, .03]) { const d = settle(i + off); assert.equal(d, i); assert.equal(layerAt(d), l); const b = blend(d); assert.deepEqual([b.from, b.part], [l, 0]); } }));
test('between the stops the two neighbours fade, without a jump, and nothing outside the slider is possible', () => {
  let last = [1, 0, 0]; for (let v = 0; v <= 200; v++) { const { from, to, part } = blend(v / 100), now = STOPS.map(s => (s === from ? 1 - part : 0) + (s === to ? part : 0)); assert.ok(Math.abs(now[0] + now[1] + now[2] - 1) < 1e-9); now.forEach((x, i) => assert.ok(Math.abs(x - last[i]) < .011, `${v}: ${now}`)); last = now; }
  assert.deepEqual([settle(-3), settle(9), settle('x')], [0, 2, 0]);
});
test('the picture reaches the slider quickly, from both sides, also after a long pause', () => { for (const [a, b] of [[0, 2], [2, .5]]) { let d = a, n = 0; while (d !== b) { const next = follow(d, b, 16); assert.ok(Math.abs(next - b) < Math.abs(d - b)); d = next; assert.ok(++n < 30); } assert.ok(Math.abs(follow(a, b, 5000) - a) < Math.abs(b - a) * .7); } });
test('a screen reader hears where the slider is', () => assert.deepEqual([0, .5, 1, 1.25, 2].map(sayDepth), ['Skin', '50% from skin to muscle', 'Muscle', '25% from muscle to bone', 'Bone']));
test('the slider is beside the body, not over it, and not on the patient’s screen', () => { const html = read('index.html'), at = html.indexOf('id="depth"'), canvas = html.slice(html.indexOf('id="canvas"'), html.indexOf('<div class="depth">')); assert.ok(at > 0); assert.equal(canvas.split('<div').length + 1, canvas.split('</div>').length, 'the stage is closed before the slider starts'); assert.match(read('css/style.css'), /\.patient \.depth\{display:none\}/); });
