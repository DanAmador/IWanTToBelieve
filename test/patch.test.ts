import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bakePatch, LAYERS, RISE, ROUND, visibility } from '../engine/patch';
import { CROPS } from '../engine/crops';

const mean = (t: Uint8Array, size: number, rise: number, channel: number) => {
  let sum = 0; const per = size * size * ROUND; for (let k = 0; k < per; k++) sum += t[(rise * per + k) * 4 + channel]; return sum / per / 255;
};
for (const [id, crop] of Object.entries(CROPS)) test(`${id}: pictures hold whole rows, the right number of views, and ears hide what is below them from low down`, () => {
  const p = bakePatch(crop, 32), [w, d] = p.metres;
  assert.equal(p.texels.length, 32 * 32 * 4 * LAYERS);
  // The shader moves pieces by whole rows of 'rowGap', so a picture must hold a whole number of plants each way.
  for (const [m, s] of [[w, crop.spacing[0]], [d, crop.spacing[1]]]) assert.ok(Math.abs(m / s - Math.round(m / s)) < 1e-6);
  if (crop.jitter < 1) assert.ok(Math.abs(w / crop.rowGap - Math.round(w / crop.rowGap)) < 1e-6);
  const crown = RISE.map((_, i) => mean(p.texels, 32, i, 0)), leaf = RISE.map((_, i) => mean(p.texels, 32, i, 1));
  if (id !== 'rapeseed') assert.ok(crown[0] > crown[3], `crown ${crown}`);  // rapeseed flowers cover the top from any side
  crown.forEach((c, i) => assert.ok(c + leaf[i] < 1.01 && c + leaf[i] > 0.1));
  // Deterministic, so every visitor sees the same field.
  assert.deepEqual(bakePatch(crop, 32).texels, p.texels);
});
test('visibility rises with height', () => { for (let h = 0; h < 1.2; h += 0.1) assert.ok(visibility(h + 0.1) > visibility(h)); });
