import type { Pair, Part, Recipe } from '../types';

// Measured by eye on two nearly overhead photos taken from opposite sides (Bert Janssen, Frank Laumen) and averaged, in units of
// the disc's radius. Drawn the way up of the first: long straight edge at the top, rows of maize running left to right.
// Scale: no recorded size was found. Rows of maize were counted between two of the flattened lines and taken as 0.75 m apart,
// the usual spacing, which makes the disc's radius about 10 m.
const DISC = 10, OUTER = 15;                  // the crescents are what shows of a circle half as big again
const TOP = 11.7, BOTTOM = -11.35;            // middle of the straight edge, and of the path along the last feathers
const LINES = [5.25, -0.1, -5.5];             // lines dividing the four feathers, one flattened row each
const TIPS = [49.5, 39.4, 28.7, 18.2];          // how far out each feather reaches
const ROUND = 6.2;                            // how much of its length each feather end takes to curve in

const deg = Math.PI / 180;
const arc = (radius: number, from: number, to: number, n: number): Pair[] => Array.from({ length: n + 1 }, (_, i) => {
  const a = (from + (to - from) * i / n) * deg; return [radius * Math.cos(a), radius * Math.sin(a)];
});

/** The part of the outer circle beyond a straight cut along the rows at height `y`. */
const crescent = (y: number, start: number): Part => {
  const a = Math.asin(Math.abs(y) / OUTER) / deg, s = Math.sign(y);
  return { shape: 'polygon', points: arc(OUTER, s * a, s * (180 - a), 28), start, seconds: 5, lay: { type: 'fixed', angle: 0 } };
};

/** The stepped edge of the right wing, from the lower crescent outwards to the tip. The wide path sits just outside the thin lines it meets. */
const feathers: Pair[] = [[0, BOTTOM], ...[3, 2, 1, 0].flatMap(k => {
  const high = k ? LINES[k - 1] - 0.3 : TOP, low = k < 3 ? LINES[k] - 0.3 : BOTTOM;
  // A quarter turn, a quarter of the way towards a straight slope, as the photos show.
  return arc(1, -90, 0, 9).map(([x, y]): Pair => [TIPS[k] - ROUND + ROUND * (0.75 * x + 0.25 * (1 + y)), high + (high - low) * y]);
})];

const divider = (y: number, from: number, to: number, start: number, seconds: number): Part =>
  ({ shape: 'path', points: [[from, y], [to, y]], width: 0.8, start, seconds, lay: { type: 'along', turn: 1 } });

/** A disc with crescents above and below and a pair of stepped wings, pressed into tall maize. */
export const aveburyAvenue: Recipe = {
  id: 'avebury-avenue-2010', name: 'Avebury winged disc', size: 112, seconds: 40, plan: 109, tram: 0, tramGap: 21.6,
  facts: {
    place: 'Avebury Avenue, near Avebury', county: 'Wiltshire', country: 'England', date: '2010-08-16', crop: 'maize', stage: 'tall green maize in tassel',
    across: 100, size: 'estimated',
    sources: [
      { label: 'Crop Circle Archives', url: 'https://cropcirclearchives.co.uk/archives/2010/aveburyavenue/aveburyavenue2010a.html' },
      { label: 'Crop Decoder', url: 'https://cropdecoder.com/formation/2010-08-16-avebury-avenue-wiltshire/' },
      { label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/crop-circles/2010-crop-circles' },
    ],
    note: 'A disc between two crescents, with a pair of stepped wings, laid in maize taller than a person. The long edge and the lines between the feathers follow the planted rows exactly, so the farmer\'s drill set the grid for the drawing. A small tuft was left standing near the middle of the disc.',
  },
  stage: { laid: '#93a75e' },
  items: [
    // Photos show the disc combed one way, across the rows and away from the straight edge, not swirled. A many-sided outline lets it fall that way.
    { shape: 'polygon', points: arc(DISC, 0, 355, 71), across: -90, start: 0, seconds: 13, lay: { type: 'fixed', angle: -90 } },
    { shape: 'circle', radius: 0.5, at: [-0.7, 0.3], action: 'stand' }, // a small tuft left near the middle
    // Narrow gaps through the thin standing walls. Both show in the photos; they may be visitors' paths and not part of the design.
    { shape: 'path', points: [[0, 10.9], [0, 9]], width: 1.1, start: 4, seconds: 2, lay: { type: 'fixed', angle: -90 } },
    crescent(TOP - 0.75, 5),
    { shape: 'path', points: [[-0.6, -9], [-0.6, BOTTOM]], width: 1, start: 12, seconds: 2, lay: { type: 'fixed', angle: -90 } },
    crescent(BOTTOM + 0.6, 11),
    // Order and timing are a guess: both edges of each wing set off together, the lines reach each step as it forms, and all meet at the tip.
    { mirror: 90, start: 14, parts: [
      { shape: 'path', points: [[0, TOP], [TIPS[0], TOP]], width: 1.6, start: 0, seconds: 22, lay: { type: 'along', turn: 1 } },
      { shape: 'path', points: feathers, width: 1.35, start: 1, seconds: 21, lay: { type: 'along', turn: 1 } },
      divider(LINES[2], 7.5, TIPS[3], 2, 4), divider(LINES[1], 9.3, TIPS[2], 5, 6), divider(LINES[0], 7.5, TIPS[1], 7.5, 9),
    ] },
  ],
  air: { yaw: 1.0, pitch: 1.05, dist: 120, x: 0, z: 0 }, walk: { x: -11.6, z: -4.2, yaw: -1.92, pitch: -0.13 },
};
