// Air: orbit a point on the field. Walk: eye height in the crop. Moving between them glides.
import * as THREE from 'three/webgpu';
import { terrainAt, FIELD_HALF, cpuToField, cpuToWorld } from './shared';
import type { Pose } from './tour';
import type { AirView, Mode, Pair, WalkView } from './types';
const clamp = THREE.MathUtils.clamp;

/** Part of the way from the air view to the walking one, turning the short way round and keeping the horizon level. */
function level(air: THREE.Quaternion, walk: WalkView, t: number) {
  const e = new THREE.Euler().setFromQuaternion(air, 'YXZ'), turn = Math.atan2(Math.sin(walk.yaw - e.y), Math.cos(walk.yaw - e.y));
  return new THREE.Quaternion().setFromEuler(e.set(e.x + (walk.pitch - e.x) * t, e.y + turn * t, 0));
}

export class Cameras {
  camera: THREE.PerspectiveCamera; el: HTMLElement; mode: Mode; idle: number; drift: boolean;
  air: AirView; airNow: AirView; walk: WalkView; blend: number; bob: number;
  /** The journey's camera, how much of it is used, and in how many seconds it lets go. */
  ride: (Pose & { roll: number }) | null = null; hold = 0; release = 1; riding = false;
  keys: Set<string>; stick: { x: number; y: number }; pointers: Map<number, Pair>;
  constructor(camera: THREE.PerspectiveCamera, el: HTMLElement) {
    this.camera = camera; this.el = el; this.mode = 'air'; this.idle = 0; this.drift = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.air = { yaw: 1.3, pitch: 0.3, dist: 62, x: 0, z: 0 }; this.airNow = { ...this.air };
    this.walk = { x: 21.5, z: 10, yaw: 1.2, pitch: -0.13 }; this.blend = 0; this.keys = new Set(); this.stick = { x: 0, y: 0 }; this.pointers = new Map();
    this.bob = 0;
    el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); this.pointers.set(e.pointerId, [e.clientX, e.clientY]); this.idle = 0; });
    el.addEventListener('pointermove', e => this.drag(e));
    for (const t of ['pointerup', 'pointercancel'] as const) el.addEventListener(t, e => this.pointers.delete(e.pointerId));
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { e.preventDefault(); this.idle = 0; if (this.mode === 'air') this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0012)); }, { passive: false });
    const pad = document.getElementById('stick')!, move = (e: PointerEvent) => { const r = pad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1, n = Math.max(1, Math.hypot(x, y)); this.stick = { x: x / n, y: y / n }; (pad.firstElementChild as HTMLElement).style.transform = `translate(${x / n * 30}px,${y / n * 30}px)`; };
    pad.addEventListener('pointerdown', e => { pad.setPointerCapture(e.pointerId); move(e); }); pad.addEventListener('pointermove', e => { if (pad.hasPointerCapture(e.pointerId)) move(e); });
    for (const t of ['pointerup', 'pointercancel']) pad.addEventListener(t, () => { this.stick = { x: 0, y: 0 }; (pad.firstElementChild as HTMLElement).style.transform = ''; });
    addEventListener('keydown', e => { if (!/INPUT|BUTTON|SELECT|TEXTAREA/.test((e.target as Element).tagName) && !(e.target as Element).closest?.('[role=slider]') || /^Key[WASD]$/.test(e.code)) this.keys.add(e.code); });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
  }
  zoom(k: number) { this.air.dist = clamp(this.air.dist * k, 6, 420); }
  drag(e: PointerEvent) {
    const was = this.pointers.get(e.pointerId); if (!was) return;
    const dx = e.clientX - was[0], dy = e.clientY - was[1]; this.idle = 0;
    if (this.mode === 'walk') { this.walk.yaw -= dx * 0.0032; this.walk.pitch = clamp(this.walk.pitch - dy * 0.0032, -1.4, 1.2); }
    else if (this.pointers.size === 2) {
      const other = [...this.pointers].find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(was[0] - other[0], was[1] - other[1]), after = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
      this.zoom(before / Math.max(after, 1)); this.pan(dx / 2, dy / 2);
    } else if (e.buttons & 2 || e.shiftKey) this.pan(dx, dy);
    else { this.air.yaw -= dx * 0.005; this.air.pitch = clamp(this.air.pitch + dy * 0.004, 0.06, 1.54); }
    this.pointers.set(e.pointerId, [e.clientX, e.clientY]);
  }
  pan(dx: number, dy: number) {
    const a = this.air, k = a.dist * 0.0013, s = Math.sin(a.yaw), c = Math.cos(a.yaw);
    a.x = clamp(a.x - (dx * c + dy * s) * k, -120, 120); a.z = clamp(a.z + (dx * s - dy * c) * k, -120, 120);
  }
  setMode(m: Mode) { this.mode = m; this.idle = 0; }
  update(dt: number) {
    this.idle += dt; if (!this.riding) this.hold = Math.max(0, this.hold - dt / this.release);
    const k = 1 - Math.exp(-dt * 7), key = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    let fwd = key('KeyW', 'ArrowUp') - key('KeyS', 'ArrowDown') - this.stick.y, side = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft') + this.stick.x;
    if (fwd || side) this.idle = 0;
    if (this.mode === 'air') {
      if (this.drift && this.idle > 2.5 && !this.pointers.size) this.air.yaw += dt * 0.035;
      if (fwd || side) this.pan(-side * dt * 520, fwd * dt * 520);
    } else {
      const v = (this.keys.has('ShiftLeft') ? 5 : 1.9) * dt, n = Math.max(1, Math.hypot(fwd, side)), s = Math.sin(this.walk.yaw), c = Math.cos(this.walk.yaw);
      const [u, w] = cpuToField(this.walk.x + (-s * fwd + c * side) / n * v, this.walk.z + (-c * fwd - s * side) / n * v), edge = FIELD_HALF - 2;
      [this.walk.x, this.walk.z] = cpuToWorld(clamp(u, -edge, edge), clamp(w, -edge, edge));
      if (fwd || side) this.bob += v * 4.2;
    }
    for (const p in this.air) this.airNow[p as keyof AirView] += (this.air[p as keyof AirView] - this.airNow[p as keyof AirView]) * k;
    this.blend = clamp(this.blend + (this.mode === 'walk' ? dt : -dt) / 2.2, 0, 1);
    const a = this.airNow, w = this.walk, t = this.blend * this.blend * (3 - 2 * this.blend), up = terrainAt(a.x, a.z);
    const airPos = new THREE.Vector3(a.x + Math.sin(a.yaw) * Math.cos(a.pitch) * a.dist, up + 0.4 + Math.sin(a.pitch) * a.dist, a.z + Math.cos(a.yaw) * Math.cos(a.pitch) * a.dist);
    airPos.y = Math.max(airPos.y, terrainAt(airPos.x, airPos.z) + 1.5);
    const airQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(airPos, new THREE.Vector3(a.x, up + 0.4, a.z), new THREE.Vector3(0, 1, 0)));
    const walkPos = new THREE.Vector3(w.x, terrainAt(w.x, w.z) + 1.7 + Math.sin(this.bob) * 0.022, w.z);
    this.camera.position.lerpVectors(airPos, walkPos, t); this.camera.quaternion.copy(level(airQ, w, t)); 
    if (this.ride && this.hold > 0) {
      const r = this.ride, h = this.hold * this.hold * (3 - 2 * this.hold), p = this.camera.position.lerp(new THREE.Vector3(r.x, r.y, r.z), h);
      this.camera.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(r.pitch, r.yaw, r.roll, 'YXZ')), h); p.y = Math.max(p.y, terrainAt(p.x, p.z) + 1.5);
    }
    this.camera.updateMatrixWorld();
    return t;
  }
}
