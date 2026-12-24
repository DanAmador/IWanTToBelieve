import test from 'node:test';
import assert from 'node:assert/strict';
import { bakeField, sampleField, TEST_CIRCLE } from '../engine/field.js';
const o = { size: 64, res: 512 }, near = (a, b, e = 0.03) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
const swirl = { type: 'swirl', turn: 1, out: 0 }, fixed = angle => ({ type: 'fixed', angle });

test('circle: distance, swirl direction, falls centre outward', () => {
  const d = bakeField([{ shape: 'circle', radius: 10, seconds: 1, lay: swirl }], o);
  const a = sampleField(d, o, 5, 0), b = sampleField(d, o, 9, 0), c = sampleField(d, o, 12, 0);
  near(a[3], 5, 0.15); near(a[0], 0); near(a[1], 1); assert.ok(a[2] < b[2]); assert.ok(c[3] < 0);
});
test('stand cuts earlier parts; a later flatten can nest inside', () => {
  const d = bakeField([
    { shape: 'circle', radius: 12, seconds: 1, lay: swirl },
    { shape: 'circle', radius: 6, action: 'stand' },
    { shape: 'circle', radius: 2, seconds: 1, lay: fixed(0) }], o);
  assert.ok(sampleField(d, o, 9, 0)[3] > 0); assert.ok(sampleField(d, o, 4, 0)[3] < 0);
  const c = sampleField(d, o, 1, 0); assert.ok(c[3] > 0); near(c[0], 1); assert.ok(c[2] >= 0.5);
});
test('overlap: whichever reaches the point first keeps its lay', () => {
  const d = bakeField([
    { shape: 'circle', radius: 8, seconds: 1, lay: fixed(0) },
    { shape: 'circle', radius: 8, at: [4, 0], seconds: 1, lay: fixed(90) }], o);
  near(sampleField(d, o, 2, 0)[0], 1); near(sampleField(d, o, 10, 0)[1], 1);
});
test('test circle stays within 0..1 time and has unit directions', () => {
  const d = bakeField(TEST_CIRCLE, o);
  for (let i = 0; i < d.length; i += 4) { assert.ok(d[i + 2] >= 0 && d[i + 2] <= 1); near(Math.hypot(d[i], d[i + 1]), 1, 1e-4); }
});
