import type { Item, Pair, Recipe } from '../types';

// Three curling arms of circles round one large circle, each with chains of smaller circles budding off both sides.
//
// Every circle was read by eye from Temporary Temples' steep aerial photo (Steve Alexander) and checked against their oblique one,
// which agrees on the handedness. The slant of the photo is taken out by asking for one arm to match the other two when turned by
// a third of a turn (the main circles then agree to about 1 m) and for the tractor lines to come out parallel. The arms are kept as they lie
// in the photo, because they are not exact copies: the side chains of the arm that ends at the right point in noticeably different directions.
// Scale: the tractor lines, taken as 12 m apart. The wheel marks are then 1.85 m apart, which is right for a tractor.
// That makes it 157 m. Physics World says 115 m, which would leave the wheel marks only 1.35 m apart, and Crystalinks says 1,000 ft.
//
// Count: 1 + 65 + 66 + 62 = 194, the figure Physics World gives. Ed and Kris Sherwood's table, on Crop Circle Connector, has 197: the same
// for two arms and three more side circles on the third, where tractor lines cross. We could not make those three out.

/** [x, y, radius] in metres. */
type Circle = [x: number, y: number, radius: number];
/** One circle of an arm's chain, and the small ones beside it, each listed from the chain outwards. */
interface Link { main: Circle; inner?: Circle[]; outer?: Circle[] }
/** `inward` are the three small circles that carry the curl on beside the central circle, `tail` the beads at the far end. */
interface Arm { inward: Circle[]; chain: Link[]; tail: Circle[] }

const CENTRE: Circle = [-8.6, 1.8, 8.2];
/** The arms that end at the top left, at the right and at the bottom. */
const ARMS: Arm[] = [
  {
    inward: [[-10.4, -7.7, 1.1], [-12.7, -5.9, 0.83], [-14.3, -4.6, 0.67]],
    chain: [
      { main: [-5.1, -9.5, 3.2] },
      { main: [2.5, -6.4, 4.4] },
      { main: [10.1, 0.5, 5.6], inner: [[3.7, 3.5, 0.66]], outer: [[17.2, -0.5, 0.76]] },
      { main: [14.4, 12, 6.4], inner: [[6.9, 10.8, 1.11], [4.8, 8.7, 0.67]], outer: [[22.2, 15.9, 1.1], [24.5, 16.1, 0.83]] },
      { main: [11.3, 25.7, 7.4], inner: [[4.7, 19.1, 2.1], [1.1, 17.6, 1.13], [-0.6, 16.1, 0.57]], outer: [[17.9, 33.1, 2.2], [21.2, 35.4, 1.08], [23.2, 36.7, 0.85]] },
      { main: [4, 38.5, 6.4], inner: [[-0.3, 30.8, 2.2], [-3.5, 28.6, 1.16], [-5.8, 27.5, 0.64]], outer: [[7.3, 46.8, 2.2], [10, 49.7, 1.12], [11.9, 51.4, 0.76]] },
      { main: [-5.2, 47.3, 5.5], inner: [[-7.6, 39.8, 2.2], [-10.2, 36.8, 1.24]], outer: [[-3.2, 55.5, 2.2], [-0.7, 58.8, 1.2]] },
      { main: [-14.6, 53.3, 4.5], inner: [[-15.6, 47.1, 1.08], [-17, 45.8, 0.54]], outer: [[-12.7, 60.1, 1.16], [-10.6, 62.2, 0.79]] },
      { main: [-22.8, 56.4, 3.3], inner: [[-23.4, 52.7, 0.67], [-24.6, 51, 0.55]], outer: [[-21.5, 61.1, 0.8], [-19.7, 62.2, 0.8]] },
      { main: [-29.8, 58.3, 3.1], inner: [[-29.9, 54.7, 0.68]], outer: [[-28.8, 62.8, 0.81]] },
      { main: [-36.1, 59.2, 2.2] },
    ],
    tail: [[-40.3, 59.6, 1.13], [-43.2, 59.9, 1.19], [-46.4, 59.6, 1.32], [-49, 59.7, 1.33], [-51.8, 58.7, 1.33], [-55.5, 58, 1.33], [-58.6, 57.5, 1.4], [-61.7, 56.3, 1.34], [-64.8, 54.9, 1.34], [-67.9, 53.8, 1.34], [-70.7, 52.4, 1.41], [-73.5, 50.8, 1.47], [-76.1, 48.8, 1.41], [-78.7, 46.8, 1.34], [-81.6, 44.3, 1.41], [-84, 42.3, 1.28], [-86.3, 39.3, 1.34], [-88.4, 37, 1.08], [-90, 34.9, 0.7]],
  },
  {
    inward: [[-17.8, 7.9, 1.19], [-15, 9.6, 0.97], [-12.8, 11, 0.8]],
    chain: [
      { main: [-20.2, 3, 3.1] },
      { main: [-19.9, -5.5, 4.2] },
      { main: [-18.9, -15.4, 5.6], inner: [[-12, -11.5, 0.77]], outer: [[-25, -17.7, 0.94]] },
      { main: [-10.3, -24.8, 6.7], inner: [[-4.6, -17.6, 1.13], [-3.9, -14.7, 0.81]], outer: [[-16.3, -29.9, 1.18], [-17.1, -32.9, 0.85]] },
      { main: [3.5, -28.2, 7.5], inner: [[7.1, -18.3, 2.3], [5.7, -14, 1.13], [3.6, -12.1, 0.65]], outer: [[0.9, -38.5, 2.5], [2.6, -41.7, 1.24], [4.5, -43.7, 0.82]] },
      { main: [18.4, -29.3, 6.5], inner: [[19.2, -19.7, 2.4], [17.9, -15.7, 1.21], [16.3, -13.3, 0.74]], outer: [[17.2, -39, 2.3], [18.7, -42.6, 1.21], [20.8, -44.3, 0.85]] },
      { main: [31.1, -25.8, 5.5], inner: [[31.1, -17.6, 2.1], [29.4, -14, 1.1]], outer: [[31.4, -34.4, 2.1], [32.9, -37.5, 1.15]] },
      { main: [40.7, -21.3, 4.4], inner: [[38.7, -15.4, 1.19], [36.8, -13.5, 0.99]], outer: [[42.5, -27.1, 1.06], [44.5, -29.2, 0.95]] },
      { main: [47.6, -16.4, 3.4], inner: [[45.2, -12.1, 0.93], [43.5, -10.1, 0.83]], outer: [[49.7, -20.4, 0.86], [51.1, -22.4, 0.86]] },
      { main: [52.7, -11.2, 3], inner: [[49.8, -7.6, 0.98]], outer: [[55.1, -14.9, 0.91]] },
      { main: [56.3, -6.3, 2.4], inner: [[52.9, -4.1, 0.88]], outer: [[59.5, -8.3, 0.87]] },
      { main: [58.8, -2.1, 2.2] },
    ],
    tail: [[60, 1, 1.1], [60.8, 3.6, 1.1], [61.7, 6.5, 1.08], [62.9, 10.5, 1.09], [63.4, 13, 1.09], [63.9, 15.7, 1.1], [64.1, 18.4, 1.1], [64.1, 20.9, 1.1], [64.3, 23.3, 1.11], [64.6, 25.8, 1.11], [64.8, 28.5, 1.12], [64.7, 31.3, 1.12], [64.4, 34.2, 1.13], [64.5, 36.8, 1.13], [64.3, 39.3, 1.14], [64.1, 41.8, 0.92], [63.8, 44.5, 0.71]],
  },
  {
    inward: [[1.5, 7.1, 1.11], [1.6, 4.5, 0.83], [1.7, 1.7, 0.94]],
    chain: [
      { main: [-1.3, 11.1, 3] },
      { main: [-7.9, 15.6, 4.4] },
      { main: [-18.7, 16.8, 5.6], inner: [[-17.7, 10.8, 0.63]], outer: [[-17.4, 24.1, 0.87]] },
      { main: [-31.6, 14.2, 6.7], inner: [[-27.7, 7.9, 1.03], [-26.2, 5.9, 0.57]], outer: [[-35.3, 22.5, 1.18], [-34.2, 24.6, 0.83]] },
      { main: [-41.1, 3.4, 7.8], inner: [[-32.5, -2.2, 2.4], [-29.4, -4.1, 1.36], [-26.9, -4.1, 0.73]], outer: [[-50, 9.5, 2.4], [-53.8, 11.9, 1.19]] },
      { main: [-47.3, -9.9, 6.7], inner: [[-38, -10.7, 2.3], [-34.2, -9.5, 1.24], [-32, -8.1, 0.79]], outer: [[-56.7, -7.2, 2.1], [-61.2, -7.7, 1.22], [-63.8, -6.9, 0.81]] },
      { main: [-50.7, -22, 5.8], inner: [[-42, -22.1, 2.4], [-38, -20.9, 1.17]], outer: [[-59.3, -23.1, 2.3], [-63.8, -23.4, 1.14]] },
      { main: [-51.4, -32.2, 4.5], inner: [[-44.9, -31.6, 1.1], [-42.6, -30.6, 0.72]], outer: [[-57.6, -32.6, 1.06], [-59.8, -33, 0.95]] },
      { main: [-50.5, -40.2, 3.5], inner: [[-45.7, -39.1, 0.87], [-43.9, -38.2, 0.71]], outer: [[-55.4, -41, 0.99], [-57, -42.4, 0.99]] },
      { main: [-48.1, -47, 3.3], inner: [[-44, -45.6, 0.7]], outer: [[-52.4, -48.2, 0.59]] },
      { main: [-46, -52.6, 2.5] },
    ],
    tail: [[-43.9, -56.4, 1.1], [-42.6, -58.7, 1.09], [-40.6, -61.2, 1.09], [-39, -63.1, 1.08], [-37.2, -65.1, 1.07], [-35, -67, 1.07], [-32.7, -69.2, 1.06], [-30.5, -71.2, 1.06], [-28, -72.6, 1.05], [-25.5, -74.1, 1.04], [-23, -75.3, 1.04], [-20.3, -76.9, 1.03], [-17.5, -78.1, 1.03], [-14.9, -79, 1.02], [-12.3, -79.8, 1.02], [-9.4, -80.4, 0.82], [-6.2, -79.7, 0.63]],
  },
];

// The order, timing and lay are guesses. The arms unroll together from the centre, anticlockwise, and each circle puts out its side chains as soon as it is down.
const circle = ([x, y, radius]: Circle, start: number, seconds = 0.6 + 0.32 * radius): Item => ({ shape: 'circle', radius, at: [x, y], start, seconds, lay: { type: 'swirl', turn: 1, out: 18 } });

/** The narrow trodden line that shows through the thin wall between neighbouring circles of a chain. It reaches 0.4 m into each. */
function line(a: Circle, b: Circle, start: number): Item[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy); if (d < a[2] + b[2]) return [];
  const on = (r: number): Pair => [a[0] + dx * r / d, a[1] + dy * r / d];
  return [{ shape: 'path', points: [on(a[2] - 0.4), on(d - b[2] + 0.4)], width: 0.5, start, seconds: 0.4, lay: { type: 'along', turn: 1 } }];
}

const OPEN = 3, STEP = 2.1, BEAD = 0.75; // seconds until the arms set off, and between circles of a chain and of a tail
function unroll({ inward, chain, tail }: Arm): Item[] {
  const out = inward.map((c, i) => circle(c, OPEN + 1.2 + i * 0.7));
  chain.forEach(({ main, inner = [], outer = [] }, i) => {
    const start = OPEN + i * STEP, seconds = 1.2 + 0.25 * main[2], next = chain[i + 1]?.main;
    out.push(circle(main, start, seconds), ...(next ? line(main, next, start + seconds) : []));
    for (const side of [inner, outer]) side.forEach((c, k) => out.push(circle(c, start + seconds * 0.9 + k * 0.7)));
  });
  return [...out, ...tail.map((c, i) => circle(c, OPEN + chain.length * STEP + i * BEAD))];
}

/** The three-armed spiral in the field below Windmill Hill. */
export const windmillHill: Recipe = {
  id: 'windmill-hill-1996', name: 'Windmill Hill triple spiral', size: 162, seconds: 43, plan: 157, tram: -1.8, tramGap: 12,
  facts: {
    place: 'Windmill Hill, near Avebury', county: 'Wiltshire', country: 'England', date: '1996-07-29', crop: 'wheat', stage: 'wheat turning from green to brown',
    across: 157, size: 'estimated',
    note: 'Three arms of circles curl out from one big circle, swelling and then thinning to a string of beads. It came three weeks after the single spiral opposite Stonehenge and is often called the Triple Julia. We count 194 circles in the photographs, though one published table lists 197. Reports of its size run from 115 metres to 1,000 feet, so ours is worked out from the tractor lines.',
    sources: [
      { label: 'Physics World', url: 'https://physicsworld.com/a/coming-soon-to-a-field-near-you/' },
      { label: 'Crop Circle Connector', url: 'https://cropcircleconnector.com/Millennium/kris96a.html' },
      { label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/crop-circles/1996-crop-circles' },
      { label: 'Crystalinks', url: 'https://crystalinks.com/cropcircles1996.html' },
    ],
  },
  // Brown and green in patches, with pale straw where it lies flat.
  stage: { stem: '#9b8f55', head: '#a08a55', leaf: '#7f8449', laid: '#d2cb98', green: '#7f8340' },
  items: [circle(CENTRE, 0, 4), ...ARMS.flatMap(unroll)],
  air: { yaw: 1.3, pitch: 0.7, dist: 173, x: 0, z: 0 },
  walk: { x: -20.9, z: -18.8, yaw: 1.77, pitch: -0.13 }, // in the largest circle of an arm, looking along the chain towards its tail
};
