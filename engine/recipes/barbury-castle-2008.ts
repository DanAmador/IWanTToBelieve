import type { Item, Pair, Recipe } from '../types';

// Radii and angles were read by eye from the Crop Circle Archives diagram and checked against John Montgomery's
// near-overhead photo (and Lucy Pringle's oblique ones). Drawn with the start of the path pointing straight up;
// the photo has the same handedness and sits about 6 degrees further anticlockwise.
// Scale: 285 ft recorded = 87 m, by Steve and Karen Alexander on the Crop Circle Archives page (not linked for visitors, because it
// starts a music download). Charles Mallett says about 300 ft there; press reports say 150 ft and a print page 200 ft. The tractor lines then come out 36 m apart, a real working width.
const at = (r: number, deg: number): Pair => [r * Math.cos(deg * Math.PI / 180), r * Math.sin(deg * Math.PI / 180)];

/** Pi to ten figures. Each digit is an arc that many tenths of a turn long, clockwise from the top, middle outwards. */
const DIGITS = [3, 1, 4, 1, 5, 9, 2, 6, 5, 4];
const SEGMENT = 36, PATH = 1.1, EDGE = 43.5, THIN = 0.9;       // path, outer edge, thin standing line beside the last arcs
const radius = (n: number) => 8.75 + 3.16 * n;                 // middle of the path along digit n
const startOf = (n: number) => 90 - SEGMENT * DIGITS.slice(0, n).reduce((a, b) => a + b, 0);

// Timing is a guess at something readable: the path turns at a steady pace, so a digit's length is also how long it takes.
const PACE = 0.75, OPEN = 3;                                   // seconds per tenth of a turn, and when the path sets off
const clock = (n: number) => OPEN + PACE * (90 - startOf(n)) / SEGMENT;
const spiral = (n: number): Item[] => [
  { shape: 'path', points: [n ? at(radius(n - 1), startOf(n)) : [0, 5.7], at(radius(n), startOf(n))], width: PATH, start: clock(n) - 0.3, seconds: 0.5, lay: { type: 'along', turn: 1 } },
  { shape: 'arc', radius: radius(n), width: PATH, from: startOf(n), sweep: -SEGMENT * DIGITS[n], start: clock(n), seconds: PACE * DIGITS[n], lay: { type: 'along', turn: 1 } },
];

/** A piece of the outer band, from its inner edge to the outside of the formation, clockwise. */
const band = (inner: number, from: number, to: number, start: number): Item => ({ shape: 'arc', radius: (inner + EDGE) / 2, width: EDGE - inner, from, sweep: to - from, start, seconds: PACE * (from - to) / SEGMENT, lay: { type: 'along', turn: 1 } });
const beside = (n: number) => radius(n) + PATH / 2 + THIN;     // inner edge of the band where it runs along digit n
const LAG = 1.6, FROM = 57;                                    // the band follows the last two digits round, a little behind
const bandClock = (deg: number) => clock(8) + LAG + PACE * (FROM - deg) / SEGMENT;

// The three circles read as an ellipsis. All sit close to one curve; the ring of the first touches the outside edge.
const DOTS = [{ deg: 82.4, r: 4.9, out: 37.65 }, { deg: 67.2, r: 4.05, out: 37.65 }, { deg: 56, r: 2.5, out: 37.9 }], DOT_RING = 0.8;
const last = clock(9) + PACE * DIGITS[9];

export const barburyCastle: Recipe = {
  id: 'barbury-castle-2008', name: 'Barbury Castle pi', size: 96, seconds: 52, plan: 90, tram: 85.5, tramGap: 36,
  facts: {
    place: 'Barbury Castle, near Wroughton', county: 'Wiltshire', country: 'England', date: '2008-06-01', crop: 'barley', stage: 'green barley',
    across: 87, size: 'recorded',
    sources: [
      { label: 'Crop Decoder', url: 'https://cropdecoder.com/formation/2008-06-01-barbury-castle-wiltshire/' },
      { label: 'Lucy Pringle', url: 'https://cropcircles.lucypringle.co.uk/photos/2008/uk2008af.shtml' },
    ],
    note: 'Follow the path out from the middle and count tenths of a turn before each sidestep: 3, 1, 4, 1, 5, 9, 2, 6, 5, 4. Those are the digits of pi, rounded at the tenth figure, with a small dot near the centre as the decimal point. The three shrinking circles at the end can be read as "and so on".',
  },
  stage: { stem: '#667f3a', head: '#839445', leaf: '#4f6c2f', laid: '#9fb270', green: '#5f8436', through: '#c9d67c' },
  items: [
    { shape: 'circle', radius: 6.2, start: 0, seconds: 3.2, lay: { type: 'swirl', turn: -1, out: 30 } },
    ...DIGITS.slice(0, 9).flatMap((_, n) => spiral(n)),
    { shape: 'circle', radius: 0.95, at: at(8.3, -33), start: clock(1), seconds: 0.8, lay: { type: 'swirl', turn: -1, out: 20 } }, // the decimal point
    // The band: beside the second 5, then beside the last 4, then in under the three circles beside the 6.
    band(beside(8), FROM, -123.7, bandClock(FROM)),
    band(beside(9), -123, -278, bandClock(-123)),
    band(beside(7), -276, -303.5, bandClock(-276)),
    // Thin standing rings cut from the band, then the circles inside them.
    ...DOTS.map((d): Item => ({ shape: 'circle', radius: d.r + DOT_RING, at: at(d.out, d.deg), action: 'stand' })),
    ...DOTS.map((d, i): Item => ({ shape: 'circle', radius: d.r, at: at(d.out, d.deg), start: last + i * 1.5, seconds: 2.6 - i * 0.5, lay: { type: 'swirl', turn: -1, out: 30 } })),
    // The last digit comes after the cuts because its path runs through the ring and opens into the first circle.
    ...spiral(9),
    { shape: 'path', points: [at(radius(9), 91), at(radius(9), 86)], width: PATH, start: last - 0.2, seconds: 0.5, lay: { type: 'along', turn: 1 } },
  ],
  air: { yaw: 1.3, pitch: 0.7, dist: 103, x: 0, z: 0 }, walk: { x: 6.9, z: -36.6, yaw: -1.82, pitch: -0.13 },
};
