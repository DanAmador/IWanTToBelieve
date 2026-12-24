import test from 'node:test';
import assert from 'node:assert/strict';
import { bakeField, sampleField, place, expand, toHalf } from '../engine/field';
import { FORMATIONS, RECIPES } from '../engine/formations';
import type { Item, Lay } from '../engine/types';
const o = { size: 64, res: 512 }, near = (a: number, b: number, e = 0.03) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
const swirl: Lay = { type: 'swirl', turn: 1, out: 0 }, fixed = (angle: number): Lay => ({ type: 'fixed', angle });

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
// Recipes are drawn with y up the page, and the map has z down it: look up a drawing's own coordinates.
const drawn = (items: Item[], turn = 0) => { const d = bakeField(place(items, turn), o); return (x: number, y: number) => { const [a, b, t, sd] = sampleField(d, o, x, -y); return { dir: [a, -b], t, sd }; }; };
test('a recipe keeps its handedness: anticlockwise in the drawing is anticlockwise from above', () => {
  const at = drawn([{ shape: 'circle', radius: 4, at: [0, 12], seconds: 1, lay: swirl }]);
  assert.ok(at(0, 12).sd > 3); assert.ok(at(0, -12).sd < 0); near(at(3, 12).dir[1], 1, 0.05); // right of centre, stems point up the page
});
test('arc: covers its sweep, falls and lies the way it is drawn', () => {
  const at = drawn([{ shape: 'arc', radius: 10, width: 2, from: 0, sweep: 90, seconds: 1, lay: { type: 'along', turn: 1 } }]);
  assert.ok(at(7.07, 7.07).sd > 0.9); assert.ok(at(7.07, -7.07).sd < 0); assert.ok(at(-7.07, 7.07).sd < 0);
  assert.ok(at(9.8, 1.9).t < at(1.9, 9.8).t); near(at(1, 9.95).dir[0], -1, 0.02);
  const back = drawn([{ shape: 'arc', radius: 10, width: 2, from: 90, sweep: -90, seconds: 1, lay: { type: 'along', turn: 1 } }]);
  assert.ok(back(7.07, 7.07).sd > 0.9); assert.ok(back(1.9, 9.8).t < back(9.8, 1.9).t); near(back(1, 9.95).dir[0], 1, 0.02);
});
test('path and polygon: distance, order and direction', () => {
  const at = drawn([{ shape: 'path', points: [[-10, 5], [10, 5]], width: 2, seconds: 1, lay: { type: 'along', turn: 1 } }]);
  near(at(0, 5).sd, 1, 0.1); near(at(0, 5).dir[0], 1); assert.ok(at(-8, 5).t < at(8, 5).t); assert.ok(at(0, -5).sd < 0);
  const p = drawn([{ shape: 'polygon', points: [[-6, -6], [6, -6], [6, 6], [-6, 6]], across: 90, seconds: 1, lay: fixed(90) }]);
  near(p(0, 0).sd, 6, 0.1); near(p(0, 0).dir[1], 1); assert.ok(p(0, -4).t < p(0, 4).t); assert.ok(p(7, 0).sd < 0);
});
test('groups: copies turn or mirror, and form together', () => {
  const six = expand([{ shape: 'circle', radius: 2, seconds: 3, lay: swirl }, { turns: 6, parts: [{ shape: 'circle', radius: 1, at: [10, 0], seconds: 2, lay: swirl }] }]);
  assert.equal(six.length, 7); for (const p of six.slice(1)) assert.equal(p.action !== 'stand' && p.start, 3); near(six[2].at![1], 8.66);
  const [a, b] = expand([{ mirror: 90, parts: [{ shape: 'arc', radius: 5, width: 1, from: 10, sweep: 30, at: [8, 2], lay: swirl }] }]);
  near(b.at![0], -8); near(b.at![1], 2); assert.ok(a.shape === 'arc' && b.shape === 'arc'); near(b.from, 170); assert.equal(b.sweep, -30); assert.ok(b.action !== 'stand' && 'turn' in b.lay && b.lay.turn === -1);
});
test('turning a recipe turns everything in it', () => {
  const at = drawn([{ shape: 'path', points: [[4, 0], [12, 0]], width: 2, seconds: 1, lay: { type: 'along', turn: 1 } }], 90);
  assert.ok(at(0, 8).sd > 0.9); near(at(0, 8).dir[1], 1); assert.ok(at(8, 0).sd < 0);
});
test('recipes: unique ids and usable facts', () => {
  assert.equal(new Set(RECIPES.map(r => r.id)).size, RECIPES.length);
  for (const r of RECIPES) {
    assert.match(r.id, /^[a-z0-9-]+$/); assert.ok(r.plan <= r.size);
    if (r.facts) { assert.match(r.facts.date, /^\d{4}-\d\d-\d\d$/); assert.ok(r.facts.sources.length >= 2, r.id); for (const s of r.facts.sources) assert.match(s.url, /^https:\/\//); }
  }
});
test('every formation stays within 0..1 time, has unit directions and keeps 2 m of standing crop round the map', () => {
  for (const f of Object.values(FORMATIONS)) {
  const g = { size: f.size, res: 512 }, d = bakeField(f.parts(), g);
  for (let k = 0; k < 512; k++) for (const e of [k, k * 512, k * 512 + 511, 511 * 512 + k]) assert.ok(d[e * 4 + 3] < -2, `${f.id} is too big for its map`);
  for (let i = 0; i < d.length; i += 4) { assert.ok(d[i + 2] >= 0 && d[i + 2] <= 1); near(Math.hypot(d[i], d[i + 1]), 1, 1e-4); }
  }
});
const recipe = (id: string) => RECIPES.find(r => r.id === id)!, circles = (id: string) => expand(recipe(id).items).filter(p => p.shape === 'circle' && p.action !== 'stand');
test('the real formations have the elements they should', () => {
  assert.equal(circles('milk-hill-2001').length, 409); assert.equal(circles('stonehenge-1996').length, 149);
  const pi = expand(recipe('barbury-castle-2008').items).filter(p => p.shape === 'arc' && p.width < 2).map(p => p.shape === 'arc' ? Math.round(-p.sweep / 36) : 0);
  assert.equal(pi.join(''), '3141592654');
  assert.equal(expand(recipe('waden-hill-2008').items).filter(p => p.shape === 'arc').length, 6);
});
test('separate circles have standing crop between them', () => {
  for (const id of ['milk-hill-2001', 'stonehenge-1996']) { const c = circles(id); c.forEach((a, i) => c.slice(i + 1).forEach(b => { if (a.shape === 'circle' && b.shape === 'circle') { const gap = Math.hypot((a.at?.[0] ?? 0) - (b.at?.[0] ?? 0), (a.at?.[1] ?? 0) - (b.at?.[1] ?? 0)) - a.radius - b.radius; assert.ok(gap > 0.35, `${id}: ${a.at} and ${b.at}, ${gap.toFixed(2)} m`); } })); }
});
test('walking starts on flattened crop', () => {
  for (const f of Object.values(FORMATIONS)) { const g = { size: f.size, res: 512 }, sd = sampleField(bakeField(f.parts(), g), g, f.walk.x, f.walk.z)[3]; assert.ok(sd > 0.2, `${f.id}: ${sd.toFixed(2)}`); }
});
test('half floats match the reference values', () => {
  for (const [v, h] of [[0, 0], [1, 0x3c00], [-1, 0xbc00], [-8, 0xc800], [0.5, 0x3800], [0.333251953125, 0x3555], [11.1, 0x498d], [0.00006103515625, 0x0400]]) assert.equal(toHalf(v), h, String(v));
});
test('a mirrored copy lies and falls as a mirror image', () => {
  const grid = { size: 32, res: 256 };
  const cases = [
    { shape: 'ring', radius: 6, width: 2, from: 40, lay: { type: 'fixed', angle: 25 } }, { shape: 'ring', radius: 6, width: 2, from: 40, lay: { type: 'along', turn: 1 } },
    { shape: 'circle', radius: 6, lay: { type: 'along', turn: 1 } }, { shape: 'circle', radius: 6, lay: { type: 'swirl', turn: 1, out: 20 } },
  ] as Item[];
  for (const item of cases) {
    // place() mirrors top to bottom; a group mirrored about the x axis undoes that.
    const a = bakeField(place([item], 0), grid), b = bakeField(place([{ mirror: 0, parts: [item] }], 0).slice(-1), grid);
    let seen = 0;
    for (let i = 0; i < 40; i++) {
      const t = i / 40 * Math.PI * 2 + 0.05, x = 5.7 * Math.cos(t), z = 5.7 * Math.sin(t), p = sampleField(a, grid, x, z), q = sampleField(b, grid, x, -z);
      if (Math.abs(p[2] - q[2]) > 0.5) continue; // beside the seam where it starts and ends
      seen++; assert.ok(Math.hypot(p[0] - q[0], p[1] + q[1]) < 0.1, JSON.stringify([item, p, q])); assert.ok(Math.abs(p[2] - q[2]) < 0.03, JSON.stringify([item, p, q]));
    }
    assert.ok(seen > 34);
  }
});
test('the landmark formations have the elements counted in photographs', () => {
  const n = (id: string, shape: string, stand = false) => expand(recipe(id).items).filter(p => p.shape === shape && (p.action === 'stand') === stand).length;
  assert.equal(n('alton-barnes-dna-1996', 'circle'), 89); assert.equal(n('windmill-hill-1996', 'circle'), 194); assert.equal(n('edmonton-1999', 'circle'), 7);
  assert.equal(n('burderop-tree-of-life-1997', 'circle'), 10); assert.equal(n('burderop-tree-of-life-1997', 'path'), 22);
  assert.equal(n('east-field-1998', 'circle'), 148); assert.equal(n('silbury-koch-1997', 'circle'), 126); // 147 round the flower, and its middle
  assert.equal(n('crooked-soley-2002', 'polygon', true), 504); assert.equal(n('wilton-windmill-2010', 'path'), 108); // 12 lines and 96 bars
});
