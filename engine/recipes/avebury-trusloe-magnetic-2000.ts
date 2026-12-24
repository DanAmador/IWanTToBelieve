import type { Item, Pair, Part, Recipe } from '../types';

// Measured by eye on Lucy Pringle's nearly overhead photo, as shares of the outer radius.
const R = 37.5;          // no size was found. This makes the tractor lines 24 m apart and one pair of wheel marks 1.75 m wide
const EDGE = 0.83 * R;   // the pattern stops here, inside a broad plain border
const POLE = 0.49 * EDGE; // the two points sit about half way out, on a line along the tractor lines
const RAYS = 60;         // 60 points round the edge: counted in one quarter of the photo, and given by circlemakers.org
const CLEAR = 0.1 * EDGE; // trodden flat round each pole

// From each pole a straight line runs to every one of the 60 points. A line from one pole and a line from the other always meet
// on the edge, and everywhere else they cut the floor into four-sided cells. Every other cell was left standing.
const rim = (i: number): Pair => [EDGE * Math.cos(i * 2 * Math.PI / RAYS), EDGE * Math.sin(i * 2 * Math.PI / RAYS)];
/** Where line `i` from the left pole meets line `j` from the right one. */
function meet(i: number, j: number): Pair {
  const [ax, ay] = rim(i), [bx, by] = rim(j), ux = ax + POLE, vx = bx - POLE, d = ux * by - ay * vx, t = 2 * POLE * by / d;
  return [-POLE + ux * t, ay * t];
}

/** Standing cells in the upper half. Lines there run from point 0 on the right to point 30 on the left. */
function cells(): Part[] {
  const parts: Part[] = [], half = RAYS / 2;
  // Line j of the right pole meets line i of the left one inside the edge only when j is further round.
  for (let i = 0; i < half; i++) for (let j = i + 1; j < half; j += 2) {
    const ends = i === 0 && j === half - 1; // the sliver along the line between the poles
    const points: Pair[] = ends ? [[-POLE, 0], [POLE, 0], meet(1, half - 1)] : i === 0 ? [[POLE, 0], meet(1, j), meet(1, j + 1)] : j === half - 1 ? [[-POLE, 0], meet(i, j), meet(i + 1, j)] : [meet(i, j), meet(i + 1, j), meet(i + 1, j + 1), meet(i, j + 1)];
    parts.push({ shape: 'polygon', points, action: 'stand' });
  }
  return parts;
}
const pole = (side: 1 | -1, radius: number, start: number, seconds: number): Item => ({ shape: 'circle', radius, at: [side * POLE, 0], start, seconds, lay: { type: 'radial' } });

/** Two fans of lines from two points, chequered, near Avebury Trusloe, July 2000. */
export const aveburyTrusloe: Recipe = {
  id: 'avebury-trusloe-magnetic-2000', name: 'Magnetic field', size: 84, seconds: 40, plan: 79, tram: 0, tramGap: 24,
  facts: {
    place: 'Knoll Down, near Avebury Trusloe', county: 'Wiltshire', country: 'England', date: '2000-07-22', crop: 'wheat', stage: 'wheat still partly green',
    across: 75, size: 'estimated',
    sources: [
      { label: 'Lucy Pringle', url: 'https://cropcircles.lucypringle.co.uk/photos/2000/uk2000co.shtml' },
      { label: 'Circlemakers.org', url: 'https://www.circlemakers.org/totc2000.html' },
      { label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/crop-circles/2000-crop-circles' },
    ],
    note: 'Every line here is straight. Sixty of them run from each of two points to the same sixty places round the edge, and leaving every other gap standing makes the eye see curves, like iron filings round a magnet. We found no recorded size, so ours comes from the tractor lines in a photo.',
  },
  stage: { stem: '#8f9455', head: '#97945a', leaf: '#6f8147', laid: '#d3cf98', green: '#71803f' }, // green-brown crop, pale where it lies, by eye from the photos
  items: [
    // Circlemakers.org says the crop lay straight outwards from the two points. The order is a guess: the border first, then a fan from each.
    { shape: 'ring', radius: (R + EDGE) / 2, width: R - EDGE, from: 180, seconds: 12, lay: { type: 'along', turn: 1 } },
    pole(-1, R - POLE - 0.1, 10, 25), pole(1, R - POLE - 0.1, 10, 25), // these run on under the border, which has fallen by then
    { shape: 'circle', radius: EDGE + 0.1, start: 30, seconds: 10, lay: { type: 'radial' } },
    { mirror: 0, parts: cells() },
    pole(-1, CLEAR, 9, 3), pole(1, CLEAR, 9, 3),
    // A thin pale line shows between the poles, dividing the two slivers that lie along it.
    { shape: 'path', points: [[-POLE, 0], [POLE, 0]], width: 0.35, start: 12, seconds: 6, lay: { type: 'along', turn: 1 } },
  ],
  air: { yaw: 1.3, pitch: 0.8, dist: 82, x: 0, z: 0 }, walk: { x: -5.2, z: 14.3, yaw: -0.35, pitch: -0.13 },
};
