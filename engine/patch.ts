// Pictures of a small patch of each crop from many directions, which stand in for the plants once they are too far away
// to draw one by one. Drawn on the CPU from the same ribbons as the real plants, so both have the same look and colour.
// No graphics dependency, so it can run in a worker and in tests.
//
// A picture is not of the plants from the side but of the plane PLANE of the way up the crop: each texel holds what the
// line of sight through that point meets below it (or above). Tiled over the field, that is what a viewer sees from there.
// Texels are not colours, because sun and ripeness change. They say what was met:
//   r  how much of it is the crown, the part that colours a field from above: ears, tassels or flowers
//   g  how much of it is leaf (the rest is stem)
//   b  how high up it is, stored as visibility(height) so that averaging texels averages their light
//   a  how light or dark that plant is, 0.5 = usual
import type { CropSpec, Pair, PartName, Ribbon } from './types';

/** Sines of the angles above the horizon the pictures are taken from, and how many are taken around the compass. */
export const RISE = [0.16, 0.42, 0.74, 0.98], ROUND = 8, LAYERS = RISE.length * ROUND;
/** Height of the picture plane and depth of the visibility scale, as shares of crop height and per crop height. */
export const PLANE = 0.9, DEEP = 3.2, TOP = 1.3;
export const visibility = (h: number) => Math.exp(-DEEP * Math.max(0, TOP - h));
/** The share of seeds in a row crop that never came up. */
export const GAPS = 0.06;
export interface Patch { size: number; metres: Pair; texels: Uint8Array }

// The plants are never drawn thinner than about half a pixel, and these take over at some 27 m times the crop's reach,
// so what is thinner than that is widened here by as much. Otherwise ears and tassels would vanish at the hand-over.
// Rows and meadow get less of it: seen from low down, wide tassels and seed heads hide the leaves and turn the whole field brown.
const THIN = 0.0086
/** Crown, leaf. */
const KIND: Record<PartName, Pair> = { stem: [0, 0], head: [1, 0], awn: [1, 0], petal: [1, 0], leaf: [0, 1] };

/** Size and width in metres of a set coarse enough to draw in a blink. Crops in rows have few plants, and need more than one row. */
export const quick = (crop: CropSpec): Pair => crop.jitter < 1 ? [48, 2.2] : [24, 0.9];

/** `size` is texels along one side. Each is found from 2 x 2 samples. */
export function bakePatch(crop: CropSpec, size = 192, wide = crop.height * 1.6 + 1.6): Patch {
  const nx = Math.max(2, Math.round(wide / crop.spacing[0] / 2) * 2), nz = Math.max(2, Math.round(wide / crop.spacing[1] / 2) * 2), n = size * 2;
  const W = nx * crop.spacing[0], D = nz * crop.spacing[1], perX = n / W, perZ = n / D, cell = Math.min(1 / perX, 1 / perZ), H = crop.height, rows = crop.jitter < 1;
  let state = 48271; const rnd = () => (state = (state * 48271) % 2147483647) / 2147483647;
  // Every plant once: the ribbons as chains of points with a half width, in metres.
  const thin = Math.min(THIN * crop.reach, rows ? 0.0045 : crop.blooms ? 0.0075 : 0.012), chains: number[][] = [], ribbons: Ribbon[] = crop.ribbons(1);
  for (let i = 0; i < nx * nz; i++) {
    const h1 = rnd(), h2 = rnd(), h3 = rnd(), h4 = rnd(), h5 = rnd(), h6 = rnd();
    if (rows && h6 < GAPS) continue;
    const x = (i % nx + (rows ? (h1 - 0.5) * crop.jitter : h1 - 0.5)) * crop.spacing[0], z = ((i / nx | 0) + (h2 - 0.5)) * crop.spacing[1];
    const len = H * (1 + (h5 - 0.5) * crop.vary * 1.4), a0 = h2 * 6.283, far = (h3 * 0.2 + 0.03) * (crop.nod ? 1 : 0.7), bx = Math.cos(a0) * far + 0.05, bz = Math.sin(a0) * far + 0.03;
    const theta = Math.max(Math.hypot(bx, bz), 0.002), Dx = bx / theta, Dz = bz / theta, droop = (h1 * 0.07 + 0.018) * crop.nod, tone = h1 * 0.5 + 0.74, blooming = !crop.blooms || h6 < crop.blooms;
    for (const r of ribbons) {
      if (crop.blooms && r.part === 'petal') continue;  // scattered flowers are tinted in later
      const [crown, leaf] = KIND[r.part], out: number[] = [crown, leaf, tone * (r.part === 'awn' ? 1.22 : 1)];
      const spin = (rows ? (h2 - 0.5) * 1.3 + 0.35 : h2 * 6.283) + r.az * Math.PI / 180 + (h4 - 0.5) * 0.5, el = r.el * Math.PI / 180, ce = Math.cos(el), se = Math.sin(el), big = len * r.len * (h6 * 0.4 + 0.8);
      const steps = r.len ? 5 : 3;
      for (let k = 0; k < r.pts.length - 1; k++) for (let t = k ? 1 : 0; t <= steps; t++) {
        const f = t / steps, [s0, w0, q0 = 0] = r.pts[k], [s1, w1, q1 = 0] = r.pts[k + 1], s = s0 + (s1 - s0) * f, w = w0 + (w1 - w0) * f, q = q0 + (q1 - q0) * f;
        const a = s * theta, top = Math.max(s - 0.8, 0) / 0.2, nod = top * top * droop, across = (1 - Math.cos(a)) / theta + nod, up = Math.sin(a) / theta - nod * 0.6;
        let px = x + Dx * across * len, py = up * len, pz = z + Dz * across * len;
        if (r.len) { const tx = Dx * Math.sin(a), ty = Math.cos(a), tz = Dz * Math.sin(a); px += (Math.cos(spin) * ce + tx * se) * q * big; py += (ty * se * q - r.droop * q * q) * big; pz += (Math.sin(spin) * ce + tz * se) * q * big; }
        out.push(px, Math.max(py, 0.01), pz, Math.max(w, r.part === 'awn' ? thin * 0.6 : thin));
      }
      if (blooming || crown === 0 || r.part === 'head') chains.push(out);
    }
  }
  const texels = new Uint8Array(size * size * 4 * LAYERS), high = new Float32Array(n * n), what = new Uint32Array(n * n);
  const wrapX = (v: number) => { const i = Math.floor(v * perX) % n; return i < 0 ? i + n : i; }, wrapZ = (v: number) => { const i = Math.floor(v * perZ) % n; return i < 0 ? i + n : i; };
  for (let layer = 0; layer < LAYERS; layer++) {
    const sin = RISE[layer / ROUND | 0], cos = Math.sqrt(1 - sin * sin), phi = (layer % ROUND) / ROUND * Math.PI * 2, vx = Math.cos(phi) * cos, vz = Math.sin(phi) * cos, sx = vx / sin, sz = vz / sin, plane = PLANE * H;
    high.fill(0); what.fill(0); state = 7 + layer * 7919;
    for (const c of chains) {
      const code = (c[0] ? 1 : 0) | (c[1] ? 2 : 0) | Math.min(255, Math.round(c[2] * 127.5)) << 8;
      for (let k = 3; k + 7 < c.length; k += 4) {
        const ax = c[k] + sx * (plane - c[k + 1]), az = c[k + 2] + sz * (plane - c[k + 1]), ay = c[k + 1], ex = c[k + 4] + sx * (plane - c[k + 5]) - ax, ez = c[k + 6] + sz * (plane - c[k + 5]) - az, ey = c[k + 5] - ay;
        // Which way the ribbon is wide: leaves lie flat across their own direction, the rest turn to the viewer.
        const dx = c[k + 4] - c[k], dy = c[k + 5] - c[k + 1], dz = c[k + 6] - c[k + 2]; let wx = dz, wy = 0, wz = -dx;
        if (!c[1]) { wx = dy * vz - dz * sin; wy = dz * vx - dx * vz; wz = dx * sin - dy * vx; }
        const wl = Math.hypot(wx, wy, wz) || 1; wx = wx / wl - sx * wy / wl; wz = wz / wl - sz * wy / wl; const spread = Math.hypot(wx, wz);
        const m = Math.max(1, Math.ceil(Math.hypot(ex, ez) / cell)), grow = (c[k + 7] - c[k + 3]);
        for (let i = 0; i < m; i++) {
          const f = (i + 0.5) / m, y = ay + ey * f, half = (c[k + 3] + grow * f) * spread, count = 2 * half / cell, whole = Math.floor(count), extra = count - whole;
          const x = ax + ex * f, z = az + ez * f;
          // Parts thinner than a sample are drawn some of the time, so that on average they cover the right share.
          const lines = whole + (rnd() < extra ? 1 : 0);
          for (let j = 0; j < lines; j++) { const o = lines === 1 ? 0 : (j / (lines - 1) - 0.5) * 2 * half / (spread || 1), at = wrapZ(z + wz * o) * n + wrapX(x + wx * o); if (y > high[at]) { high[at] = y; what[at] = code; } }
        }
      }
    }
    for (let j = 0, to = layer * size * size * 4; j < size; j++) for (let i = 0; i < size; i++, to += 4) {
      let r = 0, g = 0, b = 0, a = 0;
      for (const at of [(j * 2) * n + i * 2, (j * 2) * n + i * 2 + 1, (j * 2 + 1) * n + i * 2, (j * 2 + 1) * n + i * 2 + 1]) { const w = what[at]; r += w & 1; g += w >> 1 & 1; b += visibility(high[at] / H); a += high[at] ? w >> 8 : 60; }
      texels[to] = r * 63.75; texels[to + 1] = g * 63.75; texels[to + 2] = b * 63.75; texels[to + 3] = a / 4;
    }
  }
  return { size, metres: [W, D], texels };
}
