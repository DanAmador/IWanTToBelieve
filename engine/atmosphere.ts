// A small physical sky: sunlight scattered by air and haze, ray-marched on the CPU into a 64 x 64 table whenever the
// sun moves. The sky, the haze, the sunlight colour and the ambient light all come from it, so they always agree.
import * as THREE from 'three/webgpu';
import { U, skyTex, SKY_W, SKY_H } from './shared';
type Rgb = [number, number, number];
const RG = 6360, RT = 6440, BR = [0.0058, 0.0135, 0.0331], BM = 0.0052, OZ = [0.00065, 0.00188, 0.000085], POWER = 20;
const toTop = (h: number, mu: number) => { const r = RG + h; return -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + RT * RT)); };

function sunlight(h: number, mu: number, out: Rgb) { // transmittance from height h towards the sun
  const r = RG + h, b = r * mu, ground = mu < 0 && b * b - (r * r - RG * RG) > 0;
  if (ground) { out[0] = out[1] = out[2] = 0; return out; }
  const len = toTop(h, mu), n = 6; let R = 0, M = 0, O = 0;
  for (let i = 0; i < n; i++) {
    const a = i / n, c = (i + 1) / n, t = len * (a * a + c * c) / 2, dt = len * (c * c - a * a), y = Math.sqrt(r * r + t * t + 2 * r * t * mu) - RG;
    R += Math.exp(-y / 8) * dt; M += Math.exp(-y / 1.2) * dt; O += Math.max(0, 1 - Math.abs(y - 25) / 15) * dt;
  }
  for (let k = 0; k < 3; k++) out[k] = Math.exp(-(BR[k] * R + BM * 1.1 * M + OZ[k] * O));
  return out;
}

const LH = 48, LM = 160, table = new Float32Array(LH * LM * 3), muOf = (i: number) => { const v = i / (LM - 1) * 2 - 1; return v * Math.abs(v); };
for (let h = 0, c: Rgb = [0, 0, 0]; h < LH; h++) for (let m = 0; m < LM; m++) { sunlight((h / (LH - 1)) ** 2 * 80, muOf(m), c); table.set(c, (h * LM + m) * 3); }
function lookup(h: number, mu: number, out: Rgb) {
  const y = Math.min(Math.sqrt(Math.max(h, 0) / 80), 1) * (LH - 1), x = (Math.sign(mu) * Math.sqrt(Math.abs(mu)) + 1) / 2 * (LM - 1), j = Math.min(y | 0, LH - 2), i = Math.min(x | 0, LM - 2), v = y - j, u = x - i, a = (j * LM + i) * 3, b = a + LM * 3;
  for (let k = 0; k < 3; k++) out[k] = (table[a + k] * (1 - u) + table[a + 3 + k] * u) * (1 - v) + (table[b + k] * (1 - u) + table[b + 3 + k] * u) * v;
  return out;
}

const T: Rgb = [0, 0, 0], rgb: Rgb = [0, 0, 0];
function skyRay(dy: number, cosAz: number, sy: number) {
  const sf = Math.sqrt(1 - sy * sy), df = Math.sqrt(1 - dy * dy), nu = dy * sy + df * sf * cosAz, len = Math.min(toTop(0.1, dy), 400), n = 14, g = 0.78;
  const pr = 0.0597 * (1 + nu * nu), pm = 0.1194 * (1 - g * g) * (1 + nu * nu) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * nu, 1.5));
  let R = 0, M = 0; rgb[0] = rgb[1] = rgb[2] = 0;
  for (let i = 0; i < n; i++) {
    const a = i / n, c = (i + 1) / n, t = len * (a * a + c * c) / 2, dt = len * (c * c - a * a), r0 = RG + 0.1, r = Math.sqrt(r0 * r0 + t * t + 2 * r0 * t * dy), h = r - RG;
    const dr = Math.exp(-h / 8) * dt, dm = Math.exp(-h / 1.2) * dt; R += dr; M += dm;
    lookup(h, Math.max(-1, Math.min(1, (r0 * sy + t * nu) / r)), T);
    for (let k = 0; k < 3; k++) {
      const out = Math.exp(-(BR[k] * (R - dr / 2) + BM * 1.1 * (M - dm / 2)));
      rgb[k] += out * (T[k] * (BR[k] * dr * pr + BM * dm * pm) + (0.045 * T[k] + 0.004 * Math.exp(-Math.abs(sy) * 9)) * (BR[k] * dr + BM * dm)); // last part: light scattered twice or more
    }
  }
  return rgb;
}

const lum = (c: THREE.Color) => c.r * 0.25 + c.g * 0.65 + c.b * 0.1, MOON = new THREE.Vector3(-0.62, 0.55, -0.42).normalize();
let last = NaN;
// day: 0 sunrise, 0.5 noon, 1 sunset, up to 1.2 for moonlight. Returns the exposure an eye would settle on.
export function setSky(day: number): number | null {
  if (day === last) return null; last = day;
  const e = day <= 1 ? 0.012 + Math.sin(Math.PI * day) * 0.99 : 0.012 - (day - 1) / 0.2 * 0.34, az = Math.PI * (1.08 * Math.min(day, 1) - 0.04) + 0.35;
  const sy = Math.sin(e), moon = THREE.MathUtils.smoothstep(day, 1.05, 1.17), data = skyTex.image.data!, amb = [0, 0, 0]; let weight = 0;
  const base = [0.0035, 0.0065, 0.0145];
  for (let j = 0; j < SKY_H; j++) for (let i = 0; i < SKY_W; i++) {
    const v = j / (SKY_H - 1), dy = Math.max(v * v, 0.002), c = skyRay(dy, Math.cos(i / (SKY_W - 1) * Math.PI), sy), k = (j * SKY_W + i) * 4, w = v * v * v;
    weight += w;
    for (let n = 0; n < 3; n++) { const x = c[n] * POWER + base[n] * moon * (1.5 - v * 0.7); amb[n] += x * w; data[k + n] = THREE.DataUtils.toHalfFloat(Math.min(x, 60)); }
  }
  skyTex.needsUpdate = true;
  U.ambCol.value.setRGB(...amb.map(a => a / weight * 1.35) as Rgb);
  U.skySun.value.set(Math.cos(az), Math.sin(az)); U.night.value = moon;
  sunlight(0.1, sy, T); const s = POWER / Math.PI * (1 - moon);
  if (day > 1.07) { U.sunDir.value.copy(MOON); U.sunCol.value.setRGB(0.085, 0.105, 0.14).multiplyScalar(THREE.MathUtils.smoothstep(day, 1.07, 1.17)); }
  else { U.sunDir.value.set(Math.cos(az) * Math.cos(e), Math.max(sy, 0.012), Math.sin(az) * Math.cos(e)).normalize(); // The eye adapts to a low sun, so bring its colour part of the way back to a warm white.
    const c = T.map(v => v * s), l = c[0] * 0.25 + c[1] * 0.65 + c[2] * 0.1, k = 0.62; U.sunCol.value.setRGB(...[1.32, 0.99, 0.62].map((w, i) => c[i] * (1 - k) + l * w * k) as Rgb); }
  return Math.min(1.02 / (lum(U.sunCol.value) * 0.3 + lum(U.ambCol.value) * 0.9 + 0.12 * (1 - moon * 0.55)), 14);
}
