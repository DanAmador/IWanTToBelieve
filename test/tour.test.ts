import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FORMATIONS } from '../engine/formations';
import { terrainAt } from '../engine/land';
import { Flight, STOPS, STAY, sunBetween } from '../engine/tour';
import type { AirView } from '../engine/types';

const HALF = 200 * (Math.cos(0.35) + Math.sin(0.35)), field = new THREE.Box3(new THREE.Vector3(-HALF, -8, -HALF), new THREE.Vector3(HALF, 12, HALF));
const view = (id: string, tall = false): AirView => { const a = FORMATIONS[id].air; return { ...a, dist: a.dist * (tall ? 1.6 : 1.08) }; };
function eye(p: ReturnType<Flight['at']>, aspect: number) {
  const c = new THREE.PerspectiveCamera(aspect < 1 ? 66 : 46, aspect, 0.1, 12000); c.position.set(p.x, p.y, p.z); c.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ'); c.updateMatrixWorld(); return c;
}
const sees = (c: THREE.Camera) => new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices((c as THREE.PerspectiveCamera).projectionMatrix, c.matrixWorldInverse)).intersectsBox(field);

test('every stop is a real formation, and each is visited once', () => {
  for (const s of STOPS) assert.ok(FORMATIONS[s.shape]?.facts, s.shape);
  assert.equal(new Set(STOPS.map(s => s.shape)).size, STOPS.length);
  assert.equal(STOPS.length, Object.values(FORMATIONS).filter(f => f.facts).length);
});

for (const [name, aspect] of [['wide', 32 / 9], ['usual', 16 / 9], ['phone', 0.46]] as const) test(`the whole journey is smooth, clear of the trees, and hides every change: ${name}`, () => {
  const f = new Flight(terrainAt), dt = 1 / 15, tall = aspect < 1, log: string[] = []; f.open(view(STOPS[0].shape, tall), 0.4);
  let was = f.at(0), speed = [0, 0, 0], turn = 0, frames = 0;
  for (let i = 0; i < STOPS.length; i++) {
    const next = STOPS[(i + 1) % STOPS.length], end = f.ends, arrive = f.arrives; f.depart(view(next.shape, tall)); const leave = f.leaves; let hidden = 0, longest = 0;
    assert.ok(Math.abs(leave - end) < 0.01);
    for (; f.time < f.arrives; f.time += dt) {
      const p = f.at(), c = eye(p, aspect), v = [(p.x - was.x) / dt, (p.y - was.y) / dt, (p.z - was.z) / dt], w = (p.yaw - was.yaw) / dt, out = Math.max(Math.abs(p.x), Math.abs(p.z));
      if (++frames > 2) {
        const jolt = Math.hypot(v[0] - speed[0], v[1] - speed[1], v[2] - speed[2]) / dt; assert.ok(jolt < 45, `${STOPS[i].shape} ${f.time.toFixed(1)} s: ${jolt.toFixed(0)} m/s2`);
        assert.ok(Math.abs(w) < 0.45 && Math.abs(w - turn) / dt < 0.4, `${STOPS[i].shape}: turning ${w.toFixed(2)}`);
      }
      assert.ok(Math.hypot(...v) < 75, `speed ${Math.hypot(...v)}`);
      if (out > 190) assert.ok(p.y - terrainAt(p.x, p.z) > 22, `${STOPS[i].shape}: ${(p.y - terrainAt(p.x, p.z)).toFixed(0)} m up at ${out.toFixed(0)}`);
      was = p; speed = v; turn = w;
      if (f.time > leave) { if (sees(c)) hidden = 0; else { hidden += dt; longest = Math.max(longest, hidden); } }
      else if (f.time > arrive + 1 && f.time < leave - 1) { const m = new THREE.Vector3(0, terrainAt(0, 0), 0).project(c); assert.ok(Math.hypot(m.x, m.y) < 0.35, `${STOPS[i].shape} ${(f.time - arrive).toFixed(1)} s after arriving of ${(leave - arrive).toFixed(0)}, ${Math.hypot(p.x, p.z).toFixed(0)} m out: middle at ${m.x.toFixed(2)}, ${m.y.toFixed(2)}`); }
    }
    assert.ok(longest > 4, `${STOPS[i].shape}: field hidden for ${longest.toFixed(1)} s`); log.push(`${(f.arrives - leave).toFixed(0)}/${longest.toFixed(1)}`);
  }
  console.log(name, 'crossing/hidden s:', log.join(' '), 'loop min', (f.time / 60).toFixed(1));
});

test('joining from anywhere starts at rest where the camera is, and leaving early still works', () => {
  for (const from of [{ x: 21, y: 1.7, z: 10, yaw: 9, pitch: -0.1 }, { x: 0, y: 60, z: 90, yaw: -7, pitch: -0.6 }, { x: 300, y: 200, z: -200, yaw: 2, pitch: -0.4 }]) {
    const f = new Flight(terrainAt), at = { ...from, y: from.y + terrainAt(from.x, from.z) }; f.join(at, view('stonehenge-1996')); const p = f.at(0), q = f.at(0.1);
    assert.ok(Math.hypot(p.x - at.x, p.z - at.z) < 0.01 && Math.hypot(q.x - p.x, q.z - p.z) < 0.5); assert.ok(Math.abs(p.y - at.y) < 0.01);
    f.time = 9; const a = f.at(); f.cut(); const b = f.at(); assert.deepEqual(a, b); f.depart(view('edmonton-1999')); assert.deepEqual(f.at(), a); assert.ok(f.arrives > f.time + 10);
  }
});

test('the day only runs forwards, and wraps in the dark', () => {
  for (let i = 0; i < STOPS.length - 1; i++) {
    let was = STOPS[i].sun, sum = 0; for (let k = 1; k <= 200; k++) { const v = sunBetween(STOPS[i].sun, STOPS[i + 1].sun, k / 200), d = v - was; assert.ok(d > -1e-9 || (was > 1.15 && v < -0.15), `${i}: ${was} to ${v}`); sum += Math.abs(d) > 1 ? d + 1.4 : d; was = v; }
    assert.ok(Math.abs(was - STOPS[i + 1].sun) < 1e-6 && sum < 0.6, `${i}: ${sum}`);
  }
  assert.ok(STAY > 20);
});

// A stand-in for the page: no graphics, and a next field that takes a while to be ready.
async function ride(slow: number) {
  (globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
  const { Journey } = await import('../engine/journey');
  const heard: Record<string, (e: object) => void> = {}, el = { addEventListener: (t: string, f: (e: object) => void) => { heard[t] = f; } };
  const state = { shape: STOPS[0].shape, progress: 1, playing: false, sun: 0.5, wind: 0.4, crop: 'wheat', mode: 'air', map: false } as import('../engine/types').State;
  const camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 12000), cams = { el, air: { yaw: 0, pitch: 0, dist: 1, x: 0, z: 0 }, airNow: {}, ride: null as ReturnType<Flight['at']> | null, hold: 0, release: 1, riding: false, idle: 0, blend: 0, setMode() {} };
  const log: string[] = [], visible: boolean[] = []; let ready: (() => void)[] = [];
  const j = new Journey({ state, cams: cams as never, camera: camera as never, view: id => view(id), prepare: id => new Promise(r => { log.push('prepare ' + id); setImmediate(() => ready.push(r)); }), swap: id => { visible.push(sees(camera)); state.shape = id; state.progress = 1; log.push('swap ' + id); }, changed: on => log.push(on ? 'ride' : 'explore'), caption: id => { if (id) log.push('caption ' + id); } });
  let waited = 0;
  const run = async (seconds: number) => { for (let t = 0; t < seconds; t += 0.1) { cams.idle += 0.1; j.update(0.1, false); const r = cams.ride; if (r && j.riding) { camera.position.set(r.x, r.y, r.z); camera.rotation.set(r.pitch, r.yaw, r.roll, 'YXZ'); camera.updateMatrixWorld(); } if (ready.length && (waited += 0.1) > slow) { ready.forEach(f => f()); ready = []; waited = 0; } if (Math.round(t * 10) % 5 === 0) await new Promise(r => setImmediate(r)); } };
  return { j, run, state, cams, log, visible, heard };
}
test('the journey goes from field to field by itself, and never changes one in view', async () => {
  const r = await ride(3); r.j.open(); assert.ok(r.j.riding); assert.equal(r.state.progress, 0); await r.run(260);
  const seen = r.log.filter(l => l.startsWith('swap')).map(l => l.slice(5)); assert.deepEqual(seen.slice(0, 3), STOPS.slice(1, 4).map(s => s.shape)); assert.ok(r.visible.every(v => !v));
  assert.equal(r.log.filter(l => l.startsWith('caption')).length, seen.length + (r.log.at(-1)!.startsWith('swap') ? 0 : 1));
});
test('a slow computer waits over the field it has, and then goes on', async () => {
  const r = await ride(70); r.j.open(); await r.run(80); assert.equal(r.log.some(l => l.startsWith('swap')), false); assert.equal(r.state.progress, 1); await r.run(50); assert.ok(r.log.some(l => l.startsWith('swap')));
});
test('a drag hands over the same view, and the journey picks up again when left alone', async () => {
  const r = await ride(1); r.j.open(); await r.run(30); const p = { ...r.cams.ride! }; r.heard.pointerdown({ clientX: 0, clientY: 0 }); r.heard.pointermove({ clientX: 3, clientY: 0, buttons: 1 }); assert.ok(r.j.riding); r.heard.pointermove({ clientX: 30, clientY: 0, buttons: 1 }); assert.ok(!r.j.riding);
  const a = r.cams.air, x = a.x + Math.sin(a.yaw) * Math.cos(a.pitch) * a.dist, z = a.z + Math.cos(a.yaw) * Math.cos(a.pitch) * a.dist; assert.ok(Math.hypot(x - p.x, z - p.z) < 6, `${x} ${z} from ${p.x} ${p.z}`);
  r.state.playing = false; await r.run(20); assert.ok(!r.j.riding); await r.run(8); assert.ok(r.j.riding); await r.run(80); assert.ok(r.log.some(l => l.startsWith('swap')));
  r.j.leave(false); r.state.playing = false; await r.run(60); assert.ok(!r.j.riding);  // someone who chose to explore is left to it
});
test('Next goes on early', async () => { const r = await ride(1); r.j.open(); await r.run(26); r.j.onward(); await r.run(24); assert.ok(r.log.some(l => l.startsWith('swap'))); });
test('the camera can be taken at any moment without being thrown about', async () => {
  const r = await ride(1); r.j.open(); let over = 0, back = 0, most = 0, fast = 0;
  for (let i = 0; i < 260; i++) {
    await r.run(1); const f = r.j.flight, time = f.time, p = f.at(), was = { ...r.state }; r.j.leave(false);
    const a = r.cams.air, x = a.x + Math.sin(a.yaw) * Math.cos(a.pitch) * a.dist, z = a.z + Math.cos(a.yaw) * Math.cos(a.pitch) * a.dist, y = terrainAt(a.x, a.z) + 0.4 + Math.sin(a.pitch) * a.dist, far = Math.hypot(x - p.x, y - p.y, z - p.z);
    if (r.cams.release < 1) { over++; most = Math.max(most, far); assert.ok(far < 40, `${time.toFixed(0)} s: moved ${far.toFixed(0)} m at once`); } else { back++; fast = Math.max(fast, far * 1.5 / r.cams.release); assert.ok(far * 1.5 / r.cams.release < 175, `${time.toFixed(0)} s: ${far.toFixed(0)} m in ${r.cams.release.toFixed(1)} s`); }
    Object.assign(r.state, was); r.j.riding = r.cams.riding = true; // and carry on as if nothing had happened
  }
  assert.ok(over > 80 && back > 40, `${over} ${back}`); console.log(`crossing hand-overs: ${over} in place, at most ${most.toFixed(0)} m; ${back} flown back, at most ${fast.toFixed(0)} m/s`);
});
