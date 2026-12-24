// Runs the journey: flies the camera, brings each formation in while nobody can see the field, moves the sun on, and hands
// the camera over the moment someone reaches for it.
import * as THREE from 'three/webgpu';
import { FIELD_HALF, terrainAt } from './shared';
import { TURN } from './land';
import { Flight, FORMING, STEP, STOPS, sunBetween } from './tour';
import { sunAzimuth } from './atmosphere';
import type { Cameras } from './cameras';
import type { AirView, FormationId, State } from './types';

/** What the journey needs from the page. */
export interface Host {
  state: State; cams: Cameras; camera: THREE.PerspectiveCamera;
  /** The view that takes in all of a formation on this screen. */
  view(id: FormationId): AirView;
  /** Gets a formation and its crop ready to be shown at once. */
  prepare(id: FormationId): Promise<void>;
  /** Puts a prepared formation in the field, still standing. */
  swap(id: FormationId): void;
  /** Tells the page whether the journey is running, and which formation is arriving (or none). */
  changed(riding: boolean): void; caption(id: FormationId | null): void;
}
const HALF = FIELD_HALF * (Math.cos(TURN) + Math.sin(TURN)), FIELD = new THREE.Box3(new THREE.Vector3(-HALF, -8, -HALF), new THREE.Vector3(HALF, 12, HALF));

export class Journey {
  riding = false; flight = new Flight(terrainAt);
  /** Whether to carry on by itself once left alone: so after a look around, but not after someone chose to explore. */
  private returns = false;
  private stop = 0; private next: { id: FormationId; ready: boolean } | null = null; private swapped = true; private unseen = 0; private told = true; private skip = false;
  private sunFrom = 0; private sunTo = 0; private since = 0; private mat = new THREE.Matrix4(); private frustum = new THREE.Frustum(); private press: [number, number] | null = null; private lean = 0;
  constructor(private h: Host) {
    const el = h.cams.el, look = () => { if (this.riding) this.leave(true); };
    el.addEventListener('pointerdown', e => { this.press = [e.clientX, e.clientY]; });
    el.addEventListener('pointermove', e => { if (this.press && e.buttons && Math.hypot(e.clientX - this.press[0], e.clientY - this.press[1]) > 7) look(); });
    for (const t of ['pointerup', 'pointercancel'] as const) el.addEventListener(t, () => { this.press = null; });
    el.addEventListener('wheel', look, { passive: true });
    addEventListener('keydown', e => {
      if (!this.riding || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^(Key[WASD]|Arrow\w+)$/.test(e.code)) look(); else if (e.code === 'Escape') this.leave(false); else if (e.code === 'KeyN') this.onward();
    });
  }
  /** Begins in the air, on the way to the formation in the field. */
  open() {
    const { state } = this.h, at = STOPS.findIndex(s => s.shape === state.shape); if (at < 0) return this.resume();
    this.stop = at; state.sun = this.sunTo = STOPS[at].sun; state.progress = 0; state.playing = false; this.swapped = true; this.told = false; this.next = null; this.skip = false;
    const az = sunAzimuth(state.sun); this.flight.open(this.h.view(state.shape), Math.atan2(-Math.cos(az), -Math.sin(az)) - 1.25); this.lean = 0; this.start();
  }
  /** Carries on from wherever the camera is. */
  resume() {
    if (this.riding) return; const { state, camera, cams } = this.h, e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'), at = STOPS.findIndex(s => s.shape === state.shape);
    this.stop = at < 0 ? STOPS.length - 1 : at; this.sunTo = state.sun; this.swapped = true; this.told = true; this.next = null; this.skip = false; state.playing = false; state.nextShape = undefined;
    this.flight.join({ x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw: e.y, pitch: e.x }, this.h.view(state.shape)); cams.setMode('air'); cams.blend = 0; state.mode = 'air'; state.map = false; this.lean = e.z; this.start();
  }
  private start() { this.riding = this.h.cams.riding = true; this.returns = false; this.unseen = 0; this.h.cams.ride = this.flight.at(); this.h.cams.ride.roll += this.lean; this.h.cams.hold = 1; this.h.changed(true); }
  /** Hands over the camera. `briefly` means it may carry on once nobody has touched anything for a while. */
  leave(briefly: boolean) {
    if (!this.riding) { this.returns &&= briefly; return; }
    const { state, cams } = this.h, p = this.flight.at(), view = this.h.view(state.shape), a = cams.air, dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw), clamp = THREE.MathUtils.clamp;
    // How far ahead the view meets the ground, and how far ahead the part of the field that can be orbited ends.
    const flat = (p.y - terrainAt(0, 0)) / Math.tan(Math.max(-p.pitch, 0.01)), edge = (q: number, d: number) => d ? (Math.sign(d) * 120 - q) / d : Infinity, room = Math.min(edge(p.x, dx), edge(p.z, dz));
    const over = Math.hypot(p.x, p.z) < Math.max(view.dist * 1.3, 120) && p.pitch < -0.08 && room > Math.min(flat, 40);
    this.riding = cams.riding = false; this.returns = briefly;
    if (over) { // from the same place, an orbit round the point it looks at or the nearest that will do
      const s = Math.min(flat, room), x = clamp(p.x + dx * s, -120, 120), z = clamp(p.z + dz * s, -120, 120), up = p.y - terrainAt(x, z) - 0.4;
      Object.assign(a, { yaw: p.yaw, pitch: clamp(Math.atan2(up, s), 0.06, 1.54), dist: clamp(Math.hypot(up, s), 6, 420), x, z });
    } else Object.assign(a, view, { yaw: p.yaw }); // back to see the whole field, facing the same way
    const back = Math.hypot(a.x - dx * Math.cos(a.pitch) * a.dist - p.x, a.z - dz * Math.cos(a.pitch) * a.dist - p.z);
    Object.assign(cams.airNow, a); cams.setMode('air'); cams.blend = 0; cams.idle = 0; cams.release = over ? 0.9 : clamp(back / 90, 1.6, 8);
    if (this.swapped && state.progress < 1) state.playing = true;
    this.h.caption(null); this.h.changed(false);
  }
  /** On to the next one as soon as it is ready. */
  onward() { if (this.riding && this.swapped) this.skip = true; }
  update(dt: number, busy: boolean) {
    const { state, cams } = this.h, f = this.flight;
    if (!this.riding) { if (this.returns && !busy && cams.idle > 25 && state.mode === 'air' && !state.playing) this.resume(); return; }
    f.time += dt; const crossing = f.time > f.leaves && f.time < f.arrives;
    if (!this.next && f.time > f.arrives + 1.5) { const id = STOPS[(this.stop + 1) % STOPS.length].shape, next: { id: FormationId; ready: boolean } = this.next = { id, ready: false }; this.h.prepare(id).then(() => { next.ready = true; }); }
    if (this.skip && this.next?.ready) { f.cut(); this.skip = false; }
    if (f.time > f.ends - STEP) {
      if (this.next?.ready && f.leaves < f.arrives + 0.01) {
        this.stop = (this.stop + 1) % STOPS.length; this.sunFrom = state.sun; this.sunTo = STOPS[this.stop].sun; this.swapped = this.told = false; this.unseen = 0; f.depart(this.h.view(this.next.id)); this.h.caption(null);
      } else f.linger();
    }
    // The change itself: only once the field has been out of sight for a moment.
    if (!this.swapped && f.time > f.leaves) {
      const c = this.h.camera; this.frustum.setFromProjectionMatrix(this.mat.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), c.coordinateSystem);
      this.unseen = this.frustum.intersectsBox(FIELD) ? 0 : this.unseen + dt;
      if (this.unseen > 0.6 || f.time > f.arrives - 5) { this.h.swap(this.next!.id); state.progress = 0; this.swapped = true; this.next = null; }
    }
    if (this.swapped && f.time > f.arrives - 4) {
      if (!this.told) { this.told = true; this.h.caption(state.shape); }
      if (f.time > f.arrives - 2) state.progress = Math.min(1, state.progress + dt / FORMING);
      if (f.time > f.arrives + 9 || (f.leaves > f.arrives && f.time > f.leaves)) this.h.caption(null);
    }
    // The sky is worked out afresh each time the sun moves, so move it some 20 times a second and no more.
    this.since += dt;
    if (this.since > 0.05) { if (crossing && f.leaves > 0) state.sun = sunBetween(this.sunFrom, this.sunTo, (f.time - f.leaves) / (f.arrives - f.leaves)); else if (state.sun < 1.19) state.sun += this.since * 0.0005; this.since = 0; }
    cams.ride = f.at(); cams.ride.roll += this.lean * Math.max(0, 1 - f.time / 1.5);
  }
}
