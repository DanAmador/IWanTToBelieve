// The ground, the canopy sheet, the surrounding countryside, trees and the sky dome.
import * as THREE from 'three/webgpu';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Fn, positionWorld, positionLocal, normalLocal, attribute, varyingProperty, vec2, vec3, vec4, float, mix, smoothstep, normalize, dot, max, min, pow, distance, length, fract, floor, exp, hash, uint, sin, cos, step, screenCoordinate, Discard, clamp, instanceIndex, mod, cross, abs } from 'three/tsl';
import { U, FIELD_HALF, field, terrain, terrainAt, tramline, inField, toField, cpuToField, fallen, fbmMip, speck, patches, cropTop, gustAt, cloudShade, sunThrough, skySeen, lightPlant, withHaze, skyColour, fieldColour, pixelAt } from './shared';
import { TURN } from './land';
import type { Float, V2 } from './types';

// Fine, even noise that the eye reads as a gradient. -0.5..0.5 per pixel.
export const weave = (): Float => { const s = screenCoordinate; return fract(fract(s.x.mul(0.06711056).add(s.y.mul(0.00583715))).mul(52.9829189)).sub(0.5); };

// ---- The pattern of fields, hedges and woods, for the GPU and (to plant trees) the CPU --------------------------
const CW = 330, CH = 250;
const pcg = (n: number) => { const s = (Math.imul(n >>> 0, 747796405) + 2891336453) >>> 0, w = Math.imul(((s >>> ((s >>> 28) + 4)) ^ s) >>> 0, 277803737) >>> 0; return (((w >>> 22) ^ w) >>> 0) / 4294967296; };
function plotAt(x: number, z: number) {
  const u = (x + 46 * Math.sin(z * 0.0061 + 1) + 17 * Math.sin(z * 0.019 + 2.3)) / CW + 0.5, v = (z + 42 * Math.sin(x * 0.0053 + 0.5) + 15 * Math.sin(x * 0.017)) / CH + 0.5, i = Math.floor(u), j = Math.floor(v);
  return { edge: Math.min((0.5 - Math.abs(u - i - 0.5)) * CW, (0.5 - Math.abs(v - j - 0.5)) * CH), wood: pcg((i + 512) * 1024 + j + 512) < 0.13 };
}
const plot = (p: V2) => {
  const u = p.x.add(sin(p.y.mul(0.0061).add(1)).mul(46)).add(sin(p.y.mul(0.019).add(2.3)).mul(17)).div(CW).add(0.5), v = p.y.add(sin(p.x.mul(0.0053).add(0.5)).mul(42)).add(sin(p.x.mul(0.017)).mul(15)).div(CH).add(0.5);
  const id = floor(vec2(u, v)), g = fract(vec2(u, v)).sub(0.5).abs().oneMinus().sub(0.5).mul(vec2(CW, CH));
  return { edge: min(g.x, g.y), seed: uint(id.x.add(512)).mul(uint(1024)).add(uint(id.y.add(512))) };
};
const homeEdge = (p: V2) => { const q = toField(p); return max(q.x.abs(), q.y.abs()).sub(FIELD_HALF); };

function polarGrid() {
  const rings = [0]; for (let r = 1.5; r < 6500; r = r < 330 ? r + 3 : r * 1.04) rings.push(r);
  const seg = 224, pos: number[] = [], inner: number[] = [], outer: number[] = [];
  rings.forEach((r, i) => { for (let s = 0; s < seg; s++) {
    const a = s / seg * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    if (i) { const idx = rings[i - 1] > 286 ? outer : inner, n = (s + 1) % seg, A = (i - 1) * seg; idx.push(A + s, A + n, A + seg + s, A + n, A + seg + n, A + seg + s); }
  } });
  // The field lies inside the first part, so the second needs none of its shading.
  const at = new THREE.Float32BufferAttribute(pos, 3); return [inner, outer].map(idx => { const g = new THREE.BufferGeometry(); g.setAttribute('position', at); g.setIndex(idx); return g; });
}

function groundMaterial(away: boolean) {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  m.positionNode = Fn(() => vec3(positionLocal.x, terrain(positionLocal.xz), positionLocal.z))();
  m.colorNode = Fn(() => {
    const p = positionWorld.xz, V = normalize(U.eye.sub(positionWorld)).toVar(), dist = distance(U.eye, positionWorld).toVar();
    const floorOf = () => {
      const q = toField(p).toVar(), up = vec3(0, 1, 0), px = pixelAt(dist, V).toVar(), soft = max(px.mul(0.6), 0.04).toVar();
      const f = field(p).toVar(), pt = patches(p).toVar(), ease = fallen(f, float(0), float(0.009), soft).toVar(), away = dist.div(U.range).toVar();
      const lay0 = normalize(f.xy.add(vec2(1e-5, 0))).toVar(), fine = float(0).toVar();
      // Smear grain along the lay, from two grids turned against each other so that neither shows.
      for (let i = 0; i < 8; i++) { const at = p.add(lay0.mul((i - 3.5) * 0.047)); fine.addAssign(speck(i % 2 ? vec2(at.x.mul(0.8).sub(at.y.mul(0.6)), at.x.mul(0.6).add(at.y.mul(0.8))) : vec2(at.x.mul(0.34).add(at.y.mul(0.94)), at.y.mul(0.34).sub(at.x.mul(0.94))), i % 2 ? 0.029 : 0.037).x); }
      const streak = smoothstep(0.32, 0.68, fine.div(8)), crumb = speck(p, 0.09).y.mul(0.5).add(fbmMip(p, 3.1).x.mul(0.5)).toVar();
      // The same metre-wide passes the plants are laid in: neighbours lie at slightly different angles, so they catch the light in turn.
      const pass = sin(f.w.div(1.15).add(fbmMip(p, 9).x.mul(1.6)).mul(6.2832)).mul(fbmMip(p, 31).z).mul(smoothstep(0.04, 0.2, px).oneMinus()).mul(U.mess.mul(0.5)).toVar();
      const wander = fbmMip(p, 23).y.sub(0.5).mul(1.1).mul(U.mess).add(pass), cw = cos(wander), sw = sin(wander), lay = vec2(lay0.x.mul(cw).sub(lay0.y.mul(sw)), lay0.x.mul(sw).add(lay0.y.mul(cw)));
      // Beyond the last plants, the floor stands in for the cut wall seen under the edge of the canopy sheet.
      const wall = smoothstep(3.4, 4.6, away.mul(mix(float(1), float(5 / 2.6), smoothstep(0.08, 0.4, V.y)))).mul(ease.oneMinus()).mul(tramline(q)).toVar(), y = mix(float(0.03), U.height.mul(0.55), wall);
      const sun = sunThrough(p, y, cropTop(pt), 1).toVar(), sky = skySeen(f, y, ease, streak).toVar();
      const earth = lightPlant({ albedo: mix(U.soil.mul(crumb.mul(0.9).add(0.45)), U.stem.mul(0.7), wall), T: vec3(0.6, 0, 0.8), n: up, V, sun, sky, leafy: float(1), gloss: float(0) });
      const T = normalize(vec3(lay.x, 0.1, lay.y));
      const mat = lightPlant({ albedo: U.laid.mul(streak.mul(0.8).add(0.32)).mul(pt.y.mul(0.5).add(0.76)), T, n: up, V, sun, sky, leafy: float(0.25), gloss: float(1.4) }).mul(smoothstep(40, 160, dist).mul(0.22).add(1));
      return { f, colour: mix(earth, mix(earth, mat, ease), mix(tramline(q, px.mul(0.3)), float(1), ease.mul(0.6))), home: inField(q) };
    };

    // Neighbouring land: each plot has its own crop, rows running its own way, and ground that varies within it.
    const c = plot(p), r1 = hash(c.seed), r2 = hash(c.seed.add(uint(9176))).toVar(), broad = fbmMip(p, 420).toVar(), mid = fbmMip(p, 61);
    const wood = step(r1, 0.13), t = r1.sub(0.13).div(0.87);
    const kinds: [number, string][] = [[0.2, '#8d6d2c'], [0.34, '#a88f58'], [0.6, '#48602a'], [0.74, '#647634'], [0.84, '#5a4632'], [0.92, '#a8900f'], [1.01, '#39512a']];
    const land = vec3(0.1).toVar(); kinds.reverse().forEach(([e, h]) => { const k = new THREE.Color(h); land.assign(mix(land, vec3(k.r, k.g, k.b), step(t, e))); });
    const a = r2.mul(3.14), along = p.x.mul(cos(a)).add(p.y.mul(sin(a)));
    const rows = smoothstep(250, 900, dist).oneMinus().mul(sin(along.mul(0.262)).mul(0.5).add(0.5).pow(24)).mul(0.35);
    land.mulAssign(broad.x.mul(0.55).add(mid.y.mul(0.45)).add(0.5).mul(rows.oneMinus()));
    land.assign(mix(land, vec3(0.022, 0.035, 0.012), wood.mul(0.9)));
    const hedge = min(c.edge, homeEdge(p).sub(5).abs()).toVar(), verge = smoothstep(2.5, 8, hedge.add(mid.x.sub(0.5).mul(5)));
    land.assign(mix(vec3(0.05, 0.075, 0.022), land, verge));
    // Hedge shadows fall away from the sun.
    const cast = U.sunDir.xz.div(max(U.sunDir.y, 0.12)).mul(2.2), shade = smoothstep(1, 5, min(plot(p.add(cast)).edge, homeEdge(p.add(cast)).sub(5).abs())).mul(0.6).add(0.4);
    // The land's own slope to the sun.
    const e = 14, slope = normalize(vec3(terrain(p.sub(vec2(e, 0))).sub(terrain(p.add(vec2(e, 0)))), e * 2, terrain(p.sub(vec2(0, e))).sub(terrain(p.add(vec2(0, e))))));
    const lit = land.mul(U.sunCol.mul(clamp(dot(slope, U.sunDir).mul(0.85).add(0.1), 0, 1)).mul(shade).mul(cloudShade(p)).add(U.ambCol.mul(0.85)));
    if (away) return withHaze(lit, positionWorld.sub(U.eye), dist, positionWorld.y);
    const { f, colour, home } = floorOf();
    return withHaze(mix(mix(lit, colour, home), fieldColour(f), U.debug.mul(0.88).mul(home)), positionWorld.sub(U.eye), dist, positionWorld.y);
  })();
  return m;
}
export function createGround() {
  const group = new THREE.Group(); polarGrid().forEach((g, i) => { const mesh = new THREE.Mesh(g, groundMaterial(i === 1)); mesh.frustumCulled = false; group.add(mesh); }); return group;
}

// Seen from any distance, standing crop closes into a surface. This sheet sits near the top of the crop, is cut away
// where the field map says it has fallen, and fades in as single plants become too small to draw.
export function createCanopy() {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, alphaToCoverage: true });
  // Fades in through the four samples of each pixel, with a little noise between steps, so the change has no visible weave.
  // It comes in sooner when seen from above, where thinning plants would show the soil between them.
  const ranges = () => { const V = normalize(U.eye.sub(positionWorld)); return distance(U.eye, positionWorld).div(U.range).div(mix(float(2), float(1), smoothstep(0.08, 0.4, V.y))); };
  m.opacityNode = Fn(() => clamp(smoothstep(0.6, U.full, ranges()).mul(1.25).add(weave().sub(0.5).mul(0.25)), 0, 1))();
  m.positionNode = Fn(() => vec3(positionLocal.x, terrain(positionLocal.xz).add(U.height.mul(cropTop(patches(positionLocal.xz))).mul(0.78)), positionLocal.z))();
  m.colorNode = Fn(() => {
    const p = positionWorld.xz, q = toField(p).toVar(), V = normalize(U.eye.sub(positionWorld)).toVar(), dist = distance(U.eye, positionWorld).toVar(), f = field(p).toVar(), pt = patches(p).toVar();
    const px = pixelAt(dist, V).toVar(), soft = max(px.mul(0.6), 0.06), rag = fbmMip(p, 2.3).toVar();
    const gone = max(fallen(f, rag.x.sub(0.5).mul(0.5), float(0), soft), tramline(q.add(vec2(rag.y.sub(0.5).mul(0.25), 0)), px.mul(0.3)).oneMinus()).toVar();
    Discard(gone.greaterThan(0.97).or(inField(q).lessThan(0.5)).or(ranges().lessThan(0.6)));
    // From here on this is not a surface but a view into the stand. The line of sight goes down between the plants in a few
    // steps, each lit by the sun that reaches that depth. Clumps and rows are differences in height, so they hide and shade
    // each other as they should. Mipmaps flatten them with distance, which leaves an even stand rather than a shimmer.
    const turned = (q: V2) => vec2(q.x.mul(0.8).sub(q.y.mul(0.6)), q.x.mul(0.6).add(q.y.mul(0.8)));
    const seen = smoothstep(0.12, 0.45, U.pixel.mul(dist).div(U.rowGap).div(max(V.y, 0.04))).oneMinus().toVar(), calm = smoothstep(30, 170, dist).mul(-0.3).add(1).toVar();
    const fine = (q: V2) => fbmMip(turned(q), 3.7).x.sub(0.5).add(cos(toField(q).x.div(U.rowGap).mul(6.2832)).mul(0.6).mul(U.rowDepth).mul(seen));
    const high = U.height.mul(cropTop(pt)).toVar(), wide = fbmMip(p, 31).z.sub(0.5).mul(0.9).toVar(), topAt = (q: V2, small = true) => { const d = fbmMip(q, 9.1).y.sub(0.5).add(wide).add(small ? fine(q) : 0).mul(U.rough).mul(calm).mul(0.55).toVar(); return d.div(abs(d).mul(2.2).add(1)).add(1).mul(high); };  // eased, so no dip turns into a hole
    const flat = max(length(U.sunDir.xz), 0.001), rise = max(U.sunDir.y, 0.035).div(flat).toVar(), dir = U.sunDir.xz.div(flat).toVar();
    const near = abs(f.w).toVar(), side = mix(float(40), near.add(0.05), fallen(field(p.add(dir.mul(near.add(0.15)))), float(0), float(0))).toVar();  // crop left before a cut side, if one faces the sun
    const unripe = smoothstep(0.42, 0.74, pt.x.mul(0.75).add(pt.z.mul(0.25))).mul(U.patchy), clump = pt.y.mul(0.5).add(0.76).toVar();
    const heads = mix(U.canopy, U.green, unripe.mul(0.7)).mul(clump).toVar(), stems = mix(U.leaf, U.stem, 0.4).mul(clump).toVar();
    const lean = U.windDir.mul(U.wind).mul(gustAt(p)).mul(0.4), T = normalize(vec3(lean.x, 1, lean.y)).toVar(), n = normalize(V.add(vec3(0, 0.6, 0))).toVar(), cloud = cloudShade(p).toVar();
    const back = min(high.mul(0.42).div(max(V.y, 0.08)), 1.6).toVar(), lit = vec3(0).toVar(), clear = float(1).toVar();  // start above the highest clump
    let from = 0; for (const to of [0.36, 0.68, 1.1, 1.9]) {
      const along = back.mul((from + to) / 2).sub(back), q = p.sub(V.xz.mul(along)).toVar(), y = high.mul(0.78).sub(V.y.mul(along)).toVar(), deep = topAt(q).sub(y).toVar();
      const block = exp(smoothstep(-0.06, 0.06, deep).mul(back).mul(to - from).mul(-5.5)).toVar(), next = topAt(q.add(dir.mul(0.9)), false);
      const through = min(max(deep, 0).div(rise).add(max(next.sub(y).sub(rise.mul(0.9)), 0).mul(0.9)), side), share = clamp(y.div(high), 0, 1);
      const sky = exp(max(deep, 0).div(high).mul(-1.9)).mul(0.9).add(0.06);
      lit.addAssign(lightPlant({ albedo: mix(stems, heads, smoothstep(0.35, 0.85, share)), T, n, V, sun: exp(U.sigma.mul(through).negate()).mul(cloud), sky, leafy: float(0.4), gloss: float(0.5), many: float(1) }).mul(clear).mul(block.oneMinus()));
      clear.mulAssign(block); from = to;
    }
    lit.addAssign(stems.mul(U.ambCol).mul(0.16).mul(clear)); lit.mulAssign(U.cover.mul(1.2));
    return vec4(withHaze(mix(lit, fieldColour(f), U.debug.mul(0.88)), positionWorld.sub(U.eye), dist, positionWorld.y), gone.oneMinus());  // edges resolve through the pixel's four samples
  })();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(FIELD_HALF * 2, FIELD_HALF * 2, 200, 200).rotateX(-Math.PI / 2).rotateY(-TURN), m); mesh.frustumCulled = false; return mesh;
}

// ---- Trees and hedges ------------------------------------------------------------------------------------------
function blob(detail: number, parts: number, seed: number) {
  const pos: number[] = [], nor: number[] = [], v = new THREE.Vector3(), c = new THREE.Vector3(); let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < parts; k++) {
    const g = new THREE.IcosahedronGeometry(1, detail), a = g.attributes.position, size = parts === 1 ? 1 : 0.36 + r() * 0.24, turn = k * 2.4 + r();
    c.set(parts === 1 ? 0 : Math.cos(turn) * 0.62 * (1 - k / parts * 0.7), parts === 1 ? 0.55 : 0.5 + k / parts * 0.75, parts === 1 ? 0 : Math.sin(turn) * 0.62 * (1 - k / parts * 0.7));
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).normalize(); const lump = 1 + 0.13 * Math.sin(v.x * 5 + seed + k) * Math.sin(v.y * 6 + k) + 0.09 * Math.sin(v.z * 9 + v.x * 7 + seed);
      nor.push(v.x, v.y, v.z); v.multiplyScalar(size * lump); v.y *= 0.86; v.add(c); pos.push(v.x, Math.max(v.y, 0), v.z);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return mergeVertices(g, 1e-5);
}
function treeMaterial() {
  const vN = varyingProperty('vec3', 'vN'), vT = varyingProperty('vec4', 'vT'), m = new THREE.MeshBasicNodeMaterial({ side: THREE.FrontSide });
  m.positionNode = Fn(() => {
    const a = attribute('place', 'vec4'), b = attribute('shape', 'vec4'), c = cos(b.x), s = sin(b.x), l = positionLocal, n = normalLocal;
    vN.assign(vec3(n.x.mul(c).sub(n.z.mul(s)), n.y, n.x.mul(s).add(n.z.mul(c)))); vT.assign(vec4(l.y, b.z, b.w, a.w));
    const sway = sin(U.time.mul(1.3).add(b.x.mul(9))).mul(U.wind).mul(l.y).mul(l.y).mul(0.02);
    return vec3(l.x.mul(c).sub(l.z.mul(s)).mul(a.w).add(a.x).add(sway.mul(a.w)), l.y.mul(b.y).add(a.y).sub(0.3), l.x.mul(s).add(l.z.mul(c)).mul(a.w).add(a.z));
  })();
  m.colorNode = Fn(() => {
    const p = positionWorld, V = normalize(U.eye.sub(p)).toVar(), dist = distance(U.eye, p).toVar();
    const leaf = fbmMip(p.xz.add(p.y.mul(vec2(0.7, 0.9))), 13).toVar(), bump = fbmMip(p.xy.add(p.z.mul(0.6)), 9);
    const n = normalize(normalize(vN).add(leaf.xyz.sub(0.5).mul(1.7)).add(bump.xyz.sub(0.5).mul(1.1))).toVar();
    Discard(dot(normalize(vN), V).lessThan(leaf.w.sub(0.36).mul(1.3)));  // ragged, leafy outline
    const L = U.sunDir, nl = dot(n, L), towards = pow(max(dot(V, L).negate(), 0), 4), sky = vT.x.mul(0.6).add(0.25).min(1).mul(leaf.x.mul(0.9).add(0.35)).mul(n.y.mul(0.3).add(0.7));
    const base = mix(vec3(0.05, 0.085, 0.022), vec3(0.12, 0.13, 0.03), vT.y).mul(vT.z.mul(0.5).add(0.7));
    const thin = smoothstep(0.75, 0.15, dot(normalize(vN), V));
    const lit = base.mul(U.sunCol.mul(clamp(nl.mul(0.75).add(0.2), 0, 1).mul(smoothstep(0.2, 0.75, leaf.y.add(vT.x.mul(0.3)))).add(vec3(1.5, 1.7, 0.5).mul(towards).mul(thin))).mul(cloudShade(p.xz)).add(U.ambCol.mul(sky)));
    return withHaze(lit, p.sub(U.eye), dist, p.y);
  })();
  return m;
}
export function createTrees() {
  let s = 20011; const r = () => (s = (s * 48271) % 2147483647) / 2147483647, sets = new Map<number, [place: number[], shape: number[]]>();
  // Bushes, distant trees and near trees get different models, each split into sectors so the ones out of view cost nothing.
  const put = (x: number, z: number, w: number, h: number) => {
    const d = Math.hypot(x, z), kind = w < 3.3 ? (d < 800 ? 0 : 3) : d < 600 ? 2 : d < 1100 ? 1 : 4, sector = Math.floor((Math.atan2(z, x) / Math.PI + 1) * 8) % 16, key = kind * 100 + sector * 2 + (d < 700 ? 0 : 1);
    if (!sets.has(key)) sets.set(key, [[], []]); const g = sets.get(key)!; g[0].push(x, terrainAt(x, z), z, w); g[1].push(r() * 6.28, h, r(), r());
  };
  for (let k = 0; k < 230000; k++) {
    const d = 205 + 2700 * r() ** 1.35, a = r() * Math.PI * 2, x = Math.cos(a) * d, z = Math.sin(a) * d, [u, v] = cpuToField(x, z);
    const out = Math.max(Math.abs(u), Math.abs(v)) - FIELD_HALF; if (out < 9) continue;
    const c = plotAt(x, z), gap = Math.sin(x * 0.021 + z * 0.013) * Math.sin(z * 0.017 - 1) > 0.72;
    if (c.wood && c.edge > 4) { if (r() < 0.17) { const w = 4 + r() * 3.4; put(x, z, w, w * (1.0 + r() * 0.35)); } }
    else if (c.edge < 2.4 && !gap) { if (r() < 0.045) { const w = 3.6 + r() * 3.4; put(x, z, w, w * (0.95 + r() * 0.4)); } else if (r() < 0.6) { const w = 1.6 + r() * 1.3; put(x, z, w, w * (0.85 + r() * 0.5)); } }
  }
  for (let t = 0; t < 4; t++) for (let k = -FIELD_HALF - 5; k < FIELD_HALF + 5; k += 1.5 + r() * 0.8) { // hedge round the home field
    const e = (FIELD_HALF + 5 + (r() - 0.5) * 1.4) * (t < 2 ? 1 : -1), u = t % 2 ? k : e, v = t % 2 ? e : k, cu = u * Math.cos(TURN) - v * Math.sin(TURN), cv = u * Math.sin(TURN) + v * Math.cos(TURN);
    if (Math.sin(k * 0.05 + t * 2) > 0.96) continue;
    if (r() < 0.075) { const w = 3.4 + r() * 3.2; put(cu, cv, w, w * (0.95 + r() * 0.4)); } else { const w = 1.35 + r() * 0.9; put(cu, cv, w, w * (0.9 + r() * 0.4)); }
  }
  const group = new THREE.Group(), material = treeMaterial(), models = [blob(1, 2, 31), blob(1, 4, 31), blob(2, 8, 77), blob(0, 2, 31), blob(0, 4, 31)], at = new THREE.Vector3(); group.userData.count = 0;
  for (const [key, [place, shape]] of sets) {
    const model = models[Math.floor(key / 100)], g = new THREE.InstancedBufferGeometry(), box = new THREE.Box3(); g.setAttribute('position', model.attributes.position); g.setAttribute('normal', model.attributes.normal); g.setIndex(model.index);
    g.setAttribute('place', new THREE.InstancedBufferAttribute(new Float32Array(place), 4)); g.setAttribute('shape', new THREE.InstancedBufferAttribute(new Float32Array(shape), 4)); g.instanceCount = place.length / 4;
    for (let n = 0; n < place.length; n += 4) box.expandByPoint(at.set(place[n], place[n + 1], place[n + 2]));
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 20; g.boundingBox = box.expandByScalar(20);
    group.add(new THREE.Mesh(g, material)); group.userData.count += g.instanceCount;
  }
  return group;
}

export function createSky() {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false });
  m.colorNode = Fn(() => {
    const d = normalize(positionLocal).toVar(), L = U.sunDir, s = dot(d, L).toVar(), rise = max(d.y, 0.001), air = skyColour(d).toVar();
    // Fair-weather cumulus on a flat layer: density, then a second look towards the sun to see how much is in the way.
    const at = d.xz.div(rise.add(0.07)).mul(1000).add(U.time.mul(vec2(5, 2))).toVar(), warp = fbmMip(at, 2600).zw.sub(0.5).mul(900);
    const thick = (o: V2) => { const c = at.add(o); return fbmMip(c.add(warp.mul(0.35)), 5200).x.mul(0.62).add(fbmMip(c.add(warp), 1350).y.mul(0.3)).add(fbmMip(c, 360).z.mul(0.08)); };
    const cover = mix(float(0.66), float(0.43), U.clouds), dens = smoothstep(cover, cover.add(0.17), thick(vec2(0))).toVar();
    const ahead = smoothstep(cover, cover.add(0.24), thick(L.xz.mul(230))), through = exp(ahead.mul(-2.4)), rim = pow(max(s, 0), 9);
    const white = U.sunCol.mul(through.mul(0.3).add(rim.mul(through).mul(dens.oneMinus().mul(0.55).add(0.08))).add(0.012)).add(U.ambCol.mul(mix(float(1.15), float(0.85), dens)));
    // High thin streaks.
    const wisp = fbmMip(vec2(at.x.mul(0.45), at.y.mul(1.6)).add(warp.mul(1.3)), 7600).w.mul(0.7).add(fbmMip(vec2(at.x.mul(0.8), at.y.mul(3)).add(warp), 1900).x.mul(0.3)), veil = smoothstep(0.46, 0.8, wisp).mul(0.42).mul(U.clouds);
    const horizon = smoothstep(0.015, 0.2, d.y);
    air.assign(mix(air, U.sunCol.mul(rim.mul(0.3).add(0.09)).add(U.ambCol.mul(0.9)), veil.mul(horizon)));
    // Stars and moon.
    const cell = floor(d.mul(210)), spark = hash(uint(cell.x.add(300)).mul(uint(601)).add(uint(cell.y.add(300))).mul(uint(601)).add(uint(cell.z.add(300)))), where = length(fract(d.mul(210)).sub(0.5));
    air.addAssign(vec3(0.75, 0.85, 1).mul(smoothstep(0.9965, 1, spark)).mul(smoothstep(0.1, 0.42, where).oneMinus()).mul(U.night).mul(horizon).mul(0.55));
    const disc = mix(U.sunCol.mul(smoothstep(0.99988, 0.99993, s)).mul(40).add(U.sunCol.mul(pow(max(s, 0), 900)).mul(1.6)).add(U.sunCol.mul(pow(max(s, 0), 90)).mul(0.12)), vec3(0.6, 0.66, 0.72).mul(smoothstep(0.99991, 0.99994, s)).add(vec3(0.05, 0.06, 0.08).mul(pow(max(s, 0), 260))), U.night);
    return mix(air.add(disc), white, dens.mul(horizon).mul(0.94));
  })();
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(8000, 64, 32), m); mesh.frustumCulled = false; return mesh;
}

// ---- Life in the air -------------------------------------------------------------------------------------------
// Pollen and chaff drifting round a person on foot. A fixed set of specks wraps about the viewer, so it never runs out.
export function createMotes() {
  const box = 9, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 420;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), vGlow = varyingProperty('vec3', 'vGlow'), vAt = varyingProperty('vec2', 'vAt');
  m.positionNode = Fn(() => {
    const r = (k: number) => hash(instanceIndex.mul(uint(7)).add(uint(k))), t = U.time, a = r(1).mul(6.28), still = U.wind.mul(1.1).add(0.08);
    const drift = vec3(U.windDir.x.mul(t).mul(still).add(sin(t.mul(0.5).add(a)).mul(0.35)), sin(t.mul(0.37).add(a.mul(3))).mul(0.3), U.windDir.y.mul(t).mul(still).add(cos(t.mul(0.43).add(a)).mul(0.35)));
    const at = mod(vec3(r(2), r(3), r(4)).mul(box).add(drift).sub(U.eye), box).sub(box / 2).toVar(), far = length(at), V = normalize(at).negate();
    const side = normalize(cross(vec3(0, 1, 0), V)), up = cross(V, side), size = max(r(5).mul(0.0016).add(0.0011), far.mul(U.pixel).mul(0.8));
    const above = smoothstep(0, 0.5, at.y.add(U.eye.y).sub(terrain(at.xz.add(U.eye.xz)))), fade = smoothstep(0.35, 1, far).mul(smoothstep(box * 0.36, box * 0.5, far).oneMinus()).mul(above);
    const towards = max(dot(V, U.sunDir).negate(), 0), shine = pow(towards, 6).mul(2.2).add(0.05), blink = sin(t.mul(r(6).mul(2).add(1)).add(a)).mul(0.4).add(0.6);
    vGlow.assign(U.sunCol.mul(shine).mul(blink).mul(fade).mul(U.night.mul(0.7).oneMinus()).mul(U.walker.z)); vAt.assign(positionLocal.xy);
    return U.eye.add(at).add(side.mul(positionLocal.x).add(up.mul(positionLocal.y)).mul(size));
  })();
  m.colorNode = Fn(() => vec4(vGlow.mul(smoothstep(0.2, 1, length(vAt)).oneMinus()), 1))();
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
}
// A loose flock of rooks wheeling over the field, for scale. Two flapping wings and a body each.
export function createBirds() {
  const g = new THREE.InstancedBufferGeometry(), v: number[] = [], add = (...p: number[]) => v.push(...p); // x across, z forward
  for (const s of [-1, 1]) { add(0, 0, 0.16, s * 0.24, 0, 0.12, 0, 0, -0.12); add(s * 0.24, 0, 0.12, s * 0.24, 0, -0.1, 0, 0, -0.12); add(s * 0.24, 0, 0.12, s * 0.5, 0, -0.06, s * 0.24, 0, -0.1); }
  add(-0.05, 0, 0.1, 0.05, 0, 0.1, 0, 0, 0.28); add(-0.05, 0, 0.1, 0, 0, -0.3, 0.05, 0, 0.1); add(-0.02, 0, -0.1, -0.09, 0, -0.34, 0.09, 0, -0.34);
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.instanceCount = 17;
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), vLit = varyingProperty('vec3', 'vLit');
  m.positionNode = Fn(() => {
    const r = (k: number) => hash(instanceIndex.mul(uint(11)).add(uint(k + 40))), t = U.time, l = positionLocal;
    const pace = r(1).mul(0.03).add(0.085), a = t.mul(pace).add(r(2).mul(1.5)), wide = r(3).mul(26).add(48), wob = sin(t.mul(0.23).add(r(4).mul(6.28)));
    const mid = vec2(sin(t.mul(0.011)).mul(60).add(30), cos(t.mul(0.013)).mul(60).sub(20)), at = vec3(mid.x.add(cos(a).mul(wide)), r(5).mul(9).add(24).add(wob.mul(3)), mid.y.add(sin(a).mul(wide.mul(0.8)))).toVar();
    const fwd = normalize(vec3(sin(a).negate(), 0, cos(a).mul(0.8))), right = vec3(fwd.z, 0, fwd.x.negate()), glide = smoothstep(-0.2, 0.5, sin(t.mul(0.6).add(r(6).mul(6.28))));
    const beat = sin(t.mul(r(7).mul(2).add(9)).add(r(8).mul(6.28))).mul(glide).mul(0.9).add(0.18), out = abs(l.x), bank = l.x.mul(0.35);
    const pos = at.add(right.mul(l.x)).add(fwd.mul(l.z)).add(vec3(0, out.mul(beat).sub(bank), 0)).toVar(); pos.y.addAssign(terrain(mid));
    vLit.assign(withHaze(U.ambCol.mul(0.035).add(U.sunCol.mul(0.02)), pos.sub(U.eye), distance(U.eye, pos), pos.y)); return pos;
  })();
  m.colorNode = Fn(() => vLit)();
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
}
