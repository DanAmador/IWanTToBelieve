import * as THREE from 'three';
import { pass, float, vec3, uv, smoothstep, mix, dot, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { bakeField, sampleField, TEST_CIRCLE } from './field.js';
import { U, setField, FIELD_SIZE, FIELD_RES } from './shared.js';
import { CROPS } from './crops.js';
import { Crop } from './crop.js';
import { createGround, createCanopy, createTrees, createSky } from './world.js';
import { setSky } from './atmosphere.js';
import { Cameras } from './cameras.js';
import { createUI } from './ui.js';

const FORM_SECONDS = 24, state = { progress: 1, playing: false, sun: 0.93, wind: 0.4, crop: 'wheat', mode: 'air', map: false };
const COMMON = { density: 1, height: 1, thickness: 1, mess: 0.5, glow: 1, occlusion: 1, clouds: 0.5 };
let tuned = {};                                        // the person's changes, per crop
const look = () => { const c = CROPS[state.crop]; return { ...COMMON, patchy: c.patchy, shine: c.shine, head: c.head, stem: c.stem, leaf: c.leaf, laid: c.laid, ...tuned[state.crop] }; };

async function start(saved = {}) {
  Object.assign(state, saved.state, { playing: false }); tuned = saved.tuned ?? {}; if (!CROPS[state.crop]) state.crop = 'wheat';
  const canvas = document.getElementById('view');
  const forceWebGL = new URLSearchParams(location.search).has('webgl');
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL, trackTimestamp: !forceWebGL && !!navigator.gpu });
  await renderer.init(); const gpu = !!renderer.backend.isWebGPUBackend;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(46, 1, 0.06, 12000);

  const grid = { size: FIELD_SIZE, res: FIELD_RES }, baked = bakeField(TEST_CIRCLE, grid); setField(baked);
  const n = 220, across = 50, plan = { n, metre: across / n, data: new Float32Array(n * n * 2) };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const s = sampleField(baked, grid, (i / n - 0.5) * across, (j / n - 0.5) * across); plan.data[(j * n + i) * 2] = s[2]; plan.data[(j * n + i) * 2 + 1] = s[3]; }

  // Front to back, so what the crop covers is never shaded.
  const crop = new Crop(), sky = createSky(); [crop, createCanopy(), createTrees(), createGround(), sky].forEach((o, i) => { o.renderOrder = i; o.traverse(c => { c.renderOrder = i; }); scene.add(o); });
  const cams = new Cameras(camera, canvas);
  const pipeline = new THREE.RenderPipeline(renderer), shot = pass(scene, camera, { samples: 4 }), c = shot.getTextureNode();
  const edge = smoothstep(0.35, 0.95, uv().sub(0.5).mul(1.15).length()), lit = c.rgb.add(bloom(c, 0.16, 0.65, 1.1).rgb).mul(edge.mul(0.32).oneMinus());
  pipeline.outputNode = vec4(mix(vec3(dot(lit, vec3(0.25, 0.65, 0.1))), lit.mul(mix(vec3(1), vec3(0.86, 0.97, 1.2), U.night)), U.night.mul(-0.6).add(1.04)).max(0), 1);

  let grow = 0, exposure = 0, target = 1;
  function dress() { // push the crop and the person's changes into the shaders
    const c = CROPS[state.crop], v = look();
    for (const k of ['stem', 'head', 'leaf', 'laid']) U[k].value.set(v[k]);
    for (const k of ['green', 'through']) U[k].value.set(c[k]);
    U.petal.value.set(c.petal ?? '#ffffff'); U.canopy.value.set(c.canopy ?? v.head); U.sigma.value.set(...c.sigma);
    for (const k of ['thickness', 'mess', 'patchy', 'shine', 'glow', 'occlusion', 'clouds']) U[k].value = v[k];
    for (const k of ['rowGap', 'rowDepth', 'rough']) U[k].value = c[k];
    ui.values(v);
  }
  const on = {
    progress(v) { state.progress = v; state.playing = false; },
    play() { if (!state.playing && state.progress >= 1) state.progress = 0; state.playing = !state.playing; },
    sun(v) { state.sun = v; }, wind(v) { state.wind = v; }, map() { state.map = !state.map; },
    crop(id) { if (id === state.crop) return; state.crop = id; crop.use(id, CROPS[id]); dress(); grow = 0; },
    mode(m) { state.mode = m; cams.setMode(m); },
    tune(k, v) { (tuned[state.crop] ??= {})[k] = v; dress(); }, reset() { delete tuned[state.crop]; dress(); },
    copy: () => 'Field settings: ' + JSON.stringify({ crop: state.crop, sun: +state.sun.toFixed(3), wind: state.wind, changes: tuned }),
  };
  const ui = createUI({ crops: CROPS, plan, state, on });
  crop.use(state.crop, CROPS[state.crop]); dress(); cams.setMode(state.mode); if (state.mode === 'walk') cams.blend = 1;
  if (saved.walk) Object.assign(cams.walk, saved.walk); if (saved.air) { Object.assign(cams.air, saved.air); Object.assign(cams.airNow, saved.air); }
  self.claude?.hot?.snapshot(() => ({ state, tuned, walk: cams.walk, air: cams.air }));

  let W = 0, H = 0, ratio = 0, gpuMs = 0, asking = false, last = performance.now(), ms = 16, clock = 40, tick = 0, quality = 1, sharp = 1, strain = 0;
  const fit = () => {
    const w = innerWidth, h = innerHeight; const r = Math.min(devicePixelRatio, 1.5) * sharp; if (w === W && h === H && r === ratio) return; W = w; H = h; ratio = r;
    renderer.setPixelRatio(r); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 66 : 46; camera.updateProjectionMatrix();
  };
  function frame(now, fixed) {
    const dt = fixed ?? Math.min((now - last) / 1000, 0.1); if (fixed === undefined) { ms += (Math.min(now - last, 250) - ms) * 0.05; last = now; }
    fit(); clock += dt; grow = Math.min(1, grow + dt / 1.5);
    if (state.playing) { state.progress = Math.min(1, state.progress + dt / FORM_SECONDS); if (state.progress >= 1) state.playing = false; }
    const e = setSky(state.sun); if (e) target = e; exposure = exposure ? exposure + (target - exposure) * Math.min(1, dt * 5) : target; renderer.toneMappingExposure = exposure * CROPS[state.crop].exposure;
    U.progress.value = state.progress; U.time.value = clock; U.wind.value = state.wind; U.debug.value += ((state.map ? 1 : 0) - U.debug.value) * Math.min(1, dt * 6);
    U.height.value = CROPS[state.crop].height * look().height * (0.04 + 0.96 * (1 - (1 - grow) ** 3));
    const walk = cams.update(dt), eye = camera.position; U.eye.value.copy(eye); U.walker.value.set(eye.x, eye.z, walk > 0.8 ? (walk - 0.8) * 5 : 0);
    U.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / (H * renderer.getPixelRatio());
    // More plants per metre from the air, where few are on screen at once.
    U.range.value = (13 + 21 * THREE.MathUtils.smoothstep(eye.y, 3, 26)) * CROPS[state.crop].reach * look().density * quality;
    // Trade density for speed, slowly enough not to be seen. Uses the GPU's own timing where there is one, because a
    // capped frame rate looks just like a slow computer otherwise.
    const cost = gpuMs || (ms > 36 ? ms : 11);
    if (fixed === undefined && ++tick > 60 && !document.hidden) quality = THREE.MathUtils.clamp(quality + (cost > 13.5 ? -0.005 : cost < 10.5 ? 0.003 : 0), 0.7, 1);
    // At the lowest density worth looking at, give up sharpness instead, a step at a time.
    if (fixed === undefined && quality <= 0.7 && cost > 13.5) { if (++strain > 90 && sharp > 0.55) { sharp *= 0.85; strain = 0; } } else strain = 0;
    sky.position.copy(eye); crop.update(camera, renderer.coordinateSystem); pipeline.render(); ui.sync(); ui.tick(dt);
    if (gpu && !asking && tick % 5 === 0) { asking = true; renderer.resolveTimestampsAsync('render').then(() => { const t = renderer.info.render.timestamp; if (t > 0) gpuMs = gpuMs ? gpuMs + (t - gpuMs) * 0.15 : t; }, () => {}).finally(() => { asking = false; }); }
    if (tick % 20 === 0) ui.stats(`${gpu ? 'WebGPU' : 'WebGL2'}, ${Math.round(1000 / ms)} frames a second${gpuMs ? `, ${gpuMs.toFixed(1)} ms each on the GPU` : ''}. ${Math.round(crop.stats.plants / 1000)}k plants, ${(crop.stats.triangles / 1e6).toFixed(1)}M triangles, detail ${Math.round(quality * 100)}%, sharpness ${Math.round(sharp * 100)}%.`);
  }
  // For checks: jump to a state and settle there.
  self.lab = { cams, crop, renderer, U, frame, on, state, set(o) { if (o.crop) on.crop(o.crop); Object.assign(state, o.state); if (o.state?.map !== undefined) U.debug.value = o.state.map ? 1 : 0; if (o.mode) { on.mode(o.mode); cams.blend = o.mode === 'walk' ? 1 : 0; } if (o.air) { Object.assign(cams.air, o.air); Object.assign(cams.airNow, o.air); } if (o.walk) Object.assign(cams.walk, o.walk); grow = 1; exposure = 0; cams.idle = -1e9; } };
  frame(performance.now(), 0); await renderer.setAnimationLoop(t => frame(t));
  const l = document.getElementById('loading'); l.classList.add('done'); setTimeout(() => l.remove(), 900);
}

const fail = e => { console.error(e); const l = document.getElementById('loading'); if (l) l.textContent = 'This page needs a browser with WebGPU or WebGL2, and it could not start here. ' + (e?.message ?? ''); };
const hot = self.claude?.hot;
if (hot?.ready) hot.ready(d => start(d).catch(fail)); else start(hot?.data ?? {}).catch(fail);
