// Uniforms, noise, terrain, wind and light: everything the crop, ground, canopy and trees have in common.
import * as THREE from 'three/webgpu';
import { uniform, texture, vec2, vec3, float, sin, cos, dot, normalize, mix, smoothstep, max, min, sqrt, pow, exp, clamp, length, fract, floor, step, hash, uint, acos, abs, select, atan, int, mod, log, log2, dFdx, dFdy } from 'three/tsl';
import { TURN } from './land';
export { terrainAt } from './land';
import { RISE, ROUND, LAYERS, DEEP, TOP, type Patch } from './patch';
import type { Detail, Float, Pair, V2, V3, V4 } from './types';

export const FIELD_HALF = 200;
// Colours act as vec3 in shaders, but the types give 'color' nodes only half of the vec3 operators.
const col = (c: string) => uniform(new THREE.Color(c)) as THREE.Node as THREE.UniformNode<'vec3', THREE.Color>, v3 = (...a: [x: number, y: number, z: number]) => uniform(new THREE.Vector3(...a));
export const U = {
  progress: uniform(1), fieldSize: uniform(64), tramGap: uniform(24), tramShift: uniform(7), time: uniform(0), wind: uniform(0.4), windDir: uniform(new THREE.Vector2(0.86, 0.51)),
  // The crop, set from crops.ts
  height: uniform(0.9), stem: col('#a88a4a'), head: col('#c08a3a'), leaf: col('#a08a4c'), petal: col('#f0c810'), laid: col('#cfae6c'),
  green: col('#8a9a3c'), crown: col('#c08a3a'), ripens: uniform(1), patchy: uniform(0.6), sigma: v3(1.1, 1.7, 2.9), through: col('#ffc060'), rowGap: uniform(0.125), rowDepth: uniform(0.1), rough: uniform(1), tuft: uniform(0.1), lid: uniform(1.12),
  thickness: uniform(1), mess: uniform(0.5), shine: uniform(0.6), glow: uniform(1), occlusion: uniform(1),
  // Light
  sunDir: v3(0, 1, 0), sunCol: col('#fff'), ambCol: col('#fff'), skySun: uniform(new THREE.Vector2(1, 0)), night: uniform(0), haze: uniform(0.00042), mist: uniform(0), exposure: uniform(1), clouds: uniform(0.5),
  soil: col('#4b3626'),
  // View
  walker: v3(0, 0, 0), eye: v3(0, 0, 0), pixel: uniform(0.001), range: uniform(12), near: uniform(1), last: uniform(new THREE.Vector2(3.2, 1.5)), patch: uniform(new THREE.Vector2(3, 3)), match: v3(1, 1, 0), speckle: uniform(new THREE.Vector2(0.5, 0.42)), debug: uniform(0),
};

// ---- Noise -------------------------------------------------------------------------------------
function whiteNoise() {
  const n = 256, d = new Uint8Array(n * n * 4); let s = 1234567;
  for (let i = 0; i < d.length; i++) { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) | 0; d[i] = s >>> 24; }
  return finish(new THREE.DataTexture(d, n, n));
}
function finish(t: THREE.DataTexture) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
// Four independent tiling gradient fractals. Smooth to the second derivative, so nothing built on them shows a grid.
function cloudNoise() {
  const n = 512, out = new Uint16Array(n * n * 4), base = 4, ch = new Float32Array(n * n);
  for (let c = 0; c < 4; c++) {
    let lo = 9, hi = -9; ch.fill(0);
    for (let o = 0, f = base, a = 1; o < 6; o++, f *= 2, a *= 0.5) {
      const g = new Float32Array(f * f * 2); let s = (c * 7919 + o * 104729 + 17) | 0;
      for (let i = 0; i < f * f; i++) { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) | 0; const r = (s >>> 0) / 4294967296 * 6.2832; g[i * 2] = Math.cos(r); g[i * 2 + 1] = Math.sin(r); }
      const X0 = new Int32Array(n), TX = new Float32Array(n), SX = new Float32Array(n);
      for (let x = 0; x < n; x++) { const fx = (x + 0.5) * f / n, x0 = X0[x] = Math.floor(fx), tx = TX[x] = fx - x0; SX[x] = tx * tx * tx * (tx * (tx * 6 - 15) + 10); }
      for (let y = 0; y < n; y++) {
        const fy = (y + 0.5) * f / n, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10), r0 = (y0 % f) * f, r1 = ((y0 + 1) % f) * f;
        for (let x = 0; x < n; x++) {
          const x0 = X0[x], tx = TX[x], sx = SX[x], xa = x0 % f, xb = (x0 + 1) % f;
          const A = (r0 + xa) * 2, B = (r0 + xb) * 2, C = (r1 + xa) * 2, D = (r1 + xb) * 2;
          const p = g[A] * tx + g[A + 1] * ty, q = g[B] * (tx - 1) + g[B + 1] * ty, u = g[C] * tx + g[C + 1] * (ty - 1), v = g[D] * (tx - 1) + g[D + 1] * (ty - 1);
          ch[y * n + x] += a * (p + (q - p) * sx + (u + (v - u) * sx - p - (q - p) * sx) * sy);
        }
      }
    }
    for (const v of ch) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < ch.length; i++) out[i * 4 + c] = THREE.DataUtils.toHalfFloat((ch[i] - lo) / (hi - lo));
  }
  return finish(new THREE.DataTexture(out, n, n, THREE.RGBAFormat, THREE.HalfFloatType));
}
export const whiteTex = whiteNoise(), cloudTex = cloudNoise();
// `level` takes plain numbers, though its types only list nodes: hence `0 as never`.
export const fbm = (p: V2, metres: number): V4 => texture(cloudTex, p.div(metres)).level(0 as never);   // safe in vertex shaders
export const fbmMip = (p: V2, metres: number): V4 => texture(cloudTex, p.div(metres));          // fragments only: fades with distance, no shimmer
export const speck = (p: V2, metres: number): V4 => texture(whiteTex, p.div(metres * 256));     // `metres` per grain

// ---- The formation -----------------------------------------------------------------------------
// One texture per formation, all kept on the GPU, so changing formation only changes which one is read.
export function mapTexture(texels: Uint16Array, res: number): THREE.DataTexture {
  const t = new THREE.DataTexture(texels as Uint16Array<ArrayBuffer>, res, res, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const fieldNode = texture(new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType));
export function setField(tex: THREE.DataTexture, size: number, tramGap = 24) { fieldNode.value = tex; U.fieldSize.value = size; U.tramGap.value = tramGap; }
export const field = (p: V2): V4 => fieldNode.sample(p.div(U.fieldSize).add(0.5)).level(0 as never);
const reached = (f: V4, late: Float) => { const t = f.z.mul(0.93).add(0.012).add(late); return smoothstep(t, t.add(0.05), U.progress); };
// How far down the crop is at this point now. Purely a function of progress, so scrubbing is exact.
// `soft` is half the width of the edge in metres. Give it the size of a pixel and the edge stays smooth from any height.
export const fallen = (f: V4, edge: Float, late: Float, soft: Float = float(0.04)): Float => reached(f, late).mul(smoothstep(soft.negate(), soft, f.w.add(edge)));
// Pictures of the crop from many directions, made in patch.ts. One set per crop, and only the one in use is read.
export function patchTexture({ size, texels }: Patch): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(texels as Uint8Array<ArrayBuffer>, size, size, LAYERS); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const patchNode = texture(patchTexture({ size: 1, metres: [1, 1], texels: new Uint8Array(LAYERS * 4).fill(128) }));
export function setPatch(tex: THREE.DataArrayTexture, metres: Pair) { patchNode.value = tex; U.patch.value.set(...metres); }
// What a line of sight meets on its way down through the crop: crown share, leaf share, height as a share of the crop's,
// and tone. `q` is where it crosses the picture plane and V points to the viewer, both in field coordinates. Where `even` is 1
// it gives the average over a metre or so, because from low down single plants in the picture would stretch into streaks.
export const lookInto = (q: V2, V: V3, even: Float): { crown: Float; leaf: Float; high: Float; tone: Float } => {
  const at = vec2(q.x.add(steered(q.y)), q.y).div(U.patch).toVar(), gx = mix(dFdx(at), vec2(float(1.2).div(U.patch.x), 0), even).toVar(), gy = mix(dFdy(at), vec2(0, float(1.2).div(U.patch.y)), even).toVar();
  // One picture repeated shows as a grid from the air. So the field is cut into crooked pieces and each reads the picture
  // from a place of its own, moved by whole rows so that rows run on unbroken.
  const bend = fbm(q, 13).xy.sub(0.5).mul(1.5), piece = floor(at.mul(0.83).add(bend)).add(4096), seed = uint(piece.x).mul(uint(8192)).add(uint(piece.y)).toVar(), rows = U.patch.x.div(U.rowGap).round();
  at.addAssign(vec2(floor(hash(seed).mul(rows)).div(rows), hash(seed.add(uint(77777777)))));
  let rise: Float = float(0); for (let i = 1; i < RISE.length; i++) rise = rise.add(clamp(V.y.sub(RISE[i - 1]).div(RISE[i] - RISE[i - 1]), 0, 1));
  const turn = fract(atan(V.z, V.x).div(Math.PI * 2)).mul(ROUND).toVar(), a = floor(turn).toVar(), e = floor(min(rise, RISE.length - 1.001)).toVar();
  const from = (de: number, da: number) => patchNode.sample(at).depth(int(e.add(de).mul(ROUND).add(mod(a.add(da), ROUND)).add(0.5))).grad(gx, gy);
  // Blend quickly between neighbours, so that two are seen at once only briefly.
  const ka = smoothstep(0.25, 0.75, turn.sub(a)), ke = smoothstep(0.15, 0.85, rise.sub(e));
  const s = mix(mix(from(0, 0), from(0, 1), ka), mix(from(1, 0), from(1, 1), ka), ke).toVar();
  return { crown: s.x, leaf: s.y, high: log(max(s.z, 0.004)).div(DEEP).add(TOP), tone: s.w.mul(2) };
};
export const pixelAt = (dist: Float, V: V3): Float => U.pixel.mul(dist).div(sqrt(max(abs(V.y), 0.15)));

// ---- Land --------------------------------------------------------------------------------------
const CT = Math.cos(TURN), ST = Math.sin(TURN);
export const toField = (p: V2): V2 => vec2(p.x.mul(CT).add(p.y.mul(ST)), p.y.mul(CT).sub(p.x.mul(ST)));
export const toWorld = (q: V2): V2 => vec2(q.x.mul(CT).sub(q.y.mul(ST)), q.x.mul(ST).add(q.y.mul(CT)));
export const cpuToField = (x: number, z: number): Pair => [x * CT + z * ST, z * CT - x * ST], cpuToWorld = (u: number, v: number): Pair => [u * CT - v * ST, u * ST + v * CT];

// The CPU's copy is in land.ts. Keep the two in step.
export const terrain = (p: V2): Float => {
  const far = clamp(length(p).sub(260).div(1500), 0, 1);
  return sin(p.x.mul(0.017).add(1)).mul(cos(p.y.mul(0.014))).mul(1.9).add(sin(p.x.mul(0.036).add(p.y.mul(0.027))).mul(0.6))
    .add(far.mul(far).mul(far.mul(-2).add(3)).mul(sin(p.x.mul(0.0024).add(2)).mul(cos(p.y.mul(0.0021).add(0.4))).mul(44).add(58)
      .add(sin(p.x.mul(0.0061).sub(p.y.mul(0.0047))).mul(19)).add(sin(p.x.mul(0.013).add(p.y.mul(0.011))).mul(5))));
};
// How far off a straight line the tractor steered. Rows and tractor lines share it, as one follows the other.
export const steered = (y: Float): Float => sin(y.mul(0.021)).mul(0.5).add(sin(y.mul(0.063).add(1)).mul(0.16));
// Tractor lines: pairs of wheel tracks, usually every 24 m, and one pair right round the field where it turned.
// 0 in a track, 1 in crop. Takes field coordinates.
const HEADLAND = 12;
export const tramline = (q: V2, soft: Float = float(0)): Float => {
  const track = (d: Float) => smoothstep(float(0.15).sub(soft), soft.add(0.26), d.abs().sub(0.95).abs()), inside = float(FIELD_HALF - HEADLAND).sub(max(q.x.abs(), q.y.abs()));
  return min(max(track(fract(q.x.add(steered(q.y)).add(U.tramShift).div(U.tramGap)).sub(0.5).mul(U.tramGap)), step(inside, 0)), track(inside));
};
export const inField = (q: V2): Float => smoothstep(FIELD_HALF - 0.6, FIELD_HALF, max(q.x.abs(), q.y.abs())).oneMinus();

// Slow variation across the field: x is soil (height and ripeness), y is finer clumping, z and w are spare.
// Two turned, unequal scales, so the pattern does not repeat within the field.
export const patches = (p: V2): V4 => fbm(p, 104).add(fbm(vec2(p.x.mul(0.8).sub(p.y.mul(0.6)), p.x.mul(0.6).add(p.y.mul(0.8))), 271)).mul(0.5).sub(0.5).mul(1.4).add(0.5);
// The share of a pixel taken up by wheel tracks, however small they are in it, so that lines stay whole from any height.
export const tracks = (q: V2): Float => {
  const share = (d: Float, w: Float) => { const at = d.abs().sub(0.95).abs(); return clamp(float(0.21).add(w.mul(0.5)).sub(at).div(w), 0, 1).mul(min(float(0.7).div(w), 1)); };  // a little more than their real width, as the crop beside them hides in shade
  const u = q.x.add(steered(q.y)).add(U.tramShift).toVar(), wide = (v: Float) => max(dFdx(v).abs().add(dFdy(v).abs()), 0.03), inside = float(FIELD_HALF - HEADLAND).sub(max(q.x.abs(), q.y.abs())).toVar();
  return max(share(fract(u.div(U.tramGap)).sub(0.5).mul(U.tramGap), wide(u)).mul(step(0, inside)), share(inside, wide(inside)));
};
// The same, for fragments seen from any height.
export const patchesMip = (p: V2): V4 => fbmMip(p, 104).add(fbmMip(vec2(p.x.mul(0.8).sub(p.y.mul(0.6)), p.x.mul(0.6).add(p.y.mul(0.8))), 271)).mul(0.5).sub(0.5).mul(1.4).add(0.5);
// Each pass of the seed drill came out a little thicker or thinner, which from the air shows as faint stripes.
export const drilled = (q: V2): Float => { const u = q.x.add(steered(q.y)).add(U.tramShift).div(U.tramGap).mul(4).toVar(), i = floor(u), e = smoothstep(0.42, 0.58, fract(u)), one = (k: Float) => hash(uint(k.add(4096))); return mix(one(i), one(i.add(1)), e).sub(0.5).mul(0.13).add(1); };
// Where real plants give way to their pictures, in ranges: sooner seen from above, where there is less of each plant to
// see, and much later seen from low down, where a flat picture cannot hide that it is flat. The edge is ragged, because an even one shows as a ring that follows the viewer about.
export const lastPlants = (rising: Float): Float => mix(U.last.x, U.last.y, smoothstep(0.12, 0.5, rising));
export const RAGGED = 0.25;  // the most it moves in or out, as a share
export const ragged = (p: V2, ranges: Float): Float => ranges.mul(clamp(fbm(p, 37).y.sub(0.5), -RAGGED, RAGGED).add(1));
export const pictured = (p: V2, ranges: Float, rising: Float): Float => { const last = lastPlants(rising); return smoothstep(last.mul(0.42), last.mul(0.78), ragged(p, ranges)); };

// The same moment for the sheet of pictures, but clump by clump and over a much longer way, so that no zoom passes it all at once.
export const closing = (p: V2, ranges: Float, rising: Float): Float => {
  const own = clamp(fbmMip(p, 5.3).x.mul(0.6).add(fbmMip(p, 1.7).z.mul(0.4)).sub(0.5).mul(2.2).add(0.5), 0, 1), t = clamp(ragged(p, ranges).div(lastPlants(rising)).sub(0.1).div(0.42), 0, 1);
  return smoothstep(own.sub(0.22), own.add(0.22), t.mul(1.44).sub(0.22));
};
// Unevenness of the crop at fixed sizes on the ground, from single tufts to patches several metres wide. Each size fades out as it
// becomes too small to see and none ever changes, so what is seen belongs to the field and moves with it. -1..1, evenly spread about 0.
// `px` is the size of a pixel on the ground. Naming the level to read is much cheaper than letting the sampler work it out.
export const speckAt = (q: V2, metres: Float, px: Float): V4 => texture(whiteTex, q.div(metres.mul(256))).level(max(log2(px.div(metres)).add(0.8), 0));
export const grain = (q: V2, px: Float): Float => {
  const at = (k: number, c: 'x' | 'y' | 'z' | 'w') => speckAt(vec2(q.x, q.y.mul(0.7)).add(k), U.tuft.mul(k), px)[c].sub(0.5);
  return at(1, 'x').add(at(3.3, 'z').mul(0.8)).add(at(11, 'w').mul(0.6)).add(at(37, 'y').mul(0.4)).mul(1.5);
};
// How high the top of the crop stands at one spot, as a share of its usual height: tufts, the dips between rows, and wheel tracks.
export const topsAt = (q: V2, px: Float, near: Float): Float => {
  const rows = cos(q.x.add(steered(q.y)).div(U.rowGap).mul(Math.PI * 2)).mul(0.5).sub(0.5).mul(U.rowDepth).mul(0.45);
  const tufts = speckAt(q, U.tuft.mul(0.4), px).x.sub(0.5).mul(0.42).add(speckAt(q, U.tuft.mul(1.9), px).y.sub(0.5).mul(0.34)).mul(U.rough.mul(0.4).add(0.6)).toVar();
  return tufts.add(rows.mul(near)).add(1).mul(mix(float(1), tramline(q.add(tufts.mul(0.35))).mul(0.62).add(0.38), near));
};

// The same for one row of stems seen from the side: `along` it, and `row` is its place on the field in tufts, so that
// it keeps its outline whichever rows round it are looked at.
export const rowTop = (along: Float, row: Float, px: Float): Float => {
  const read = (m: number, shift: number) => speckAt(vec2(along, hash(uint(row.add(65536.5 + shift))).mul(256).mul(U.tuft).mul(m)), U.tuft.mul(m), px);
  return read(0.4, 0).x.sub(0.5).mul(0.42).add(read(1.9, 131072).y.sub(0.5).mul(0.34)).mul(U.rough.mul(0.4).add(0.6)).add(1);
};

// The top of a crop is never level: it rolls with the soil and the wind, and low sun picks that out. A light multiplier.
const rollsOf = (read: (p: V2, m: number) => V4) => (p: V2): Float => {
  const top = (v: V2) => read(v, 43).x.add(read(vec2(v.y, v.x.negate()), 17).w.mul(0.45)), low = U.sunDir.y.max(0.12), d = U.sunDir.xz.div(max(length(U.sunDir.xz), 0.01)).mul(1.3);
  return clamp(top(p.sub(d)).sub(top(p.add(d))).mul(float(0.55).div(low.add(0.12))).mul(U.sunDir.y.max(0).mul(8).min(1)), -0.4, 0.45).add(1);
};
export const rolls = rollsOf(fbm), rollsMip = rollsOf(fbmMip);

// Lighter and darker streaks a few metres across, drawn out the way the field was drilled. Takes field coordinates.
// Two layers, a little askew, so that neither shows its repeat.
const clumpsOf = (read: (p: V2, m: number) => V4) => (q: V2): Float => read(vec2(q.x.add(q.y.mul(0.06)), q.y.mul(0.3)), 37).y.add(read(vec2(q.x.mul(0.97).sub(q.y.mul(0.1)), q.y.mul(0.45).add(q.x.mul(0.2))), 61).z).sub(1).mul(0.36).add(1);
export const clumps = clumpsOf(fbm), clumpsMip = clumpsOf(fbmMip);
export const cropTop = (pt: V4): Float => pt.x.sub(0.5).mul(0.42).add(pt.y.sub(0.5).mul(0.3)).add(1);


// Gusts: long warped fronts moving downwind with smaller eddies riding on them. Returns 0..about 1.
export const gustAt = (p: V2, eddies = true): Float => {
  const w = U.windDir, a = dot(p, w), b = p.y.mul(w.x).sub(p.x.mul(w.y)), t = U.time;
  const warp = fbm(p.sub(w.mul(t.mul(1.2))), 210).zw.sub(0.5);
  const front = fbm(vec2(a.sub(t.mul(5.5)), b.mul(0.55)).add(warp.mul(58)), 190).x;
  if (!eddies) return smoothstep(0.36, 0.8, front).mul(0.72).add(0.12);
  const eddy = fbm(p.sub(w.mul(t.mul(3.4))).add(warp.mul(21)), 47).y;
  return smoothstep(0.36, 0.8, front).mul(0.72).add(smoothstep(0.35, 0.85, eddy).mul(0.42));
};

// ---- Light -------------------------------------------------------------------------------------
export const cloudShade = (p: V2): Float => smoothstep(0.5, 0.66, fbm(p.add(vec2(U.time.mul(5), U.time.mul(2))), 1500).z).mul(U.clouds).mul(0.62).oneMinus();

// How much plant there is below a height, as a share of the full height: thin stems, then the dense layer of heads.
const below = (h: Float): Float => { const t = clamp(h.sub(0.6).div(0.35), 0, 1); return h.mul(0.7).add(t.mul(t).mul(0.21)).add(max(h.sub(0.95), 0).mul(1.2)); };
// Sunlight after passing through the crop between here and the sun. Each colour fades at its own rate, which is what
// turns light gold (or green) inside the stand. The field map holds the distance to the nearest edge, so the ray walks
// from edge to edge: straight across laid crop, and through standing crop adding up what it meets until it leaves by the
// top or a cut side. `top` is the crop's relative height here, `detail` 0..2 sets the number of steps, and `thick` is how
// dense the crop is just here, which keeps neighbouring plants from lighting up as one sheet.
export const sunThrough = (p: V2, y: Float, top: Float, detail: Detail = 0, thick: Float = float(1)): V3 => {
  const flat = max(length(U.sunDir.xz), 0.001), rise = max(U.sunDir.y, 0.035).div(flat).toVar(), dir = U.sunDir.xz.div(flat).toVar(), high = U.height.mul(top).toVar();
  const out = clamp(high.sub(y).div(rise), 0, 18).toVar(), gone = float(0).toVar(), depth = float(0).toVar(), under = below(y.div(high)).toVar(), steps = [5, 3, 2][detail];
  for (let i = 0; i < steps; i++) {
    const q = p.add(dir.mul(gone)).toVar(), f = field(q).toVar(), stands = fallen(f, float(0), float(0)).oneMinus().mul(detail === 2 ? 1 : tramline(toField(q)));  // tracks are too fine to follow from far off, where they would sparkle
    const next = i === steps - 1 ? out : min(gone.add(clamp(abs(f.w).mul(1.1), 0.22, 3)), out), upTo = below(y.add(next.mul(rise)).div(high)).toVar();
    depth.addAssign(upTo.sub(under).mul(stands)); under.assign(upTo); gone.assign(next);
  }
  return exp(U.sigma.mul(depth.mul(high).div(rise).mul(sqrt(rise.mul(rise).add(1))).mul(thick)).negate()).mul(cloudShade(p));
};

// How much sky a point sees. Standing crop darkens with depth, but light leaks in sideways from any cut edge, and
// laid crop darkens at the foot of the wall. The field map stores distance to every edge, so this needs no screen pass.
export const skySeen = (f: V4, y: Float, ease: Float, pile: Float): Float => {
  const depth = max(U.height.sub(y), 0).div(U.height), inside = exp(depth.mul(depth.mul(0.8).add(1.5)).negate());
  const leak = exp(min(f.w, 0).mul(1.5)).mul(reached(f, float(0))).mul(0.5);
  const floorLight = pile.mul(0.7).add(0.3).mul(mix(float(0.42), float(1), smoothstep(-0.1, 1.5, f.w.div(U.height))));
  return mix(float(1), mix(max(inside, leak), floorLight, ease), U.occlusion);
};

// One lighting model for every plant part. T runs along the fibre, n faces the viewer, leafy 0 = round stem, 1 = flat blade.
export interface PlantLight { albedo: V3; T: V3; n: V3; V: V3; sun: V3; sky: Float; leafy: Float; gloss?: Float; /** 0 for one plant close up, 1 where a pixel holds many: their highlights blur together. */ many?: Float | number }
export const lightPlant = ({ albedo, T, n, V, sun, sky, leafy, gloss = float(1), many: crowd = 0 }: PlantLight): V3 => {
  // Fixed numbers are blended here, not in the shader: Firefox refuses a shader with a `mix` of three plain numbers in it.
  const many = typeof crowd === 'number' ? float(crowd) : crowd, blend = (one: number, lots: number) => typeof crowd === 'number' ? float(one + (lots - one) * crowd) : mix(float(one), float(lots), crowd);
  const L = U.sunDir, TL = dot(T, L), TV = dot(T, V), across = sqrt(max(TL.mul(TL).oneMinus(), 0));
  const same = dot(normalize(L.sub(T.mul(TL)).add(1e-4)), normalize(V.sub(T.mul(TV)).add(1e-4))).mul(0.5).add(0.5);
  const nl = dot(n, L), towards = max(dot(V, L).negate(), 0), forward = towards.mul(towards).mul(towards);
  const direct = mix(across.mul(same.mul(0.72).add(0.28)).mul(0.85), clamp(nl.mul(0.72).add(0.28), 0, 1), leafy);
  // Light that went in the far side and came out this one: deeper in colour, strongest looking into the sun.
  const lum = dot(albedo, vec3(0.33)), deep = mix(albedo, albedo.mul(albedo).div(lum.add(0.04)), 0.45).mul(U.through).mul(0.95);
  const passed = deep.mul(mix(same.oneMinus().mul(0.4), clamp(nl.mul(-0.75).add(0.25), 0, 1), leafy)).mul(mix(forward.mul(1.5).add(0.5), forward.mul(0.35).add(0.4), many)).mul(U.glow);  // a crowd of plants scatters light every way, so its glow hardly depends on where you look from
  const H = normalize(L.add(V)), TH = dot(T, H), sheen = pow(sqrt(max(TH.mul(TH).oneMinus(), 0)), blend(60, 7)).mul(blend(0.3, 0.05)).mul(across).mul(gloss).mul(U.shine);
  // Light that has bounced between plants many times. It reaches much deeper than direct sun, and takes on their colour.
  const inner = deep.mul(pow(max(sun, vec3(1e-5)), vec3(0.3))).mul(mix(forward.mul(0.8).add(0.35), float(0.3), many)).mul(0.3).mul(U.glow);
  const bounce = U.sunCol.mul(max(L.y, 0).add(0.12)).mul(vec3(0.1, 0.075, 0.04)).mul(sky);
  return U.sunCol.mul(sun.mul(albedo.mul(direct).add(passed).add(mix(albedo, vec3(1), 0.4).mul(sheen))).add(inner)).add(albedo.mul(U.ambCol.mul(sky).add(bounce)));
};

// ---- Sky lookup --------------------------------------------------------------------------------
export const SKY_W = 64, SKY_H = 64;
export const skyTex = new THREE.DataTexture(new Uint16Array(SKY_W * SKY_H * 4), SKY_W, SKY_H, THREE.RGBAFormat, THREE.HalfFloatType);
skyTex.magFilter = skyTex.minFilter = THREE.LinearFilter;
// `spread` below 1 evens the light out round the compass.
export const skyColour = (dir: V3, spread: Float = float(1)): V3 => {
  const flat = dir.xz.div(max(length(dir.xz), 0.0001)), az = acos(clamp(dot(flat, U.skySun).mul(spread), -1, 1)).div(Math.PI);
  return texture(skyTex, vec2(az.mul((SKY_W - 1) / SKY_W).add(0.5 / SKY_W), sqrt(max(dir.y, 0)).mul((SKY_H - 1) / SKY_H).add(0.5 / SKY_H))).level(0 as never).rgb;
};
// Haze thins slowly with height. Mist lies in the low ground and thins fast, so hills and tree tops stand clear of it.
export const withHaze = (c: V3, ray: V3, dist: Float, y: Float): V3 => {
  const d = normalize(ray), low = exp(max(y, 0).mul(-0.012)).mul(0.6).add(0.4), deep = 11, drop = U.eye.y.sub(y);
  const here = exp(max(y, -4).div(-deep)), between = select(abs(drop).lessThan(0.5), here, here.sub(exp(max(U.eye.y, -4).div(-deep))).mul(deep).div(drop));
  const veil = dist.mul(U.haze).mul(low).add(max(dist.sub(12), 0).mul(U.mist).mul(between));
  // The glow round a low sun belongs to the far air. Looking down through a little of it, compass directions crowd together and it would stand there like a wall.
  return mix(skyColour(vec3(d.x, max(d.y, 0.012), d.z), smoothstep(0.03, 0.42, d.y.negate()).mul(0.85).oneMinus()), c, exp(veil.negate()));
};
// Vector field view: hue is the lay direction, bands are the fall time.
export const fieldColour = (f: V4): V3 => {
  const hue = vec3(f.x, f.x.mul(-0.5).add(f.y.mul(0.866)), f.x.mul(-0.5).sub(f.y.mul(0.866))).mul(0.5).add(0.5);
  const band = smoothstep(0.42, 0.5, fract(f.z.mul(16)).sub(0.5).abs()).mul(0.5).oneMinus();
  return mix(vec3(0.03, 0.035, 0.05), hue.mul(hue).mul(band).mul(1.6), smoothstep(-0.04, 0.04, f.w));
};
