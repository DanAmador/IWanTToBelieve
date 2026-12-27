// The ground, the canopy sheet, the surrounding countryside, trees and the sky dome.
import * as THREE from 'three/webgpu';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Fn, positionWorld, positionLocal, normalLocal, attribute, varyingProperty, vec2, vec3, vec4, float, mix, smoothstep, normalize, dot, max, min, pow, distance, length, fract, floor, exp, hash, uint, sin, cos, step, screenCoordinate, Discard, clamp, instanceIndex, mod, cross, abs, log2, exp2, property, If, Loop, Break, select, sign, cameraProjectionMatrix, cameraViewMatrix } from 'three/tsl';
import { U, FIELD_HALF, field, terrain, terrainAt, tramline, inField, toField, cpuToField, fallen, fbmMip, speck, patches, cropTop, gustAt, cloudShade, sunThrough, skySeen, lightPlant, withHaze, skyColour, fieldColour, pixelAt, pictured, closing, grain, rollsMip, patchesMip, drilled, clumpsMip, tracks, lookInto, topsAt, rowTop, speckAt, fbm, ragged, lastPlants } from './shared';
import { PLANE } from './patch';
import { clearOf } from './props';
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
      // From higher up only every second, fourth, … pass can be told apart, so the bands widen by octaves and the swirl never blurs away.
      const step2 = max(log2(px.mul(9).div(1.15)), 0).toVar(), k2 = floor(step2).toVar(), band = (o: Float) => sin(f.w.div(exp2(o).mul(1.15)).add(fbmMip(p, 9).x.mul(0.6)).add(fbmMip(p, 29).w.mul(3)).add(o.mul(0.31)).mul(6.2832));
      const bands = mix(band(k2), band(k2.add(1)), smoothstep(0.1, 0.9, step2.sub(k2))).mul(smoothstep(0.3, 0.75, fbmMip(p, 19).z)).toVar(), pass = bands.mul(U.mess.mul(0.5)).toVar(), g = grain(q, px).toVar();
      const wander = fbmMip(p, 23).y.sub(0.5).mul(1.1).mul(U.mess).add(pass), cw = cos(wander), sw = sin(wander), lay = vec2(lay0.x.mul(cw).sub(lay0.y.mul(sw)), lay0.x.mul(sw).add(lay0.y.mul(cw)));
      // Beyond the last plants, the floor stands in for the cut wall seen under the edge of the canopy sheet.
      // The height is where this line of sight crosses the edge, so walls keep their depth from any angle.
      const wall = pictured(p, away, V.y).mul(ease.oneMinus()).mul(tramline(q)).toVar(), flat = max(length(V.xz), 0.05).toVar(), to = V.xz.div(flat).toVar(), back = f.w.abs().mul(0.9).toVar();
      // Follow the line of sight back towards the viewer to the cut edge it came in by. What is seen there is a wall of stems.
      for (let i = 0; i < 3; i++) back.addAssign(clamp(field(p.add(to.mul(back))).w.add(0.05).negate(), 0, 4));
      const cut = back.mul(V.y).div(flat).div(U.height).toVar(), track = smoothstep(1.05, 1.25, cut).toVar(), up1 = mix(clamp(cut, 0.03, 0.95), float(0.12), track).toVar(), y = mix(float(0.03), U.height.mul(up1), wall).toVar();
      const hit = p.add(to.mul(back.mul(track.oneMinus()).mul(smoothstep(0.01, 0.1, wall)))).toVar(), fh = field(hit).toVar();
      const sun = sunThrough(hit, y, cropTop(pt), 1).toVar(), sky = skySeen(fh, y, ease, streak).toVar();
      const along = hit.x.mul(to.y).sub(hit.y.mul(to.x)).toVar(), stems = speck(vec2(along, y.mul(0.06)), 0.028).x.mul(0.6).add(speck(vec2(along, y.mul(0.05)), 0.09).y.mul(0.4)).toVar();
      const standing = mix(U.stem, U.crown, smoothstep(0.62, 0.95, up1.add(stems.mul(0.16))).mul(U.rowDepth.greaterThan(0.5).select(0.25, 1))).mul(smoothstep(0.25, 0.75, stems).mul(1.1).add(0.35)).mul(mix(float(1), float(0.5), track));
      const earth = lightPlant({ albedo: mix(mix(mix(U.stem, U.laid, 0.4).mul(0.5), U.soil, tramline(q).mul(0.6).add(0.3)).mul(crumb.mul(0.9).add(0.45)), standing, wall), T: mix(vec3(0.6, 0, 0.8), vec3(0.05, 1, 0), wall), n: normalize(mix(up, vec3(to.x, 0.35, to.y), wall)), V, sun, sky, leafy: mix(float(1), float(0.5), wall), gloss: float(0) });
      const T = normalize(vec3(lay.x, 0.1, lay.y));
      const mat = lightPlant({ albedo: U.laid.mul(streak.mul(0.8).add(0.32)).mul(pt.y.mul(0.5).add(0.76)), T, n: up, V, sun, sky, leafy: float(0.25), gloss: float(1.4) }).mul(smoothstep(40, 160, dist).mul(0.22).add(1)).mul(bands.mul(0.2).add(g.mul(smoothstep(0.012, 0.05, px)).mul(0.12)).sub(dot(lay, V.xz).mul(0.34).mul(smoothstep(15, 90, dist))).add(1));  // as on a mown lawn, stems lying away from the viewer look lighter
      return { f, colour: mix(earth, mix(earth, mat, ease), mix(tramline(q, px.mul(0.3)), float(1), ease.mul(0.6))), home: inField(q) };
    };

    // Neighbouring land: each plot has its own crop, rows running its own way, and ground that varies within it.
    const c = plot(p), r1 = hash(c.seed), r2 = hash(c.seed.add(uint(9176))).toVar(), broad = fbmMip(p, 420).toVar(), mid = fbmMip(p, 61);
    const wood = step(r1, 0.13), t = r1.sub(0.13).div(0.87);
    const kinds: [number, string][] = [[0.2, '#8d6d2c'], [0.34, '#a88f58'], [0.6, '#48602a'], [0.74, '#647634'], [0.84, '#5a4632'], [0.92, '#a8900f'], [1.01, '#39512a']];
    const land = vec3(0.1).toVar(); kinds.reverse().forEach(([e, h]) => { const k = new THREE.Color(h); land.assign(mix(land, vec3(k.r, k.g, k.b), step(t, e))); });
    // Worked like the home field: drilled in passes, with a pair of wheel tracks every 24 m and grain at every distance.
    const a = r2.mul(3.14), ca = cos(a), sa = sin(a), q = vec2(p.x.mul(ca).add(p.y.mul(sa)), p.y.mul(ca).sub(p.x.mul(sa))).toVar(), px = pixelAt(dist, V).toVar(), planted = step(float(0.74), t).mul(step(t, 0.84)).oneMinus().toVar();
    const cross1 = q.x.add(sin(q.y.mul(0.017).add(r2.mul(40))).mul(0.8)).toVar(), off = fract(cross1.div(24)).sub(0.5).mul(24).abs().sub(0.95).abs(), wide = max(px.mul(0.75), 0.24).toVar();
    const wheel = smoothstep(wide.mul(0.5), wide.mul(1.2), off).oneMinus().mul(float(0.24).div(wide).pow(0.6)).mul(planted).mul(smoothstep(9, 13, c.edge)).toVar();
    const pass = hash(uint(floor(cross1.div(3)).add(40000))).sub(0.5).mul(smoothstep(0.5, 2, px).oneMinus()).mul(0.13), blot = fbmMip(vec2(q.x, q.y.mul(0.42)), 27).z.sub(0.5).mul(0.3);
    const tufts = grain(q, px).mul(smoothstep(0.03, 0.3, V.y).mul(0.6).add(0.4)), turned = smoothstep(11, 12.5, c.edge).oneMinus().mul(0.09);  // the strip where the tractor turned
    land.mulAssign(broad.x.mul(0.55).add(mid.y.mul(0.45)).add(0.5).mul(wheel.mul(-0.5).add(1)).mul(pass.add(blot).sub(turned).add(1)).mul(tufts.mul(0.4).add(1)).mul(mix(float(1), rollsMip(p), 0.5)));
    land.assign(mix(land, vec3(0.03, 0.052, 0.016).mul(tufts.mul(0.7).add(mid.y).add(0.5)), wood.mul(0.94)));
    const hedge = min(c.edge, homeEdge(p).sub(5).abs()).toVar(), verge = smoothstep(2.5, 8, hedge.add(mid.x.sub(0.5).mul(5)));
    land.assign(mix(vec3(0.05, 0.075, 0.022).mul(tufts.mul(0.5).add(1)), land, verge));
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

// Past the last real plants, standing crop is one sheet laid over its tops. It is not flat: every pixel follows its line of sight
// down from the sheet until it meets a tuft or the side of a cut, so the crop has depth, its edges are walls of stems, and both stay
// put on the field however you move. What it meets is coloured from pictures of the plants (patch.ts) and lit as they are.
export function createCanopy(gl: boolean) {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, alphaToCoverage: true });
  const view = () => normalize(U.eye.sub(positionWorld));
  // Where the line of sight ends: a place on the ground plan, and a height as a share of the crop's. `wall` is 1 on upright stems, and `solid` where the line of sight came in over laid crop.
  const spot = property('vec4', 'spot'), wall = property('float', 'wall'), solid = property('float', 'solid');
  m.positionNode = Fn(() => vec3(positionLocal.x, terrain(positionLocal.xz).add(U.height.mul(cropTop(patches(positionLocal.xz))).mul(U.lid)), positionLocal.z))();
  m.depthNode = Fn(() => {
    const p0 = positionWorld.xz, V = view().toVar(), dist = distance(U.eye, positionWorld).toVar();
    Discard(closing(p0, dist.div(U.range), V.y).lessThan(0.001).or(inField(toField(p0)).lessThan(0.5)));
    const tall = U.height.mul(cropTop(patches(p0))).toVar(), slant = V.xz.div(max(V.y, 0.015)).mul(tall).toVar(), run = max(length(slant), 0.01).toVar();  // metres along the ground for the whole height of the crop
    const px = pixelAt(dist, V).toVar(), one = U.pixel.mul(dist).toVar(), near = smoothstep(0.06, 0.3, px).oneMinus().toVar(), down = U.lid.toVar(), met = float(0).toVar(), over = float(0).toVar(); wall.assign(0); solid.assign(0);
    // Where real plants still stand it keeps below their ears, and comes up as the last of them go.
    const full = smoothstep(0.45, 1, ragged(p0, dist.div(U.range)).div(lastPlants(V.y))).mul(0.24).add(0.76).toVar();
    // Seen from low down, crop is upright: rows of stems, one behind the other, on lines fixed to the field. The lines are further apart the
    // shallower the view, so that a few steps always reach the bottom of the ears. Every change of kind or spacing happens clump by clump.
    const own = fbm(p0, 7).sub(0.5).toVar(), q0 = toField(p0).toVar(), away = toField(slant).negate().div(run).toVar(), upright = V.y.lessThan(own.x.mul(0.3).add(0.34)).toVar(), byX = abs(away.x).add(own.y.mul(0.5)).greaterThan(abs(away.y)).toVar();
    const go = select(byX, away.x, away.y).toVar(), rate = run.mul(max(abs(go), 0.05)).toVar(), start = select(byX, q0.x, q0.y).mul(sign(go)).toVar();
    const every = exp2(floor(max(log2(rate.mul(0.05).div(U.tuft)).add(own.z).add(1), 0))).toVar(), fine = smoothstep(0.4, 2, every.mul(U.tuft).mul(V.y).div(one)).toVar();  // rows closer than a pixel are level, or they would shimmer
    down.assign(select(upright, U.lid, mix(full, U.lid, near)));  // from high up tufts are smaller than a pixel, so start at their usual height
    // Level with the tops or below them there is nothing to look down into.
    const level = V.y.lessThan(0.015).toVar(); If(level, () => { Discard(fallen(field(p0), float(0), float(0)).greaterThan(0.5)); down.assign(full.mul(0.9)); met.assign(1); wall.assign(1); }).Else(() => {
    Loop(12, () => {
      const p = p0.sub(slant.mul(U.lid.sub(down))).toVar(), f = field(p).toVar(), q = toField(p).toVar(), bump = float(1).toVar(), wide = select(down.lessThan(0.7), every.mul(2), every).toVar(), gap = wide.mul(U.tuft).toVar(), line = start.add(U.lid.sub(down).mul(rate)).div(gap).toVar();  // longer steps low down reach the floor of wheel tracks
      If(upright, () => { bump.assign(rowTop(select(byX, q.y, q.x), floor(line.add(0.5)).mul(wide).mul(sign(go)), one).sub(1).mul(fine).add(1).mul(mix(float(1), tramline(q).mul(0.62).add(0.38), near))); }).ElseIf(near.greaterThan(0.01), () => { bump.assign(topsAt(q, px, near)); });
      const top = bump.mul(full).toVar();
      If(fallen(f, bump.sub(1).mul(0.25), float(0)).greaterThan(0.5), () => {
        over.assign(1); down.subAssign(max(f.w.mul(0.92), 0.07).div(run).max(0.012)); If(down.lessThan(0.02), () => { Break(); });
      }).Else(() => {
        const here = over.greaterThan(0.5).or(abs(fract(line.add(0.5)).sub(0.5)).lessThan(0.03)).or(upright.not());
        If(down.lessThanEqual(top).and(here), () => { met.assign(1); solid.assign(over); wall.assign(select(upright, float(1), over.mul(smoothstep(0.02, 0.14, top.sub(down))))); Break(); });
        over.assign(0); down.subAssign(select(upright, floor(line.add(0.04)).add(1).sub(line).mul(gap).div(rate), clamp(down.sub(top).mul(0.7), 0.025, 0.12)));
      });
    });
    });
    Discard(met.lessThan(0.5).and(over.greaterThan(0.5)));
    down.assign(max(down, 0)); const p = p0.sub(select(level, vec2(0), slant.mul(U.lid.sub(down)))).toVar(); If(met.lessThan(0.5), () => { wall.assign(select(upright, float(1), float(0))); });
    spot.assign(vec4(p.x, select(upright, mix(down, full.mul(0.9), smoothstep(0.12, 0.45, one.div(U.height)).mul(over.oneMinus())), down), p.y, full));  // once ears are smaller than a pixel, their average
    const at = vec3(p.x, positionWorld.y.sub(U.lid.sub(down).mul(tall)), p.y).add(V.mul(0.12)), clip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(at, 1)).toVar(), z = clip.z.div(clip.w);
    return gl ? z.mul(0.5).add(0.5) : z;
  })();
  m.colorNode = Fn(() => {
    const p0 = positionWorld.xz, p = spot.xz.toVar(), q = toField(p).toVar(), V = view().toVar(), dist = distance(U.eye, positionWorld).toVar(), f = field(p).toVar(), pt = patchesMip(p0).toVar(), q0 = toField(p0).toVar();
    const px = pixelAt(dist, V).toVar(), soft = max(px.mul(0.6), 0.03), near = smoothstep(0.06, 0.3, px).oneMinus().toVar();
    const track = tracks(q0), cut = max(fallen(f, float(0.1), float(0), soft).mul(max(solid, wall).oneMinus()), closing(p0, dist.div(U.range), V.y).mul(1.25).add(weave().mul(0.25)).clamp(0, 1).oneMinus()).toVar(); Discard(cut.greaterThan(0.97));
    const flat = toField(V.xz), gust = gustAt(p0, false).mul(U.wind).toVar(), g = grain(q, px).toVar(), far = smoothstep(1, 7, dist.div(U.range)).toVar(), top = cropTop(pt).toVar(), tall = U.height.mul(top);
    const plane = q0.sub(flat.div(max(V.y, 0.1)).mul(tall.mul(U.lid.sub(PLANE)))), met = lookInto(plane.sub(toField(U.windDir).mul(gust.mul(U.height).mul(0.3))), vec3(flat.x, V.y, flat.y), wall);  // heads sway with each gust
    const coarse = pow(clamp(U.pixel.div(0.00079), 1, 3), 0.35).toVar(), crown0 = clamp(met.crown.mul(coarse).add(g.mul(U.speckle.x).mul(met.crown).mul(met.crown.oneMinus().add(0.35))), 0, 1);
    // Upright stems, some pale and some lost in shade. The side of a cut (`side`) shows them whole, with the ears at their tips. Further in only
    // the tops show, in the mix of ears, leaves and stems that the pictures hold for this angle.
    const side = solid.mul(wall).toVar(), up = spot.y.div(spot.w).toVar(), low0 = smoothstep(0.12, 0.42, V.y).oneMinus().mul(0.8).add(0.2).toVar();  // the stems grow fainter towards the angle where this way of drawing ends
    const one = U.pixel.mul(dist).toVar(), strands = speckAt(q, U.tuft.mul(0.25), one).z.sub(0.5).add(speckAt(q, U.tuft.mul(1.3), one).w.sub(0.5).mul(0.8)).mul(wall).toVar();
    const crown = mix(mix(crown0, clamp(met.crown.mul(up.sub(0.85).mul(2).add(strands.mul(0.9)).mul(low0).add(1)), 0, 1), wall), smoothstep(0.6, 0.92, spot.y.add(strands.mul(0.3))).mul(met.crown.mul(2).min(1)), side).toVar(), leaf = min(mix(met.leaf, met.leaf.max(0.2), side), crown.oneMinus()).toVar();
    const share01 = mix(clamp(met.high.add(up.sub(1).mul(0.7)), 0.03, 1.15), spot.y, side).toVar(), y = share01.mul(tall).toVar();
    // Colour as crop.ts mixes it: by part, by how ripe this patch is, by clump and by drill pass.
    const unripe = smoothstep(0.42, 0.74, pt.x.mul(0.75).add(pt.z.mul(0.25))).mul(U.patchy).mul(0.75), low = smoothstep(0.05, 0.7, share01);
    const green = mix(mix(U.stem.mul(mix(vec3(0.6, 0.68, 0.5), vec3(1), low)), U.leaf.mul(share01.mul(0.4).add(0.8)), leaf.div(max(crown.oneMinus(), 0.05)).min(1)), U.green, unripe);
    const albedo = mix(green, mix(U.crown, U.green, unripe.mul(U.ripens)), crown).mul(mix(met.tone.mul(strands.mul(low0).add(1).max(0.2)), strands.mul(1.5).add(1).max(0.2), side)).mul(pt.y.mul(0.5).add(0.76))
      // Broad light and dark lies flat on the field, so from low down, where each clump hides the ground behind it, hardly any of it shows.
      .mul(mix(float(1), drilled(q0).mul(clumpsMip(q0)).mul(rollsMip(p0)), smoothstep(0.02, 0.35, V.y).mul(0.8).add(0.2))).mul(g.mul(mix(U.speckle.y, U.speckle.y.mul(0.55), far)).mul(wall.mul(-0.8).add(1)).add(1)).toVar();
    // A wave of wind tips the heads over, which shows from the sky as light running across the field.
    const T = normalize(vec3(U.windDir.x.mul(gust).mul(0.5), 1, U.windDir.y.mul(gust).mul(0.5)));
    // Tufts shade what stands behind them.
    const sunny = float(1).toVar(); If(near.greaterThan(0.01), () => { sunny.assign(spot.y.div(spot.w).sub(topsAt(q.add(toField(U.sunDir.xz).mul(U.tuft.mul(2.2))), px, near)).mul(1.3).clamp(-0.5, 0.35).mul(wall.oneMinus()).mul(near).add(1)); });
    const through = sunThrough(p, y, top, 2).mul(sunny), sun = mix(through, through.mul(0.45).add(0.12), side), sky = skySeen(f, y, float(0), float(0));
    const lit = lightPlant({ albedo, T, n: normalize(V.add(vec3(0, 0.9, 0))), V, sun, sky, leafy: leaf.add(crown.mul(U.ripens.mul(-0.65).add(1))), gloss: gust.mul(1.5).add(0.8), many: 1 }).mul(mix(mix(U.match.x, U.match.y, smoothstep(0.3, 0.92, V.y)), float(1), side)).mul(coarse).mul(track.mul(near.mul(0.6).sub(0.6)).add(1))
      .mul(smoothstep(1, 6, dist.div(U.range)).mul(U.match.z).mul(side.oneMinus()).add(1)).mul(gust.sub(0.2).mul(far).mul(0.5).add(1));  // far off, only the sunlit tops are left to see
    return vec4(withHaze(mix(lit, fieldColour(f), U.debug.mul(0.88)), positionWorld.sub(U.eye), dist, positionWorld.y), cut.oneMinus());  // edges resolve through the pixel's four samples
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
  const put = (x: number, z: number, w: number, h: number, plain = false) => {
    const d = Math.hypot(x, z), kind = w < 3.3 ? (d < 800 ? 0 : 3) : d < 600 && !plain ? 2 : d < 1100 ? 1 : 4, sector = Math.floor((Math.atan2(z, x) / Math.PI + 1) * 8) % 16, key = kind * 100 + sector * 2 + (d < 700 ? 0 : 1);
    const turn = r() * 6.28, hue = r(), tone = r(); if (clearOf(x, z)) return;  // after the draws, so the other trees stay where they are
    if (!sets.has(key)) sets.set(key, [[], []]); const g = sets.get(key)!; g[0].push(x, terrainAt(x, z), z, w); g[1].push(turn, h, hue, tone);
  };
  for (let k = 0; k < 230000; k++) {
    const d = 205 + 2700 * r() ** 1.35, a = r() * Math.PI * 2, x = Math.cos(a) * d, z = Math.sin(a) * d, [u, v] = cpuToField(x, z);
    const out = Math.max(Math.abs(u), Math.abs(v)) - FIELD_HALF; if (out < 9) continue;
    const c = plotAt(x, z), gap = Math.sin(x * 0.021 + z * 0.013) * Math.sin(z * 0.017 - 1) > 0.72;
    if (c.wood && c.edge > 4) { if (r() < 0.17) { const w = 4 + r() * 3.4; put(x, z, w, w * (1.0 + r() * 0.35)); } }
    else if (c.edge < 2.4 && !gap) { if (r() < 0.045) { const w = 3.6 + r() * 3.4; put(x, z, w, w * (0.95 + r() * 0.4)); } else if (r() < 0.6) { const w = 1.6 + r() * 1.3; put(x, z, w, w * (0.85 + r() * 0.5)); } }
  }
  // The journey flies over the nearer hedges and woods, so fill those in: a bush every few metres, and here and there a tree.
  for (let i = -300; i < 300; i++) for (let j = -300; j < 300; j++) {
    const x = (i + r()) * 4, z = (j + r()) * 4, d = x * x + z * z; if (d > 1200 * 1200 || d < 205 * 205) continue;
    const c = plotAt(x, z); if (c.wood && c.edge > 3) { if (r() < 0.15) { const w = 4.2 + r() * 3.2; put(x, z, w, w * (0.95 + r() * 0.4), true); } continue; }
    if (c.edge > 1.9 || Math.sin(x * 0.021 + z * 0.013) * Math.sin(z * 0.017 - 1) > 0.72) continue;
    const [u, v] = cpuToField(x, z); if (Math.max(Math.abs(u), Math.abs(v)) < FIELD_HALF + 9) continue;
    if (r() < 0.05) { const w = 3.4 + r() * 3.2; put(x, z, w, w * (0.95 + r() * 0.4)); } else { const w = 1.7 + r() * 1.5; put(x, z, w, w * (0.75 + r() * 0.45)); }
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
