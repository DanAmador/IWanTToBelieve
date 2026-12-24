// Draws any crop from crops.ts. No simulation state: every plant is worked out from its grid index and the field map.
// The field is a quadtree of tiles, and each level doubles plant spacing. The CPU only decides which plants to submit.
// How big a plant is, and which of the three models it uses, depends on that plant's own distance, so nothing pops
// when a tile changes level.
import * as THREE from 'three/webgpu';
import { Fn, attribute, varyingProperty, uint, float, vec2, vec3, vec4, hash, mix, smoothstep, step, exp2, distance, length, normalize, cross, dot, sin, cos, max, min, radians, select, sign, abs, atan, floor, fract, log2, If, cameraProjectionMatrix, cameraViewMatrix, Discard } from 'three/tsl';
import { U, FIELD_HALF, field, terrain, terrainAt, tramline, inField, toWorld, cpuToField, cpuToWorld, fallen, fbm, patches, cropTop, gustAt, sunThrough, skySeen, lightPlant, withHaze, fieldColour, steered, drilled, clumps, lastPlants, ragged, rolls, besideTrack, trackIn, RAGGED } from './shared';
import { GAPS } from './patch';
import type { CropId, CropSpec, Detail, Plan } from './types';

const N = 16, LEVELS = 8, OFFSET = 8192, CAP = 16384, SPREAD = 8, SWAP = [5.5, 25], PART = { stem: 0, head: 1, leaf: 2, petal: 3, awn: 4 };

// How far into the standing crop, in metres, plants count as standing at an edge. These are drawn much further off than
// the rest: a cut edge or a tractor line shows its stems, which no flat picture can stand in for.
const rimOf = (crop: CropSpec) => Math.max(0.4, crop.spacing[0] * 1.3);

function tileGeometry(crop: CropSpec, detail: Detail) {
  // One plant, then a copy for each cell of the tile.
  const part1: number[] = [], vtx1: number[] = [], org1: number[] = [], index1: number[] = [];
  for (const r of crop.ribbons(detail)) r.pts.forEach(([s, w, q = 0], n) => {
    for (const side of [-1, 1]) { part1.push(PART[r.part] + (r.flower ? 0.1 + 0.3 * n : 0)); vtx1.push(s, side, w, q); org1.push(r.len, r.el * Math.PI / 180, r.droop, r.az * Math.PI / 180); }
    if (n) { const b = part1.length - 4; index1.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  });
  const V = part1.length, I = index1.length, P = N * N, cell = new Float32Array(V * P * 3), vtx = new Float32Array(V * P * 4), org = new Float32Array(V * P * 4), index = new Uint32Array(I * P);
  for (let p = 0, k = 0, t = 0; p < P; p++) {
    vtx.set(vtx1, p * V * 4); org.set(org1, p * V * 4);
    for (let v = 0; v < V; v++) { cell[k++] = p % N; cell[k++] = p / N | 0; cell[k++] = part1[v]; }
    for (let v = 0; v < I; v++) index[t++] = p * V + index1[v];
  }
  const g = new THREE.InstancedBufferGeometry(), put = (name: string, a: Float32Array, n: number) => g.setAttribute(name, new THREE.BufferAttribute(a, n));
  put('position', new Float32Array(V * P * 3), 3); put('cell', cell, 3); put('vtx', vtx, 4); put('org', org, 4);
  g.setIndex(new THREE.BufferAttribute(index, 1));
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
    const bits = ux.bitOr(uz).toVar(), low = min(float(bits.bitAnd(bits.bitNot().add(uint(1)))), 64).toVar(), reach = min(low, SPREAD);
    const scatter = vec2(h1, h2).sub(0.5).mul(reach).mul(crop.jitter < 1 ? vec2(0, 0.96) : 0.96).add(crop.jitter < 1 ? vec2(h1.sub(0.5).mul(crop.jitter), 0) : 0);
    const fq = gi.add(scatter).mul(vec2(...crop.spacing)).toVar(); fq.x.subAssign(steered(fq.y)); const p = toWorld(fq).toVar();

    // Plants leave in turn as they get further away, those on the finest grid first, and the rest widen to fill in.
    const ground = terrain(p).toVar(), dist = distance(U.eye, vec3(p.x, ground.add(0.5), p.y)).toVar(), open = dist.div(U.range).toVar();
    const rim = h4.mul(0.8).add(0.45).mul(rimOf(crop)).toVar(), sill = field(p).w.negate().toVar(), atEdge = max(step(sill, rim), besideTrack(fq, rim.mul(0.7))).mul(step(-0.25, sill)).toVar();
    const ranges = open.div(mix(float(1), U.fringe.x, atEdge)).toVar();  // they thin out nearly as the rest do, but end much later
    const lod = max(floor(log2(max(ranges, 0.01)).add(0.69)), 0).toVar(), coarse = lod.add(smoothstep(0.62, 0.96, ranges.div(exp2(lod)))).toVar();
    // Between two models each plant swaps at its own moment.
    const finer = (e: number) => step(smoothstep(e * 0.75, e, dist.div(U.near)), h4.mul(0.998).add(0.001));
    const mine = (detail < 2 ? finer(SWAP[detail]) : float(1)).mul(detail ? finer(SWAP[detail - 1]).oneMinus() : 1);
    const last = lastPlants(U.eye.y.sub(ground).sub(0.5).div(dist)).toVar(), hand = ragged(p, open.div(mix(float(1), U.fringe.y, atEdge))).div(last).sub(h4.mul(0.4)).toVar();  // each at its own moment
    const keep = select(low.lessThan(64), smoothstep(0.62, 0.96, ranges.div(low)), float(0)).oneMinus().mul(smoothstep(0.5, 0.6, hand).oneMinus()).mul(mine).mul(crop.jitter < 1 ? step(GAPS, h6) : 1).toVar();

    // Most of the work below is only for plants that can be seen. The others collapse to a point.
    const clip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(p.x, ground.add(U.height.mul(0.5)), p.y, 1)).toVar(), room = clip.w.add(U.height.mul(4));
    const pos = vec3(p.x, ground.sub(1), p.y).toVar(); vCol.assign(vec3(0)); vAux.assign(vec4(0));
    If(keep.greaterThan(0.002).and(inField(fq).greaterThan(0)).and(clip.x.abs().lessThan(room)).and(clip.y.abs().lessThan(room)), () => {
    const f = field(p).toVar(), pt = patches(p).toVar(), fl = fallen(f, h3.sub(0.5).mul(0.24), h4.mul(0.018)).toVar();
    const present = mix(tramline(fq), float(1), fl.mul(0.6)).mul(inField(fq)).toVar();
    const len = U.height.mul(h5.sub(0.5).mul(crop.vary * 1.4).add(1)).mul(cropTop(pt)).mul(present).mul(keep).toVar();

    // Standing: a natural lean, gusts, and each plant swaying at its own pace.
    const gust = gustAt(p, detail < 2).toVar(), beat = sin(U.time.mul(h1.mul(1.7).add(2.6)).add(h2.mul(6.28))).mul(gust.mul(0.09).add(0.025));
    const a0 = h2.mul(6.283), lean = vec2(cos(a0), sin(a0)).mul(h3.mul(0.2).add(0.03).mul(crop.nod ? 1 : 0.7)).toVar();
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
    if (detail < 2) { const twist = leaf.mul(q).mul(h3.sub(0.5).add(fract(org.w.mul(3.7)).sub(0.5))).mul(1.5); A.assign(normalize(A.mul(cos(twist)).add(cross(T, A).mul(sin(twist))))); }  // blades turn over along their length
    const bloom = crop.blooms ? step(h6, pt.y.mul(pt.y).mul(crop.blooms * 4)) : float(1);
    const shown = crop.blooms ? mix(float(1), bloom, petal).mul(mix(float(1), bloom.oneMinus(), head)) : float(1);
    const wide = vtx.z.mul(U.thickness).mul(exp2(coarse.mul(1.2)));
    const half = max(wide, dist.mul(U.pixel).mul(awn.mul(-0.16).add(0.4))).mul(keep).mul(step(0.01, present)).mul(shown).mul(select(vtx.z.lessThan(0.0009), 0.4, 1));
    pos.assign(at.add(A.mul(half).mul(side)));

    // Colour: by part, by plant, by clump, and by how ripe this patch of soil has made it.
    const tone = h1.mul(0.5).add(0.74).mul(pt.y.mul(0.5).add(0.76)).mul(drilled(fq)).mul(clumps(fq)).mul(rolls(p));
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
    const y = at.y.sub(ground), sun = sunThrough(p, y.add(0.03), cropTop(pt), detail, h4.sub(0.5).mul(crop.jitter < 1 ? 0.4 : 1.1).add(1)).mul(mix(float(1), smoothstep(0.05, 0.8, pile.mul(0.75).add(s.mul(0.25))).mul(0.8).add(0.2), ease));
    const lit = lightPlant({ albedo: base, T, n, V, sun, sky: skySeen(f, y, ease, pile), leafy: max(leaf, petal).add(head.mul(0.35)), gloss: awn.mul(1.5).add(1).sub(petal.mul(0.8)), many: smoothstep(0.2, 0.8, open) });
    vCol.assign(withHaze(mix(lit, fieldColour(f), U.debug.mul(0.88)), pos.sub(U.eye), dist, pos.y));
    vAux.assign(vec4(side, part.sub(3.1).div(0.3), leaf.mul(smoothstep(3, 14, dist).oneMinus()), petal.mul(step(3.05, part))));
    });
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
  stats: { plants: number; triangles: number }; edges = { n: 0, half: 1, sum: new Uint32Array(1) }; crop!: CropSpec; meshes!: CropMesh[];
  constructor() { super(); this.cache = {}; this.frustum = new THREE.Frustum(); this.ball = new THREE.Sphere(); this.mat = new THREE.Matrix4(); this.stats = { plants: 0, triangles: 0 }; }
  // Build a crop's meshes without showing them, so their shaders can be compiled ahead of time.
  prepare(id: CropId, crop: CropSpec): CropMesh[] {
    return this.cache[id] ??= ([0, 1, 2] as const).map(d => { const mesh = new THREE.Mesh(tileGeometry(crop, d), cropMaterial(crop, d)); mesh.frustumCulled = false; return mesh; });
  }
  // Counts the cells of a formation's plan that lie on an edge, summed so that any box can be looked up at once.
  outline({ n, metre, data }: Plan) {
    const w = n + 1, sum = new Uint32Array(w * w), near = metre * 0.75 + 0.3;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) sum[(j + 1) * w + i + 1] = sum[j * w + i + 1] + sum[(j + 1) * w + i] - sum[j * w + i] + (Math.abs(data![(j * n + i) * 2 + 1]) < near ? 1 : 0);
    this.edges = { n, half: n * metre / 2, sum };
  }
  private hasEdge(cx: number, cz: number, r: number) {
    const { n, half, sum } = this.edges, at = (v: number) => Math.min(n, Math.max(0, Math.round((v + half) / (2 * half) * n))), a = at(cx - r), b = Math.max(at(cx + r), Math.min(a + 1, n)), c = at(cz - r), d = Math.max(at(cz + r), Math.min(c + 1, n)), w = n + 1;
    return n > 0 && sum[d * w + b] - sum[c * w + b] - sum[d * w + a] + sum[c * w + a] > 0;
  }
  use(id: CropId, crop: CropSpec) {
    this.clear(); this.crop = crop; this.meshes = this.prepare(id, crop);
    this.add(...this.meshes);
  }
  update(camera: THREE.Camera, system: THREE.CoordinateSystem) {
    this.mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.mat, system);
    const counts = [0, 0, 0], base = U.range.value, rim = rimOf(this.crop) * 1.25, fringe = U.fringe.value, eye = U.eye.value, [eu, ev] = cpuToField(eye.x, eye.z), [sx, sz] = this.crop.spacing, tall = U.height.value * 1.6, stray = SPREAD / 2 * Math.max(sx, sz) + 0.7, [far, above] = U.last.value.toArray(), near = U.near.value;
    const visit = (ix: number, iz: number, level: number): void => {
      const step = 2 ** level, w = N * step * sx, d = N * step * sz, x = ix * sx, z = iz * sz;
      if (x > FIELD_HALF || z > FIELD_HALF || x + w < -FIELD_HALF || z + d < -FIELD_HALF) return;
      const [cx, cz] = cpuToWorld(x + w / 2, z + d / 2), y = terrainAt(cx, cz), slack = Math.max(w, d) * 0.035;
      this.ball.center.set(cx, y + tall / 2, cz); this.ball.radius = Math.hypot(w, d) / 2 + tall + stray;
      if (!this.frustum.intersectsSphere(this.ball)) return;
      const up = Math.abs(eye.y - y - 0.5), dist = Math.hypot(Math.max(x - eu, 0, eu - x - w), Math.max(0, up - slack), Math.max(z - ev, 0, ev - z - d)) - stray;
      const end = Math.hypot(Math.max(Math.abs(x - eu), Math.abs(x + w - eu)), up + slack, Math.max(Math.abs(z - ev), Math.abs(z + d - ev))) + stray;
      const steep = THREE.MathUtils.smoothstep((eye.y - y - 0.5 - slack) / end, 0.12, 0.5);  // the least steep any plant here is seen
      const edge = dist * 3 > base && (this.hasEdge(cx, cz, (w + d) * 0.5 + rim) || trackIn(x, z, w, d, rim)), range = edge ? base * fringe.x : base;
      if (dist * (1 - RAGGED) > (edge ? base * fringe.y : base) * (far + (above - far) * steep) * 1.1) return;
      if (level > 0 && dist < range * step / 2) { // nearest first, so what they hide is never shaded
        const h = N * step / 2, a = eu > x + w / 2 ? h : 0, b = ev > z + d / 2 ? h : 0;
        visit(ix + a, iz + b, level - 1); visit(ix + h - a, iz + b, level - 1); visit(ix + a, iz + h - b, level - 1); visit(ix + h - a, iz + h - b, level - 1); return;
      }
      for (let m = 0; m < 3; m++) if ((m === 0 || end > SWAP[m - 1] * 0.75 * near) && (m === 2 || dist < SWAP[m] * near) && counts[m] < CAP) this.meshes[m].geometry.attributes.tile.array.set([ix, iz, level, 0], counts[m]++ * 4);
    };
    const topLevel = LEVELS - 1, span = N * 2 ** topLevel, nx = Math.ceil(FIELD_HALF / (span * sx)), nz = Math.ceil(FIELD_HALF / (span * sz));
    const roots: [far: number, ix: number, iz: number][] = [], gap = (c: number, a: number, s: number) => Math.max(a * s - c, 0, c - (a + span) * s);
    for (let a = -nx; a < nx; a++) for (let b = -nz; b < nz; b++) roots.push([Math.hypot(gap(eu, a * span, sx), gap(ev, b * span, sz)), a * span, b * span]);
    for (const [, ix, iz] of roots.sort((a, b) => a[0] - b[0])) visit(ix, iz, topLevel);
    this.stats.plants = this.stats.triangles = 0;
    this.meshes.forEach((m, i) => {
      m.geometry.instanceCount = counts[i]; m.visible = counts[i] > 0;
      const tiles = m.geometry.attributes.tile as THREE.InstancedBufferAttribute; if (counts[i]) { tiles.clearUpdateRanges(); tiles.addUpdateRange(0, counts[i] * 4); tiles.needsUpdate = true; }
      this.stats.plants += counts[i] * N * N; this.stats.triangles += counts[i] * m.geometry.index!.count / 3;
    });
  }
}
