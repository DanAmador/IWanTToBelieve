// Draws any crop from crops.ts. No simulation state: every plant is worked out from its grid index and the field map.
// The field is a quadtree of tiles. Each level doubles plant spacing, and the plants dropped between levels shrink
// away before the switch, so detail changes are continuous. The CPU picks visible tiles; the GPU does the rest.
import * as THREE from 'three/webgpu';
import { Fn, attribute, varyingProperty, uint, float, vec2, vec3, vec4, hash, mix, smoothstep, step, exp2, distance, length, normalize, cross, dot, sin, cos, max, min, mod, radians, select, sign, abs, atan, Discard } from 'three/tsl';
import { U, FIELD_HALF, field, terrain, terrainAt, tramline, inField, toWorld, cpuToField, cpuToWorld, fallen, fbm, patches, cropTop, gustAt, sunThrough, skySeen, lightPlant, withHaze, fieldColour } from './shared';
import type { CropId, CropSpec, Detail } from './types';

// Past FAR ranges the canopy sheet is all anyone can see, so plants shrink away and stop being drawn.
const FAR = 6.5, N = 32, LEVELS = 7, OFFSET = 8192, CAP = 4096, PART = { stem: 0, head: 1, leaf: 2, petal: 3, awn: 4 };

function tileGeometry(crop: CropSpec, detail: Detail) {
  const cell: number[] = [], vtx: number[] = [], org: number[] = [], index: number[] = [], ribbons = crop.ribbons(detail);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (const r of ribbons) r.pts.forEach(([s, w, q = 0], n) => {
    for (const side of [-1, 1]) { cell.push(i, j, PART[r.part] + (r.flower ? 0.1 + 0.3 * n : 0)); vtx.push(s, side, w, q); org.push(r.len, r.el * Math.PI / 180, r.droop, r.az * Math.PI / 180); }
    if (n) { const b = cell.length / 3 - 4; index.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  });
  const g = new THREE.InstancedBufferGeometry(), f32 = (a: number[] | Float32Array, n: number) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', f32(new Float32Array(cell.length), 3)); g.setAttribute('cell', f32(cell, 3)); g.setAttribute('vtx', f32(vtx, 4)); g.setAttribute('org', f32(org, 4));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
  const tiles = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); tiles.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('tile', tiles); g.instanceCount = 0; return g;
}

function cropMaterial(crop: CropSpec, detail: Detail) {
  const vCol = varyingProperty('vec3', 'vCol'), vAux = varyingProperty('vec4', 'vAux'), up = vec3(0, 1, 0);
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  m.positionNode = Fn(() => {
    const tile = attribute('tile', 'vec4'), cell = attribute('cell', 'vec3'), vtx = attribute('vtx', 'vec4'), org = attribute('org', 'vec4');
    const s = vtx.x, side = vtx.y, q = vtx.w, part = cell.z;
    const is = (n: number) => step(n - 0.5, part).mul(step(part, n + 0.5));
    const head = is(1).toVar(), leaf = is(2).toVar(), petal = is(3).toVar(), awn = is(4).toVar(), organ = step(0.0001, org.x);

    // Which plant this is. Its index is shared by every level, so its randomness is too.
    const gi = tile.xy.add(cell.xy.mul(exp2(tile.z))).toVar();
    const ux = uint(gi.x.add(OFFSET)).toVar(), uz = uint(gi.y.add(OFFSET)).toVar(), seed = ux.mul(uint(16384)).add(uz).toVar();
    const rnd = (k: number) => hash(seed.add(uint(k * 268435456 >>> 0)));
    const h1 = rnd(1).toVar(), h2 = rnd(2).toVar(), h3 = rnd(3).toVar(), h4 = rnd(4).toVar(), h5 = rnd(5).toVar(), h6 = rnd(6).toVar();
    // Scatter each plant by the coarsest grid it survives to, so no level shows a lattice. Row crops stay in their rows.
    const bits = ux.bitOr(uz).toVar(), low = min(float(bits.bitAnd(bits.bitNot().add(uint(1)))), 64);
    const scatter = vec2(h1, h2).sub(0.5).mul(low).mul(crop.jitter < 1 ? vec2(0, 0.96) : 0.96).add(crop.jitter < 1 ? vec2(h1.sub(0.5).mul(crop.jitter), 0) : 0);
    const fq = gi.add(scatter).mul(vec2(...crop.spacing)).toVar(), p = toWorld(fq).toVar();

    const ground = terrain(p).toVar(), dist = distance(U.eye, vec3(p.x, ground.add(0.5), p.y)).toVar();
    const fade = smoothstep(0.62, 0.96, dist.div(U.range.mul(exp2(tile.z)))).toVar();
    const keep = min(mod(cell.x, 2).add(mod(cell.y, 2)), 1).mul(fade).oneMinus().mul(smoothstep(FAR * 0.55, FAR, dist.div(U.range)).oneMinus()).toVar(), coarse = tile.z.add(fade).toVar();

    const f = field(p).toVar(), pt = patches(p).toVar(), fl = fallen(f, h3.sub(0.5).mul(0.24), h4.mul(0.018)).toVar();
    const present = mix(tramline(fq), float(1), fl.mul(0.6)).mul(inField(fq)).toVar();
    const len = U.height.mul(h5.sub(0.5).mul(crop.vary * 1.4).add(1)).mul(cropTop(pt)).mul(present).mul(keep).toVar();

    // Standing: a natural lean, gusts, and each plant swaying at its own pace.
    const gust = gustAt(p, detail < 2).toVar(), beat = sin(U.time.mul(h1.mul(1.7).add(2.6)).add(h2.mul(6.28))).mul(gust.mul(0.09).add(0.025));
    const a0 = h2.mul(6.283), lean = vec2(cos(a0), sin(a0)).mul(h3.mul(0.2).add(0.03).mul(crop.nod ? 1 : 0.45)).toVar();
    lean.addAssign(U.windDir.mul(gust.mul(0.62).add(beat).add(0.05).mul(U.wind).mul(crop.sway)));
    const away = p.sub(U.walker.xy), near = length(away).add(0.001);  // the walker parts the crop
    lean.addAssign(away.div(near).mul(smoothstep(0.1, 0.9, near).oneMinus()).mul(1.15).mul(U.walker.z));

    // Fallen: follow the vector field, laid in overlapping passes about a metre wide, ruffled by clump and by plant.
    const loose = fbm(p, 9).toVar(), swath = f.w.div(1.15).add(loose.x.mul(0.5)).fract().toVar();
    const ruffle = loose.y.sub(0.5).mul(1.9).add(h4.sub(0.5).mul(0.75)).add(swath.sub(0.5).mul(0.8)).mul(U.mess), cr = cos(ruffle), sr = sin(ruffle);
    const lay = normalize(vec2(f.x.mul(cr).sub(f.y.mul(sr)), f.x.mul(sr).add(f.y.mul(cr))));
    const ease = fl.mul(fl).mul(fl.mul(-2).add(3)).toVar();
    const bent = lean.mul(ease.oneMinus()).add(lay.mul(ease.mul(radians(h5.mul(8).add(79.5))))).toVar();
    const theta = max(length(bent), 0.002).toVar(), D = bent.div(theta).toVar(), zone = mix(float(1), float(0.1), smoothstep(0, 0.7, ease)).toVar();

    // The stem is an arc for its first `zone`, then straight, with the head nodding over.
    const k = min(s.div(zone), 1).mul(theta), rest = max(s.sub(zone), 0), c = zone.div(theta);
    const top = max(s.sub(0.8), 0).div(0.2), droop = h1.mul(0.07).add(0.018).mul(crop.nod).mul(ease.mul(0.8).oneMinus()).toVar(), nod = top.mul(top).mul(droop), dNod = top.mul(droop).mul(10);
    const outward = c.mul(cos(k).oneMinus()).add(rest.mul(sin(theta))).add(nod), upward = c.mul(sin(k)).add(rest.mul(cos(theta))).sub(nod.mul(0.6));
    const at = vec3(p.x, ground, p.y).add(vec3(D.x.mul(outward), upward, D.y.mul(outward)).mul(len)).toVar();
    const T = normalize(vec3(D.x.mul(sin(k).add(dNod)), cos(k).sub(dNod.mul(0.6)), D.y.mul(sin(k).add(dNod)))).toVar();
    const pile = h3.mul(0.7).add(swath.mul(0.3)).toVar();
    at.y.addAssign(ease.mul(present).mul(pile.mul(0.1).add(loose.z.mul(0.07))).mul(U.height).mul(smoothstep(0, 0.25, s)));  // fallen stems pile up

    // Leaves, awns, branches and petals leave the stem in its own frame, then sag.
    const spin = (crop.jitter < 1 ? h2.sub(0.5).mul(1.3).add(0.35) : h2.mul(6.283)).add(org.w).add(h4.sub(0.5).mul(0.5));
    const flat = vec3(cos(spin), 0, sin(spin)), hang = org.z.mul(ease.mul(0.92).oneMinus());
    const ce = cos(org.y), se = sin(org.y), dir = normalize(mix(flat, vec3(D.x, 0, D.y), ease.mul(0.75))).mul(ce).add(T.mul(se)).toVar();
    dir.y.mulAssign(ease.mul(0.55).oneMinus());
    const size = len.mul(org.x).mul(h6.mul(0.4).add(0.8)).toVar();
    at.addAssign(dir.mul(q).sub(up.mul(hang.mul(q).mul(q))).mul(size));
    at.y.assign(max(at.y, ground.add(0.012)));
    T.assign(normalize(mix(T, dir.sub(up.mul(hang.mul(q).mul(2))), organ)));

    // Ribbons turn to the viewer, except leaves, which keep most of their own facing. Fewer plants means wider ones.
    const V = normalize(U.eye.sub(at)).toVar(), facing = normalize(cross(T, V).add(vec3(0.0001, 0, 0)));
    const own = normalize(cross(T, up).add(vec3(0.0001, 0, 0.0001))), blade = own.mul(sign(dot(own, facing).add(0.0001)));
    const A = normalize(mix(facing, blade, leaf.mul(0.72))).toVar();
    const bloom = crop.blooms ? step(h6, pt.y.mul(pt.y).mul(crop.blooms * 4)) : float(1);
    const shown = crop.blooms ? mix(float(1), bloom, petal).mul(mix(float(1), bloom.oneMinus(), head)) : float(1);
    const wide = vtx.z.mul(U.thickness).mul(exp2(coarse.mul(1.1)));
    const half = max(wide, dist.mul(U.pixel).mul(awn.mul(-0.16).add(0.4))).mul(keep).mul(step(0.01, present)).mul(shown).mul(select(vtx.z.lessThan(0.0009), 0.4, 1));
    const pos = at.add(A.mul(half).mul(side)).toVar();

    // Colour: by part, by plant, by clump, and by how ripe this patch of soil has made it.
    const tone = h1.mul(0.5).add(0.74).mul(pt.y.mul(0.5).add(0.76));
    const base = mix(U.stem.mul(mix(vec3(0.6, 0.68, 0.5), vec3(1), smoothstep(0.05, 0.7, s))), U.head, head).toVar();
    base.assign(mix(base, U.leaf.mul(mix(float(0.72), float(1.12), s.add(h4.mul(0.4)))), leaf));
    base.assign(mix(base, U.head.mul(1.22), awn));
    const unripe = smoothstep(0.42, 0.74, pt.x.mul(0.75).add(pt.z.mul(0.25)).add(h4.sub(0.5).mul(0.22))).mul(U.patchy);
    base.assign(mix(base, U.green, unripe.mul(0.75)));
    base.assign(mix(base, U.laid, ease.mul(0.78).mul(petal.oneMinus())));
    const flower = crop.blooms ? select(h5.lessThan(0.34), vec3(0.86, 0.82, 0.7), select(h5.lessThan(0.6), vec3(0.88, 0.6, 0.02), select(h5.lessThan(0.82), vec3(0.72, 0.035, 0.012), vec3(0.32, 0.12, 0.42)))) : U.petal;
    base.assign(mix(base.mul(tone), mix(flower.mul(h1.mul(0.25).add(0.8)), U.laid.mul(tone).mul(0.8), ease.mul(crop.blooms ? 0.2 : 0.62)), petal));

    const n0 = cross(A, T), face = normalize(n0.mul(sign(dot(n0, V).add(0.0001)))), round = leaf.mul(-0.55).add(0.8);
    const n = normalize(mix(face.add(A.mul(side).mul(round)), V.add(up.mul(0.9)), petal));
    const y = at.y.sub(ground), sun = sunThrough(p, y.add(0.03), cropTop(pt), detail).mul(mix(float(1), smoothstep(0.05, 0.8, pile.mul(0.75).add(s.mul(0.25))).mul(0.8).add(0.2), ease));
    const lit = lightPlant({ albedo: base, T, n, V, sun, sky: skySeen(f, y, ease, pile), leafy: max(leaf, petal).add(head.mul(0.35)), gloss: awn.mul(1.5).add(1).sub(petal.mul(0.8)) });
    vCol.assign(withHaze(mix(lit, fieldColour(f), U.debug.mul(0.88)), pos.sub(U.eye), dist, pos.y));
    vAux.assign(vec4(side, part.sub(3.1).div(0.3), leaf.mul(smoothstep(3, 14, dist).oneMinus()), petal.mul(step(3.05, part))));
    return pos;
  })();
  // Close up, leaves show a pale midrib and faint veins.
  m.colorNode = Fn(() => {
    if (detail) return vCol;
    // Rapeseed flowers: four rounded petals in a cross, darker in the middle.
    const at = vec2(vAux.x, vAux.y.mul(2).sub(1)), r = length(at), lobe = abs(cos(atan(at.y, at.x).mul(2))).mul(0.55).add(0.45);
    Discard(vAux.w.greaterThan(0.5).and(r.greaterThan(lobe)));
    const heart = mix(float(1), smoothstep(0, 0.45, r).mul(0.35).add(0.68), vAux.w);
    const a = abs(vAux.x), rib = smoothstep(0.05, 0.16, a).oneMinus(), vein = sin(a.mul(34)).mul(0.05);
    return vCol.mul(heart).mul(mix(float(1), rib.mul(0.45).add(0.95).add(vein), vAux.z));
  })();
  return m;
}

type CropMesh = THREE.Mesh<ReturnType<typeof tileGeometry>, THREE.MeshBasicNodeMaterial>;

export class Crop extends THREE.Group {
  cache: Partial<Record<CropId, CropMesh[]>>; frustum: THREE.Frustum; ball: THREE.Sphere; mat: THREE.Matrix4;
  stats: { plants: number; triangles: number }; near: number; crop!: CropSpec; meshes!: CropMesh[];
  constructor() { super(); this.cache = {}; this.frustum = new THREE.Frustum(); this.ball = new THREE.Sphere(); this.mat = new THREE.Matrix4(); this.stats = { plants: 0, triangles: 0 }; this.near = 1; }
  // Build a crop's meshes without showing them, so their shaders can be compiled ahead of time.
  prepare(id: CropId, crop: CropSpec): CropMesh[] {
    return this.cache[id] ??= ([0, 1, 2] as const).map(d => { const mesh = new THREE.Mesh(tileGeometry(crop, d), cropMaterial(crop, d)); mesh.frustumCulled = false; return mesh; });
  }
  use(id: CropId, crop: CropSpec) {
    this.clear(); this.crop = crop; this.meshes = this.prepare(id, crop);
    this.add(...this.meshes);
  }
  update(camera: THREE.Camera, system: THREE.CoordinateSystem) {
    this.mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.mat, system);
    const counts = [0, 0, 0], range = U.range.value, eye = U.eye.value, [eu, ev] = cpuToField(eye.x, eye.z), [sx, sz] = this.crop.spacing, tall = U.height.value * 1.6, reach = this.crop.reach * this.near;
    const visit = (ix: number, iz: number, level: number): void => {
      const step = 2 ** level, w = N * step * sx, d = N * step * sz, x = ix * sx, z = iz * sz;
      if (x > FIELD_HALF || z > FIELD_HALF || x + w < -FIELD_HALF || z + d < -FIELD_HALF) return;
      const [cx, cz] = cpuToWorld(x + w / 2, z + d / 2), y = terrainAt(cx, cz), slack = Math.max(w, d) * 0.035;
      this.ball.center.set(cx, y + tall / 2, cz); this.ball.radius = Math.hypot(w, d) / 2 + tall + step * Math.max(sx, sz);
      if (!this.frustum.intersectsSphere(this.ball)) return;
      const dx = Math.max(x - eu, 0, eu - x - w), dz = Math.max(z - ev, 0, ev - z - d), dist = Math.hypot(dx, Math.max(0, Math.abs(eye.y - y - 0.5) - slack), dz);
      if (dist > range * FAR) return;
      if (level > 0 && dist < range * 2 ** (level - 1)) { const h = N * step / 2; visit(ix, iz, level - 1); visit(ix + h, iz, level - 1); visit(ix, iz + h, level - 1); visit(ix + h, iz + h, level - 1); return; }
      const detail = level === 0 && dist < 5.5 * reach ? 0 : level < 3 && dist < 25 * reach ? 1 : 2;
      if (counts[detail] < CAP) this.meshes[detail].geometry.attributes.tile.array.set([ix, iz, level, 0], counts[detail]++ * 4);
    };
    const topLevel = LEVELS - 1, span = N * 2 ** topLevel, nx = Math.ceil(FIELD_HALF / (span * sx)), nz = Math.ceil(FIELD_HALF / (span * sz));
    for (let a = -nx; a < nx; a++) for (let b = -nz; b < nz; b++) visit(a * span, b * span, topLevel);
    this.stats.plants = this.stats.triangles = 0;
    this.meshes.forEach((m, i) => {
      m.geometry.instanceCount = counts[i]; m.visible = counts[i] > 0; m.geometry.attributes.tile.needsUpdate = true;
      this.stats.plants += counts[i] * N * N; this.stats.triangles += counts[i] * m.geometry.index!.count / 3;
    });
  }
}
