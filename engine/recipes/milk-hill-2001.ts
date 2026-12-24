import type { Flatten, Pair, Part, Recipe } from '../types';

type Circle = [x: number, y: number, radius: number];
interface Link { big: Circle; outer: Circle[]; inner: Circle[] }

// One of the six arms, in metres from the middle of the formation, as it lies in Lucy Pringle's oblique aerial photo.
// Measured by eye: all 79 large circles of the photo were fitted to one arm repeated six times (they agree to about 1% of the
// width, which also takes out the slant of the photo), and each small circle is the average of the same one on two arms.
// The arms leave the centre to the right and curl clockwise. `outer` is the bulging side of the curl, `inner` the hollow side.
// The sixth circle has nothing on its outer side, because the tip of the next arm ends there.
// 13 large and 55 small circles an arm: 1 + 6 x 68 = 409. The large ones nearly touch, with a thin wall of crop between them.
const arm: Link[] = [
  { big: [15.4, -1.8, 3.8], outer: [[17.7, 3.5, 0.8]], inner: [[12.9, -6.4, 0.8]] },
  { big: [24.2, -5.2, 5.0], outer: [[27.8, 1.9, 1.8], [31.2, 3.3, 0.9]], inner: [[19.7, -11.1, 1.8], [17.0, -13.0, 0.8]] },
  { big: [34.2, -11.8, 6.2], outer: [[39.7, -4.7, 1.8], [43.2, -3.6, 0.9]], inner: [[27.8, -17.6, 1.7], [24.4, -18.2, 0.9]] },
  { big: [43.6, -22.5, 7.4], outer: [[52.1, -16.7, 1.8], [55.8, -16.6, 0.9]], inner: [[34.7, -26.5, 1.7], [31.3, -26.2, 0.9]] },
  { big: [50.5, -37.6, 8.6], outer: [[62.8, -35.4, 3.2], [68.3, -37.5, 1.6], [70.2, -40.6, 1.0]], inner: [[38.1, -39.7, 3.2], [32.3, -38.0, 1.8], [29.9, -35.4, 0.8]] },
  { big: [52.0, -56.6, 9.8], outer: [], inner: [[38.2, -55.4, 3.3], [32.8, -52.5, 1.6], [30.0, -50.5, 0.8]] },
  { big: [45.4, -77.0, 11.1], outer: [[56.0, -87.6, 3.0], [57.4, -93.3, 1.5], [55.7, -96.3, 0.9]], inner: [[31.4, -71.2, 3.3], [27.3, -67.2, 1.6], [26.0, -64.5, 0.8]] },
  { big: [30.7, -93.0, 10.0], outer: [[37.2, -105.4, 3.3], [36.3, -111.6, 1.6], [33.6, -113.9, 0.9]], inner: [[22.8, -81.4, 2.9], [20.6, -75.4, 1.8], [20.8, -72.0, 0.8]] },
  { big: [13.3, -101.2, 8.7], outer: [[15.4, -114.0, 3.3], [13.2, -119.6, 1.6], [9.9, -120.7, 0.8]], inner: [[8.5, -89.4, 3.0], [8.7, -83.3, 1.8], [10.6, -80.2, 0.8]] },
  { big: [-3.3, -102.7, 7.4], outer: [[-6.0, -113.2, 2.3], [-9.4, -115.5, 0.9]], inner: [[-2.9, -92.3, 2.1], [-1.1, -88.9, 0.9]] },
  { big: [-17.2, -100.0, 6.2], outer: [[-22.0, -108.1, 2.4], [-26.0, -109.5, 0.9]], inner: [[-14.1, -91.5, 2.0], [-11.5, -88.5, 0.9]] },
  { big: [-27.9, -94.7, 5.1], outer: [[-31.8, -102.5, 2.3], [-35.9, -103.7, 0.9]], inner: [[-24.6, -87.2, 1.9], [-21.2, -86.2, 0.8]] },
  { big: [-34.8, -89.4, 3.1], outer: [[-38.3, -92.9, 0.9]], inner: [[-31.4, -85.8, 0.8]] },
];

// The photos show crop swirled round the middle of every circle, but not which way. Clockwise, like the arms, is a guess, and so is the order.
const circle = ([x, y, radius]: Circle, start: number, seconds: number): Part & Flatten => ({ shape: 'circle', radius, at: [x, y], start, seconds, lay: { type: 'swirl', turn: -1, out: 14 } });

/** The narrow trodden line through the thin wall between two circles. It shows between all the large ones, and reaches 0.4 m into each. */
function line(a: Circle, b: Circle, start: number): Part {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), on = (r: number): Pair => [a[0] + dx * r / d, a[1] + dy * r / d];
  return { shape: 'path', points: [on(a[2] - 0.4), on(d - b[2] + 0.4)], width: 0.5, start, seconds: 0.4, lay: { type: 'along', turn: 1 } };
}
const MIDDLE: Circle = [0, 0, 11], TIP_MEETS: Circle = [-44.0, -77.8, 11.1]; // each arm's tip meets the largest circle of the next arm

/** Each arm unrolls from the centre. The next large circle starts while the last is still opening, and its small ones bud off it, nearest first. */
function unroll(): Part[] {
  const parts: Part[] = []; let start = 0, before = MIDDLE;
  for (const { big, outer, inner } of arm) {
    const seconds = 1.5 + big[2] * 0.22;
    parts.push(circle(big, start, seconds), line(before, big, start + seconds * 0.9)); before = big;
    for (const chain of [outer, inner]) chain.forEach((c, i) => parts.push(circle(c, start + seconds * 0.85 + i * 0.7, 0.7 + c[2] * 0.25)));
    start += seconds * 0.62;
  }
  return [...parts, line(before, TIP_MEETS, start + 1)];
}

export const milkHill: Recipe = {
  id: 'milk-hill-2001', name: 'Milk Hill galaxy', size: 256, seconds: 46, plan: 252,
  facts: {
    place: 'Milk Hill, near Alton Barnes', county: 'Wiltshire', country: 'England', date: '2001-08-12', crop: 'wheat', stage: 'ripe brown wheat',
    across: 244, size: 'estimated', // sources say 800 to 1,000 ft. 244 m puts the tractor lines 23.5 m apart and makes the largest circles 73 ft, as reported
    sources: [
      { label: 'Crop Decoder', url: 'https://cropdecoder.com/formation/2001-08-12-milk-hill-2-wiltshire/' },
      { label: 'Crop Circle Archives', url: 'https://cropcirclearchives.co.uk/archives/2001/MilkHill2/milkhill2001a.html' },
      { label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/crop-circles/2001-crop-circles' },
    ],
    note: 'Six matching arms curl out from one centre circle, 409 separate circles in all. Along each arm 13 large circles swell and then shrink, and little chains of smaller ones bud off both sides. The large circles almost touch, but a thin wall of standing wheat was left between them, crossed by one narrow trodden line.',
  },
  // Ripe wheat, browner than the usual gold, with pale straw where it lies flat.
  stage: { stem: '#a8905c', head: '#b08e58', leaf: '#97845a', laid: '#d6c496', green: '#8d8650' },
  // Tractor lines measured in the same photo: 34 to 35 degrees, about 23.5 m apart at this scale.
  tram: 34.6, tramGap: 23.5,
  items: [
    { shape: 'circle', radius: 11, seconds: 4, lay: { type: 'swirl', turn: -1, out: 14 } },
    { turns: 6, start: 2.6, parts: unroll() },
  ],
  // Standing in the largest circle of an arm, looking along the chain.
  air: { yaw: 1.3, pitch: 0.7, dist: 268, x: 0, z: 0 }, walk: { x: 79.2, z: 28.9, yaw: 0.3, pitch: -0.13 },
};
