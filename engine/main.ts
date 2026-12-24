import * as THREE from 'three/webgpu';
import { pass, vec3, uv, smoothstep, mix, dot, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { bakeMap, PLAN_N } from './field';
import { FORMATIONS } from './formations';
import { U, setField, mapTexture } from './shared';
import { CROPS } from './crops';
import { Crop } from './crop';
import { createGround, createCanopy, createTrees, createSky } from './world';
import { setSky } from './atmosphere';
import { Cameras } from './cameras';
import { createUI } from './ui';
import type { Actions, AirView, BakedMap, CropId, CropSpec, FormationId, Look, Mode, Plan, State, Tuned, WalkView } from './types';

/** What is kept when the page is reloaded in place. */
interface Saved { state?: Partial<State>; tuned?: Tuned; walk?: WalkView; air?: AirView }
/** Where a check wants the page to be. */
interface Jump { shape?: FormationId; crop?: CropId; state?: Partial<State>; mode?: Mode; air?: Partial<AirView>; walk?: Partial<WalkView> }
/** For debugging: `hold` stops the automatic quality, `slow` multiplies the measured frame cost. */
interface Lab {
  cams: Cameras; crop: Crop; renderer: THREE.WebGPURenderer; U: typeof U; on: Actions; state: State; hold?: boolean; slow?: number;
  frame(now: number, fixed?: number): void; set(o: Jump): void;
}
/** Hot reloading, when the page's host offers it. */
interface Hot { data?: Saved; ready?(run: (data?: Saved) => void): void; snapshot(take: () => Saved): void }
declare global {
  var claude: { hot?: Hot } | undefined;
  var lab: Lab;
  interface Navigator { readonly gpu?: object }
}

const state: State = { shape: '', progress: 1, playing: false, sun: 0.93, wind: 0.4, crop: 'wheat', mode: 'air', map: false };
const COMMON = { density: 1, height: 1, thickness: 1, mess: 0.5, glow: 1, occlusion: 1, clouds: 0.5 };
let tuned: Tuned = {};                                        // the person's changes, per crop
// The crop as it was in this field on the day, if this is the crop it was found in.
const spec = (): CropSpec => { const f = FORMATIONS[state.shape], c = CROPS[state.crop]; return f.stage && f.facts?.crop === state.crop ? { ...c, ...f.stage } : c; };
const FIRST = FORMATIONS['milk-hill-2001'] ? 'milk-hill-2001' : Object.keys(FORMATIONS)[0], asked = () => { const id = location.hash.replace(/^#\/?/, ''); return Object.hasOwn(FORMATIONS, id) ? id : undefined; };
const look = (): Look => { const c = spec(); return { ...COMMON, patchy: c.patchy, shine: c.shine, head: c.head, stem: c.stem, leaf: c.leaf, laid: c.laid, ...tuned[state.crop] }; };

async function start(saved: Saved = {}) {
  Object.assign(state, saved.state, { playing: false, next: undefined, nextShape: undefined }); tuned = saved.tuned ?? {}; if (!CROPS[state.crop]) state.crop = 'wheat';
  if (!saved.state || !FORMATIONS[state.shape]) { state.shape = asked() ?? FIRST; state.crop = FORMATIONS[state.shape].facts?.crop ?? 'wheat'; }
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const forceWebGL = new URLSearchParams(location.search).has('webgl');
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL, trackTimestamp: !forceWebGL && !!navigator.gpu });
  await renderer.init(); const gpu = !!(renderer.backend as Partial<THREE.WebGPUBackend>).isWebGPUBackend;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, 1, 0.06, 12000);

  // Maps are drawn on another thread. Each is up to 32 MB, so only the last few are kept.
  const plan: Plan = { n: PLAN_N, metre: 1, data: null }, maps = new Map<FormationId, { tex: THREE.DataTexture; data: Float32Array }>(), KEEP = 3;
  const jobs = new Map<FormationId, { promise: Promise<void>; store(m: BakedMap): void }>();
  let worker: Worker | null = null;
  // A worker that cannot start says so only once, so from then on the maps are drawn here, after a pause for the page to paint.
  const drawHere = (id: FormationId) => { setTimeout(() => jobs.get(id)?.store(bakeMap(FORMATIONS[id])), 30); };
  try {
    worker = new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: FormationId; map: BakedMap }>) => jobs.get(e.data.id)?.store(e.data.map);
    worker.onerror = () => { worker?.terminate(); worker = null; for (const id of jobs.keys()) drawHere(id); };
  } catch { /* not allowed here */ }
  function prepare(id: FormationId): Promise<void> {
    if (maps.has(id)) return Promise.resolve();
    const under = jobs.get(id); if (under) return under.promise;
    const promise = new Promise<void>(done => jobs.set(id, { promise: undefined!, store(m) { const tex = mapTexture(m.texels, m.res); renderer.initTexture(tex); maps.set(id, { tex, data: m.plan }); jobs.delete(id); done(); } }));
    jobs.get(id)!.promise = promise; if (worker) worker.postMessage(id); else drawHere(id);
    return promise;
  }
  function shape(id: FormationId) {
    const m = maps.get(id)!; maps.delete(id); maps.set(id, m);  // most recent last
    setField(m.tex, FORMATIONS[id].size, FORMATIONS[id].tramGap); plan.data = m.data; plan.metre = FORMATIONS[id].plan / PLAN_N;
    for (const [old, { tex }] of maps) if (maps.size > KEEP && old !== id) { maps.delete(old); tex.dispose(); }
  }
  await prepare(state.shape); shape(state.shape);

  // Front to back, so what the crop covers is never shaded.
  const crop = new Crop(), sky = createSky(); [crop, createCanopy(), createTrees(), createGround(), sky].forEach((o, i) => { o.renderOrder = i; o.traverse(c => { c.renderOrder = i; }); scene.add(o); });
  const cams = new Cameras(camera, canvas), stand = (id: FormationId) => { const a = FORMATIONS[id].air, up = innerWidth > innerHeight ? a.dist * 0.07 : 0; Object.assign(cams.air, a, { dist: a.dist * Math.max(1.08, 0.72 * innerHeight / innerWidth), x: a.x + Math.sin(a.yaw) * up, z: a.z + Math.cos(a.yaw) * up }); Object.assign(cams.walk, FORMATIONS[id].walk); }; stand(state.shape); Object.assign(cams.airNow, cams.air);
  const pipeline = new THREE.RenderPipeline(renderer), shot = pass(scene, camera, { samples: 4 }), c = shot.getTextureNode();
  const edge = smoothstep(0.35, 0.95, uv().sub(0.5).mul(1.15).length()), lit = c.rgb.add(bloom(c, 0.16, 0.65, 1.1).rgb).mul(edge.mul(0.32).oneMinus());
  pipeline.outputNode = vec4(mix(vec3(dot(lit, vec3(0.25, 0.65, 0.1))), lit.mul(mix(vec3(1), vec3(0.86, 0.97, 1.2), U.night)), U.night.mul(-0.6).add(1.04)).max(0), 1);

  let grow = 0, exposure = 0, target = 1;
  function dress() { // push the crop and the person's changes into the shaders
    const c = spec(), v = look();
    for (const k of ['stem', 'head', 'leaf', 'laid'] as const) U[k].value.set(v[k]);
    for (const k of ['green', 'through'] as const) U[k].value.set(c[k]);
    U.petal.value.set(c.petal ?? '#ffffff'); U.canopy.value.set(c.canopy ?? v.head); U.sigma.value.set(...c.sigma);
    for (const k of ['thickness', 'mess', 'patchy', 'shine', 'glow', 'occlusion', 'clouds'] as const) U[k].value = v[k];
    for (const k of ['rowGap', 'rowDepth', 'rough'] as const) U[k].value = c[k];
    ui.values(v);
  }
  // The old crop stays until the new one's shaders are ready.
  async function wear(id: CropId) { state.next = id; await ready(id); if (state.next !== id || state.crop === id) return; state.crop = id; crop.use(id, CROPS[id]); dress(); grow = 0; }
  const address = () => { if (asked() !== state.shape) history.replaceState(null, '', '#/' + state.shape); };
  let picks = 0; // crops the person has chosen
  const on: Actions = {
    progress(v) { state.progress = v; state.playing = false; },
    play() { if (!state.playing && state.progress >= 1) state.progress = 0; state.playing = !state.playing; },
    sun(v) { state.sun = v; }, wind(v) { state.wind = v; }, map() { state.map = !state.map; },
    crop(id) { picks++; return wear(id); },
    // The old field stays until the new one is ready. A real formation starts in the crop it was found in,
    // unless the person picks another while they wait.
    async shape(id) {
      state.nextShape = id; const before = picks; await prepare(id); if (state.nextShape !== id) return; if (state.shape === id) return address();
      show(id); const found = FORMATIONS[id].facts?.crop; if (found && picks === before) wear(found);
    },
    mode(m) { state.mode = m; cams.setMode(m); },
    tune(k, v) { (tuned[state.crop] ??= {})[k] = v; dress(); }, reset() { delete tuned[state.crop]; dress(); },
    copy: () => 'Field settings: ' + JSON.stringify({ crop: state.crop, sun: +state.sun.toFixed(3), wind: state.wind, changes: tuned }),
  };
  function show(id: FormationId) {
    state.shape = state.nextShape = id; shape(id); stand(id); state.progress = 1; state.playing = false; dress(); ui.redraw();
    address();
  }
  addEventListener('hashchange', () => { const id = asked() ?? (/^#?\/?$/.test(location.hash) ? FIRST : undefined); if (id) on.shape(id); else address(); });
  if (location.hash) address();
  const ui = createUI({ crops: CROPS, formations: FORMATIONS, plan, state, on });
  crop.use(state.crop, CROPS[state.crop]); dress(); cams.setMode(state.mode); if (state.mode === 'walk') cams.blend = 1;
  if (saved.walk) Object.assign(cams.walk, saved.walk); if (saved.air) { Object.assign(cams.air, saved.air); Object.assign(cams.airNow, saved.air); }
  self.claude?.hot?.snapshot(() => ({ state, tuned, walk: cams.walk, air: cams.air }));

  const compiled: Partial<Record<CropId, Promise<void>>> = { [state.crop]: Promise.resolve() };
  const ready = (id: CropId) => compiled[id] ??= (async () => {
    const group = new THREE.Group(); group.add(...crop.prepare(id, CROPS[id]));
    // Compile for the target the crop is really drawn to, and put the renderer back before the next frame.
    const was = renderer.getRenderTarget(); renderer.setRenderTarget(shot.renderTarget); const job = renderer.compileAsync(group, camera, scene); renderer.setRenderTarget(was);
    await job.catch(() => {});
  })();
  // Once the first view is up, get everything else ready in the gaps between frames.
  async function getReady() {
    const ids = Object.keys(FORMATIONS), next = ids[(ids.indexOf(state.shape) + 1) % ids.length];
    await prepare(next);
    for (const id in CROPS) { await new Promise(r => setTimeout(r, 150)); await ready(id as CropId); }
    settled = true;
  }

  let W = 0, H = 0, ratio = 0, gpuMs = 0, asking = false, last = performance.now(), ms = 16, clock = 40, tick = 0, power = 1, sharp = 1, judged = 0, cap = 0, settled = false, dropped = 0, wait = 4000;
  const fit = () => {
    const w = innerWidth, h = innerHeight; const r = Math.min(devicePixelRatio, 1.5, Math.sqrt(3.7e6 / (w * h))) * sharp; if (w === W && h === H && r === ratio) return; W = w; H = h; ratio = r;
    renderer.setPixelRatio(r); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 66 : 46; camera.updateProjectionMatrix();
  };
  function frame(now: number, fixed?: number) {
    // Up to about 100 frames a second while something is moving, 60 or so otherwise, 30 when another window has focus. Running flat out only heats
    // the machine until it slows itself down.
    const gap = (cams.idle < 1.5 || cams.keys.size || cams.pointers.size || state.playing || state.mode === 'walk' ? 8.5 : cams.idle > 5 && !document.hasFocus() ? 30 : 14.5);
    if (fixed === undefined && now - last < gap) return;
    if (gap !== cap) { cap = gap; ms = Math.max(gap, 10); }  // do not mistake our own cap for a slow computer
    const dt = fixed ?? Math.min((now - last) / 1000, 0.1); if (fixed === undefined) { ms += (Math.min(now - last, 250) - ms) * 0.05; last = now; }
    fit(); clock += dt; grow = Math.min(1, grow + dt / 1.5);
    if (state.playing) { state.progress = Math.min(1, state.progress + dt / FORMATIONS[state.shape].seconds); if (state.progress >= 1) state.playing = false; }
    const e = setSky(state.sun); if (e) target = e; exposure = exposure ? exposure + (target - exposure) * Math.min(1, dt * 5) : target; renderer.toneMappingExposure = exposure * spec().exposure;
    U.progress.value = state.progress; U.time.value = clock; U.wind.value = state.wind; U.debug.value += ((state.map ? 1 : 0) - U.debug.value) * Math.min(1, dt * 6);
    U.height.value = spec().height * look().height * (0.4 + 0.6 * (1 - (1 - grow) ** 3));
    const walk = cams.update(dt), eye = camera.position; U.eye.value.copy(eye); U.walker.value.set(eye.x, eye.z, walk > 0.8 ? (walk - 0.8) * 5 : 0);
    U.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / (H * renderer.getPixelRatio());
    // More plants per metre from the air, where few are on screen at once.
    U.range.value = (13 + 21 * THREE.MathUtils.smoothstep(eye.y, 3, 26)) * CROPS[state.crop].reach * look().density * (0.5 + 0.5 * power); crop.near = 0.45 + 0.55 * power;
    // One dial, `power`, sets density, how far full detail reaches, and sharpness. Twice a second it moves in proportion
    // to how far the frame cost is from the budget, so a slow machine settles in a second or two. Uses the GPU's own
    // timing where there is one, because a capped frame rate looks just like a slow computer otherwise.
    if (fixed === undefined && ++tick > 20 && !document.hidden && !self.lab.hold && (gpuMs || settled) && now - judged > 500) {
      judged = now; const cost = (gpuMs || (ms > Math.max(21, cap * 1.5) ? ms : 7)) * (self.lab.slow ?? 1), off = Math.log(10 / cost);
      // Without GPU timing all we can see is missed frames: after each drop, wait twice as long before trying more again.
      if (!gpuMs && off < -0.12 && power > 0) { if (now - dropped > 3000) wait = Math.min(wait * 2, 120000); dropped = now; }
      if (off < -0.12 || (off > 0.25 && (gpuMs || now - dropped > wait))) power = THREE.MathUtils.clamp(power + THREE.MathUtils.clamp(off * 0.45, -0.4, 0.06), 0, 1);
      const want = Math.min(1, 0.5 + power * 0.8); if (Math.abs(want - sharp) > 0.07 || (want === 1 && sharp < 1)) sharp = want;
    }
    sky.position.copy(eye); crop.update(camera, renderer.coordinateSystem);
    renderer.setRenderTarget(null);  // compiling in the background can leave another target set (Three.js 0.187)
    pipeline.render(); ui.sync(); ui.tick(dt);
    if (gpu && !asking && tick % 3 === 0) { asking = true; renderer.resolveTimestampsAsync('render').then(() => { const t = renderer.info.render.timestamp; if (t > 0) gpuMs = gpuMs ? gpuMs + (t - gpuMs) * 0.3 : t; }, () => {}).finally(() => { asking = false; }); }
    if (tick % 20 === 0) ui.stats(`${gpu ? 'WebGPU' : 'WebGL2'}, ${Math.round(1000 / ms)} frames a second${gpuMs ? `, ${gpuMs.toFixed(1)} ms each on the GPU` : ''}. ${Math.round(crop.stats.plants / 1000)}k plants, ${(crop.stats.triangles / 1e6).toFixed(1)}M triangles, detail ${Math.round(power * 100)}%, sharpness ${Math.round(sharp * 100)}%.`);
  }
  // For checks: jump to a state and settle there.
  self.lab = { cams, crop, renderer, U, frame, on, state, set(o) { if (o.shape && o.shape !== state.shape && maps.has(o.shape)) show(o.shape); if (o.crop && o.crop !== state.crop) { state.crop = state.next = o.crop; crop.use(o.crop, CROPS[o.crop]); dress(); } Object.assign(state, o.state); if (o.state?.map !== undefined) U.debug.value = o.state.map ? 1 : 0; if (o.mode) { on.mode(o.mode); cams.blend = o.mode === 'walk' ? 1 : 0; } if (o.air) { Object.assign(cams.air, o.air); Object.assign(cams.airNow, o.air); } if (o.walk) Object.assign(cams.walk, o.walk); grow = 1; exposure = 0; cams.idle = -1e9; } };
  frame(performance.now(), 0); await renderer.setAnimationLoop(t => frame(t));
  getReady();
  const l = document.getElementById('loading')!; l.classList.add('done'); setTimeout(() => l.remove(), 900);
}

const fail = (e: unknown) => { console.error(e); const l = document.getElementById('loading'); if (l) l.textContent = 'This page needs a browser with WebGPU or WebGL2, and it could not start here. ' + ((e as Error | undefined)?.message ?? ''); };
const hot = self.claude?.hot;
if (hot?.ready) hot.ready(d => start(d).catch(fail)); else start(hot?.data ?? {}).catch(fail);
