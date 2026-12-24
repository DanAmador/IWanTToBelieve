// The journey: one endless, smooth flight from formation to formation. There is only one field, so while the camera flies on
// over the hills and turns round, the next formation takes the last one's place behind its back.
// The flight is a list of poses STEP seconds apart, smoothed by a cubic B-spline, so speed and turning never jump.
// Plain maths, so tests can fly it.
import type { AirView } from './types';

export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number }
export interface Stop { shape: string; /** Time of day on arrival, as in setSky. From -0.2 to 0 is the end of the night. */ sun: number }
/** The order of the journey: crops, sizes and times of day that contrast, with a day passing every eight fields or so. */
export const STOPS: Stop[] = [
  { shape: 'milk-hill-2001', sun: 0.915 }, { shape: 'waden-hill-2008', sun: 0.965 }, { shape: 'stonehenge-1996', sun: 1.16 },
  { shape: 'barbury-castle-2008', sun: 0.03 }, { shape: 'avebury-avenue-2010', sun: 0.13 }, { shape: 'windmill-hill-1996', sun: 0.24 },
  { shape: 'burderop-tree-of-life-1997', sun: 0.7 }, { shape: 'crooked-soley-2002', sun: 0.86 }, { shape: 'chilbolton-2001', sun: 0.94 },
  { shape: 'silbury-koch-1997', sun: 0.98 }, { shape: 'avebury-manor-2008', sun: 1.17 }, { shape: 'alton-barnes-dna-1996', sun: 0.025 },
  { shape: 'waylands-smithy-2006', sun: 0.1 }, { shape: 'serpent-mound-2003', sun: 0.22 }, { shape: 'saint-hippolyte-2019', sun: 0.74 },
  { shape: 'east-field-1998', sun: 0.88 }, { shape: 'edmonton-1999', sun: 0.95 }, { shape: 'hackpen-hill-2012', sun: 1.15 },
  { shape: 'east-field-2007', sun: 0.04 }, { shape: 'raisting-ammersee-2014', sun: 0.15 }, { shape: 'avebury-trusloe-magnetic-2000', sun: 0.28 },
  { shape: 'wilton-windmill-2010', sun: 0.78 }, { shape: 'vimy-2020', sun: 0.89 }, { shape: 'roundway-2-2026', sun: 0.955 },
];

export const STEP = 2, CRUISE = 92, NIGHT = 1.4;
const FAR = 610, FAST = 58 * STEP, TURNING = 0.56, SWING = 0.05 * STEP;
/** How long it takes a formation to form, and how long the flight stays with it. */
export const FORMING = 17, STAY = 36;
const ease = (t: number) => { const v = Math.min(1, Math.max(0, t)); return v * v * v * (v * (v * 6 - 15) + 10); };
const near = (a: number, to: number) => a + Math.round((to - a) / (2 * Math.PI)) * 2 * Math.PI;
// What the camera does over a field: [share of the stay, distance as a share of the full view, angle above the horizon].
type Key = [at: number, dist: number, rise: number];
const SHOTS: Key[][] = [
  [[0, 1.15, 0.42], [0.3, 0.72, 0.34], [0.55, 0.6, 0.5], [0.84, 0.98, 1.15], [1, 0.9, 0.8]],       // in close, then up to see it whole
  [[0, 1.05, 0.6], [0.28, 0.85, 0.95], [0.55, 0.95, 1.2], [0.82, 0.45, 0.24], [1, 0.55, 0.3]],     // from above, then down among the edges
  [[0, 1.1, 0.34], [0.32, 0.48, 0.2], [0.6, 0.62, 0.42], [0.86, 1, 1.08], [1, 0.85, 0.7]],         // skimming the heads as it forms, then up
];
function along(keys: Key[], t: number): [number, number] {
  const i = Math.max(1, keys.findIndex(k => k[0] >= t)), a = keys[i - 1], b = keys[i], f = ease((t - a[0]) / (b[0] - a[0]));
  return [a[1] * (b[1] / a[1]) ** f, a[2] + (b[2] - a[2]) * f];
}

export class Flight {
  knots: Pose[] = []; time = 0;
  /** When the flight leaves the field, is over the next one, and has seen enough of it. */
  leaves = 0; arrives = 0; ends = 0;
  private way = 1; private shot = 0; private floor = 3;  // how close to the ground it may come, in metres
  constructor(private ground: (x: number, z: number) => number) {}
  private get last() { return this.knots[this.knots.length - 1]; }
  private get reach() { return (this.knots.length - 3) * STEP; }
  private add(x: number, z: number, up: number, yaw: number, pitch: number) { this.knots.push({ x, y: this.ground(x, z) + up, z, yaw, pitch }); }

  /** Starts in the air on the way to a field. `yaw` is the way the camera faces. */
  open(view: AirView, yaw: number) {
    this.knots = []; this.time = 0; this.leaves = 0; this.floor = 3;
    for (let i = 0; i < 4; i++) { const r = FAR + 370 - i * FAST; this.add(Math.sin(yaw) * r, Math.cos(yaw) * r, CRUISE - 12, yaw, -0.13); }
    this.approach(view);
  }
  /** Starts from wherever the camera is, and rejoins the round over this field. */
  join(from: Pose, view: AirView) {
    this.knots = [{ ...from }, { ...from }, { ...from }]; this.time = 0; this.leaves = 0; this.arrives = 0;
    const r = Math.hypot(from.x, from.z), turn = near(r > 8 ? Math.atan2(from.x, from.z) : from.yaw, from.yaw), keys = SHOTS[this.shot % SHOTS.length], [d, a] = along(keys, 0.55), R = Math.cos(a) * d * view.dist, H = Math.sin(a) * d * view.dist;
    const up = from.y - this.ground(from.x, from.z), n = 5; this.floor = Math.min(3, up);
    for (let i = 1; i <= n; i++) {
      const f = ease(i / (n + 1)), at = turn + this.way * SWING * i * f, rr = r + (R - r) * f, h = up + (H - up) * f, look = -Math.atan2(h, Math.max(rr, 1));
      this.add(Math.sin(at) * rr, Math.cos(at) * rr, h, from.yaw + (at - from.yaw) * f, from.pitch + (look - from.pitch) * f);
    }
    this.round(view, turn + this.way * SWING * (n + 1), 0.55); this.ends = this.reach;
  }
  /** Leaves early: forgets the rest of the round. */
  cut() { this.knots.length = Math.min(this.knots.length, Math.floor(this.time / STEP) + 4); this.ends = Math.min(this.ends, this.time); }
  /** A little longer over this field, while the next one is being made ready. */
  linger() {
    const l = this.last, r = Math.hypot(l.x, l.z), at = near(Math.atan2(l.x, l.z), l.yaw) + this.way * SWING;
    this.add(Math.sin(at) * r, Math.cos(at) * r, l.y - this.ground(l.x, l.z), at, l.pitch); this.ends = this.reach;
  }
  /** Away over the crop, round over the hills and in to the next field. */
  depart(next: AirView) {
    this.leaves = this.reach; const l = this.last, first = SHOTS[(this.shot + 1) % SHOTS.length][0], far = Math.max(FAR, Math.cos(first[2]) * first[1] * next.dist + 480); let { x, z, yaw, pitch } = l, up = l.y - this.ground(x, z); const low = Math.max(26, Math.min(up, up * 0.4)), start = Math.hypot(x, z);
    // Straight on over the middle, coming down a little, then up over the hedges.
    for (let i = 0, pace = 9 * STEP; x * -Math.sin(yaw) + z * -Math.cos(yaw) < far - 170; i++) {
      pace = Math.min(FAST, pace + 11 * STEP); x -= Math.sin(yaw) * pace; z -= Math.cos(yaw) * pace; const gone = x * -Math.sin(yaw) + z * -Math.cos(yaw);
      up = gone < 0 ? low + (up - low) * Math.min(1, -gone / Math.max(start, 1)) : low + (CRUISE - low) * ease(gone / 330); pitch += (-0.15 - pitch) * 0.45;
      this.add(x, z, up, yaw, pitch);
    }
    // Turn until the field is dead ahead.
    let rate = TURNING * 0.45;
    for (let i = 0; i < 40; i++) {
      const home = near(Math.atan2(x, z), yaw + this.way * Math.PI), left = (home - yaw) * this.way; if (left < TURNING * 0.6) break;
      rate = Math.min(TURNING, rate + 0.2, Math.max(left * 0.6, 0.14)); yaw += this.way * rate; x -= Math.sin(yaw) * FAST * 0.95; z -= Math.cos(yaw) * FAST * 0.95; up += (CRUISE - up) * 0.5; this.add(x, z, up, yaw, -0.15);
    }
    this.shot++; this.approach(next);
  }
  private approach(view: AirView) {
    const l = this.last, keys = SHOTS[this.shot % SHOTS.length], R = Math.cos(keys[0][2]) * keys[0][1] * view.dist, H = Math.sin(keys[0][2]) * keys[0][1] * view.dist, from = Math.hypot(l.x, l.z), up = l.y - this.ground(l.x, l.z);
    let r = from, at = near(Math.atan2(l.x, l.z), l.yaw), pitch = l.pitch;
    for (let i = 0; i < 30 && r - R > R * 0.05 + 4; i++) {
      r -= Math.min(FAST, (r - R) * 0.4); const f = ease((from - r) / Math.max(from - R, 1)), h = up + (H - up) * f; at += this.way * SWING * f;
      pitch += (-Math.atan2(h, r) - pitch) * 0.6; this.add(Math.sin(at) * r, Math.cos(at) * r, h, at, pitch);
    }
    this.arrives = this.reach - STEP; this.round(view, at + this.way * SWING, 0); this.ends = this.reach;
  }
  private round(view: AirView, at: number, from: number) {
    const keys = SHOTS[this.shot % SHOTS.length], n = Math.round(STAY / STEP);
    for (let i = Math.round(from * n); i <= n; i++, at += this.way * SWING) { const [d, a] = along(keys, i / n), r = Math.cos(a) * d * view.dist, h = Math.max(Math.sin(a) * d * view.dist, 5); this.add(Math.sin(at) * r, Math.cos(at) * r, h, at, -Math.atan2(h, r)); }
  }
  /** Where the camera is after `time` seconds, and how far it leans into the turn. */
  at(time = this.time): Pose & { roll: number } {
    const t = Math.min(Math.max(time / STEP, 0), this.knots.length - 3.0001), i = Math.floor(t), u = t - i, v = 1 - u, k = this.knots, w = [v * v * v / 6, (3 * u * u * u - 6 * u * u + 4) / 6, (-3 * u * u * u + 3 * u * u + 3 * u + 1) / 6, u * u * u / 6], s = [-v * v / 2, (3 * u * u - 4 * u) / 2, (-3 * u * u + 2 * u + 1) / 2, u * u / 2];
    const of = (key: keyof Pose, by: number[]) => by.reduce((sum, b, n) => sum + b * k[i + n][key], 0);
    const speed = Math.hypot(of('x', s), of('z', s)) / STEP, turn = of('yaw', s) / STEP, x = of('x', w), z = of('z', w);
    return { x, y: Math.max(of('y', w), this.ground(x, z) + Math.min(3, this.floor + Math.max(time, 0) * 0.3)), z, yaw: of('yaw', w), pitch: of('pitch', w), roll: Math.max(-0.2, Math.min(0.2, turn * speed * 0.012)) };
  }
}

/** The time of day on the way from one stop to the next. Always forwards: after moonlight comes dawn. */
export function sunBetween(from: number, to: number, share: number): number {
  const day = NIGHT, ahead = ((to - from) % day + day) % day, v = from + (ahead > day - 0.06 ? ahead - day : ahead) * ease(share); return v > 1.2 ? v - day : v;
}
