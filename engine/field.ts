// The formation as a vector field. No graphics dependency.
// Four numbers per texel: [lay x, lay z, fall time 0..1, signed distance to the edge in metres (+ = flattened)].
// The crop, the ground and the shadows read this and nothing else about the formation.
import type { CircleShape, Formation, FormationId, Grid, Lay, Pair, Part, RingShape, Shape, Steps } from './types';

/** At a point: signed distance to the edge, place in the falling order 0..1, angle round the centre. */
interface Hit { sd: number; u: number; ang: number }
/** A shape ready to sample: its outer radius, and a lookup relative to its centre. */
interface Sampler { r: number; at(x: number, z: number): Hit }
/** When a part starts and stops falling. */
interface Times { t0: number; t1: number }

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const shapes = {
  circle: (p: CircleShape): Sampler => ({
    r: p.radius,
    at(x, z) {
      const d = Math.hypot(x, z);
      return { sd: p.radius - d, u: clamp(d / p.radius, 0, 1), ang: Math.atan2(z, x) };
    },
  }),
  ring: (p: RingShape): Sampler => ({
    r: p.radius + p.width / 2,
    at(x, z) {
      const d = Math.hypot(x, z), ang = Math.atan2(z, x);
      const u = (((ang - (p.from ?? 0) * TAU / 360) / TAU) % 1 + 1) % 1; // runs once around
      return { sd: p.width / 2 - Math.abs(d - p.radius), u, ang };
    },
  }),
};

// Lay direction. swirl: turn +1/-1, `out` degrees that stems lean away from pure rotation.
function layDirection(lay: Lay, ang: number): Pair {
  if (lay.type === 'fixed') { const a = lay.angle * TAU / 360; return [Math.cos(a), Math.sin(a)]; }
  const base = lay.type === 'radial' ? 0 : lay.turn * (90 - (lay.out ?? 0)) * TAU / 360;
  return [Math.cos(ang + base), Math.sin(ang + base)];
}

export function schedule(parts: Part[]): (Part & Times)[] {
  let end = 0;
  const timed = parts.map(p => {
    if (p.action === 'stand') return { ...p, t0: 0, t1: 0 };
    const start = p.start !== undefined ? p.start : p.with ? Math.max(0, end - p.with * p.seconds) : end;
    end = Math.max(end, start + p.seconds);
    return { ...p, t0: start, t1: start + p.seconds };
  });
  return timed.map(p => ({ ...p, t0: p.t0 / (end || 1), t1: p.t1 / (end || 1) }));
}

// Run a paused job to the end now.
export const finish = <T>(steps: Steps<T>): T => { let r: IteratorResult<void, T>; do r = steps.next(); while (!r.done); return r.value; };
export const bakeField = (parts: Part[], grid: Grid) => finish(bakeSteps(parts, grid));
// The same work in small steps, so it can be spread over many frames.
export function* bakeSteps(parts: Part[], { size, res }: Grid): Steps<Float32Array> {
  const out = new Float32Array(res * res * 4);
  for (let i = 0; i < out.length; i += 4) { out[i] = 1; out[i + 2] = 1; out[i + 3] = -8; if (i % 1048576 === 0) yield; }
  const texel = size / res, margin = 3;
  for (const p of schedule(parts)) {
    const s = (shapes[p.shape] as (p: Shape) => Sampler)(p), [cx, cz] = p.at ?? [0, 0], R = s.r + margin;
    const lo = (v: number) => clamp(Math.floor((v - R + size / 2) / texel), 0, res - 1);
    const hi = (v: number) => clamp(Math.ceil((v + R + size / 2) / texel), 0, res - 1);
    for (let j = lo(cz); j <= hi(cz); j++) { if (j % 24 === 0) yield; for (let i = lo(cx); i <= hi(cx); i++) {
      const x = (i + 0.5) * texel - size / 2 - cx, z = (j + 0.5) * texel - size / 2 - cz;
      const k = (j * res + i) * 4, q = s.at(x, z), cur = out[k + 3];
      if (p.action === 'stand') { out[k + 3] = Math.min(cur, -q.sd); continue; }
      const t = p.t0 + q.u * (p.t1 - p.t0);
      // Already-fallen crop keeps its lay. Outside every shape, extend the nearest one so filtering stays clean.
      const wins = q.sd > 0 ? (cur <= 0 || t < out[k + 2]) : (cur <= 0 && q.sd > cur);
      if (wins) { const d = layDirection(p.lay, q.ang); out[k] = d[0]; out[k + 1] = d[1]; out[k + 2] = t; }
      out[k + 3] = Math.max(cur, q.sd);
    } }
  }
  return out;
}

export function sampleField(data: Float32Array, { size, res }: Grid, x: number, z: number): number[] {
  const i = clamp(Math.floor((x / size + 0.5) * res), 0, res - 1), j = clamp(Math.floor((z / size + 0.5) * res), 0, res - 1);
  return Array.from(data.subarray((j * res + i) * 4, (j * res + i) * 4 + 4));
}

// A quintuplet: the classic large circle with a ring and four satellites sitting on it.
const satellite = (deg: number, turn: number): Part => ({ shape: 'circle', radius: 3.4, at: [20.4 * Math.cos(deg * TAU / 360), 20.4 * Math.sin(deg * TAU / 360)], seconds: 3, with: 0.45, lay: { type: 'swirl', turn, out: 18 } });
export const QUINTUPLET: Part[] = [
  { shape: 'circle', radius: 13, seconds: 11, lay: { type: 'swirl', turn: 1, out: 24 } },
  { shape: 'ring', radius: 20.4, width: 1.2, seconds: 7, from: 200, lay: { type: 'swirl', turn: -1, out: 0 } },
  satellite(20, 1), satellite(110, -1), satellite(200, 1), satellite(290, -1),
];

// A stand-in at the scale of Milk Hill 2001: six arms, 409 circles, 244 m across. The layout is invented, not measured.
export function galaxy(): Part[] {
  const parts: Part[] = [{ shape: 'circle', radius: 9.5, seconds: 5, start: 0, lay: { type: 'swirl', turn: 1, out: 20 } }], flanks = [2, 4, 4, 4, 6, 6, 6, 6, 6, 4, 4, 2, 1];
  const spine = (k: number, arm: number): Pair => { const r = 17.5 + 102.5 * k / 12, a = arm * TAU / 6 + 1.85 * (k / 12) ** 0.85; return [r * Math.cos(a), r * Math.sin(a)]; };
  for (let arm = 0; arm < 6; arm++) flanks.forEach((n, k) => {
    const at = spine(k, arm), a = spine(k - 0.01 > 0 ? k - 0.01 : 0, arm), b = spine(k + 0.01, arm), len = Math.hypot(b[0] - a[0], b[1] - a[1]), side = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    const R = 1.7 + 4.1 * Math.sin(Math.PI * (k + 0.8) / 13.6) ** 1.1, start = 3 + k * 2.3, circle = (radius: number, at: Pair, start: number, turn: number) => parts.push({ shape: 'circle', radius, at, start, seconds: 0.7 + radius * 0.45, lay: { type: 'swirl', turn, out: 16 } });
    circle(R, at, start, k % 2 ? -1 : 1);
    for (const s of n === 1 ? [1] : [1, -1]) for (let i = 0, d = R; i < Math.ceil(n / 2); i++) { const r = R * [0.42, 0.24, 0.14][i]; d += r + 0.55; circle(r, [at[0] + side[0] * d * s, at[1] + side[1] * d * s], start + 1.6 + i * 0.7, s); d += r; }
  });
  return parts;
}
export const FORMATIONS: Record<FormationId, Formation> = {
  quintuplet: { name: 'Five circles', size: 64, seconds: 24, parts: () => QUINTUPLET, plan: 50, air: { yaw: 1.3, pitch: 0.3, dist: 62, x: 0, z: 0 }, walk: { x: 21.5, z: 10, yaw: 1.2, pitch: -0.13 } },
  galaxy: { name: 'Galaxy', size: 256, seconds: 40, parts: galaxy, plan: 252, air: { yaw: 2.75, pitch: 0.66, dist: 262, x: 0, z: 0 }, walk: { x: 8, z: -5, yaw: 1.9, pitch: -0.1 } },
};
