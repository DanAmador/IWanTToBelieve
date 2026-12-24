// The interface. It knows about crops and the field map only through what it is given, and reports changes by callback.
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), SVG = 'http://www.w3.org/2000/svg';
const rgb = (hex, k = 1) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[n >> 16, n >> 8 & 255, n & 255].map(v => Math.min(255, v * k) | 0)})`; };

// Draw a crop from its own ribbons, the same ones the field is made of.
function drawPlant(canvas, crop, frame) {
  const w = 72, h = 84, dpr = 2; canvas.width = w * dpr; canvas.height = h * dpr;
  const c = canvas.getContext('2d'), k = h * 0.93 / frame.tall, H = crop.height, colours = { stem: crop.stem, head: crop.head, leaf: crop.leaf, petal: crop.petal ?? '#ffffff', awn: crop.head };
  c.scale(dpr, dpr); c.translate(w * frame.x, h * 0.97 + (frame.from ?? 0) * k); c.scale(k, -k);
  const stem = s => { const t = Math.max(0, s - 0.78) / 0.22, n = t * t * crop.nod * 0.03; return [H * (s * s * 0.05 + n), H * (s - n * 0.6)]; };
  const order = { stem: 0, leaf: 1, awn: 2, head: 3, petal: 4 };
  for (const [i, r] of crop.ribbons(0).map((r, i) => [i, r]).sort((a, b) => order[a[1].part] - order[b[1].part])) {
    if (crop.blooms && r.part === 'petal') continue;
    const az = r.az * Math.PI / 180, el = r.el * Math.PI / 180, L = r.len * H, side = Math.cos(az), pts = r.pts.map(([s, hw, q = 0]) => { const [x, y] = stem(s), [x2, y2] = stem(Math.min(1, s + 0.01)), tilt = Math.atan2(x2 - x, y2 - y), lx = side * Math.cos(el) * q * L, ly = (Math.sin(el) * q - r.droop * q * q) * L; return [x + lx * Math.cos(tilt) + ly * Math.sin(tilt), y + ly * Math.cos(tilt) - lx * Math.sin(tilt), Math.max(hw * frame.bold, 0.28 / k)]; });
    const left = [], right = []; pts.forEach(([x, y, hw], n) => { const a = pts[Math.max(0, n - 1)], b = pts[Math.min(pts.length - 1, n + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / d * hw, ny = -(b[0] - a[0]) / d * hw; left.push([x - nx, y - ny]); right.unshift([x + nx, y + ny]); });
    c.fillStyle = rgb(colours[r.part], 1.5 + 0.2 * Math.sin(i * 2.4)); c.beginPath(); [...left, ...right].forEach(([x, y], n) => n ? c.lineTo(x, y) : c.moveTo(x, y)); c.fill();
  }
}
const FRAMES = { wheat: { tall: 0.3, from: 0.64, x: 0.4, bold: 1.5 }, barley: { tall: 0.36, from: 0.5, x: 0.3, bold: 1.5 }, rapeseed: { tall: 0.78, from: 0.62, x: 0.46, bold: 1.5 }, maize: { tall: 2.65, x: 0.47, bold: 1.35 }, meadow: { tall: 0.66, x: 0.47, bold: 1.8 } };
const TIMES = [[0.04, 'Sunrise'], [0.2, 'Early morning'], [0.42, 'Morning'], [0.58, 'Midday'], [0.82, 'Afternoon'], [0.965, 'Golden hour'], [1.03, 'Sunset'], [1.1, 'Dusk'], [2, 'Moonlight']];
const TUNE = [['density', 'Density', 0.5, 1.8], ['height', 'Height', 0.4, 1.8], ['thickness', 'Thickness', 0.5, 2.5], ['mess', 'Messiness where laid', 0, 1.5], ['patchy', 'Uneven ripening', 0, 1], ['glow', 'Light through leaves', 0, 2.5], ['occlusion', 'Shade between plants', 0, 1], ['shine', 'Sheen', 0, 3], ['clouds', 'Cloud', 0, 1]];
const COLOURS = [['head', 'Heads'], ['stem', 'Stems'], ['leaf', 'Leaves'], ['laid', 'Laid crop']];

// Any element as a slider: pointer drag via `read`, arrow keys via `step`.
function slider(el, { read, step, min, max, get, set, text }) {
  el.setAttribute('role', 'slider'); el.tabIndex = 0; el.setAttribute('aria-valuemin', min); el.setAttribute('aria-valuemax', max);
  let on = false;
  el.addEventListener('pointerdown', e => { const v = read(e, true); if (v === null) return; on = true; el.setPointerCapture(e.pointerId); set(v); });
  el.addEventListener('pointermove', e => { if (on) set(read(e, false)); });
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => { on = false; });
  el.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key]; if (d) { set(clamp(get() + d * step, min, max)); e.preventDefault(); } else if (e.key === 'Home') set(min); else if (e.key === 'End') set(max); });
  return () => { el.setAttribute('aria-valuenow', get().toFixed(3)); el.setAttribute('aria-valuetext', text()); };
}

export function createUI({ crops, formations, plan, state, on }) {
  // ---- The dial: a plan of the formation, filled in as it forms, with the scrubber round the outside.
  const face = $('plan'), n = plan.n, ctx = face.getContext('2d'), img = ctx.createImageData(n, n); face.width = face.height = n;
  let drawn = -1;
  const dial = $('dial'), arc = $('arc'), knob = $('knob'), R = 72, round = 2 * Math.PI * R;
  arc.style.strokeDasharray = round;
  const dialSync = slider(dial, {
    min: 0, max: 1, step: 0.02, get: () => state.progress, text: () => Math.round(state.progress * 100) + '% formed', set: v => { on.progress(v); },
    read(e, first) {
      const b = dial.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2, d = Math.hypot(x, y) / (b.width / 2);
      if (first && d < 0.62) return null;
      const v = ((Math.atan2(x, -y) / (2 * Math.PI)) + 1) % 1; // no jumping across the top while dragging
      return first ? v : state.progress > 0.8 && v < 0.3 ? 1 : state.progress < 0.2 && v > 0.7 ? 0 : v;
    },
  });
  $('play').onclick = () => on.play();

  // ---- The sun's path. Left horizon is sunrise, right is sunset, and below that is moonlight.
  const sky = $('sun'), C = [104, 98], SR = 80;
  const place = t => { const a = Math.PI * (1 - t); return [C[0] + Math.cos(a) * SR, C[1] - Math.sin(a) * SR]; };
  const sunSync = slider(sky, {
    min: 0, max: 1.2, step: 0.01, get: () => state.sun, set: v => on.sun(v), text: () => TIMES.find(([t]) => state.sun <= t)[1],
    read(e) { const b = sky.getBoundingClientRect(), k = 216 / b.width, a = Math.atan2(C[1] - (e.clientY - b.top) * k, (e.clientX - b.left) * k - C[0]) / Math.PI; return clamp(1 - (a < -0.5 ? 1 : a), 0, 1.2); },
  });
  $('wind').addEventListener('input', e => on.wind(+e.target.value));

  // ---- Crops
  $('crops').innerHTML = Object.entries(crops).map(([id, c]) => `<button data-crop="${id}" aria-pressed="false"><canvas aria-hidden="true"></canvas><span>${c.name}</span></button>`).join('');
  for (const b of $('crops').children) { drawPlant(b.firstElementChild, crops[b.dataset.crop], FRAMES[b.dataset.crop]); b.onclick = () => on.crop(b.dataset.crop); }

  $('shapes').innerHTML = Object.entries(formations).map(([id, f]) => `<button data-shape="${id}" aria-pressed="false">${f.name}</button>`).join('');
  for (const b of $('shapes').children) b.onclick = () => on.shape(b.dataset.shape);

  // ---- Views and tuning
  $('air').onclick = () => on.mode('air'); $('walk').onclick = () => on.mode('walk'); $('map').onclick = () => on.map();
  const panel = open => { $('panel').hidden = !open; $('tune').setAttribute('aria-expanded', open); };
  $('tune').onclick = () => panel($('panel').hidden); $('shut').onclick = () => { panel(false); $('tune').focus(); };
  $('sliders').innerHTML = TUNE.map(([k, l, a, b]) => `<label for="t-${k}">${l}</label><input type="range" id="t-${k}" min="${a}" max="${b}" step="0.01">`).join('');
  $('colours').innerHTML = COLOURS.map(([k, l]) => `<label for="t-${k}"><input type="color" id="t-${k}">${l}</label>`).join('');
  for (const [k] of TUNE) $('t-' + k).addEventListener('input', e => on.tune(k, +e.target.value));
  for (const [k] of COLOURS) $('t-' + k).addEventListener('input', e => on.tune(k, e.target.value));
  $('reset').onclick = () => on.reset();
  $('copy').onclick = async () => {
    const text = on.copy(); try { await navigator.clipboard.writeText(text); $('copy').textContent = 'Copied'; } catch { $('settings').hidden = false; $('settings').value = text; $('settings').select(); }
    setTimeout(() => { $('copy').textContent = 'Copy my settings'; }, 1600);
  };

  // ---- Step aside when nobody is using the controls.
  let idle = 0; const wake = () => { idle = 0; document.body.classList.remove('quiet'); };
  for (const t of ['pointermove', 'pointerdown', 'keydown', 'focusin', 'wheel']) addEventListener(t, wake, { passive: true });

  return {
    redraw() { drawn = -1; },
    stats: t => { $('stats').textContent = t; },
    tick(dt) { idle += dt; if (idle > 15 && $('panel').hidden && !document.activeElement?.matches(':focus-visible')) document.body.classList.add('quiet'); },
    values(v) { for (const [k] of [...TUNE, ...COLOURS]) $('t-' + k).value = v[k]; },
    sync() {
      const p = state.progress; $('play').setAttribute('aria-label', state.playing ? 'Pause' : 'Watch it form'); $('play').dataset.on = state.playing;
      if (Math.abs(p - drawn) > 0.0015 || (p !== drawn && (p === 0 || p === 1))) {
        drawn = p;
        for (let i = 0; i < n * n; i++) { const sd = plan.data[i * 2 + 1], t = plan.data[i * 2], inside = clamp(sd / plan.metre + 0.5, 0, 1), down = clamp((p * 1.02 - t) * 30, 0, 1), rim = clamp(1 - Math.abs(sd) / plan.metre, 0, 1); img.data.set([246, 226, 170, Math.max(inside * (0.1 + 0.85 * down), rim * 0.55) * 255], i * 4); }
        ctx.putImageData(img, 0, 0);
        arc.style.strokeDashoffset = round * (1 - p); const a = p * 2 * Math.PI; knob.setAttribute('cx', 80 + Math.sin(a) * R); knob.setAttribute('cy', 80 - Math.cos(a) * R);
      }
      const [x, y] = place(state.sun); $('disc').setAttribute('cx', x); $('disc').setAttribute('cy', y); $('disc').dataset.night = state.sun > 1.08;
      $('time').textContent = TIMES.find(([t]) => state.sun <= t)[1]; if (document.activeElement !== $('wind')) $('wind').value = state.wind;
      dialSync(); sunSync();
      for (const b of $('crops').children) b.setAttribute('aria-pressed', b.dataset.crop === (state.next ?? state.crop));
      for (const b of $('shapes').children) b.setAttribute('aria-pressed', b.dataset.shape === state.shape);
      $('air').setAttribute('aria-pressed', state.mode === 'air'); $('walk').setAttribute('aria-pressed', state.mode === 'walk'); $('map').setAttribute('aria-pressed', state.map); document.body.dataset.mode = state.mode;
    },
  };
}
