// Things of known size, so that the eye can measure the field: people in the formation, cars at the gate, a lane with a
// tractor, and a farmstead. Everything is in metres and modelled here out of a few hundred triangles each.
import * as THREE from 'three/webgpu';
import { Fn, positionWorld, positionLocal, normalLocal, attribute, varyingProperty, vec2, vec3, vec4, float, mix, smoothstep, normalize, dot, max, min, pow, distance, length, fract, sin, cos, step, clamp, reflect, select, abs, Discard } from 'three/tsl';
import { U, terrain, terrainAt, cpuToField, cpuToWorld, fbmMip, cloudShade, withHaze, skyColour, pixelAt } from './shared';
import { TURN } from './land';
import { weave } from './world';
import type { Float, Pair, Plan, V2, V3 } from './types';

export interface Props extends THREE.Group { /** Puts the visitors into the formation this plan shows. */ visit(plan: Plan): void }

// ---- Where things are ------------------------------------------------------------------------------------------
// All in field coordinates (u, v): the home field is 200 each way, its hedge stands at 205, and this is the side at -u.
// The lane comes down the far hedge line, passes the gateway, and turns off to the farm.
const LANE_HALF = 1.75, GATE = 77;  // the hedge has a natural gap here
const lane: Pair[] = new THREE.CatmullRomCurve3(([[-372, -545], [-326, -500], [-294, -460], [-279, -420], [-273, -380], [-269, -340], [-262, -300], [-249, -262], [-232, -225], [-219.5, -190], [-217, -150], [-217, -60], [-217, 30], [-217, 90], [-219.5, 108], [-229, 121], [-245, 125], [-268, 125]] as Pair[])
  .map(([u, v]) => new THREE.Vector3(u, 0, v)), false, 'centripetal').getSpacedPoints(250).map(p => [p.x, p.z]);
type Patch = [u: number, v: number, halfU: number, halfV: number, kind: number];  // kinds: 0 lane, 1 yard, 2 mown grass, 3 trodden earth, 4 rough grass
const ground: Patch[] = [[-297, 123, 45, 52, 4], [-276, 93, 15, 11, 2], [-211.4, GATE, 4.4, 20, 2], [-293, 126, 26, 24, 1], [-207, GATE, 9, 2.6, 3]];

/** Whether trees and bushes must keep away from here: the lane, the parking strip and the farm. World coordinates. */
export function clearOf(x: number, z: number): boolean {
  const [u, v] = cpuToField(x, z); if (u > -206.5 || u < -380 || v > 175) return false;
  if (u > -336 && u < -254 && v > 76) return true;           // the farm
  if (u > -219 && Math.abs(v - GATE) < 24) return true;     // the parking strip
  return lane.some(([a, b]) => (a - u) ** 2 + (b - v) ** 2 < 4.4 ** 2);
}

// ---- Modelling -------------------------------------------------------------------------------------------------
type P3 = [x: number, y: number, z: number];
// What a surface is made of. For people the same slot says which piece of clothing it is.
const MATT = 0, TILES = 1, SHEET = 2, PAINT = 3, GLASS = 4, LIT = 5, LEAFY = 6;
class Model {
  pos: number[] = []; nor: number[] = []; tint: number[] = []; uv: number[] = []; part: number[] = []; index: number[] = []; shade: number[] = [];
  at = new THREE.Matrix4(); drape = false; order = 0; casts = true; floor = 0;
  private v = new THREE.Vector3(); private c = new THREE.Color();
  /** Where the next pieces go: field coordinates, turned by `yaw` (0 faces +v). `drape` follows the ground, otherwise the floor is level. */
  put(u: number, v: number, yaw = 0, drape = false) {
    this.at.makeRotationY(-TURN).multiply(new THREE.Matrix4().makeTranslation(u, 0, v)).multiply(new THREE.Matrix4().makeRotationY(yaw)); this.drape = drape;
    this.floor = terrainAt(...cpuToWorld(u, v)); return this;
  }
  /** A new convex piece. Its number keeps shadows from being drawn twice where pieces overlap. */
  piece(casts = true) { if (casts) this.order++; this.casts = casts; return this; }
  vertex(p: P3, n: THREE.Vector3, colour: THREE.Color, kind: number, u: number, w: number) {
    const v = this.v.set(...p).applyMatrix4(this.at); v.y += this.drape ? terrainAt(v.x, v.z) : this.floor; this.pos.push(v.x, v.y, v.z);
    v.copy(n).transformDirection(this.at); this.nor.push(v.x, v.y, v.z); this.tint.push(colour.r, colour.g, colour.b, kind); this.uv.push(u, w); this.part.push(this.order); return this.pos.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) { this.index.push(a, b, c); if (this.casts) this.shade.push(a, b, c); }
  /** A flat face, corners anticlockwise seen from outside. */
  face(pts: P3[], colour: string, kind = MATT) {
    const [a, b, d] = [pts[0], pts[1], pts[pts.length - 1]].map(p => new THREE.Vector3(...p)), e = b.clone().sub(a).normalize(), n = e.clone().cross(d.clone().sub(a)).normalize(), f = n.clone().cross(e), c = this.c.set(colour);
    const ids = pts.map(p => { const o = new THREE.Vector3(...p).sub(a); return this.vertex(p, n, c, kind, o.dot(e), o.dot(f)); });
    for (let i = 2; i < ids.length; i++) this.tri(ids[0], ids[i - 1], ids[i]);
  }
  /** Four corners below and four above, both anticlockwise seen from above. */
  hex(low: P3[], high: P3[], colour: string, kind = MATT) { this.piece(); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face([low[i], low[j], high[j], high[i]], colour, kind); } this.face(high, colour, kind); }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, colour: string, kind = MATT) { const ring = (y: number): P3[] => [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]; this.hex(ring(y0), ring(y1), colour, kind); }
  /** A smooth skin over rings of points; each ring runs anticlockwise seen from the end it is heading for. */
  loft(rings: P3[][], colour: string, kind = MATT, wrap = true, caps: [boolean, boolean] = [false, false]) {
    const n = rings[0].length, c = this.c.set(colour).clone(), span = wrap ? n : n - 1, V = rings.map(r => r.map(p => new THREE.Vector3(...p))), N = rings.map(r => r.map(() => new THREE.Vector3())), quads: [number, number, number, number][] = [];
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < span; i++) { const j = (i + 1) % n, f = V[k + 1][j].clone().sub(V[k][i]).cross(V[k + 1][i].clone().sub(V[k][j])); for (const m of [N[k][i], N[k][j], N[k + 1][i], N[k + 1][j]]) m.add(f); quads.push([k, i, k, j]); }
    const ids = rings.map((r, k) => r.map((p, i) => this.vertex(p, N[k][i].normalize(), c, kind, i, p[1])));
    const same = (a: P3, b: P3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
    for (const [k, i, , j] of quads) { if (!same(rings[k][i], rings[k][j])) this.tri(ids[k][i], ids[k][j], ids[k + 1][j]); if (!same(rings[k + 1][i], rings[k + 1][j])) this.tri(ids[k][i], ids[k + 1][j], ids[k + 1][i]); }
    if (caps[0]) this.face([...rings[0]].reverse(), colour, kind); if (caps[1]) this.face(rings[rings.length - 1], colour, kind);
  }
  /** Round in section, from a to b through the given [place, radius] steps. */
  rod(a: P3, b: P3, steps: Pair[], sides: number, colour: string, kind = MATT, caps: [boolean, boolean] = [false, true], flat = 1) {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), ax = d.clone().normalize(), e = new THREE.Vector3(Math.abs(ax.x) > 0.9 ? 0 : 1, 0, Math.abs(ax.x) > 0.9 ? 1 : 0), g = ax.clone().cross(e).normalize(); e.copy(g).cross(ax);
    this.piece(); this.loft(steps.map(([t, r]) => Array.from({ length: sides }, (_, i): P3 => { const q = i / sides * Math.PI * 2, x = Math.cos(q) * r, y = Math.sin(q) * r; return [A.x + d.x * t + e.x * x + g.x * y, A.y + d.y * t + e.y * x + g.y * y, A.z + d.z * t + (e.z * x + g.z * y) * flat]; })), colour, kind, true, caps);
  }
  ball([x, y, z]: P3, rx: number, ry: number, rz: number, sides: number, rings: number, colour: string, kind = MATT, from = 0) {
    this.piece(); this.loft(Array.from({ length: rings + 1 }, (_, k) => { const a = (from + (1 - from) * k / rings) * Math.PI, r = Math.sin(a); return Array.from({ length: sides }, (_, i): P3 => { const q = -i / sides * Math.PI * 2; return [x + Math.cos(q) * r * rx, y - Math.cos(a) * ry, z + Math.sin(q) * r * rz]; }); }), colour, kind);
  }
  /** Halves the long edges of what casts a shadow, so that the shadow can follow the lie of the land. */
  private split() {
    const p = this.pos, out: number[] = [], mids = new Map<string, number>(), gap = (a: number, b: number) => Math.hypot(p[a * 3] - p[b * 3], (p[a * 3 + 1] - p[b * 3 + 1]) * 2.5, p[a * 3 + 2] - p[b * 3 + 2]);  // height counts for more: a low sun draws it out
    const mid = (a: number, b: number) => { const key = Math.min(a, b) + ' ' + Math.max(a, b); let id = mids.get(key); if (id === undefined) { mids.set(key, id = p.length / 3); for (let i = 0; i < 3; i++) p.push((p[a * 3 + i] + p[b * 3 + i]) / 2); this.part.push(this.part[a]); } return id; };
    const cut = (a: number, b: number, c: number): void => {
      const x = gap(a, b), y = gap(b, c), z = gap(c, a), most = Math.max(x, y, z); if (most < 5) { out.push(a, b, c); return; }
      if (most !== x) return most === y ? cut(b, c, a) : cut(c, a, b); const m = mid(a, b); cut(a, m, c); cut(m, b, c);
    };
    for (let i = 0; i < this.shade.length; i += 3) cut(this.shade[i], this.shade[i + 1], this.shade[i + 2]); this.shade = out;
  }
  geometry(shadow = false) {
    if (shadow) this.split();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(this.part, 1));
    if (!shadow) { g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('tint', new THREE.Float32BufferAttribute(this.tint, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); }
    g.setIndex(shadow ? this.shade : this.index); return g;
  }
}

// ---- Vehicles: they face +z, wheels on y = 0 ----------------------------------------------------------------------
function wheels(m: Model, at: Pair[], r: number, w: number, sides = 10, hub = '#8a8c8e') {
  for (const [x, z] of at) for (const s of [-1, 1]) { m.rod([s * (x - w), r, z], [s * x, r, z], [[0, r], [1, r]], sides, '#121314'); m.piece(false).face(Array.from({ length: 6 }, (_, i): P3 => { const a = s * i / 6 * Math.PI * 2; return [s * (x + 0.012), r + Math.sin(a) * r * 0.62, z - Math.cos(a) * r * 0.62]; }), hub); }
}
const lamps = (m: Model, x: number, y: number, front: number, rear: number, w = 0.2, h = 0.09) => { for (const s of [-1, 1]) { const a = s * x - w / 2, b = s * x + w / 2; m.piece(false).face([[a, y, front], [b, y, front], [b, y + h, front], [a, y + h, front]], '#d8dad6', GLASS); m.face([[b, y + 0.08, rear], [a, y + 0.08, rear], [a, y + h + 0.1, rear], [b, y + h + 0.1, rear]], '#7a0d0a'); } };
interface CarShape { half: number; /** [z, height of the bonnet line there, share of full width], front to back */ body: P3[]; /** window base and roof: [front, rear] of each */ base: Pair; roof: Pair; top: number; axles: Pair }
function car(m: Model, { half: w, body, base, roof, top, axles }: CarShape, paint: string) {
  m.piece(); m.loft(body.map(([z, y, s]): P3[] => { const k = w * s; return [[-k * 0.94, 0.2, z], [-k, 0.45, z], [-k * 0.985, y - 0.12, z], [-k * 0.86, y, z], [0, y + 0.035, z], [k * 0.86, y, z], [k * 0.985, y - 0.12, z], [k, 0.45, z], [k * 0.94, 0.2, z]]; }), paint, PAINT, false, [true, true]);
  const sill = Math.max(...body.map(b => b[1])) - 0.04, a = w * 0.87, b = w * 0.7, ring = (x: number, y: number, [f, r]: Pair): P3[] => [[-x, y, f], [x, y, f], [x, y, r], [-x, y, r]], low = ring(a, sill, base), high = ring(b, top - 0.07, roof);
  m.hex(low, high, '#1a2024', GLASS);
  m.hex(ring(b + 0.02, top - 0.075, [roof[0] + 0.05, roof[1] - 0.05]), ring(b - 0.07, top, [roof[0] - 0.07, roof[1] + 0.07]), paint, PAINT);
  // Pillars, just proud of the glass.
  const post = (p: P3, q: P3, d: number) => { const s = Math.sign(p[0]), o = 0.012 * s, f: P3[] = [[p[0] + o, p[1], p[2] + d], [p[0] + o, p[1], p[2] - d], [q[0] + o, q[1], q[2] - d], [q[0] + o, q[1], q[2] + d]]; m.piece(false).face(s > 0 ? f : f.reverse(), paint, PAINT); };
  for (const i of [0, 1, 2, 3]) post(low[i], high[i], 0.05);
  for (const s of [-1, 1]) { const z = (roof[0] + roof[1]) / 2; post([s * a, sill, z], [s * b, top - 0.07, z], 0.045); }
  wheels(m, axles.map((z): Pair => [w - 0.03, z]), 0.32, 0.2); lamps(m, w * 0.68, body[1][1] - 0.2, body[0][0] + 0.012, body[body.length - 1][0] - 0.012);
}
const HATCH: CarShape = { half: 0.88, body: [[2.14, 0.6, 0.86], [2.0, 0.72, 0.96], [0.95, 0.94, 1], [-1.75, 0.98, 1], [-2.14, 0.93, 0.92]], base: [1.0, -2.05], roof: [0.2, -1.62], top: 1.47, axles: [1.32, -1.3] };
const SALOON: CarShape = { half: 0.9, body: [[2.16, 0.56, 0.84], [2.0, 0.7, 0.96], [0.9, 0.9, 1], [-1.3, 0.95, 1], [-2.0, 0.93, 0.97], [-2.18, 0.84, 0.88]], base: [0.95, -1.72], roof: [0.1, -0.95], top: 1.42, axles: [1.34, -1.32] };
const TALL: CarShape = { half: 0.95, body: [[2.18, 0.78, 0.88], [2.06, 0.92, 0.97], [1.0, 1.08, 1], [-1.95, 1.1, 1], [-2.18, 1.06, 0.95]], base: [1.05, -2.1], roof: [0.45, -1.85], top: 1.74, axles: [1.36, -1.3] };
function van(m: Model, paint: string) {
  m.piece(); m.loft(([[2.65, 0.85, 0.9], [2.5, 1.1, 0.97], [1.95, 1.28, 1], [1.25, 2.12, 0.94], [0.9, 2.26, 0.95], [-2.55, 2.28, 0.95], [-2.65, 2.2, 0.93]] as P3[]).map(([z, y, s]): P3[] => { const k = s; return [[-k * 0.96, 0.25, z], [-k, 0.5, z], [-k * 0.98, y - 0.16, z], [-k * 0.84, y, z], [0, y + 0.03, z], [k * 0.84, y, z], [k * 0.98, y - 0.16, z], [k, 0.5, z], [k * 0.96, 0.25, z]]; }), paint, PAINT, false, [true, true]);
  m.piece(false).face([[-0.83, 1.32, 1.95], [0.83, 1.32, 1.95], [0.78, 2.08, 1.31], [-0.78, 2.08, 1.31]], '#1a2024', GLASS);
  for (const s of [-1, 1]) { const f: P3[] = [[s * 0.995, 1.25, 1.7], [s * 0.995, 1.25, 0.65], [s * 0.965, 1.9, 0.65], [s * 0.965, 1.9, 1.3]]; m.face(s > 0 ? f : f.reverse(), '#1a2024', GLASS); }
  wheels(m, [[0.97, 1.7], [0.97, -1.6]], 0.35, 0.22); lamps(m, 0.68, 0.72, 2.665, -2.665);
}
function tractor(m: Model, paint: string) { // 4.7 m long, 2.5 wide, 2.8 high
  m.box(-0.42, 0.42, 0.75, 1.62, 0.35, 2.3, paint, PAINT); m.box(-0.34, 0.34, 0.55, 1.3, 2.3, 2.42, '#1c1d1e'); m.box(-0.45, 0.45, 0.6, 1.1, -1.5, 0.4, '#26282a');
  m.box(-0.75, 0.75, 1.1, 1.5, -1.35, 0.35, paint, PAINT); m.hex([[-0.72, 1.5, 0.38], [0.72, 1.5, 0.38], [0.72, 1.5, -1.25], [-0.72, 1.5, -1.25]], [[-0.64, 2.62, 0.2], [0.64, 2.62, 0.2], [0.64, 2.62, -1.2], [-0.64, 2.62, -1.2]], '#1a2226', GLASS);
  m.box(-0.76, 0.76, 2.62, 2.8, -1.32, 0.36, '#d9d6cc', PAINT); for (const s of [-1, 1]) { const x = Math.min(s * 0.72, s * 1.2), y = Math.max(s * 0.72, s * 1.2); m.box(x, y, 1.66, 1.76, -1.55, 0.0, paint, PAINT); }
  m.rod([0.55, 1.5, 0.75], [0.55, 2.7, 0.75], [[0, 0.05], [1, 0.05]], 5, '#2a2a2a'); wheels(m, [[1.24, -0.85]], 0.9, 0.5, 14, '#b9b7ae'); wheels(m, [[1.08, 1.65]], 0.62, 0.38, 12, '#b9b7ae');
}
function trailer(m: Model) { // a tipping grain trailer, 6 m, hitched behind
  m.box(-1.0, 1.0, 0.85, 1.05, -8.4, -2.4, '#33363a'); m.box(-0.08, 0.08, 0.6, 0.75, -2.6, -1.4, '#33363a');
  m.hex([[-1.1, 1.05, -2.5], [1.1, 1.05, -2.5], [1.1, 1.05, -8.4], [-1.1, 1.05, -8.4]], [[-1.22, 2.45, -2.4], [1.22, 2.45, -2.4], [1.22, 2.45, -8.5], [-1.22, 2.45, -8.5]], '#4b5a50', PAINT);
  m.piece(false).loft([-2.45, -3.6, -5.4, -7.2, -8.45].map((z, i): P3[] => { const h = [0, 0.35, 0.5, 0.35, 0][i]; return [[-1.16, 2.47, z], [-0.5, 2.47 + h, z], [0.5, 2.47 + h, z], [1.16, 2.47, z]]; }), '#c39a4a', MATT, false); // grain, heaped
  wheels(m, [[1.15, -5.6], [1.15, -6.9]], 0.55, 0.4, 12);
}

// ---- Buildings ---------------------------------------------------------------------------------------------------
interface House { half: Pair; eaves: number; ridge: number; wall: string; roof: string; cladding?: number; cover?: number; over?: number }
function building(m: Model, { half: [x, z], eaves: e, ridge: r, wall, roof, cladding = MATT, cover = TILES, over = 0.35 }: House) {
  m.box(-x, x, -1.4, e, -z, z, wall, cladding); m.piece().face([[x, e, z], [x, e, -z], [x, r, 0]], wall, cladding); m.face([[-x, e, -z], [-x, e, z], [-x, r, 0]], wall, cladding);
  // Each slope has an underside too, which shades the ground when the sun is lower than the roof is steep.
  const drop = (r - e) / z * over, X = x + over, Z = z + over, up = 0.16, slab = (s: number) => { const low: P3[] = [[-X * s, e - drop, Z * s], [X * s, e - drop, Z * s], [X * s, r, 0], [-X * s, r, 0]]; m.hex(low, low.map(([a, b, c]): P3 => [a, b + up, c]), roof, cover); m.face([...low].reverse(), '#3b3128'); }; slab(1); slab(-1);
}
/** A pane set in a pale frame on the wall at z (facing +z if `s` is 1, else -z). */
function pane(m: Model, x: number, y: number, w: number, h: number, z: number, s: number, lit: boolean, frame = '#d8d4c8') {
  const put = (g: number, o: number, c: string, k: number) => m.face([[x - s * (w / 2 + g), y - g, z + s * o], [x + s * (w / 2 + g), y - g, z + s * o], [x + s * (w / 2 + g), y + h + g, z + s * o], [x - s * (w / 2 + g), y + h + g, z + s * o]], c, k); m.piece(false); put(0.1, 0.03, frame, MATT); put(0, 0.06, lit ? '#3a3020' : '#1c2226', lit ? LIT : GLASS);
}
function farm(m: Model) {
  m.order = 0;
  // The house: stone, 12 by 8 m, two floors, a porch wing and two chimneys. It looks over the yard.
  m.put(-276, 95, 0); building(m, { half: [6, 4], eaves: 5.1, ridge: 8.7, wall: '#b3a68c', roof: '#6b4a3c' });
  for (const x of [-5.3, 5.3]) { m.box(x - 0.45, x + 0.45, 7.6, 10, -0.4, 0.4, '#8a5a46'); for (const z of [-0.18, 0.18]) m.rod([x, 10, z], [x, 10.35, z], [[0, 0.13], [1, 0.11]], 5, '#a0603f'); }
  for (const s of [-1, 1]) for (const [i, x] of [-4.3, -1.6, 1.6, 4.3].entries()) { pane(m, x, 3.3, 1.05, 1.25, 4 * s, s, (i * 3 + s) % 4 === 0); if (!(s === 1 && i === 1)) pane(m, x, 0.9, 1.2, 1.35, 4 * s, s, i !== 2); }
  m.piece(false).face([[-2.1, 0, 4.05], [-1.1, 0, 4.05], [-1.1, 2.1, 4.05], [-2.1, 2.1, 4.05]], '#2f4a3a', PAINT);
  m.put(-267.8, 94.2); building(m, { half: [2.3, 2.8], eaves: 2.6, ridge: 4.3, wall: '#b3a68c', roof: '#6b4a3c', over: 0.25 }); pane(m, 0, 0.9, 1.4, 1.2, 2.8, 1, true);
  m.put(0, 0, 0, true); for (const [a, b, c, d] of [[-291, -261, 82.2, 83.2], [-291.4, -290.4, 83, 103], [-261.6, -260.6, 83, 103], [-291, -281, 102.6, 103.4], [-270, -261, 102.6, 103.4]]) m.box(a, b, -0.2, 1.35, c, d, '#2c3d17', LEAFY);
  // A modern barn, 36 by 14 m, open in two bays, and an older brick one, 28 by 9.
  m.put(-300, 157.5, Math.PI); building(m, { half: [18, 7], eaves: 5.2, ridge: 8.4, wall: '#5d6a5c', roof: '#8b8a84', cladding: SHEET, cover: SHEET, over: 0.5 });
  m.piece(false); for (const [a, b] of [[-15, -9.2], [-8.8, -3], [5, 9.6]]) m.face([[a, 0, 7.05], [b, 0, 7.05], [b, 4.3, 7.05], [a, 4.3, 7.05]], a < 0 ? '#14130f' : '#77857a', a < 0 ? MATT : SHEET);
  for (const s of [-1, 1]) for (const x of [-12, -4, 4, 12]) { const q = (z: number) => 8.4 - (8.4 - 5.2) / 7 * z + 0.2; const f: P3[] = [[x * s - 0.6, q(5.6), 5.6 * s], [x * s + 0.6, q(5.6), 5.6 * s], [x * s + 0.6, q(1.6), 1.6 * s], [x * s - 0.6, q(1.6), 1.6 * s]]; m.face(s > 0 ? f : [f[1], f[0], f[3], f[2]], '#b4b8b2', SHEET); }
  m.put(-323, 118, Math.PI / 2); building(m, { half: [14, 4.5], eaves: 3.9, ridge: 7.5, wall: '#8a6455', roof: '#6e5145' });
  m.piece(false).face([[-2, 0, 4.55], [2, 0, 4.55], [2, 3.4, 4.55], [-2, 3.4, 4.55]], '#2c1f16'); for (const x of [-10, -6, 6, 10]) pane(m, x, 1.2, 0.9, 1, 4.5, 1, x === 6, '#5a4a3c');
  // Two steel grain bins, a row of round bales and a fuel tank.
  for (const [v, r, h] of [[139, 2.7, 9.6], [145.4, 2.2, 7.6]]) { m.put(-324, v); m.rod([0, -1, 0], [0, h, 0], [[0, r], [0.5, r], [1, r]], 16, '#9da3a4', SHEET, [false, false]); m.rod([0, h, 0], [0, h + r * 0.55, 0], [[0, r * 1.03], [0.85, r * 0.22], [1, r * 0.2]], 16, '#8f9698', SHEET); }
  for (let i = 0; i < 6; i++) { m.put(-279.5 + (i % 3) * 1.5, 146 + (i > 2 ? 1.6 : 0), 0, true); m.rod([0, 0.68, -0.6], [0, 0.68, 0.6], [[0, 0.68], [1, 0.68]], 10, '#b99f62', MATT, [true, true]); }
}
function gateway(m: Model) {
  const wood = '#6d6455'; for (const v of [GATE - 3.1, GATE + 1.9]) { m.put(-205, v, 0, true); m.box(-0.11, 0.11, -0.2, 1.45, -0.11, 0.11, wood); }
  m.put(-205, GATE + 1.8, Math.PI + 1.95, true); for (let i = 0; i < 5; i++) m.box(-0.025, 0.025, 0.3 + i * 0.22, 0.38 + i * 0.22, 0.1, 3.8, '#8d8f8c'); for (const z of [0.1, 1.9, 3.75]) m.box(-0.03, 0.03, 0.25, 1.28, z, z + 0.07, '#8d8f8c');
}

// ---- Light -----------------------------------------------------------------------------------------------------------
/** What a sunlit surface away from the crop sends to the eye, before haze. `floor` is how much light the ground under it throws back up. */
const lightOn = (albedo: V3, n: V3, p: V2, sky: Float, floor = vec3(0.1, 0.085, 0.05)): V3 => albedo.mul(U.sunCol.mul(clamp(dot(n, U.sunDir).mul(0.93).add(0.05), 0, 1)).mul(cloudShade(p))
  .add(U.ambCol.mul(n.y.mul(0.3).add(0.62)).mul(sky)).add(U.sunCol.mul(floor).mul(max(U.sunDir.y, 0).add(0.1)).mul(n.y.mul(-0.5).add(0.6))));
// Slides a point on the ground straight towards the eye: it stays where it is on the screen, but wins against the ground under it.
const lift = (p: V3, by: Float): V3 => { const to = U.eye.sub(p).toVar(), d = length(to).toVar(); return p.add(to.div(d).mul(min(by.mul(d.mul(0.012).add(1)), d.mul(0.3)))); };
/** Where the sun's ray through p meets the ground. */
const cast = (p: V3, over = 0): V3 => {
  const run = U.sunDir.xz.div(max(U.sunDir.y, 0.05)), q = p.xz.toVar();
  for (let i = 0; i < 3; i++) q.assign(p.xz.sub(run.mul(max(p.y.sub(terrain(q)), 0)))); return vec3(q.x, terrain(q).add(over), q.y);
};
/** How much light is left in a shadow on the ground, per colour: the sky's share of it. `far` is how long the shadow's ray is. */
const inShadow = (p: V2, far: Float): V3 => { const sky = U.ambCol.mul(0.85), sun = U.sunCol.mul(max(U.sunDir.y, 0).mul(0.85).add(0.1)).mul(cloudShade(p)); const left = sky.div(sky.add(sun)).toVar(); return mix(mix(left, vec3(dot(left, vec3(0.3, 0.6, 0.1))), 0.55), vec3(1), smoothstep(4, 90, far).mul(0.4).add(0.17)); };
/** Shadows multiply what is already drawn there, less so where haze lies in front of it. */
const darken = (by: V3, strength: Float): V3 => { const at = varyingProperty('vec3', 'vGround'), ray = at.sub(U.eye), d = length(ray), clear = withHaze(vec3(1), ray, d, at.y).sub(withHaze(vec3(0), ray, d, at.y)); return mix(vec3(1), by, clamp(clear, 0, 1).mul(strength)); };
const multiply = (o: THREE.MeshBasicNodeMaterialParameters = {}) => new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, ...o });

function solidMaterial() {
  const m = new THREE.MeshBasicNodeMaterial();
  m.colorNode = Fn(() => {
    const p = positionWorld, t = attribute('tint', 'vec4'), at = attribute('uv', 'vec2'), n = normalize(normalLocal).toVar(), dist = distance(U.eye, p).toVar(), V = normalize(U.eye.sub(p)).toVar(), px = pixelAt(dist, V).toVar();
    const is = (k: number) => step(abs(t.w.sub(k)), 0.5), rough = fbmMip(p.xz.add(p.y.mul(vec2(0.6, 0.8))), 7).toVar(), fine = fbmMip(p.xz.add(p.y.mul(vec2(0.8, -0.6))), 1.3);
    // Courses of tiles and the ribs of steel sheet, gone before they are too fine to draw.
    const course = smoothstep(0.02, 0.16, fract(at.y.div(0.3))).mul(0.35).add(0.7), rib = sin(at.x.mul(6.2832 / 0.33)).mul(0.13).add(1), shown = smoothstep(0.03, 0.14, px).oneMinus();
    const albedo = t.xyz.mul(mix(float(1), course, is(TILES).mul(shown))).mul(mix(float(1), rib, is(SHEET).mul(shown))).mul(mix(rough.x.mul(0.5).add(fine.y.mul(0.35)).add(0.58), float(1), is(PAINT).add(is(SHEET).mul(0.6)))).toVar();
    n.assign(normalize(n.add(fine.xyz.sub(0.5).mul(is(LEAFY)).mul(2.2)))); const glass = max(is(GLASS), is(LIT)).toVar(), gloss = max(glass, is(PAINT).mul(0.4)).toVar();
    const lit = lightOn(albedo, n, p.xz, float(1)).toVar(), R = reflect(V.negate(), n).toVar(), edge = pow(clamp(dot(n, V), 0, 1).oneMinus(), 4).mul(0.75).add(0.06);
    // Paint and glass mirror the sky, or the dim land when they face down, and carry a glint of the sun.
    const mirror = mix(U.ambCol.mul(0.09), skyColour(normalize(vec3(R.x, max(R.y, 0.02), R.z))), smoothstep(-0.12, 0.1, R.y)), glint = pow(max(dot(R, U.sunDir), 0), 220).mul(6);
    lit.addAssign(mirror.mul(edge).add(U.sunCol.mul(glint).mul(edge)).mul(gloss));
    // Lamps come on as the light goes, and carry further than their size would let them.
    const dusk = max(U.night, smoothstep(0.06, 0.24, U.sunDir.y).oneMinus().mul(0.6)); lit.addAssign(vec3(1, 0.56, 0.2).mul(is(LIT)).mul(dusk).mul(min(px.mul(4), 4).add(1)).mul(mix(float(0.6), float(0.09), U.night)));
    return withHaze(lit, p.sub(U.eye), dist, p.y);
  })();
  return m;
}
function solidShadow(g: THREE.BufferGeometry) {
  // Only faces turned to the sun land the right way up, so each convex piece darkens the ground once. Later pieces lie a
  // little lower than earlier ones, and the depth test drops them where an earlier one already is.
  const m = multiply({ depthWrite: true }), ground = varyingProperty('vec3', 'vGround'), far = varyingProperty('float', 'vFar');
  m.positionNode = Fn(() => { const at = cast(positionLocal).toVar(); ground.assign(at); far.assign(distance(at, positionLocal)); return lift(at, float(0.46).sub(attribute('part', 'float').mul(0.01))); })();
  m.colorNode = Fn(() => darken(inShadow(ground.xz, far), float(1)))();
  return new THREE.Mesh(g, m);
}

// ---- Lane, yard and grass ---------------------------------------------------------------------------------------------
function createGroundwork() {
  const pos: number[] = [], shape: number[] = [], kind: number[] = [], index: number[] = [];
  const grid = (nx: number, ny: number, at: (i: number, j: number) => [u: number, v: number, x: number, y: number], hx: number, hy: number, k: number) => {
    const o = pos.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const [u, v, x, y] = at(i / nx, j / ny), [X, Z] = cpuToWorld(u, v); pos.push(X, 0, Z); shape.push(x, y, hx, hy); kind.push(k); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = o + j * (nx + 1) + i, b = a + nx + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  const M = 1, VERGE = 1.5; // room for a ragged edge, and the grass beside the lane
  for (const [u, v, hu, hv, k] of ground) grid(Math.ceil(hu / 2.5), Math.ceil(hv / 2.5), (i, j) => { const x = (i * 2 - 1) * (hu + M), y = (j * 2 - 1) * (hv + M); return [u + x, v + y, x, y]; }, hu, hv, k);
  const n = lane.length - 1, full = 650; grid(2, n, (i, j) => { const k = Math.round(j * n), a = lane[Math.max(k - 1, 0)], b = lane[Math.min(k + 1, n)], du = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(du, dv), x = (i * 2 - 1) * (LANE_HALF + VERGE + M); return [lane[k][0] + dv / l * x, lane[k][1] - du / l * x, x, (j * 2 - 1) * full]; }, LANE_HALF + VERGE, 1e4, 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('shape', new THREE.Float32BufferAttribute(shape, 4)); g.setAttribute('part', new THREE.Float32BufferAttribute(kind, 1)); g.setIndex(index);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), at = varyingProperty('vec3', 'vGround');
  m.positionNode = Fn(() => { const p = vec3(positionLocal.x, terrain(positionLocal.xz), positionLocal.z).toVar(); at.assign(p); return lift(p, float(0.07)); })();
  m.colorNode = Fn(() => {
    const s = attribute('shape', 'vec4'), k = attribute('part', 'float'), is = (n: number) => step(abs(k.sub(n)), 0.5), dist = distance(U.eye, at).toVar(), px = pixelAt(dist, normalize(U.eye.sub(at))).toVar();
    // Each noise is laid over a turned, larger copy of itself, or a yard this size would show the tile repeating.
    const turned = vec2(at.x.mul(0.8).sub(at.z.mul(0.6)), at.x.mul(0.6).add(at.z.mul(0.8))), loose = (a: number, b: number) => fbmMip(at.xz, a).add(fbmMip(turned, b)).sub(1).mul(0.72).add(0.5);
    const grain = loose(2.3, 3.7).toVar(), broad = loose(13, 29).toVar(), wide = fbmMip(at.xz, 47).toVar(), x = abs(s.x), earthy = vec3(0.13, 0.095, 0.058);
    // Worn tarmac with paler wheel tracks, mud at the sides and a little grass creeping down the middle.
    const track = smoothstep(0.22, 0.5, abs(x.sub(0.78))).oneMinus(), crown = smoothstep(0.12, 0.34, x).oneMinus().mul(smoothstep(0.4, 0.62, broad.y)).mul(smoothstep(0.1, 0.5, px).oneMinus().mul(0.6).add(0.4));
    const wild = mix(vec3(0.075, 0.11, 0.03), vec3(0.17, 0.165, 0.065), fbmMip(at.xz, 5).z.mul(0.6).add(broad.x.mul(0.4))).toVar();
    const road = mix(mix(vec3(0.125, 0.118, 0.108), vec3(0.2, 0.188, 0.168), track.mul(broad.x.mul(0.5).add(0.25))), mix(earthy, vec3(0.07, 0.1, 0.03), broad.z), max(crown.mul(0.75), smoothstep(1.25, 1.75, x).mul(0.7))), beside = smoothstep(1.6, 1.95, x.add(grain.y.sub(0.5).mul(0.5)));
    const yard = mix(vec3(0.185, 0.17, 0.145), earthy, smoothstep(0.3, 0.8, fbmMip(at.xz, 41).x.mul(0.65).add(broad.x.mul(0.35))).mul(0.8)), stripe = smoothstep(-0.2, 0.2, sin(s.x.mul(6.2832 / 2.4))).mul(0.22).mul(smoothstep(0.3, 0.9, px).oneMinus()).add(0.89), lawn = mix(vec3(0.095, 0.15, 0.04), vec3(0.16, 0.18, 0.065), broad.y).mul(stripe);
    const albedo = mix(road, wild, beside).mul(is(0)).add(yard.mul(is(1))).add(lawn.mul(is(2))).add(mix(earthy, vec3(0.16, 0.13, 0.08), broad.y).mul(is(3))).add(wild.mul(is(4))).mul(grain.x.mul(0.5).add(broad.w.mul(0.3)).add(0.6));
    // Distance inside a rounded box; the edge wanders with the noise.
    const round = mix(mix(float(3), float(12), is(4)), float(0), is(0)), q = abs(s.xy).sub(s.zw).add(round), out = length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(round).add(grain.y.sub(0.5).mul(0.55).add(broad.x.sub(0.5).mul(0.5)).add(wide.y.mul(is(4).mul(11).add(is(1).mul(3))))), soft = max(px.mul(0.7), 0.12);
    const alpha = smoothstep(soft.negate(), soft, out).oneMinus().mul(mix(float(1), broad.x.mul(0.8).add(0.35).min(1), is(3)));
    return vec4(withHaze(lightOn(albedo, vec3(0, 1, 0), at.xz, float(0.95)), at.sub(U.eye), dist, at.y), alpha);
  })();
  return new THREE.Mesh(g, m);
}

// ---- Contact shadows: soft dark patches where something stands on the ground -------------------------------------------------
/** [x, z, half width, half length] in the world, [cos, sin of the turn, softness, 1 if a visitor's]. */
class Contacts {
  place: number[] = []; turn: number[] = [];
  add(u: number, v: number, hx: number, hz: number, yaw = 0, soft = 0.8, visitor = 0) { const [x, z] = cpuToWorld(u, v), a = yaw - TURN; this.place.push(x, z, hx, hz); this.turn.push(Math.cos(a), Math.sin(a), soft, visitor); }
}
function createContacts(c: Contacts) {
  const plane = new THREE.PlaneGeometry(2, 2, 3, 3).rotateX(-Math.PI / 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', plane.attributes.position); g.setIndex(plane.index);
  g.setAttribute('place', new THREE.InstancedBufferAttribute(new Float32Array(c.place), 4)); g.setAttribute('turn', new THREE.InstancedBufferAttribute(new Float32Array(c.turn), 4)); g.instanceCount = c.place.length / 4;
  const m = multiply(), ground = varyingProperty('vec3', 'vGround'), vAt = varyingProperty('vec2', 'vAt'), vShow = varyingProperty('float', 'vShow');
  m.positionNode = Fn(() => {
    const a = attribute('place', 'vec4'), b = attribute('turn', 'vec4'), q = positionLocal.xz.mul(a.zw.add(b.z)).toVar(), p = vec2(q.x.mul(b.x).add(q.y.mul(b.y)).add(a.x), q.y.mul(b.x).sub(q.x.mul(b.y)).add(a.y)).toVar();
    vAt.assign(q); const w = vec3(p.x, terrain(p), p.y).toVar(); ground.assign(w); vShow.assign(mix(float(1), present(vec3(a.x, w.y, a.y)), b.w)); return lift(w, float(0.12));
  })();
  m.colorNode = Fn(() => { const a = attribute('place', 'vec4'), b = attribute('turn', 'vec4'), gap = length(max(abs(vAt).sub(a.zw), 0)).div(b.z), near = max(gap.oneMinus(), 0); return darken(vec3(0.3, 0.32, 0.36), near.mul(near).mul(0.85).mul(vShow)); })();
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
}

// ---- Visitors -----------------------------------------------------------------------------------------------------------
const PEOPLE = 14, SHOE = 0, LEGS = 1, TOP = 2, SKIN = 3, HAIR = 4, PACK = 5;
// They come once the formation is finished, and step out of the way of a camera that gets too close to them.
const present = (at: V3): Float => smoothstep(0.985, 1, U.progress).mul(smoothstep(6.6, 7.3, distance(U.eye, at)));
/** One person, 1.75 m tall, facing +z, arms hanging. The first two of `tint` say which arm (-1, 1) and whether it is the forearm. */
function personModel() {
  const m = new Model(); m.floor = 0; m.put(0, 0); m.at.identity(); m.floor = 0; const grey = '#fff', limb = (side: number, fore: number, make: () => void) => { const o = m.pos.length / 3; make(); for (let i = o; i < m.pos.length / 3; i++) { m.tint[i * 4] = side; m.tint[i * 4 + 1] = fore; } };
  limb(0, 0, () => {
    const ring = (y: number, rx: number, rz: number, z = 0): P3[] => Array.from({ length: 8 }, (_, i): P3 => { const a = -i / 8 * Math.PI * 2; return [Math.cos(a) * rx, y, z + Math.sin(a) * rz]; });
    m.piece(); m.loft([ring(0.84, 0.165, 0.115), ring(1.0, 0.165, 0.115), ring(1.2, 0.17, 0.115, 0.01), ring(1.38, 0.2, 0.115), ring(1.46, 0.15, 0.085, -0.01), ring(1.5, 0.06, 0.06)], grey, TOP);
    m.ball([0, 1.635, 0.012], 0.078, 0.115, 0.095, 7, 5, grey, SKIN); m.ball([0, 1.655, -0.014], 0.09, 0.115, 0.1, 7, 3, grey, HAIR, 0.45); m.rod([0, 1.46, -0.01], [0, 1.58, 0], [[0, 0.052], [1, 0.05]], 5, grey, SKIN, [false, false]);
    m.box(-0.13, 0.13, 1.02, 1.42, -0.27, -0.1, grey, PACK);
    for (const s of [-1, 1]) { m.rod([s * 0.115, 0.05, 0], [s * 0.085, 0.92, 0], [[0, 0.056], [0.48, 0.066], [1, 0.092]], 6, grey, LEGS, [false, false]); m.box(s * 0.12 - 0.045, s * 0.12 + 0.045, 0, 0.09, -0.08, 0.18, grey, SHOE); }
  });
  for (const s of [-1, 1]) { limb(s, 0, () => m.rod([s * 0.185, 1.42, 0], [s * 0.235, 1.15, 0], [[-0.08, 0.035], [0.05, 0.06], [1, 0.046]], 5, grey, TOP, [true, true])); limb(s, 1, () => { m.rod([s * 0.235, 1.17, 0], [s * 0.24, 0.92, 0.02], [[0, 0.046], [1, 0.034]], 5, grey, TOP, [false, true]); m.ball([s * 0.24, 0.875, 0.025], 0.035, 0.06, 0.042, 5, 3, grey, SKIN); }); }
  return m;
}
/** Moves a point of the model to where this visitor has it. Runs in the vertex shader, for the body and for its shadow. */
const stand = (normal?: V3): V3 => {
  const a = attribute('place', 'vec4'), b = attribute('build', 'vec4'), arm = attribute('arms', 'vec4'), limb = attribute('tint', 'vec4'), kind = limb.w, p = positionLocal.toVar();
  const bend = select(limb.x.greaterThan(0), arm.zw, arm.xy), turn = (v: V3, by: Float) => { const c = cos(by).toVar(), s = sin(by).toVar(); v.assign(vec3(v.x, v.y.mul(c).add(v.z.mul(s)), v.z.mul(c).sub(v.y.mul(s)))); };
  for (const [y, by] of [[1.16, bend.y.mul(limb.y)], [1.42, bend.x.mul(abs(limb.x))]] as [number, Float][]) { p.y.subAssign(y); turn(p, by); p.y.addAssign(y); if (normal) turn(normal, by); }
  p.assign(mix(p, vec3(0, 1.2, 0), step(4.5, kind).mul(b.w.oneMinus())));  // no rucksack
  p.assign(p.mul(vec3(b.y, 1, b.y)).mul(b.x));
  // A few shift their weight from one foot to the other.
  const t = U.time.mul(0.42).add(a.x), way = sin(t.add(sin(t.mul(0.37)).mul(1.4))), up = clamp(p.y, 0, 1); p.x.addAssign(way.mul(up).mul(up.mul(-0.6).add(1.6)).mul(0.055).mul(b.z));
  const c = cos(a.w), s = sin(a.w), swing = (v: V3) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))); if (normal) normal.assign(swing(normal));
  return swing(p).add(a.xyz);
};
// Mostly what people wear for a walk in a field; the bright ones are there to be seen from the air.
const TOPS = ['#c8401a', '#5b6470', '#d9d3c4', '#e0b21c', '#3d4a3a', '#8a8f96', '#1f4fa3', '#6e5a48', '#b9c4cc', '#c2251f', '#40465a', '#a59a84', '#e8e4da', '#5e7050'], BOTTOMS = ['#2c3648', '#4a4238', '#1f2226', '#7d705a', '#39424f'], SKINS = ['#d9a684', '#b97f5c', '#e3b896', '#7a4d35', '#c99272'], HAIRS = ['#2a1d14', '#5b3f25', '#8e6c3e', '#17130f', '#9a948a'];
const ARMS = [[0.05, 0.2, 0.08, 0.25], [0.1, 0.15, 0.55, 1.75], [0.95, 1.2, 0.95, 1.2], [0.35, 1.9, 0.35, 1.8], [0.08, 0.2, 1.4, 0.1], [-0.15, 0.6, -0.15, 0.6]];  // at rest, on the phone, taking a picture, folded, pointing, hands behind
const GROUPS = [2, 1, 3, 4, 1, 2, 1];

export function createProps(): Props {
  const solid = new Model(), contacts = new Contacts();
  farm(solid);
  for (const [u, v, x, z] of [[-276, 95, 6, 4], [-267.8, 94.2, 2.3, 2.8], [-300, 157.5, 18, 7], [-323, 118, 4.5, 14], [-324, 139, 1.9, 1.9], [-324, 145.4, 1.5, 1.5], [-278, 146.8, 2.2, 1.4]]) contacts.add(u, v, x, z, 0, x > 3 ? 2 : 1.2);
  const park = (u: number, v: number, yaw: number, make: () => void, x = 0.72, z = 1.95) => { solid.order = 0; solid.put(u, v, yaw, true); make(); contacts.add(u, v, x, z, yaw, 0.6); }, across = Math.PI / 2;
  park(-211.2, GATE - 13.6, across + 0.04, () => car(solid, HATCH, '#7e1f1c')); park(-211.6, GATE - 10.7, across - 0.03, () => car(solid, SALOON, '#7f878c')); park(-211.0, GATE - 7.5, across - Math.PI + 0.05, () => car(solid, TALL, '#26384f'));
  park(-211.3, GATE + 8.2, across + 0.02, () => car(solid, HATCH, '#a3a39c')); park(-211.5, GATE + 11.7, across - 0.05, () => van(solid, '#bfc0ba'), 0.8, 2.4);
  park(-217, -34, 0, () => { tractor(solid, '#9c4a26'); trailer(solid); }, 0.9, 1.5); contacts.add(-217, -39.4, 0.95, 2.8, 0, 0.6);
  park(-286, 119, 2.4, () => car(solid, TALL, '#59605a')); solid.order = 0; gateway(solid);

  const model = personModel(), body = new THREE.InstancedBufferGeometry(), shade = new THREE.InstancedBufferGeometry(), first = contacts.place.length;
  for (let i = 0; i < PEOPLE; i++) contacts.add(0, 0, 0.16, 0.13, 0, 0.34, 1);
  const base = model.geometry(), low = model.geometry(true); for (const k of ['position', 'normal', 'tint']) body.setAttribute(k, base.attributes[k]); body.setIndex(base.index); for (const k of ['position', 'part']) shade.setAttribute(k, low.attributes[k]); shade.setAttribute('tint', base.attributes.tint); shade.setIndex(low.index);
  // With these five that makes eight buffers, the most WebGPU promises.
  const own = (n: string) => { const at = new THREE.InstancedBufferAttribute(new Float32Array(PEOPLE * 4), 4); body.setAttribute(n, at); if (n !== 'top' && n !== 'legs') shade.setAttribute(n, at); return at; }, place = own('place'), build = own('build'), arms = own('arms'), top = own('top'), legs = own('legs'); body.instanceCount = shade.instanceCount = 0;

  const skin = new THREE.MeshBasicNodeMaterial(), vN = varyingProperty('vec3', 'vN'), vShow = varyingProperty('float', 'vShow'), vGround = varyingProperty('vec3', 'vGround'), vFar = varyingProperty('float', 'vFar'), vHue = varyingProperty('vec3', 'vHue'), vHigh = varyingProperty('float', 'vHigh');
  const pick = (list: string[], t: Float) => { const out = vec3(0).toVar(); list.forEach((h, i) => { const c = new THREE.Color(h); out.assign(mix(out, vec3(c.r, c.g, c.b), step(i / list.length, t))); }); return out; };
  skin.positionNode = Fn(() => {
    const n = normalLocal.toVar(), at = stand(n).toVar(), a = attribute('top', 'vec4'), b = attribute('legs', 'vec4'), kind = attribute('tint', 'vec4').w; vN.assign(n); vShow.assign(present(attribute('place', 'vec4').xyz)); vHigh.assign(positionLocal.y);
    vHue.assign(mix(mix(mix(mix(mix(vec3(0.03, 0.028, 0.026), b.xyz, step(0.5, kind)), a.xyz, step(1.5, kind)), pick(SKINS, a.w), step(2.5, kind)), pick(HAIRS, b.w), step(3.5, kind)), b.zyx.mul(0.7).add(0.02), step(4.5, kind))); return at;
  })();
  skin.colorNode = Fn(() => {
    Discard(vShow.lessThan(weave().mul(0.98).add(0.5))); const p = positionWorld, fold = fbmMip(vec2(p.x.add(p.z), p.y).mul(1), 0.9), n = normalize(normalize(vN).add(fold.xyz.sub(0.5).mul(0.5)));
    return withHaze(lightOn(vHue, n, p.xz, smoothstep(0, 0.8, vHigh).mul(0.35).add(0.65), vec3(0.5, 0.41, 0.25)), p.sub(U.eye), distance(U.eye, p), p.y);
  })();
  const dim = multiply({ depthWrite: true });
  dim.positionNode = Fn(() => { const p = stand().toVar(), at = cast(p, 0.18).toVar(); vGround.assign(at); vFar.assign(distance(at, p)); vShow.assign(present(attribute('place', 'vec4').xyz)); return lift(at, float(0.55).sub(attribute('part', 'float').mul(0.012))); })();
  dim.colorNode = Fn(() => darken(inShadow(vGround.xz, vFar), vShow.mul(0.92)))();

  const spots = createContacts(contacts), group = new THREE.Group(), people = new THREE.Mesh(body, skin), shadows = new THREE.Mesh(shade, dim);
  // Solid things after the trees and before the ground they hide. Then, on top of the ground: lane, contact shadows, cast shadows.
  const add = (mesh: THREE.Mesh, order: number) => { mesh.renderOrder = order; group.add(mesh); };
  add(new THREE.Mesh(solid.geometry(), solidMaterial()), 2.5); add(people, 2.6); const lay = createGroundwork(); add(lay, 5.1); add(spots, 5.2); const cover = solidShadow(solid.geometry(true)); cover.frustumCulled = false; add(cover, 5.3); add(shadows, 5.4); people.frustumCulled = shadows.frustumCulled = false;

  function visit({ n, metre, data }: Plan) {
    body.instanceCount = shade.instanceCount = 0; const marks = spots.geometry as THREE.InstancedBufferGeometry; marks.instanceCount = first / 4; if (!data) return;
    // How far inside the laid crop a point is, taking the worst of the cells round it: a thin standing wall may run between two of them.
    const deep = (x: number, z: number) => {
      const a = x / metre + n / 2 - 0.5, b = z / metre + n / 2 - 0.5; let least = 9; for (const j of [Math.floor(b), Math.ceil(b)]) for (const i of [Math.floor(a), Math.ceil(a)]) {
        const d = i < 0 || j < 0 || i >= n || j >= n ? -9 : data[(j * n + i) * 2 + 1]; least = Math.min(least, d - (d > 0 ? 0.5 : 0) * Math.hypot(a - i, b - j) * metre); }
      return least;
    };
    let s = 7; for (let i = 1; i < data.length; i += 97) s = (Math.imul(s, 31) + Math.round(data[i] * 100)) | 0; const r = () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) | 0; return (s >>> 0) / 4294967296; };
    let open: Pair[] = []; for (const need of [0.6, 0.3, 0.05]) { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (data[(j * n + i) * 2 + 1] > need) open.push([(i + 0.5 - n / 2) * metre, (j + 0.5 - n / 2) * metre]); if (open.length > 40) break; open = need > 0.1 ? [] : open; }
    if (!open.length) return;
    // The first group stands as near the middle as it can, the second not far from it, and the rest wherever leaves the widest gaps, all with room to stand.
    const mids: Pair[] = [], taken: Pair[] = [], free = (x: number, z: number, room = 0.75) => taken.every(q => Math.hypot(x - q[0], z - q[1]) > room), reach = Math.max(...open.map(p => Math.hypot(...p))); let k = 0;
    GROUPS.forEach((size, g) => {
      let best = open[0], score = -Infinity; for (let t = 0; t < (g < 2 ? 400 : 26); t++) { const p = open[Math.floor(r() * open.length)], from = Math.hypot(...p), gap = Math.min(reach, ...mids.map(q => Math.hypot(p[0] - q[0], p[1] - q[1]))), v = g === 0 ? -from : g === 1 ? -Math.abs(gap - Math.min(9, reach * 0.3)) : gap - from * 0.15; const fit = v + Math.min(deep(...p), 0.6 + size * 0.25) * 8; if (fit > score) { score = fit; best = p; } }
      mids.push(best); const turn = r() * 6.28, look = r() * 6.28, facing = r() < 0.6;  // in a ring, talking, or side by side, looking at the same thing
      for (let i = 0; i < size; i++, k++) {
        let x = best[0], z = best[1]; if (size > 1) for (let t = 0, wide = 0.62 + size * 0.1; t < 8; t++, wide *= 0.86) { const a = turn + i / size * 6.28 + (r() - 0.5) * 0.7; x = best[0] + Math.sin(a) * wide * (1 + r() * 0.3); z = best[1] + Math.cos(a) * wide * (1 + r() * 0.3); if (deep(x, z) > 0.2 && free(x, z)) break; }
        // No room here without treading on standing crop: step aside to the nearest open spot, or stay away.
        if (deep(x, z) < 0.12 || !free(x, z)) { let least = 6; for (const [a, b] of open) { const far = Math.hypot(a - best[0], b - best[1]); if (far < least && free(a, b, 1)) { least = far; x = a; z = b; } } if (least === 6) { k--; continue; } }
        taken.push([x, z]);
        const yaw = size > 1 && facing ? Math.atan2(best[0] - x, best[1] - z) + (r() - 0.5) * 0.9 : look + (r() - 0.5) * 1.1, tall = (1.6 + r() * 0.3) / 1.75, c = new THREE.Color(TOPS[k]), l = new THREE.Color(BOTTOMS[Math.floor(r() * BOTTOMS.length)]);
        place.setXYZW(k, x, terrainAt(x, z) + 0.05, z, yaw); build.setXYZW(k, tall, 0.92 + r() * 0.24, k === 2 || k === 7 ? 1 : 0, r() < 0.3 ? 1 : 0); arms.setXYZW(k, ...(ARMS[Math.floor(r() * ARMS.length)] as [number, number, number, number])); top.setXYZW(k, c.r, c.g, c.b, r()); legs.setXYZW(k, l.r, l.g, l.b, r());
        const at = marks.attributes.place as THREE.BufferAttribute; at.setXY(first / 4 + k, x, z); at.needsUpdate = true;
      }
    });
    for (const a of [place, build, arms, top, legs]) a.needsUpdate = true; body.instanceCount = shade.instanceCount = k; marks.instanceCount = first / 4 + k;
  }
  group.userData.triangles = [lay.geometry.index!.count, solid.index.length, solid.shade.length, model.index.length * PEOPLE, model.shade.length * PEOPLE, contacts.place.length / 4 * 54].map(v => v / 3);
  return Object.assign(group, { visit });
}
