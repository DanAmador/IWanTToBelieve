// The formation as a vector field. No graphics dependency.
// Four numbers per texel: [lay x, lay z, fall time 0..1, signed distance to the edge in metres (+ = flattened)].
// The crop, the ground and the shadows read this and nothing else about the formation.
import type { ArcShape, BakedMap, CircleShape, Formation, Grid, Item, Lay, Pair, Part, PathShape, PolygonShape, RingShape, Shape } from './types';

/** At a point: signed distance to the edge, place in the falling order 0..1, angle round the centre, and direction along the line.
 *  Samplers return null well outside the shape, which is most of the map for a thin ring. */
interface Hit { sd: number; u: number; ang: number; run: number }
/** A shape ready to sample: the box it fits in [left, top, right, bottom], and a lookup, both relative to its centre. */
interface Sampler { box: Box; at(x: number, z: number): Hit | null }
type Box = [number, number, number, number];
/** When a part starts and stops falling. */
interface Times { t0: number; t1: number }

const TAU = Math.PI * 2, MARGIN = 3;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const square = (r: number): Box => [-r, -r, r, r];
const around = (pts: Pair[], by = 0): Box => { const x = pts.map(p => p[0]), z = pts.map(p => p[1]); return [Math.min(...x) - by, Math.min(...z) - by, Math.max(...x) + by, Math.max(...z) + by]; };
const shapes = {
  circle: (p: CircleShape): Sampler => ({
    box: square(p.radius),
    at(x, z) {
      const d = Math.sqrt(x * x + z * z); if (d - p.radius > MARGIN) return null;
      return { sd: p.radius - d, u: clamp(d / p.radius, 0, 1), ang: Math.atan2(z, x), run: Math.atan2(z, x) + TAU / 4 };
    },
  }),
  ring: (p: RingShape & { lay?: Lay }): Sampler => ({
    box: square(p.radius + p.width / 2),
    at(x, z) {
      const d = Math.sqrt(x * x + z * z); if (Math.abs(d - p.radius) - p.width / 2 > MARGIN) return null;
      const ang = Math.atan2(z, x), way = p.lay && 'turn' in p.lay ? (p.lay.turn < 0 ? -1 : 1) : p.way ?? 1, u = ((way * (ang - (p.from ?? 0) * TAU / 360) / TAU) % 1 + 1) % 1; // once around, the way the crop lies
      return { sd: p.width / 2 - Math.abs(d - p.radius), u, ang, run: ang + TAU / 4 };
    },
  }),
  arc: (p: ArcShape): Sampler => {
    const from = p.from * TAU / 360, sweep = p.sweep * TAU / 360, way = Math.sign(sweep) || 1, span = Math.abs(sweep);
    return {
      box: square(p.radius + p.width / 2),
      at(x, z) {
        const d = Math.sqrt(x * x + z * z); if (Math.abs(d - p.radius) - p.width / 2 > MARGIN) return null;
        const ang = Math.atan2(z, x);
        let a = ((((ang - from) * way) / TAU % 1) + 1) % 1 * TAU; if (a > span + (TAU - span) / 2) a -= TAU; // nearest end, before or after
        const band = p.width / 2 - Math.abs(d - p.radius), ends = Math.min(a, span - a) * d;
        return { sd: Math.min(band, ends), u: clamp(a / span, 0, 1), ang, run: ang + way * TAU / 4 };
      },
    };
  },
  path: (p: PathShape): Sampler => {
    const segs = p.points.slice(1).map((b, i) => { const a = p.points[i], dx = b[0] - a[0], dz = b[1] - a[1]; return { a, dx, dz, len: Math.hypot(dx, dz) || 1e-6, before: 0 }; });
    let total = 0; for (const s of segs) { s.before = total; total += s.len; }
    return {
      box: around(p.points, p.width / 2),
      at(x, z) {
        let best = Infinity, u = 0, run = 0;
        for (const s of segs) {
          const px = x - s.a[0], pz = z - s.a[1], t = clamp((px * s.dx + pz * s.dz) / (s.len * s.len), 0, 1), ex = px - t * s.dx, ez = pz - t * s.dz, d = ex * ex + ez * ez;
          if (d < best) { best = d; u = (s.before + t * s.len) / total; run = Math.atan2(s.dz, s.dx); }
        }
        const sd = p.width / 2 - Math.sqrt(best); return sd < -MARGIN ? null : { sd, u, ang: Math.atan2(z, x), run };
      },
    };
  },
  polygon: (p: PolygonShape): Sampler => {
    const n = p.points.length, edges = p.points.map((b, i) => { const a = p.points[(i + n - 1) % n], dx = b[0] - a[0], dz = b[1] - a[1]; return { ax: a[0], az: a[1], bz: b[1], dx, dz, inv: 1 / (dx * dx + dz * dz || 1e-9), slope: dx / dz }; }), mx = p.points.reduce((s, q) => s + q[0], 0) / n, mz = p.points.reduce((s, q) => s + q[1], 0) / n;
    const c = Math.cos((p.across ?? 0) * TAU / 360), s = Math.sin((p.across ?? 0) * TAU / 360), along = p.points.map(q => q[0] * c + q[1] * s), lo = Math.min(...along), hi = Math.max(...along);
    const reach = Math.max(...p.points.map(q => Math.hypot(q[0] - mx, q[1] - mz)));
    return {
      box: around(p.points),
      at(x, z) {
        let best = Infinity, inside = false;
        for (let i = 0; i < n; i++) {
          const { ax, az, bz, dx, dz, inv, slope } = edges[i], px = x - ax, pz = z - az; let t = (px * dx + pz * dz) * inv; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = px - t * dx, ez = pz - t * dz, d = ex * ex + ez * ez; if (d < best) best = d;
          if (az > z !== bz > z && px < pz * slope) inside = !inside;
        }
        best = Math.sqrt(best); if (!inside && best > MARGIN) return null;
        const ang = Math.atan2(z - mz, x - mx);
        return { sd: inside ? best : -best, u: clamp(p.across === undefined ? Math.hypot(x - mx, z - mz) / reach : (x * c + z * s - lo) / (hi - lo || 1), 0, 1), ang, run: ang + TAU / 4 };
      },
    };
  },
};

const outline = (pts: Pair[]) => Math.abs(pts.reduce((s, [x, z], i) => { const [a, b] = pts[(i + 1) % pts.length]; return s + x * b - a * z; }, 0)) / 2;
export const areaOf = (p: Shape): number => p.shape === 'circle' ? Math.PI * p.radius ** 2 : p.shape === 'ring' ? TAU * p.radius * p.width : p.shape === 'arc' ? Math.abs(p.sweep) * TAU / 360 * p.radius * p.width
  : p.shape === 'path' ? p.width * p.points.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p.points[i][0], q[1] - p.points[i][1]), 0) : outline(p.points);
/** How long a part takes when the recipe does not say: longer for more crop, though not in full proportion, so small parts still show. */
const secondsFor = (p: Shape) => Math.max(0.3, 0.32 * areaOf(p) ** 0.6);

// ---- From a recipe to the map --------------------------------------------------------------------
// Recipes are drawn as seen from above with y up the page. The map has z down it, so placing a part turns it by `turn`
// degrees and then flips it, which also swaps clockwise and anticlockwise.
const turned = (deg: number) => (p: Part): Part => move(p, ([x, y]) => { const c = Math.cos(deg * TAU / 360), s = Math.sin(deg * TAU / 360); return [x * c - y * s, x * s + y * c]; }, a => a + deg, 1);
const mirrored = (deg: number) => (p: Part): Part => move(p, ([x, y]) => { const c = Math.cos(2 * deg * TAU / 360), s = Math.sin(2 * deg * TAU / 360); return [x * c + y * s, x * s - y * c]; }, a => 2 * deg - a, -1);
function move(p: Part, pt: (q: Pair) => Pair, deg: (a: number) => number, sense: 1 | -1): Part {
  const q = { ...p } as Part; if (q.at) q.at = pt(q.at);
  if (q.shape === 'ring') q.from = deg(q.from ?? 0);
  if (q.shape === 'arc') { q.from = deg(q.from); q.sweep *= sense; }
  if (q.shape === 'path' || q.shape === 'polygon') q.points = q.points.map(pt);
  if (q.shape === 'polygon' && q.across !== undefined) q.across = deg(q.across);
  if (q.action !== 'stand') {
    const l = q.lay;
    // A ring is always drawn anticlockwise and an arc carries its own direction, so an arc's or path's `along` stays as it is.
    if (q.shape === 'ring') q.way = ((q.way ?? 1) * sense) as 1 | -1;
    q.lay = l.type === 'swirl' ? { ...l, turn: l.turn * sense } : l.type === 'fixed' ? { ...l, angle: deg(l.angle) } : l.type === 'along' && q.shape !== 'arc' && q.shape !== 'path' ? { ...l, turn: l.turn * sense } : l;
  }
  return q;
}
/** Write out every group. Copies keep the timing of the part they copy, so they form together. */
export function expand(items: Item[]): Part[] {
  const out: Part[] = [];
  for (const item of items) {
    if (!('parts' in item)) { out.push(item); continue; }
    const one = settle(expand(item.parts)), end = item.start ?? Math.max(0, ...out.length ? settle(out).map(p => p.action === 'stand' ? 0 : p.start! + p.seconds!) : [0]);
    const copies: ((p: Part) => Part)[] = item.mirror !== undefined ? [p => p, mirrored(item.mirror)] : Array.from({ length: item.turns ?? 1 }, (_, i) => turned(i * 360 / (item.turns ?? 1)));
    for (const p of one) for (const copy of copies) { const q = copy(p); out.push(q.action === 'stand' ? q : { ...q, start: end + q.start! }); }
  }
  return out;
}
/** Give every part its start and length in seconds. */
function settle(parts: Part[]): Part[] {
  let end = 0;
  return parts.map(p => {
    if (p.action === 'stand') return p;
    const seconds = p.seconds ?? secondsFor(p), start = p.start ?? (p.with ? Math.max(0, end - p.with * seconds) : end);
    end = Math.max(end, start + seconds); return { ...p, seconds, start };
  });
}
/** A recipe's parts on the map, turned by `turn` degrees. */
export const place = (items: Item[], turn = 0): Part[] => expand(items).map(turned(turn)).map(mirrored(0));

// Lay direction. swirl: turn +1/-1, `out` degrees that stems lean away from pure rotation.
function layDirection(lay: Lay, ang: number, run: number): Pair {
  if (lay.type === 'along') { const a = lay.turn < 0 ? run + Math.PI : run; return [Math.cos(a), Math.sin(a)]; }
  if (lay.type === 'fixed') { const a = lay.angle * TAU / 360; return [Math.cos(a), Math.sin(a)]; }
  const base = lay.type === 'radial' ? 0 : lay.turn * (90 - (lay.out ?? 0)) * TAU / 360;
  return [Math.cos(ang + base), Math.sin(ang + base)];
}

export function schedule(parts: Part[]): (Part & Times)[] {
  const timed = settle(parts), end = Math.max(...timed.map(p => p.action === 'stand' ? 0 : p.start! + p.seconds!)) || 1;
  return timed.map(p => p.action === 'stand' ? { ...p, t0: 0, t1: 0 } : { ...p, t0: p.start! / end, t1: (p.start! + p.seconds!) / end });
}

/** Texels along one side of a map: 5 cm each where that fits, which is finer than the plants are spaced. */
export const resFor = (size: number) => Math.min(2048, Math.ceil(size / 0.05 / 64) * 64);

export function bakeField(parts: Part[], { size, res }: Grid): Float32Array {
  const out = new Float32Array(res * res * 4);
  for (let i = 0; i < out.length; i += 4) { out[i] = 1; out[i + 2] = 1; out[i + 3] = -8; }
  const texel = size / res;
  for (const p of schedule(parts)) {
    const s = (shapes[p.shape] as (p: Shape) => Sampler)(p), [cx, cz] = p.at ?? [0, 0], [left, top, right, bottom] = s.box;
    const lo = (v: number) => clamp(Math.floor((v - MARGIN + size / 2) / texel), 0, res - 1);
    const hi = (v: number) => clamp(Math.ceil((v + MARGIN + size / 2) / texel), 0, res - 1);
    for (let j = lo(cz + top), last = hi(cz + bottom); j <= last; j++) for (let i = lo(cx + left), end = hi(cx + right); i <= end; i++) {
      const x = (i + 0.5) * texel - size / 2 - cx, z = (j + 0.5) * texel - size / 2 - cz;
      // Most points beside a shape are nearer to an edge drawn earlier. How far off its box is settles that without measuring.
      const k = (j * res + i) * 4, cur = out[k + 3], ox = Math.max(left - x, x - right, 0), oz = Math.max(top - z, z - bottom, 0), off = ox * ox + oz * oz;
      if (off > 0 && (p.action === 'stand' ? cur <= 0 || off >= cur * cur : cur >= 0 || off >= cur * cur)) continue;
      const q = s.at(x, z); if (!q) continue;
      if (p.action === 'stand') { out[k + 3] = Math.min(cur, -q.sd); continue; }
      const t = p.t0 + q.u * (p.t1 - p.t0);
      // Already-fallen crop keeps its lay. Outside every shape, extend the nearest one so filtering stays clean.
      const wins = q.sd > 0 ? (cur <= 0 || t < out[k + 2]) : (cur <= 0 && q.sd > cur);
      if (wins) { const d = layDirection(p.lay, q.ang, q.run); out[k] = d[0]; out[k + 1] = d[1]; out[k + 2] = t; }
      out[k + 3] = Math.max(cur, q.sd);
    }
  }
  return out;
}

export function sampleField(data: Float32Array, { size, res }: Grid, x: number, z: number): number[] {
  const i = clamp(Math.floor((x / size + 0.5) * res), 0, res - 1), j = clamp(Math.floor((z / size + 0.5) * res), 0, res - 1);
  return Array.from(data.subarray((j * res + i) * 4, (j * res + i) * 4 + 4));
}

// Half-precision floats, as the GPU wants them. Values here are small, so there is no need to handle infinities.
const f32 = new Float32Array(1), bits = new Uint32Array(f32.buffer);
export function toHalf(v: number): number {
  f32[0] = v; const b = bits[0], sign = b >>> 16 & 0x8000, e = (b >>> 23 & 255) - 112, m = b & 0x7fffff;
  return e <= 0 ? (e < -10 ? sign : sign | ((m | 0x800000) >> (14 - e))) : sign | (e << 10) + (m >> 13) + (m >> 12 & 1);
}
/** Cells along one side of the small plan on the dial. */
export const PLAN_N = 220;
/** Everything the page needs of a formation: the map for the GPU, and [fall time, signed distance] per cell for the dial. */
export function bakeMap(f: Formation): BakedMap {
  const grid = { size: f.size, res: resFor(f.size) }, d = bakeField(f.parts(), grid), n = PLAN_N, plan = new Float32Array(n * n * 2), texels = new Uint16Array(d.length);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const s = sampleField(d, grid, (i / n - 0.5) * f.plan, (j / n - 0.5) * f.plan); plan[(j * n + i) * 2] = s[2]; plan[(j * n + i) * 2 + 1] = s[3]; }
  for (let i = 0; i < d.length; i++) texels[i] = toHalf(d[i]);
  return { res: grid.res, texels, plan };
}
