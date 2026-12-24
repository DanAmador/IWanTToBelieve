import type { Pair, Part, Recipe } from '../types';

// Measured by eye on two of Steve Alexander's photos after allowing for their slant, as shares of the outer radius.
const R = 45.5;            // "300 ft approx" (Temporary Temples). It makes the tractor lines about 23 m apart in the photo
const ISLAND = 0.495 * R;  // the standing disc
const FACING = -81;        // direction of the first cell below
const TRAM = -1.7;

// The strands are made of small blocks on a net of 72 curved lines each way round. A block is [row, place]: rows count outwards
// from the inner side, and a place is 2.5 degrees, half a block. The whole pattern repeats every 24 places, a sixth of the circle.
const ROWS = [0.543, 0.575, 0.608, 0.641, 0.676, 0.71, 0.742, 0.771, 0.8, 0.83, 0.86, 0.888, 0.914, 0.94, 0.966]; // row -1 to row 13: middle radius
const row = (n: number) => ROWS[n + 1] * R;
/** The strand in front: three blocks wide, following one set of lines all the way out. Its last outer corner is missing in the photos. */
const front: Pair[] = Array.from({ length: 14 * 3 }, (_, i): Pair => [i % 14, i % 14 + 2 * Math.floor(i / 14)]).filter((_, i) => i !== 13);
/** The strand behind, coming back in under the next one: read off the photos block by block, first its inner part, then its outer part. */
const behind: Pair[] = [
  [1, -1], [0, -2], [2, -2], [1, -3], [2, -4], [1, -5], [3, -5], [2, -6], [3, -7], [2, -8], [4, -8], [3, -9], [4, -10], [3, -11], [5, -11], [4, -12], [5, -13],
  [11, -7], [12, -6], [13, -5], [11, -5], [12, -4], [11, -3], [12, -2], [10, -2], [11, -1], [10, 0], [11, 1], [9, 1], [10, 2], [9, 3], [10, 4], [8, 4], [9, 5], [8, 6], [9, 7],
];
/** Two rungs in each opening, straight out from the middle with every other block missing. */
const rungs: Pair[] = [-1, -7].flatMap(k => [3, 5, 7, 9].map((n): Pair => [n, k])).filter(([n, k]) => !behind.some(b => b[0] === n && b[1] === k));

const polar = (r: number, a: number): Pair => [r * Math.cos(a * Math.PI / 180), r * Math.sin(a * Math.PI / 180)];
/** A standing block, a little smaller than its place in the net so that the trodden lines show between them. */
const block = ([n, k]: Pair): Part => {
  const corners = [polar(row(n - 1), FACING + k * 2.5), polar(row(n), FACING + (k + 1) * 2.5), polar(row(n + 1), FACING + k * 2.5), polar(row(n), FACING + (k - 1) * 2.5)], [x, y] = polar(row(n), FACING + k * 2.5);
  return { shape: 'polygon', points: corners.map(([a, b]): Pair => [x + (a - x) * 0.91, y + (b - y) * 0.91]), action: 'stand' };
};

/** Two strands twisted into a ring, Crooked Soley, August 2002. */
export const crookedSoley: Recipe = {
  id: 'crooked-soley-2002', name: 'Crooked Soley double helix', size: 100, seconds: 40, plan: 96, tram: TRAM, tramGap: 22.6,
  facts: {
    place: 'Crooked Soley, near Hungerford', county: 'Wiltshire', country: 'England', date: '2002-08-28', crop: 'wheat', stage: 'ripe wheat, just before harvest',
    across: 91, size: 'recorded',
    sources: [
      { label: 'Temporary Temples, print page', url: 'https://temporarytemples.co.uk/product/crooked-soley-dna-2002' },
      { label: 'Temporary Temples, 2002 gallery', url: 'https://temporarytemples.co.uk/crop-circles/2002-crop-circles' },
      { label: 'Circlemakers.org', url: 'https://www.circlemakers.org/totc2002.html' },
    ],
    note: 'Two strands twist round each other and close into a ring, with rungs between them like a drawing of DNA. The whole picture is built from small standing blocks on a net of curved lines, and it repeats six times. It was found late in August as the harvest reached the field. One source says it was about 300 feet across and another only over 200.',
  },
  stage: { stem: '#a08c5c', head: '#98865a', leaf: '#8a7d54', laid: '#d2c391', green: '#847d4c' }, // dull brown standing crop in the photos
  items: [
    // The order and lay are a guess: the plain borders first, then the woven band in six parts at once.
    { shape: 'ring', radius: (R + row(13)) / 2, width: R - row(13), from: 90, seconds: 11, lay: { type: 'along', turn: 1 } },
    { shape: 'ring', radius: (ISLAND + row(0)) / 2, width: row(0) - ISLAND, from: 90, start: 8, seconds: 9, lay: { type: 'along', turn: 1 } },
    { turns: 6, start: 15, parts: [{ shape: 'arc', radius: (row(0) + row(13)) / 2, width: row(13) - row(0) + 0.2, from: FACING, sweep: 60.2, seconds: 25, lay: { type: 'along', turn: 1 } }] },
    { turns: 6, start: 0, parts: [...front, ...behind, ...rungs].map(block) },
  ],
  air: { yaw: 1.3, pitch: 0.85, dist: 100, x: 0, z: 0 }, walk: { x: 34.3, z: 12.1, yaw: 0.3, pitch: -0.13 },
};
