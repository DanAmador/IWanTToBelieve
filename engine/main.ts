import { early, link, asked, FIRST, type Drawn } from './early';
import { countEvent } from './count';
import * as THREE from 'three/webgpu';
import { pass, vec3, uv, smoothstep, mix, dot, vec4, renderOutput, screenCoordinate, hash, uint } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { bakeMap, PLAN_N } from './field';
import { FORMATIONS } from './formations';
import { bakePatch, quick, type Patch } from './patch';
import { createProps } from './props';
import { U, setField, mapTexture, patchTexture, setPatch, terrainAt } from './shared';
import { CROPS } from './crops';
import { Crop } from './crop';
import { createGround, createCanopy, createTrees, createSky, createMotes, createBirds } from './world';
import { setSky } from './atmosphere';
import { Cameras } from './cameras';
import { Journey } from './journey';
import { createUI } from './ui';
import type { Actions, AirView, BakedMap, CropId, CropSpec, FormationId, Look, Mode, Pair, Plan, State, Tuned, WalkView } from './types';

/** What is kept when the page is reloaded in place. */
interface Saved { state?: Partial<State>; tuned?: Tuned; walk?: WalkView; air?: AirView }
/** Where a check wants the page to be. */
interface Jump { power?: number; shape?: FormationId; crop?: CropId; state?: Partial<State>; mode?: Mode; air?: Partial<AirView>; walk?: Partial<WalkView> }
/** For debugging: `hold` stops the automatic quality, `slow` multiplies the measured frame cost. */
interface Lab {
  cams: Cameras; journey: Journey; crop: Crop; renderer: THREE.WebGPURenderer; U: typeof U; on: Actions; state: State; hold?: boolean; fixedLast?: boolean; slow?: number;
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
  // Without a worker the maps are drawn here, after a pause for the page to paint.
  const drawHere = (id: FormationId) => { setTimeout(() => jobs.get(id)?.store(bakeMap(FORMATIONS[id])), 30); };
  link.worker?.addEventListener('message', (e: MessageEvent<Drawn>) => jobs.get(e.data.id)?.store(e.data.map));
  link.worker?.addEventListener('error', () => { for (const id of jobs.keys()) if (id !== early.id || used) drawHere(id); });
  let used = false; // whether the map begun in early.ts has been collected
  function prepare(id: FormationId): Promise<void> {
    if (maps.has(id)) return Promise.resolve();
    const under = jobs.get(id); if (under) return under.promise;
    const promise = new Promise<void>(done => jobs.set(id, { promise: undefined!, store(m) { const tex = mapTexture(m.texels, m.res); renderer.initTexture(tex); maps.set(id, { tex, data: m.plan }); jobs.delete(id); done(); } }));
    jobs.get(id)!.promise = promise;
    if (id === early.id && !used) early.map.then(m => { used = true; if (m) jobs.get(id)?.store(m); else drawHere(id); });
    else if (link.worker) link.worker.postMessage(id); else drawHere(id);
    return promise;
  }
  const props = createProps(); scene.add(props);  // sets its own drawing order
  const crop = new Crop();
  function shape(id: FormationId) {
    const m = maps.get(id)!; maps.delete(id); maps.set(id, m);  // most recent last
    setField(m.tex, FORMATIONS[id].size, FORMATIONS[id].tramGap); plan.data = m.data; plan.metre = FORMATIONS[id].plan / PLAN_N; props.visit(plan);
    for (const [old, { tex }] of maps) if (maps.size > KEEP && old !== id) { maps.delete(old); tex.dispose(); }
  }
  await prepare(state.shape); shape(state.shape);

  // Front to back, so what the crop covers is never shaded.
  const sky = createSky(), motes = createMotes(); [crop, createCanopy(!gpu), createTrees(), createBirds(), createGround(), sky, motes].forEach((o, i) => { o.renderOrder = i; o.traverse(c => { c.renderOrder = i; }); scene.add(o); });
  const cams = new Cameras(camera, canvas), framed = (id: FormationId): AirView => { const a = FORMATIONS[id].air; return { ...a, dist: a.dist * Math.max(1.08, 0.72 * innerHeight / innerWidth) }; }, stand = (id: FormationId) => { const a = framed(id), up = innerWidth > innerHeight ? FORMATIONS[id].air.dist * 0.07 : 0; Object.assign(cams.air, a, { x: a.x + Math.sin(a.yaw) * up, z: a.z + Math.cos(a.yaw) * up }); Object.assign(cams.walk, FORMATIONS[id].walk); const d = cams.airNow.yaw - a.yaw; cams.airNow.yaw = a.yaw + Math.atan2(Math.sin(d), Math.cos(d)); }; stand(state.shape); Object.assign(cams.airNow, cams.air);
  const pipeline = new THREE.RenderPipeline(renderer), shot = pass(scene, camera, { samples: 4, resolveDepthBuffer: false, storeMultisampledColorBuffer: false, storeMultisampledDepthBuffer: false }), c = shot.getTextureNode();
  const edge = smoothstep(0.35, 0.95, uv().sub(0.5).mul(1.15).length()), glow = bloom(c, 0.16, 0.65, 1.2), lit = c.rgb.add(glow.rgb).mul(edge.mul(0.3).oneMinus());
  // Grade: a little more colour, warm lights over cool shadows. By moonlight, less colour and a blue cast.
  const bright = dot(lit, vec3(0.25, 0.65, 0.1)), tint = mix(vec3(0.9, 0.97, 1.12), vec3(1.025, 1, 0.97), smoothstep(0.02, 0.45, bright.mul(U.exposure)));
  const graded = mix(vec3(bright), lit.mul(mix(tint, vec3(0.74, 0.93, 1.3), U.night)), U.night.mul(-0.62).add(1.1)).max(0);
  // Noise of one step in 256 hides the bands an 8-bit screen would show in smooth skies.
  pipeline.outputColorTransform = false; const dots = uint(screenCoordinate.x).add(uint(screenCoordinate.y).mul(uint(8192)));
  const noise = hash(dots).add(hash(dots.add(uint(77777777)))).sub(1).div(255); pipeline.outputNode = vec4(renderOutput(vec4(graded, 1)).rgb.add(noise), 1);

  let grow = 0, exposure = 0, target = 1, suits = 0;
  // Pictures of each crop for the distance, drawn on another thread: a coarse set at once, the full one some seconds later.
  const patches: Partial<Record<CropId, { tex: THREE.DataArrayTexture; metres: Pair }>> = {}, wanted = new Set<string>();
  const keep = (id: CropId, p: Patch) => { patches[id]?.tex.dispose(); const tex = patchTexture(p); renderer.initTexture(tex); patches[id] = { tex, metres: p.metres }; if (state.crop === id) setPatch(tex, p.metres); };
  let artist: Worker | null = null; const alone = () => { artist = null; if (!patches[state.crop]) keep(state.crop, bakePatch(CROPS[state.crop], ...quick(CROPS[state.crop]))); };
  try { artist = new Worker(new URL('./patch.worker.ts', import.meta.url), { type: 'module' }); artist.onmessage = (e: MessageEvent<{ id: CropId; patch: Patch }>) => keep(e.data.id, e.data.patch); artist.onerror = alone; } catch { /* not allowed here */ }
  const draw = (id: CropId, quick: boolean) => { const key = id + quick; if (artist && !wanted.has(key)) { wanted.add(key); artist.postMessage({ id, quick }); } };
  function picture(id: CropId) { const p = patches[id]; if (p) setPatch(p.tex, p.metres); if (!artist) return alone(); draw(id, true); draw(id, false); }
  const reachOf = new THREE.Vector2();
  function dress() { // push the crop and the person's changes into the shaders
    const c = spec(), v = look();
    for (const k of ['stem', 'head', 'leaf', 'laid'] as const) U[k].value.set(v[k]);
    for (const k of ['green', 'through'] as const) U[k].value.set(c[k]);
    U.petal.value.set(c.petal ?? '#ffffff'); const showy = !!c.petal && !c.blooms && c.jitter === 1; U.crown.value.set(showy ? c.petal! : v.head); U.ripens.value = showy ? 0 : 1;  // rapeseed is coloured by its flowers
    reachOf.set(c.jitter < 1 || showy ? 3 : 4.5, c.jitter < 1 || showy ? 0.95 : 1.25);  // rows thin out a whole row at a time, and flowers are costly, so from above their pictures take over sooner
    U.sigma.value.set(...c.sigma); U.match.value.set(...c.match); U.speckle.value.set(...(c.speckle ?? [0.5, 0.42]));
    for (const k of ['thickness', 'mess', 'patchy', 'shine', 'glow', 'occlusion', 'clouds'] as const) U[k].value = v[k];
    for (const k of ['rowGap', 'rowDepth', 'rough'] as const) U[k].value = c[k];
    U.tuft.value = Math.max(c.spacing[1] * 1.7, 0.1);
    ui.values(v);
  }
  // The old crop stays until the new one's shaders are ready.
  async function wear(id: CropId) { state.next = id; await ready(id); if (state.next !== id || state.crop === id) return; state.crop = id; crop.use(id, CROPS[id]); picture(id); dress(); grow = 0; }
  const address = () => { if (asked() !== state.shape) history.replaceState(null, '', '#/' + state.shape); };
  let picks = 0; // crops the person has chosen
  const on: Actions = {
    progress(v) { journey.leave(false); state.progress = v; state.playing = false; cams.idle = 0; },
    journey() { journey.resume(); }, explore() { journey.leave(false); }, onward() { journey.onward(); },
    play() { journey.leave(false); if (!state.playing && state.progress >= 1) state.progress = 0; state.playing = !state.playing; },
    sun(v) { journey.leave(false); state.sun = v; cams.idle = 0; }, wind(v) { journey.leave(false); state.wind = v; cams.idle = 0; }, map() { journey.leave(false); state.map = !state.map; },
    crop(id) { journey.leave(false); picks++; return wear(id); },
    // The old field stays until the new one is ready. A real formation starts in the crop it was found in,
    // unless the person picks another while they wait.
    async shape(id) {
      journey.leave(false); state.nextShape = id; const before = picks; await prepare(id); if (state.nextShape !== id) return; if (state.shape === id) return address();
      show(id); const found = FORMATIONS[id].facts?.crop; if (found && picks === before) wear(found);
    },
    mode(m) { journey.leave(false); if (m === 'walk') countEvent('believe-walk'); state.mode = m; cams.setMode(m); },
    tune(k, v) { (tuned[state.crop] ??= {})[k] = v; dress(); }, reset() { delete tuned[state.crop]; dress(); },
    copy: () => 'Field settings: ' + JSON.stringify({ crop: state.crop, sun: +state.sun.toFixed(3), wind: state.wind, changes: tuned }),
  };
  function show(id: FormationId) {
    state.shape = state.nextShape = id; shape(id); stand(id); state.progress = 1; state.playing = false; dress(); ui.redraw();
    address();
  }
  const journey = new Journey({
    state, cams, camera, view: framed,
    async prepare(id) {
      const found = FORMATIONS[id].facts?.crop ?? 'wheat'; await prepare(id); await ready(found); draw(found, true); draw(found, false);
      for (let i = 0; i < 60 && artist && !patches[found]; i++) await new Promise(r => setTimeout(r, 200));  // its pictures for the distance
    },
    swap(id) { const found = FORMATIONS[id].facts?.crop ?? 'wheat'; show(id); state.nextShape = undefined; if (state.crop !== found) { state.crop = found; crop.use(found, CROPS[found]); picture(found); } state.next = found; dress(); grow = 1; },
    changed(riding) { ui.riding(riding); }, caption(id) { ui.caption(id); },
  });
  addEventListener('hashchange', () => { const id = asked() ?? (/^#?\/?$/.test(location.hash) ? FIRST : undefined); if (id) on.shape(id); else address(); });
  if (location.hash) address();
  const ui = createUI({ crops: CROPS, formations: FORMATIONS, plan, state, on });
  crop.use(state.crop, CROPS[state.crop]); picture(state.crop); dress(); cams.setMode(state.mode); if (state.mode === 'walk') cams.blend = 1;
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
    for (const id in CROPS) { await new Promise(r => setTimeout(r, 150)); await ready(id as CropId); draw(id as CropId, true); }
    settled = true;
  }

  // What a frame costs the graphics chip: its longest pass, which is the field itself. Adding the passes up, as Three.js does,
  // counts the same moment many times on chips that overlap them, as Apple's do, and a fast computer then looks hopelessly slow.
  function longestPass(r: THREE.WebGPURenderer): number {
    const pool = (r.backend as unknown as { timestampQueryPool?: { render?: { timestamps?: Map<string, number> } } }).timestampQueryPool?.render?.timestamps; if (!pool?.size) return r.info.render.timestamp;
    let frame = -1, most = 0; for (const [id, t] of pool) { const f = Number(id.slice(id.lastIndexOf(':f') + 2)); if (f > frame) { frame = f; most = 0; } if (f === frame && t > most) most = t; } return most;
  }
  let W = 0, H = 0, ratio = 0, gpuMs = 0, asking = false, last = performance.now(), ms = 16, clock = 40, tick = 0, power = 1, eased = 1, sharp = 1, judged = 0, turned = 0, settled = false, dropped = 0, wait = 4000;
  const fit = () => {
    const w = innerWidth, h = innerHeight; const r = Math.min(devicePixelRatio, 1.5, Math.sqrt(3.7e6 / (w * h))) * sharp; if (w === W && h === H && r === ratio) return; W = w; H = h; ratio = r;
    renderer.setPixelRatio(r); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 66 : 46; camera.updateProjectionMatrix();
  };
  // The screen's own rhythm, in milliseconds, from the spacing of its callbacks.
  const beats: number[] = []; let beat = 16.7, called = performance.now(), every = 1;
  function frame(now: number, fixed?: number) {
    // Draw on every n-th refresh, so motion is even on any screen: as fast as it goes (up to 144) while something is being
    // moved, about 60 to 90 otherwise, 30 when nobody has touched the page for a minute and another window has focus.
    // Running flat out only heats the machine until it slows itself down.
    const resting = cams.idle > 60 && !document.hasFocus();
    if (fixed === undefined) {
      beats.push(now - called); called = now; if (beats.length > 40) { beat = THREE.MathUtils.clamp(beats.sort((a, b) => a - b)[10], 4, 17.5); beats.length = 0; }
      const goal = cams.idle < 1.5 || cams.keys.size || cams.pointers.size || state.playing || state.mode === 'walk' ? 8.33 : resting ? 33.4 : 16.7;
      const fits = Math.max(1, Math.floor(goal / beat + 0.2)); const load = gpuMs / beat; let need = Math.max(1, Math.ceil(load / 0.95));
      if (need < every && load > 0.8 * (every - 1)) need = every;  // speed up only with room to spare, or the pace flips back and forth
      const n = Math.max(fits, need);
      if (n !== every) { every = n; ms = Math.max(n * beat, 7); }  // do not mistake our own pace for a slow computer
      if (Math.round((now - last) / beat) < every) return;
    }
    const dt = fixed ?? Math.min((now - last) / 1000, 0.1); if (fixed === undefined) { if (now - last < 900) ms += (Math.min(now - last, 400) - ms) * 0.05; last = now; }  // hidden windows are called once a second: that is not a slow computer
    fit(); clock += dt; grow = Math.min(1, grow + dt / 1.5);
    journey.update(dt, ui.busy());
    if (state.playing) { state.progress = Math.min(1, state.progress + dt / FORMATIONS[state.shape].seconds); if (state.progress >= 1) state.playing = false; }
    const e = setSky(state.sun); if (e) target = e; exposure = exposure ? exposure + (target - exposure) * Math.min(1, dt * 5) : target; suits = suits ? suits + (spec().exposure - suits) * Math.min(1, dt * 1.5) : spec().exposure; renderer.toneMappingExposure = U.exposure.value = exposure * suits;
    glow.threshold.value = 1.2 / U.exposure.value; glow.smoothWidth.value = 0.6 / U.exposure.value;  // only what looks bright glows
    U.progress.value = state.progress; U.time.value = clock; U.wind.value = state.wind; U.debug.value += ((state.map ? 1 : 0) - U.debug.value) * Math.min(1, dt * 6);
    U.height.value = spec().height * look().height * (0.4 + 0.6 * (1 - (1 - grow) ** 3));
    const walk = cams.update(dt), eye = camera.position; U.eye.value.copy(eye); U.walker.value.set(eye.x, eye.z, walk > 0.8 ? (walk - 0.8) * 5 : 0); motes.visible = walk > 0.8;
    // Nothing is close to a camera in the air, so spend depth precision on what is far. Trees are under 18 m.
    const near = THREE.MathUtils.clamp((eye.y - terrainAt(eye.x, eye.z) - 18) * 0.5, 0.06, 4); if (Math.abs(near - camera.near) > camera.near * 0.05) { camera.near = near; camera.updateProjectionMatrix(); }
    U.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / (H * renderer.getPixelRatio());
    // More plants per metre from the air, where few are on screen at once.
    eased += (power - eased) * (fixed === undefined ? Math.min(1, dt * 1.5) : 1);  // so the crop never thins in a jump
    U.range.value = (13 + 21 * THREE.MathUtils.smoothstep(eye.y, 3, 26)) * CROPS[state.crop].reach * look().density * (0.6 + 0.4 * eased); U.near.value = CROPS[state.crop].reach * (0.45 + 0.55 * eased);
    U.lid.value = 0.9 + 0.22 * THREE.MathUtils.smoothstep(eye.y - terrainAt(eye.x, eye.z) - U.height.value * 1.15, 0, 2);  // among the crop, the sheet hides below its tops
    if (!self.lab?.fixedLast) U.last.value.set(reachOf.x / (0.65 + 0.35 * eased), reachOf.y);  // seen from low down, less detail means fewer, wider plants and not that they end nearer by. From above, the pictures must close before the plants thin out
    // One dial, `power`, sets density, how far full detail reaches, and sharpness. Twice a second it moves in proportion
    // to how far the frame cost is from the budget, so a slow machine settles in a second or two. Uses the GPU's own
    // timing where there is one, because a capped frame rate looks just like a slow computer otherwise.
    if (fixed === undefined && ++tick > 20 && !document.hidden && !self.lab.hold && (gpuMs || settled) && !resting && now - judged > 500) {
      judged = now; const cost = (gpuMs || (ms > Math.max(12, 1.4 * every * beat) ? ms : 7)) * (self.lab.slow ?? 1), off = Math.log(13 / cost);
      // Without GPU timing all we can see is missed frames: after each drop, wait twice as long before trying more again.
      if (!gpuMs && off < -0.12 && power > 0) { if (now - dropped > 3000) wait = Math.min(wait * 2, 120000); dropped = now; }
      if (off < -0.12 || (off > 0.25 && (gpuMs || now - dropped > wait))) power = THREE.MathUtils.clamp(power + THREE.MathUtils.clamp(off * 0.45, -0.4, 0.06), 0, 1);
      // Sharpness has few steps, because each change makes new buffers, and it waits before rising again.
      const want = [1, 0.78, 0.62, 0.5].find(v => v <= 0.52 + power * 0.8)!; if ((want < sharp && (cams.idle > 0.7 || cost > 24)) || (want > sharp && now - turned > 3000 && (!gpuMs || cost * (want / sharp) ** 2 < 11))) { sharp = want; turned = now; }
    }
    sky.position.copy(eye); crop.update(camera, renderer.coordinateSystem);
    renderer.setRenderTarget(null);  // compiling in the background can leave another target set (Three.js 0.187)
    pipeline.render(); ui.sync(); ui.tick(dt);
    if (gpu && !asking && tick % 3 === 0) { asking = true; renderer.resolveTimestampsAsync('render').then(() => { const t = longestPass(renderer); if (t > 0) gpuMs = gpuMs ? gpuMs + (t - gpuMs) * 0.3 : t; }, () => {}).finally(() => { asking = false; }); }
    if (tick % 20 === 0) ui.stats(`${gpu ? 'WebGPU' : 'WebGL2'}, ${Math.round(1000 / ms)} frames a second${resting ? ' (resting)' : ''}${gpuMs ? `, ${gpuMs.toFixed(1)} ms each on the GPU` : ''}. ${Math.round(crop.stats.plants / 1000)}k plants, ${(crop.stats.triangles / 1e6).toFixed(1)}M triangles, detail ${Math.round(power * 100)}%, sharpness ${Math.round(sharp * 100)}%.`);
  }
  // For checks: jump to a state and settle there.
  self.lab = { cams, journey, crop, renderer, U, frame, on, state, set(o) { journey.leave(false); cams.hold = 0; suits = 0; if (o.shape && o.shape !== state.shape && maps.has(o.shape)) show(o.shape); if (o.crop && o.crop !== state.crop) { state.crop = state.next = o.crop; crop.use(o.crop, CROPS[o.crop]); picture(o.crop); dress(); } Object.assign(state, o.state); if (o.state?.map !== undefined) U.debug.value = o.state.map ? 1 : 0; if (o.mode) { on.mode(o.mode); cams.blend = o.mode === 'walk' ? 1 : 0; } if (o.air) { Object.assign(cams.air, o.air); Object.assign(cams.airNow, o.air); } if (o.walk) Object.assign(cams.walk, o.walk); if (o.power !== undefined) power = eased = o.power; grow = 1; exposure = 0; cams.idle = -1e9; } };
  frame(performance.now(), 0);  // slow the first time, so the opening waits for it
  if (!saved.state && cams.drift) journey.open();  // not for people who have asked for less motion
  await renderer.setAnimationLoop(t => frame(t));
  getReady();
  const l = document.getElementById('loading')!; l.classList.add('done'); setTimeout(() => l.remove(), 900);
}

const fail = (e: unknown) => { console.error(e); const l = document.getElementById('loading'); if (l) l.textContent = 'This page needs a browser with WebGPU or WebGL2, and it could not start here. ' + ((e as Error | undefined)?.message ?? ''); };
const hot = self.claude?.hot;
if (hot?.ready) hot.ready(d => start(d).catch(fail)); else start(hot?.data ?? {}).catch(fail);
