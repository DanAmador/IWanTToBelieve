// The interface. It knows about crops and the field map only through what it is given, and reports changes by callback.
import type { Facts, Actions, ColourKey, CropId, CropSpec, Formation, FormationId, NumberKey, Pair, Plan, Ribbon, State, UI } from './types';

/** The DOM turns attribute values into text itself, so numbers and booleans are welcome. */
type Loose<T> = T & { setAttribute(name: string, value: string | number | boolean): void };
interface Buttons extends HTMLElement { readonly children: HTMLCollectionOf<Loose<HTMLButtonElement>> }
/** How to frame a crop's picture: metres of height shown, where they start, place across, and how much to thicken. */
interface Frame { tall: number; from?: number; x: number; bold: number }
interface SliderOptions { read: (e: PointerEvent, first: boolean) => number | null; step: number; min: number; max: number; get: () => number; set: (v: number) => void; text: () => string }

const $ = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as Element as Loose<T>, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const rgb = (hex: string, k = 1) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[n >> 16, n >> 8 & 255, n & 255].map(v => Math.min(255, v * k) | 0)})`; };

// Draw a crop from its own ribbons, the same ones the field is made of.
function drawPlant(canvas: HTMLCanvasElement, crop: CropSpec, frame: Frame) {
  const w = 72, h = 84, dpr = 2; canvas.width = w * dpr; canvas.height = h * dpr;
  const c = canvas.getContext('2d')!, k = h * 0.93 / frame.tall, H = crop.height, colours = { stem: crop.stem, head: crop.head, leaf: crop.leaf, petal: crop.petal ?? '#ffffff', awn: crop.head };
  c.scale(dpr, dpr); c.translate(w * frame.x, h * 0.97 + (frame.from ?? 0) * k); c.scale(k, -k);
  const stem = (s: number): Pair => { const t = Math.max(0, s - 0.78) / 0.22, n = t * t * crop.nod * 0.03; return [H * (s * s * 0.05 + n), H * (s - n * 0.6)]; };
  const order = { stem: 0, leaf: 1, awn: 2, head: 3, petal: 4 };
  for (const [i, r] of crop.ribbons(0).map((r, i): [number, Ribbon] => [i, r]).sort((a, b) => order[a[1].part] - order[b[1].part])) {
    if (crop.blooms && r.part === 'petal') continue;
    const az = r.az * Math.PI / 180, el = r.el * Math.PI / 180, L = r.len * H, side = Math.cos(az), pts = r.pts.map(([s, hw, q = 0]): [number, number, number] => { const [x, y] = stem(s), [x2, y2] = stem(Math.min(1, s + 0.01)), tilt = Math.atan2(x2 - x, y2 - y), lx = side * Math.cos(el) * q * L, ly = (Math.sin(el) * q - r.droop * q * q) * L; return [x + lx * Math.cos(tilt) + ly * Math.sin(tilt), y + ly * Math.cos(tilt) - lx * Math.sin(tilt), Math.max(hw * frame.bold, 0.28 / k)]; });
    const left: Pair[] = [], right: Pair[] = []; pts.forEach(([x, y, hw], n) => { const a = pts[Math.max(0, n - 1)], b = pts[Math.min(pts.length - 1, n + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / d * hw, ny = -(b[0] - a[0]) / d * hw; left.push([x - nx, y - ny]); right.unshift([x + nx, y + ny]); });
    c.fillStyle = rgb(colours[r.part], 1.5 + 0.2 * Math.sin(i * 2.4)); c.beginPath(); [...left, ...right].forEach(([x, y], n) => n ? c.lineTo(x, y) : c.moveTo(x, y)); c.fill();
  }
}
const FRAMES: Record<CropId, Frame> = { wheat: { tall: 0.3, from: 0.64, x: 0.4, bold: 1.5 }, barley: { tall: 0.36, from: 0.5, x: 0.3, bold: 1.5 }, rapeseed: { tall: 0.78, from: 0.62, x: 0.46, bold: 1.5 }, maize: { tall: 2.65, x: 0.47, bold: 1.35 }, meadow: { tall: 0.66, x: 0.47, bold: 1.8 } };
const TIMES: [until: number, name: string][] = [[0.04, 'Sunrise'], [0.2, 'Early morning'], [0.42, 'Morning'], [0.58, 'Midday'], [0.82, 'Afternoon'], [0.965, 'Golden hour'], [1.03, 'Sunset'], [1.1, 'Dusk'], [2, 'Moonlight']];
const TUNE: [key: NumberKey, label: string, min: number, max: number][] = [['density', 'Density', 0.5, 1.8], ['height', 'Height', 0.4, 1.8], ['thickness', 'Thickness', 0.5, 2.5], ['mess', 'Messiness where laid', 0, 1.5], ['patchy', 'Uneven ripening', 0, 1], ['glow', 'Light through leaves', 0, 2.5], ['occlusion', 'Shade between plants', 0, 1], ['shine', 'Sheen', 0, 3], ['clouds', 'Cloud', 0, 1]];
const COLOURS: [key: ColourKey, label: string][] = [['head', 'Heads'], ['stem', 'Stems'], ['leaf', 'Leaves'], ['laid', 'Laid crop']];

// Any element as a slider: pointer drag via `read`, arrow keys via `step`.
function slider(el: Loose<GlobalEventHandlers & HTMLOrSVGElement & Element>, { read, step, min, max, get, set, text }: SliderOptions) {
  el.setAttribute('role', 'slider'); el.tabIndex = 0; el.setAttribute('aria-valuemin', min); el.setAttribute('aria-valuemax', max);
  let on = false;
  el.addEventListener('pointerdown', e => { const v = read(e, true); if (v === null) return; on = true; el.setPointerCapture(e.pointerId); set(v); });
  el.addEventListener('pointermove', e => { if (on) set(read(e, false)!); });
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => { on = false; });
  el.addEventListener('keydown', e => { const d = ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 } as Record<string, number | undefined>)[e.key]; if (d) { set(clamp(get() + d * step, min, max)); e.preventDefault(); } else if (e.key === 'Home') set(min); else if (e.key === 'End') set(max); });
  return () => { el.setAttribute('aria-valuenow', get().toFixed(3)); el.setAttribute('aria-valuetext', text()); };
}

export function createUI({ crops, formations, plan, state, on }: { crops: Record<CropId, CropSpec>; formations: Record<FormationId, Formation>; plan: Plan; state: State; on: Actions }): UI {
  // ---- The dial: a plan of the formation, filled in as it forms, with the scrubber round the outside.
  const face = $<HTMLCanvasElement>('plan'), n = plan.n, ctx = face.getContext('2d')!, img = ctx.createImageData(n, n); face.width = face.height = n;
  for (let i = 0; i < n * n; i++) { img.data[i * 4] = 246; img.data[i * 4 + 1] = 226; img.data[i * 4 + 2] = 170; }  // only the opacity ever changes
  let drawn = -1, shown = '';
  const dial = $('dial'), arc = $<SVGCircleElement>('arc'), knob = $<SVGCircleElement>('knob'), R = 72, round = 2 * Math.PI * R;
  (arc.style as { strokeDasharray: string | number }).strokeDasharray = round;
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
  const hour = () => state.sun < -0.1 ? 'Moonlight' : state.sun < 0 ? 'Dawn' : TIMES.find(([t]) => state.sun <= t)![1];
  const sky = $<SVGSVGElement>('sun'), C: Pair = [104, 98], SR = 80;
  const place = (t: number): Pair => { const a = Math.PI * (1 - t); return [C[0] + Math.cos(a) * SR, C[1] - Math.sin(a) * SR]; };
  const sunSync = slider(sky, {
    min: 0, max: 1.2, step: 0.01, get: () => state.sun, set: v => on.sun(v), text: () => hour(),
    read(e) { const b = sky.getBoundingClientRect(), k = 216 / b.width, a = Math.atan2(C[1] - (e.clientY - b.top) * k, (e.clientX - b.left) * k - C[0]) / Math.PI; return clamp(1 - (a < -0.5 ? 1 : a), 0, 1.2); },
  });
  $('wind').addEventListener('input', e => on.wind(+(e.target as HTMLInputElement).value));

  // ---- Crops
  $('crops').innerHTML = Object.entries(crops).map(([id, c]) => `<button data-crop="${id}" aria-pressed="false"><canvas aria-hidden="true"></canvas><span>${c.name}</span></button>`).join('');
  for (const b of $<Buttons>('crops').children) { drawPlant(b.firstElementChild as HTMLCanvasElement, crops[b.dataset.crop as CropId], FRAMES[b.dataset.crop as CropId]); b.onclick = () => on.crop(b.dataset.crop as CropId); }

  // ---- Which formation, and what is known about it
  const day = (f: Facts) => new Date(f.date + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), size = (f: Facts) => f.size === 'assumed' ? `size not recorded, shown at ${Math.round(f.across)}\u00a0m` : `${f.size === 'estimated' ? 'about ' : ''}${Math.round(f.across)}\u00a0m across`, grew = (f: Facts) => f.grown ?? crops[f.crop].name.toLowerCase();
  $('shapes').innerHTML = Object.entries(formations).map(([id, { name, facts: f }]) => `<button data-shape="${id}" aria-pressed="false"><b>${name}</b><span>${f ? `${f.date.slice(0, 4)}, ${grew(f)}` : 'Invented'}</span></button>`).join('');
  for (const b of $<Buttons>('shapes').children) b.onclick = () => on.shape(b.dataset.shape as FormationId);
  const list = (open: boolean) => { $('list').hidden = !open; $('pick').setAttribute('aria-expanded', open); if (open) panel(false); };
  $('pick').onclick = () => list($('list').hidden); $('done').onclick = () => { list(false); $('pick').focus(); };
  $('recorded').onclick = () => { const f = formations[state.shape].facts; if (f) on.crop(f.crop); };
  let told = '';
  function tell() { // the title, and the facts under it
    const { name, facts: f } = formations[state.shape], other = !!f && (state.next ?? state.crop) !== f.crop, coming = !!state.nextShape && state.nextShape !== state.shape, key = state.shape + other + (coming ? state.nextShape : ''); if (key === told) return; told = key;
    if (coming) { $('facts').textContent = `Growing ${formations[state.nextShape!].name}`; return; }
    $('name').textContent = name; $('recorded').hidden = !other;
    $('facts').textContent = !f ? 'An invented pattern, not a real field' : `${day(f)}, ${other ? `found in ${grew(f)}` : f.grown ? `${f.grown}, drawn as ${crops[f.crop].name.toLowerCase()}` : f.stage ?? grew(f)}, ${size(f)}`;
    if (f) $('recorded').textContent = `Back to ${crops[f.crop].name.toLowerCase()}`;
    $('where').textContent = f ? `${f.place}, ${f.county}, ${f.country}` : name; $('note').textContent = f ? f.note : 'A classic layout from the early years, drawn for this page.';
    $('sources').innerHTML = f ? 'Sources: ' + f.sources.map(s => `<a href="${s.url}" target="_blank" rel="noopener">${s.label}</a>`).join(', ') : ''; $('made').hidden = !f;
  }

  // ---- Views and tuning
  $('air').onclick = () => on.mode('air'); $('walk').onclick = () => on.mode('walk'); $('map').onclick = () => on.map();
  const panel = (open: boolean) => { $('panel').hidden = !open; $('tune').setAttribute('aria-expanded', open); if (open) list(false); };
  $('tune').onclick = () => panel($('panel').hidden); $('shut').onclick = () => { panel(false); $('tune').focus(); };
  $('sliders').innerHTML = TUNE.map(([k, l, a, b]) => `<label for="t-${k}">${l}</label><input type="range" id="t-${k}" min="${a}" max="${b}" step="0.01">`).join('');
  $('colours').innerHTML = COLOURS.map(([k, l]) => `<label for="t-${k}"><input type="color" id="t-${k}">${l}</label>`).join('');
  for (const [k] of TUNE) $('t-' + k).addEventListener('input', e => on.tune(k, +(e.target as HTMLInputElement).value));
  for (const [k] of COLOURS) $('t-' + k).addEventListener('input', e => on.tune(k, (e.target as HTMLInputElement).value));
  $('reset').onclick = () => on.reset();
  $('copy').onclick = async () => {
    const text = on.copy(); try { await navigator.clipboard.writeText(text); $('copy').textContent = 'Copied'; } catch { $('settings').hidden = false; $<HTMLTextAreaElement>('settings').value = text; $<HTMLTextAreaElement>('settings').select(); }
    setTimeout(() => { $('copy').textContent = 'Copy my settings'; }, 1600);
  };

  // ---- The journey: everything steps aside but the name of the place, and two buttons.
  $('explore').onclick = () => { on.explore(); $('resume').focus({ preventScroll: true }); }; $('next').onclick = () => on.onward(); $('resume').onclick = () => { panel(false); list(false); on.journey(); };
  let named: FormationId | null = null;
  const caption = (id: FormationId | null) => {
    if (id === named) return; named = id; const f = id === null ? undefined : formations[id]; $('caption').classList.toggle('on', !!f); if (!f) return;
    $('c-name').textContent = f.name; $('c-where').textContent = f.facts ? `${f.facts.place}, ${f.facts.county === f.facts.place ? '' : f.facts.county + ', '}${f.facts.country}` : ''; $('c-when').textContent = f.facts ? `${day(f.facts)}, ${size(f.facts)}` : '';
  };
  // A tap that only brings the faded buttons back must not press them.
  let veiled = false; addEventListener('pointerdown', () => { const c = document.body.classList; veiled = c.contains('riding') && c.contains('quiet'); }, true);
  $('ride').addEventListener('click', e => { if (veiled && e.detail) e.stopPropagation(); veiled = false; }, true);
  let opened = false;
  const riding = (go: boolean) => {
    document.body.classList.toggle('riding', go); wake(); $('resume').hidden = go;
    if (go && !opened) { opened = true; if (state.progress === 0) { $('opening').classList.add('on'); setTimeout(() => $('opening').classList.remove('on'), 6500); } } else $('opening').classList.remove('on');
  };

  // ---- Step aside when nobody is using the controls.
  let idle = 0; const wake = () => { idle = 0; document.body.classList.remove('quiet'); };
  for (const t of ['pointermove', 'pointerdown', 'keydown', 'focusin', 'wheel']) addEventListener(t, wake, { passive: true });

  return {
    caption, riding, busy: () => !$('panel').hidden || !$('list').hidden || idle < 25,
    redraw() { drawn = -1; },
    stats: t => { $('stats').textContent = t; },
    tick(dt) { idle += dt; if (idle > (document.body.classList.contains('riding') ? 5 : 15) && $('panel').hidden && $('list').hidden && !document.activeElement?.matches(':focus-visible')) document.body.classList.add('quiet'); },
    values(v) { for (const [k] of [...TUNE, ...COLOURS]) ($('t-' + k) as { value?: string | number }).value = v[k]; },
    sync() {
      const now = [state.progress, state.playing, state.sun, state.wind, state.crop, state.next, state.shape, state.nextShape, state.mode, state.map].join(); if (now === shown && drawn >= 0) return; shown = now;
      const p = state.progress; $('play').setAttribute('aria-label', state.playing ? 'Pause' : 'Watch it form'); ($('play').dataset as Record<string, unknown>).on = state.playing;
      if (Math.abs(p - drawn) > 0.0015 || (p !== drawn && (p === 0 || p === 1))) {
        drawn = p;
        for (let i = 0; i < n * n; i++) { const sd = plan.data![i * 2 + 1], t = plan.data![i * 2], inside = clamp(sd / plan.metre + 0.5, 0, 1), down = clamp((p * 1.034 - t) * 30, 0, 1), rim = clamp(1 - Math.abs(sd) / plan.metre, 0, 1); img.data[i * 4 + 3] = Math.max(inside * (0.1 + 0.85 * down), rim * 0.55) * 255; }
        ctx.putImageData(img, 0, 0);
        (arc.style as { strokeDashoffset: string | number }).strokeDashoffset = round * (1 - p); const a = p * 2 * Math.PI; knob.setAttribute('cx', 80 + Math.sin(a) * R); knob.setAttribute('cy', 80 - Math.cos(a) * R);
      }
      const [x, y] = place(state.sun); $('disc').setAttribute('cx', x); $('disc').setAttribute('cy', y); ($('disc').dataset as Record<string, unknown>).night = state.sun > 1.08 || state.sun < -0.08;
      $('time').textContent = hour(); if (document.activeElement !== $('wind')) ($('wind') as { value?: string | number }).value = state.wind;
      dialSync(); sunSync();
      for (const b of $<Buttons>('crops').children) b.setAttribute('aria-pressed', b.dataset.crop === (state.next ?? state.crop));
      for (const b of $<Buttons>('shapes').children) b.setAttribute('aria-pressed', b.dataset.shape === (state.nextShape ?? state.shape)); tell();
      $('air').setAttribute('aria-pressed', state.mode === 'air'); $('walk').setAttribute('aria-pressed', state.mode === 'walk'); $('map').setAttribute('aria-pressed', state.map); document.body.dataset.mode = state.mode;
    },
  };
}
