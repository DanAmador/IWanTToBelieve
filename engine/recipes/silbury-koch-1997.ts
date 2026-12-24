import type { Item, Pair, Recipe } from '../types';

// A Koch snowflake: a triangle grows a smaller triangle on the middle of every side, and then does it again. That gives 48 equal edges.
// The whole shape is flattened, with circles following the edges outside it.
//
// Outline worked out from that rule and checked by eye against Temporary Temples' overhead photo, where the circles were measured.
// Scale: the tractor lines, taken as 12 m apart. The wheel marks are then 1.8 m apart, which is right for a tractor.
// An edge comes out at 6.3 m, the flattened part 65 m from tip to tip and everything 76 m. We found no recorded size.
//
// Count, from the photo: 48 beside the edges + 6 off the main tips are larger. The small ones are 60 by the other corners, 6 in the inner
// notches and 6 beyond the main tips. 54 + 72 = 126.

const EDGE = 6.3;
const polar = (r: number, deg: number): Pair => [r * Math.cos(deg * Math.PI / 180), r * Math.sin(deg * Math.PI / 180)];
/** `along` of the way from a to b, and `out` edges to the right of that line, which is outside the shape. */
const beside = (a: Pair, b: Pair, along: number, out: number): Pair => {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) / EDGE; return [a[0] + dx * along + dy * out / d, a[1] + dy * along - dx * out / d];
};
/** Put a triangle on the outside of every side. */
const koch = (pts: Pair[]): Pair[] => pts.flatMap((a, i) => {
  const b = pts[(i + 1) % pts.length], dx = (b[0] - a[0]) / 3, dy = (b[1] - a[1]) / 3, p: Pair = [a[0] + dx, a[1] + dy];
  return [a, p, [p[0] + dx / 2 + dy * Math.sqrt(3) / 2, p[1] + dy / 2 - dx * Math.sqrt(3) / 2], [a[0] + 2 * dx, a[1] + 2 * dy]];
});
const TIP = 3 * Math.sqrt(3) * EDGE;                           // from the middle to a main tip
const triangle = (r: number): Pair[] => [0, 120, 240].map(a => polar(r, a));
const FLAKE = koch(koch(triangle(TIP))), STAR = koch(triangle(TIP / 3)); // each arm of the flake is a small six-pointed star
const ARM = [...FLAKE.slice(44), ...FLAKE.slice(0, 5), polar(1.2 * EDGE, 0)]; // one arm from notch to notch, and on towards the middle

// Circles beside the four edges from a main tip to the next inner notch. The other half of each arm is their mirror image.
const TINY = 0.11 * EDGE, CORNER = 0.25;                       // radius, and how far a corner circle sits out from its corner, in edges
type Spot = [at: Pair, radius: number];
const run = FLAKE.slice(0, 5), SIDE: Spot[] = [
  ...run.slice(1).map((b, i): Spot => [beside(run[i], b, 0.5, 0.285), 0.183 * EDGE]),
  [beside(run[0], run[1], 0.14, 0.21), TINY], [beside(run[0], run[1], 0.88, 0.21), TINY],
  [beside(run[1], run[2], 0.86, 0.21), TINY], [beside(run[2], run[3], 0.14, 0.21), TINY],
  [beside(run[2], run[3], 0.88, 0.21), TINY],
];
const TIPS: Spot[] = [[[TIP + 0.32 * EDGE, 0], 0.2 * EDGE], [[TIP + 0.75 * EDGE, 0], 0.12 * EDGE], [polar(3 * EDGE + CORNER * EDGE, 30), TINY]];

// The photo shows the crop following the outline round the middle and round each arm. Which way is a guess, and so are the order and timing.
const circle = ([at, radius]: Spot, i: number): Item => ({ shape: 'circle', radius, at, start: 0.8 * i, seconds: 1.6, lay: { type: 'swirl', turn: 1, out: 15 } });

/** The snowflake in the field beside Silbury Hill. */
export const silburyKoch: Recipe = {
  id: 'silbury-koch-1997', name: 'Silbury Hill snowflake', size: 84, seconds: 30, plan: 80, tram: 90, tramGap: 12,
  facts: {
    place: 'Beside Silbury Hill', county: 'Wiltshire', country: 'England', date: '1997-07-23', crop: 'wheat', stage: 'dark wheat turning brown',
    across: 76, size: 'estimated',
    note: 'Take a triangle, add a smaller triangle to the middle of each side, then do the same again to every new side. The result is a Koch snowflake, a famous shape from mathematics, here with 48 equal edges and 126 circles around it. We found no recorded size, so ours is worked out from the tractor lines.',
    sources: [
      { label: 'Lucy Pringle', url: 'https://cropcircles.lucypringle.co.uk/photos/1997/uk1997bw.shtml' },
      { label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/crop-circles/1997-crop-circles' },
    ],
  },
  // Dark olive brown in every photo, with very pale straw where it lies flat.
  stage: { stem: '#77704a', head: '#7b6f4a', leaf: '#5f6a3c', laid: '#d8d2a4', green: '#666c38', canopy: '#6b6845' },
  items: [
    { shape: 'polygon', points: [30, 90, 150, 210, 270, 330].map(a => polar(3 * EDGE, a)), start: 0, seconds: 11, lay: { type: 'swirl', turn: 1, out: 0 } },
    { turns: 6, start: 9.5, parts: [{ shape: 'polygon', points: STAR, at: [TIP * 2 / 3, 0], seconds: 7, lay: { type: 'swirl', turn: 1, out: 0 } },
      { shape: 'polygon', points: ARM, start: 1, seconds: 6, lay: { type: 'swirl', turn: 1, out: 0 } }] }, // closes the seam between arm and middle
    { turns: 6, start: 18, parts: [{ mirror: 0, start: 0, parts: SIDE.map(circle) }, { start: 7.5, parts: TIPS.map(circle) }] },
  ],
  air: { yaw: 1.3, pitch: 0.7, dist: 84, x: 0, z: 0 },
  walk: { x: 14, z: 8.3, yaw: 0.99, pitch: -0.13 }, // towards one arm, looking across the middle
};
