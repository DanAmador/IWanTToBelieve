// The shapes that more than one module agrees on.
import type { Node } from 'three/webgpu';

// ---- Shader values ---------------------------------------------------------------------------
export type Float = Node<'float'>;
export type V2 = Node<'vec2'>;
export type V3 = Node<'vec3'>;
export type V4 = Node<'vec4'>;

// ---- Formations ------------------------------------------------------------------------------
export type Pair = [number, number];
/** Which way the crop lies. `swirl` turns round the shape's centre (+1 anticlockwise seen from above) with stems leaning `out`
 *  degrees away from pure rotation; `along` follows a ring, arc or path (+1 the way it is drawn). */
export type Lay = { type: 'swirl'; turn: number; out?: number } | { type: 'fixed'; angle: number } | { type: 'radial' } | { type: 'along'; turn: number };
export interface CircleShape { shape: 'circle'; radius: number; at?: Pair }
/** `radius` is the middle of the band. */
export interface RingShape { /** Which way round it falls when its lay has no turn. Set by mirroring. */ way?: 1 | -1; shape: 'ring'; radius: number; width: number; from?: number; at?: Pair }
/** Part of a ring, from the angle `from` through `sweep` degrees (negative is clockwise), with square ends. */
export interface ArcShape { shape: 'arc'; radius: number; width: number; from: number; sweep: number; at?: Pair }
/** A line of constant width with round ends and corners. */
export interface PathShape { shape: 'path'; points: Pair[]; width: number; at?: Pair }
/** A filled outline. Falls from its middle outwards, or across it towards `across` degrees. */
export interface PolygonShape { shape: 'polygon'; points: Pair[]; across?: number; at?: Pair }
export type Shape = CircleShape | RingShape | ArcShape | PathShape | PolygonShape;
/** Crop pressed down over `seconds` (by default in proportion to area), from `start`, or overlapping the previous part by the share `with`. */
export interface Flatten { action?: undefined; seconds?: number; start?: number; with?: number; lay: Lay }
/** Crop left standing inside an earlier part. */
export interface Stand { action: 'stand' }
export type Part = Shape & (Flatten | Stand);
/** Parts copied `turns` times round the origin, or mirrored in a line through it at `mirror` degrees. Copies form together,
 *  from `start` seconds or after everything before them. */
export interface Group { turns?: number; mirror?: number; start?: number; parts: Item[] }
export type Item = Part | Group;
export interface Grid { size: number; res: number }
export interface AirView { yaw: number; pitch: number; dist: number; x: number; z: number }
export interface WalkView { x: number; z: number; yaw: number; pitch: number }
/** How a crop looked on the day, where that differs from its usual colours. */
export type Stage = Partial<Pick<CropSpec, 'height' | 'stem' | 'head' | 'leaf' | 'laid' | 'green' | 'through' | 'petal' | 'patchy' | 'shine'>>;
export interface Source { label: string; url: string }
/** What is on record about a real formation. */
export interface Facts {
  place: string; county: string; country: string; date: string; crop: CropId; stage?: string;
  /** What it really grew in, when that is a plant we do not have. `crop` is then the nearest one. */
  grown?: string;
  /** Longest dimension in metres, and whether someone recorded it, we worked it out from something in a photo, or it is only assumed. */
  across: number; size: 'recorded' | 'estimated' | 'assumed'; sources: Source[]; note: string;
}
/** A formation as data. Metres and degrees as seen from above: x to the right, y up the page, angles anticlockwise from x.
 *  `tram` is the direction the tractor lines run in that drawing, and `tramGap` the distance between them. */
export interface Recipe { id: string; name: string; facts?: Facts; stage?: Stage; size: number; seconds: number; tram?: number; tramGap?: number; items: Item[]; plan: number; air: AirView; walk: WalkView }
export interface Formation extends Omit<Recipe, 'items'> { parts: () => Part[] }
export type FormationId = string;
export interface BakedMap { res: number; texels: Uint16Array; plan: Float32Array }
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
  stem: string; head: string; leaf: string; laid: string; green: string; through: string; petal?: string;
  sigma: [number, number, number]; patchy: number; rowGap: number; rowDepth: number; rough: number; shine: number; blooms?: number;
  /** How bright the distant pictures are drawn, seen from low down and from above, so that they match the plants (measured), and how much brighter they get with distance. */
  match: [low: number, above: number, far: number];
  /** Grain of the distant crop: how much stem shows between the heads, and how much light and shade there is. */
  speckle?: Pair;
  ribbons: (detail: Detail) => Ribbon[];
}

// ---- The page --------------------------------------------------------------------------------
export type Mode = 'air' | 'walk';
export interface State { shape: FormationId; progress: number; playing: boolean; sun: number; wind: number; crop: CropId; mode: Mode; map: boolean; next?: CropId; nextShape?: FormationId }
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
  crop(id: CropId): Promise<void>; shape(id: FormationId): Promise<void>; mode(m: Mode): void;
  journey(): void; explore(): void; onward(): void;
  tune<K extends keyof Look>(k: K, v: Look[K]): void; reset(): void; copy(): string;
}
/** What the page can ask of the interface. */
export interface UI { redraw(): void; stats(text: string): void; tick(dt: number): void; values(v: Look): void; sync(): void; /** Shows a formation's name in large, or nothing. */ caption(id: FormationId | null): void; riding(on: boolean): void; /** Whether a panel is open. */ busy(): boolean }
