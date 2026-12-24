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

// Along each row of the table, everything about a view ray that does not depend on where the sun is:
// distance, height, air and haze on the way, the row of the sunlight table to read, and what is lost on the way back.
const STEPS = 14, R0 = RG + 0.1, SLOTS = 8, rows = new Float64Array(SKY_H * STEPS * SLOTS), tableRow = new Int32Array(SKY_H * STEPS), slope = new Float64Array(SKY_H);
for (let j = 0; j < SKY_H; j++) {
  const v = j / (SKY_H - 1), dy = slope[j] = Math.max(v * v, 0.002), len = Math.min(toTop(0.1, dy), 400); let R = 0, M = 0;
  for (let i = 0; i < STEPS; i++) {
    const a = i / STEPS, c = (i + 1) / STEPS, t = len * (a * a + c * c) / 2, dt = len * (c * c - a * a), r = Math.sqrt(R0 * R0 + t * t + 2 * R0 * t * dy), h = r - RG;
    const dr = Math.exp(-h / 8) * dt, dm = Math.exp(-h / 1.2) * dt, o = (j * STEPS + i) * SLOTS, y = Math.min(Math.sqrt(Math.max(h, 0) / 80), 1) * (LH - 1), row = Math.min(y | 0, LH - 2);
    R += dr; M += dm; tableRow[j * STEPS + i] = row * LM; rows.set([t, r, dr, dm, y - row, ...BR.map(b => Math.exp(-(b * (R - dr / 2) + BM * 1.1 * (M - dm / 2))))], o);
  }
}
const T: Rgb = [0, 0, 0], rgb: Rgb = [0, 0, 0];
function skyRay(j: number, cosAz: number, sy: number) {
  const dy = slope[j], nu = dy * sy + Math.sqrt(1 - dy * dy) * Math.sqrt(1 - sy * sy) * cosAz, g = 0.78, q = 1 + g * g - 2 * g * nu;
  const pr = 0.0597 * (1 + nu * nu), pm = 0.1194 * (1 - g * g) * (1 + nu * nu) / ((2 + g * g) * q * Math.sqrt(q)), soft = 0.004 * Math.exp(-Math.abs(sy) * 9);
  rgb[0] = rgb[1] = rgb[2] = 0;
  for (let s = 0; s < STEPS; s++) {
    const o = (j * STEPS + s) * SLOTS, mu = (R0 * sy + rows[o] * nu) / rows[o + 1], x = ((mu < 0 ? -1 : 1) * Math.sqrt(Math.min(1, Math.abs(mu))) + 1) / 2 * (LM - 1), i = Math.min(x | 0, LM - 2), u = x - i;
    const v = rows[o + 4], a = (tableRow[j * STEPS + s] + i) * 3, b = a + LM * 3, dr = rows[o + 2], dm = rows[o + 3];
    for (let k = 0; k < 3; k++) {
      const sun = (table[a + k] * (1 - u) + table[a + 3 + k] * u) * (1 - v) + (table[b + k] * (1 - u) + table[b + 3 + k] * u) * v;
      rgb[k] += rows[o + 5 + k] * (sun * (BR[k] * dr * pr + BM * dm * pm) + (0.045 * sun + soft) * (BR[k] * dr + BM * dm)); // last part: light scattered twice or more
    }
  }
  return rgb;
}

const lum = (c: THREE.Color) => c.r * 0.25 + c.g * 0.65 + c.b * 0.1, MOON = new THREE.Vector3(-0.62, 0.55, -0.42).normalize();
let last = NaN;
/** The compass direction of the sun, in radians from x towards z. */
export const sunAzimuth = (day: number) => Math.PI * (1.08 * Math.min(Math.max(day, 0), 1) - 0.04) + 0.35;
// day: 0 sunrise, 0.5 noon, 1 sunset, up to 1.2 for moonlight, and from -0.2 the same night's end.
// Returns the exposure an eye would settle on.
export function setSky(day: number): number | null {
  if (day === last) return null; last = day;
  const late = day < 0 ? 1 - day : day;  // before dawn is as dark as after dusk
  const e = late <= 1 ? 0.012 + Math.sin(Math.PI * day) * 0.99 : 0.012 - (late - 1) / 0.2 * 0.34, az = sunAzimuth(day);
  const sy = Math.sin(e), moon = THREE.MathUtils.smoothstep(late, 1.03, 1.13), low = (1 - THREE.MathUtils.smoothstep(sy, 0.02, 0.22)) * (1 - moon), data = skyTex.image.data!, amb = [0, 0, 0]; let weight = 0;
  const base = [0.0035, 0.0065, 0.0145];
  for (let j = 0; j < SKY_H; j++) for (let i = 0; i < SKY_W; i++) {
    const v = j / (SKY_H - 1), c = skyRay(j, Math.cos(i / (SKY_W - 1) * Math.PI), sy), k = (j * SKY_W + i) * 4, w = v * v * v;
    weight += w;
    // A camera would blow the red out around a setting sun. The eye sees it paler.
    const grey = (c[0] * 0.25 + c[1] * 0.65 + c[2] * 0.1) * 1.15, pale = low * 0.5;
    for (let n = 0; n < 3; n++) { const x = (c[n] * (1 - pale) + grey * pale) * POWER + base[n] * moon * (1.5 - v * 0.7); amb[n] += x * w; data[k + n] = THREE.DataUtils.toHalfFloat(Math.min(x, 60)); }
  }
  skyTex.needsUpdate = true;
  U.ambCol.value.setRGB(...amb.map(a => a / weight * 1.35) as Rgb);
  U.skySun.value.set(Math.cos(az), Math.sin(az)); U.night.value = moon;
  const still = THREE.MathUtils.smoothstep; U.mist.value = 0.0034 * (1 - still(day, 0.02, 0.2)) * still(day, -0.14, 0) + 0.0007 * still(day, 0.86, 1.02) + 0.0012 * moon + 0.00008;  // cool, still air holds mist
  sunlight(0.1, sy, T); const s = POWER / Math.PI * (1 - moon) * (1 - THREE.MathUtils.smoothstep(late, 0.995, 1.0105));  // gone before the ground cuts it off
  if (late > 1.05) { U.sunDir.value.copy(MOON); U.sunCol.value.setRGB(0.066, 0.1, 0.162).multiplyScalar(THREE.MathUtils.smoothstep(late, 1.05, 1.14)); }
  else { U.sunDir.value.set(Math.cos(az) * Math.cos(e), Math.max(sy, 0.012), Math.sin(az) * Math.cos(e)).normalize(); // The eye adapts to a low sun, so bring its colour part of the way back to a warm white.
    const c = T.map(v => v * s), l = c[0] * 0.25 + c[1] * 0.65 + c[2] * 0.1, k = 0.62; U.sunCol.value.setRGB(...[1.32, 0.99, 0.62].map((w, i) => c[i] * (1 - k) + l * w * k) as Rgb); }
  return (1 - 0.2 * still(sy, 0.35, 0.8)) * (1 - 0.2 * low) * Math.min(1.02 / (lum(U.sunCol.value) * 0.3 + lum(U.ambCol.value) * 0.9 + 0.12 * (1 - moon * 0.55)), 14);
}
