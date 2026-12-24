// The shapes that more than one module agrees on.
import type { DataTexture, Node } from 'three/webgpu';

// ---- Shader values ---------------------------------------------------------------------------
export type Float = Node<'float'>;
export type V2 = Node<'vec2'>;
export type V3 = Node<'vec3'>;
export type V4 = Node<'vec4'>;

// ---- Formations ------------------------------------------------------------------------------
export type Pair = [number, number];
/** Which way the crop lies. `out` is how many degrees stems lean away from pure rotation. */
export type Lay = { type: 'swirl'; turn: number; out?: number } | { type: 'fixed'; angle: number } | { type: 'radial' };
export interface CircleShape { shape: 'circle'; radius: number; at?: Pair }
export interface RingShape { shape: 'ring'; radius: number; width: number; from?: number; at?: Pair }
export type Shape = CircleShape | RingShape;
/** Crop pressed down over `seconds`, from `start`, or overlapping the previous part by the share `with`. */
export interface Flatten { action?: undefined; seconds: number; start?: number; with?: number; lay: Lay }
/** Crop left standing inside an earlier part. */
export interface Stand { action: 'stand' }
export type Part = Shape & (Flatten | Stand);
export interface Grid { size: number; res: number }
export interface AirView { yaw: number; pitch: number; dist: number; x: number; z: number }
export interface WalkView { x: number; z: number; yaw: number; pitch: number }
export interface Formation { name: string; size: number; seconds: number; parts: () => Part[]; plan: number; air: AirView; walk: WalkView }
export type FormationId = 'quintuplet' | 'galaxy';
/** Work that can pause: each `yield` is a place to let a frame through. */
export type Steps<T> = Generator<void, T, void>;
export interface BakedMap { tex: DataTexture; data: Float32Array }
/** The small picture of a formation on the dial: [fall time, signed distance] per cell. */
export interface Plan { n: number; metre: number; data: Float32Array | null }

// ---- Crops -----------------------------------------------------------------------------------
export type PartName = 'stem' | 'head' | 'leaf' | 'petal' | 'awn';
/** [place along the stem, half width, place along the ribbon]. */
export type RibbonPoint = [s: number, halfWidth: number, q?: number];
export interface Ribbon { part: PartName; pts: RibbonPoint[]; len: number; el: number; droop: number; az: number; flower?: boolean }
/** 0 is close up, 2 is far away. */
export type Detail = 0 | 1 | 2;
export type CropId = 'wheat' | 'barley' | 'rapeseed' | 'maize' | 'meadow';
export interface CropSpec {
  name: string; spacing: Pair; height: number; vary: number; jitter: number; sway: number; nod: number; reach: number; exposure: number;
  stem: string; head: string; leaf: string; laid: string; green: string; through: string; petal?: string; canopy?: string;
  sigma: [number, number, number]; patchy: number; rowGap: number; rowDepth: number; rough: number; shine: number; blooms?: number;
  ribbons: (detail: Detail) => Ribbon[];
}

// ---- The page --------------------------------------------------------------------------------
export type Mode = 'air' | 'walk';
export interface State { shape: FormationId; progress: number; playing: boolean; sun: number; wind: number; crop: CropId; mode: Mode; map: boolean; next?: CropId }
/** Everything the tuning panel can change. */
export interface Look {
  density: number; height: number; thickness: number; mess: number; glow: number; occlusion: number; clouds: number; patchy: number; shine: number;
  head: string; stem: string; leaf: string; laid: string;
}
export type ColourKey = 'head' | 'stem' | 'leaf' | 'laid';
export type NumberKey = Exclude<keyof Look, ColourKey>;
export type Tuned = Partial<Record<CropId, Partial<Look>>>;
/** What the interface can ask the page to do. */
export interface Actions {
  progress(v: number): void; play(): void; sun(v: number): void; wind(v: number): void; map(): void;
  crop(id: CropId): Promise<void>; shape(id: FormationId): void; mode(m: Mode): void;
  tune<K extends keyof Look>(k: K, v: Look[K]): void; reset(): void; copy(): string;
}
/** What the page can ask of the interface. */
export interface UI { redraw(): void; stats(text: string): void; tick(dt: number): void; values(v: Look): void; sync(): void }
