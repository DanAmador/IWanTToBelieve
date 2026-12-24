import type { Item, Recipe } from '../types';

// Two arches of circles side by side, large at the crowns and tiny at the feet, with a horned head on the left one and a thin spur
// between them. Pairs of tiny circles sit in the notches where neighbours in the arches meet.
//
// Every circle was read by eye from Temporary Temples' steep aerial photo and checked against their long view from the side. The slant is
// taken out by asking for the fifteen largest circles to come out round. The field rolls, and that is not undone, so places may be some metres out.
// Scale: the reported 1,033 ft, 315 m, which we take to run from the left horn to the end of the tail. The tractor lines then come out 24 m apart, a real working
// width, and the largest circle 53 m: Lucy Pringle gives 184 by 164 ft, 56 by 50 m.
// Across its narrowest direction we get 168 m, against a reported 490 to 500 ft, about 150 m. The flattened area comes to 2.3 acres, against 2.25 reported.
//
// Count: 89 in the arches, horns and spur + 62 tiny ones we could make out = 151. Reports say 150, or 150 plus.

/** [x, y, radius] in metres. */
type Circle = [x: number, y: number, radius: number];
const LEFT: Circle = [-79.3, 21.1, 20.3], RIGHT: Circle = [85, -5.3, 26.7];  // the two crowns
const HEAD: Circle = [-70.8, 53.4, 14.4], LOOSE: Circle = [-57.3, 84.3, 7.7];   // the head on the left crown, and the circle between its horns
const SPUR: Circle = [0.7, 15.4, 5.4];

/** The strings of circles that run out from those, in order, and when each sets off. */
const STRINGS: { start: number; circles: Circle[] }[] = [
  { // left arch, from the crown down to its left foot
    start: 3, circles: [
      [-111.6, 9.9, 14.2], [-127.2, -4, 7.3], [-133.1, -13, 4.2], [-136, -20, 4.1], [-138, -27.2, 4], [-139.1, -32.9, 2.3],
      [-139.2, -37.5, 2.4], [-139.4, -41.5, 2.3], [-139.3, -45.9, 2.3], [-139.1, -49.7, 1.62], [-138.5, -52.7, 1.46],
    ],
  },
  { // left arch, from the crown down to the foot in the middle
    start: 3, circles: [
      [-44.1, 16.3, 13.7], [-25.7, 5.2, 7.1], [-17.9, -2.3, 4.1], [-13.1, -7.8, 3.6], [-8.8, -14.4, 3.8], [-5.6, -20.8, 3.8],
      [-3.8, -26.7, 2.3], [-2.6, -30.8, 2.3], [-1.7, -34.8, 2.1], [-1.3, -38.8, 1.87], [-1, -42.6, 2.1], [-0.9, -46.5, 2],
      [-1, -50.5, 2.1], [-1.8, -54.4, 1.87], [-2.4, -58.5, 1.78], [-3.2, -61.4, 1.21], [-3.7, -63.7, 1.27],
    ],
  },
  { // right arch, from the crown down to the middle
    start: 4, circles: [
      [44.2, -9, 13.6], [25.7, -18.3, 7.2], [17.6, -25.7, 3.8], [12.5, -31.1, 3.7], [9.1, -35.8, 1.93], [6.8, -39.3, 1.91],
      [5, -43.4, 1.97], [3.4, -46.8, 1.31], [2.2, -49.7, 1.16],
    ],
  },
  { // right arch, from the crown down to the end of the long tail
    start: 4, circles: [
      [121.6, -23.4, 13.4], [135.3, -38.8, 6.9], [142.1, -51.2, 6.9], [145.6, -61.1, 3.5], [147.5, -67.9, 3.8], [148.7, -75.1, 3.6],
      [148.8, -80.6, 2.1], [149, -84.6, 2], [148.6, -88, 1.04], [148.3, -90.7, 1.03], [148, -93.4, 0.98], [147.6, -96, 0.93],
      [147, -98.6, 0.88], [146.4, -101.2, 0.78],
    ],
  },
  { // left horn
    start: 13, circles: [
      [-87.5, 68.7, 7.6], [-91.6, 80, 4], [-92.8, 85.8, 1.9], [-92.5, 90.2, 2.1], [-91.7, 94.1, 2.3], [-90.7, 98.6, 2.3],
      [-89.3, 103.3, 2], [-86.5, 105.9, 1.4],
    ],
  },
  { // right horn
    start: 13, circles: [
      [-48.5, 50.6, 7.2], [-37.7, 54.7, 4], [-32.7, 58.4, 2.3], [-29.3, 62, 2.2], [-26.5, 65.4, 2.2], [-24.7, 69.6, 2.1],
      [-22.9, 74.8, 2.3], [-22.5, 78.5, 1.42],
    ],
  },
  { // the spur in the middle, downwards from its largest circle. The last eight nearly run together
    start: 22, circles: [
      [-1.5, 6.9, 3.1], [-2.5, 0.7, 2.8], [-2.6, -4.2, 2], [-2.5, -7.7, 1.22], [-2.6, -10.7, 0.99], [-1.2, -13.5, 0.74],
      [-0.8, -16.7, 0.74], [-0.3, -19.8, 0.73], [0.1, -22.9, 0.73], [0.5, -26, 0.73], [0.9, -29, 0.72], [1.3, -32, 0.72],
      [1.7, -35, 0.72],
    ],
  },
  { // and up to its tip
    start: 23, circles: [
      [3.5, 21.7, 1.63], [5.3, 24.9, 1.4], [6.9, 26.8, 0.7], [8, 28.2, 0.59],
    ],
  },
];
/** The tiny circles in the notches, each about 0.9 m in radius. */
const DOTS: [x: number, y: number][] = [
  [-127, 5.5], [-117.8, -5.4], [-135.8, -7.2], [-126.7, -12.3], [-138.6, -14.4], [-130.6, -17.7], [-140.9, -22.2], [-132.4, -25],
  [-142, -29.6], [-134.9, -31.7], [-141.9, -34.3], [-136.5, -34.6], [-142.1, -38.7], [-136.4, -39.3], [-141.9, -42.7], [-136.3, -43.3],
  [-141.3, -47.5], [-136.5, -47.7], [-140.6, -50.6], [-136.1, -51], [-102.6, 23], [-94.8, 5.7], [-56.9, 26.6], [-59.1, 10.1],
  [-27.6, 15], [-34.6, 4.2], [-17.1, 3.4], [-23.1, -2.9], [-11.8, -2.1], [-19.3, -8.2], [-14.6, -12.7], [-3.2, -14.9],
  [-11.1, -19.5], [-8.1, -25.7], [-6.2, -29.1], [-4.2, -33.2], [29.8, -10.4], [34.5, -19.8], [18, -19.8], [23.6, -26.2],
  [26.7, -27.5], [13, -25.6], [18.1, -30.3], [7.9, -32.8], [13.6, -35.5], [59, -14], [113.7, -9.6], [106.7, -24.9],
  [135.6, -29.5], [126.5, -38.3], [143.8, -42], [134.2, -48.1], [149.3, -56.2], [141.1, -59.3], [150.9, -63.1], [143.3, -64.8],
  [151.9, -70.8], [145.2, -71.7], [152.6, -78.7], [146.2, -79.3], [151.7, -82], [146.7, -82.5],
];

// The order, timing and lay are guesses.
const seconds = (radius: number) => 0.9 + 0.17 * radius;
const circle = ([x, y, radius]: Circle, start: number): Item => ({ shape: 'circle', radius, at: [x, y], start, seconds: seconds(radius), lay: { type: 'swirl', turn: -1, out: 20 } });
/** Each circle starts when the one before it is two thirds down. */
function string(circles: Circle[], start: number): Item[] {
  return circles.map(c => { const item = circle(c, start); start += seconds(c[2]) * 0.66; return item; });
}

/** The double arch across East Field. */
export const eastField2007: Recipe = {
  id: 'east-field-2007', name: 'East Field arches', size: 298, seconds: 46, plan: 294, tram: -15, tramGap: 24,
  facts: {
    place: 'East Field, Alton Barnes', county: 'Wiltshire', country: 'England', date: '2007-07-07', crop: 'wheat', stage: 'wheat turning from green to gold',
    across: 315, size: 'recorded',
    note: 'A chain of about 150 circles more than 300 metres long, reported to cover over two acres of wheat. People were watching the field with cameras that night, and what they saw is still argued about. Look in the notches between the larger circles: most hold a tiny circle on each side.',
    sources: [
      { label: 'Lucy Pringle', url: 'https://cropcircles.lucypringle.co.uk/named-after-the-ancient-greek-mathematician-pythagoras-the-pythagorean-comma-or-diatonic-comma-was-known-to-the-chinese-some-200-years-bc/' },
      { label: 'UFOs World', url: 'https://ufosworld.blogspot.com/2007/10/' },
      { label: 'Stone Circles blog', url: 'https://stonecirclesblog.blogspot.com/2007/07/crop-circle-alton-priors-1033-foot-long.html' },
      { label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/crop-circles/2007-crop-circles' },
    ],
  },
  stage: { stem: '#9c9a55', head: '#a9a557', leaf: '#7f8a48', laid: '#cfcb94', green: '#7f8a3e', canopy: '#878a47' },
  items: [
    circle(LEFT, 0), circle(RIGHT, 0), circle(HEAD, 10.5), circle(LOOSE, 19), circle(SPUR, 20.5),
    ...STRINGS.flatMap(s => string(s.circles, s.start)),
    ...DOTS.map(([x, y], i) => circle([x, y, 0.9], 31 + i * 0.2)),
  ],
  air: { yaw: 1.3, pitch: 0.7, dist: 335, x: 0, z: 0 },
  walk: { x: 12.8, z: -84.2, yaw: -0.55, pitch: -0.13 }, // in the crown of the right arch, looking down the tail
};
