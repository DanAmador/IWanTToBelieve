// The formation as a vector field. No graphics dependency.
// Four numbers per texel: [lay x, lay z, fall time 0..1, signed distance to the edge in metres (+ = flattened)].
// The crop, the ground and the shadows read this and nothing else about the formation.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const shapes = {
  circle: p => ({
    r: p.radius,
    at(x, z) {
      const d = Math.hypot(x, z);
      return { sd: p.radius - d, u: clamp(d / p.radius, 0, 1), ang: Math.atan2(z, x) };
    },
  }),
  ring: p => ({
    r: p.radius + p.width / 2,
    at(x, z) {
      const d = Math.hypot(x, z), ang = Math.atan2(z, x);
      const u = (((ang - (p.from ?? 0) * TAU / 360) / TAU) % 1 + 1) % 1; // runs once around
      return { sd: p.width / 2 - Math.abs(d - p.radius), u, ang };
    },
  }),
};

// Lay direction. swirl: turn +1/-1, `out` degrees that stems lean away from pure rotation.
function layDirection(lay, ang) {
  if (lay.type === 'fixed') { const a = lay.angle * TAU / 360; return [Math.cos(a), Math.sin(a)]; }
  const base = lay.type === 'radial' ? 0 : lay.turn * (90 - (lay.out ?? 0)) * TAU / 360;
  return [Math.cos(ang + base), Math.sin(ang + base)];
}

export function schedule(parts) {
  let end = 0;
  const timed = parts.map(p => {
    if (p.action === 'stand') return { ...p, t0: 0, t1: 0 };
    const start = p.with ? Math.max(0, end - p.with * p.seconds) : end;
    end = Math.max(end, start + p.seconds);
    return { ...p, t0: start, t1: start + p.seconds };
  });
  return timed.map(p => ({ ...p, t0: p.t0 / (end || 1), t1: p.t1 / (end || 1) }));
}

export function bakeField(parts, { size, res }) {
  const out = new Float32Array(res * res * 4);
  for (let i = 0; i < out.length; i += 4) { out[i] = 1; out[i + 2] = 1; out[i + 3] = -8; }
  const texel = size / res, margin = 3;
  for (const p of schedule(parts)) {
    const s = shapes[p.shape](p), [cx, cz] = p.at ?? [0, 0], R = s.r + margin;
    const lo = v => clamp(Math.floor((v - R + size / 2) / texel), 0, res - 1);
    const hi = v => clamp(Math.ceil((v + R + size / 2) / texel), 0, res - 1);
    for (let j = lo(cz); j <= hi(cz); j++) for (let i = lo(cx); i <= hi(cx); i++) {
      const x = (i + 0.5) * texel - size / 2 - cx, z = (j + 0.5) * texel - size / 2 - cz;
      const k = (j * res + i) * 4, q = s.at(x, z), cur = out[k + 3];
      if (p.action === 'stand') { out[k + 3] = Math.min(cur, -q.sd); continue; }
      const t = p.t0 + q.u * (p.t1 - p.t0);
      // Already-fallen crop keeps its lay. Outside every shape, extend the nearest one so filtering stays clean.
      const wins = q.sd > 0 ? (cur <= 0 || t < out[k + 2]) : (cur <= 0 && q.sd > cur);
      if (wins) { const d = layDirection(p.lay, q.ang); out[k] = d[0]; out[k + 1] = d[1]; out[k + 2] = t; }
      out[k + 3] = Math.max(cur, q.sd);
    }
  }
  return out;
}

export function sampleField(data, { size, res }, x, z) {
  const i = clamp(Math.floor((x / size + 0.5) * res), 0, res - 1), j = clamp(Math.floor((z / size + 0.5) * res), 0, res - 1);
  return Array.from(data.subarray((j * res + i) * 4, (j * res + i) * 4 + 4));
}

// Test formation: a quintuplet, the classic large circle with a ring and four satellites sitting on it.
const satellite = (deg, turn) => ({ shape: 'circle', radius: 3.4, at: [20.4 * Math.cos(deg * TAU / 360), 20.4 * Math.sin(deg * TAU / 360)], seconds: 3, with: 0.45, lay: { type: 'swirl', turn, out: 18 } });
export const TEST_CIRCLE = [
  { shape: 'circle', radius: 13, seconds: 11, lay: { type: 'swirl', turn: 1, out: 24 } },
  { shape: 'ring', radius: 20.4, width: 1.2, seconds: 7, from: 200, lay: { type: 'swirl', turn: -1, out: 0 } },
  satellite(20, 1), satellite(110, -1), satellite(200, 1), satellite(290, -1),
];
