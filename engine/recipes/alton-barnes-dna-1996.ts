import type { Item, Pair, Recipe } from '../types';

// Nothing but circles: a big one at each end, a row of ten middling ones between them, and two strands of small ones that weave
// from side to side and cross four times.
//
// Read by eye from Temporary Temples' steep aerial photo and checked against Lucy Pringle's two oblique ones. The slant is taken out by
// asking for the big circles to come out round and of equal size. The strands were laid out by eye, so the small unevenness is real.
// Scale: Lucy Pringle records 648 ft, 197.5 m, from end to end.
// Count: 2 + 10 + 77 = 89, the number she gives.

const END = 8.3, ROW = 4.5; // radius of the end circles and of the ten in the row, in metres
const ENDS: Pair[] = [[-90.5, 0], [90.5, 0]];
/** The row, left to right. */
const MIDDLE: Pair[] = [[-75.3, -1.3], [-58, -1.5], [-40.8, -2.4], [-22.8, -2.4], [-7.2, -2.5], [9.3, -2.1], [26.3, -1.5], [43.7, -1.2], [61.1, -0.9], [76.8, -0.7]];
/** Both strands, sorted left to right: [x, y, radius]. */
const STRANDS: [x: number, y: number, radius: number][] = [
  [-73.3, -6.6, 0.86], [-71.9, -8.5, 0.86], [-69.5, -10.4, 1.35], [-67.1, -12.2, 1.22], [-64.2, -13.4, 1.15], [-61.2, -14.4, 1.14], [-57.2, -14.9, 1.79], [-55.9, -6.8, 0.84],
  [-54.6, -8.5, 0.84], [-53.3, -13.7, 1.66], [-52.8, -10.5, 1.13], [-48.9, -12.1, 2.5], [-44.5, -14.6, 1.22], [-44.4, -8.9, 2.5], [-41.6, -15.2, 1.33], [-38.2, 4.2, 2.3],
  [-38, -15, 1.73], [-34.8, 7.5, 1.98], [-34, -14, 1.43], [-30.6, 9.4, 1.86], [-29.9, -12.3, 2.2], [-26.5, -8.7, 2.3], [-26.4, 10, 1.84], [-23.2, 10.4, 1.03],
  [-21.6, 4.7, 2.7], [-20.5, 9.9, 1.03], [-17.3, 7.9, 2.1], [-13.4, 6, 0.95], [-13, 9.6, 1.97], [-11.1, 4, 1.11], [-10.1, 2.3, 0.94], [-9, 10.2, 1.84],
  [-5.3, 9.7, 1.38], [-5, -8.1, 0.87], [-3.8, -9.8, 0.87], [-2.2, 9, 1.27], [-1.8, -11.6, 1.03], [0.6, 7.8, 1.42], [0.8, -13.3, 1.34], [3.2, 6.1, 1.25],
  [3.3, -14.5, 1.18], [5.3, 4.1, 1.14], [6.3, -15.2, 1.22], [6.4, 2.3, 1.02], [9.3, -15.4, 1.21], [11.6, -7.3, 0.9], [12.9, -9, 1], [13, -15.1, 1.73],
  [15.2, -10.8, 1.31], [16.7, -13.8, 1.62], [20.6, -11.6, 2.2], [23.5, -14.5, 1.39], [23.8, -8.1, 2.4], [26.6, -15.1, 1.28], [29.9, 4.8, 2.2], [30.2, -14.8, 1.52],
  [33.2, 8.4, 2.2], [34.1, -13.1, 1.72], [37.3, 10.6, 1.89], [37.9, -11, 2.1], [40.9, 11.6, 1.68], [41.1, -7.5, 2.2], [44.6, 11.8, 1.36], [45.5, 5.3, 2.2],
  [47.8, 11.7, 1.41], [49.1, 8.4, 2.2], [53.1, 10.6, 1.89], [55.5, 7.7, 1.28], [57.2, 11.3, 1.68], [57.4, 5.6, 0.73], [58.9, 4.4, 0.93], [60.6, 11.7, 1.37],
  [63.5, 11.7, 1.27], [66.7, 10.4, 1.3], [69.9, 8.7, 1.29], [72.2, 6.9, 1.1], [74.4, 5.1, 0.99],
];

// The order, timing and lay are guesses: the ends first, then the row, then both strands weave their way across together.
const circle = ([x, y]: Pair, radius: number, start: number, seconds: number): Item => ({ shape: 'circle', radius, at: [x, y], start, seconds, lay: { type: 'swirl', turn: -1, out: 15 } });
const WEAVE = 13, PACE = 5; // seconds until the strands set off, and metres they cover each second

/** The string of circles in East Field that looks like a drawing of DNA. */
export const altonBarnesDna: Recipe = {
  id: 'alton-barnes-dna-1996', name: 'East Field DNA', size: 206, seconds: 45, plan: 202, tram: 1, tramGap: 18, // the gap at this scale
  facts: {
    place: 'East Field, Alton Barnes', county: 'Wiltshire', country: 'England', date: '1996-06-17', crop: 'barley', stage: 'green barley',
    across: 198, size: 'recorded', // 648 ft
    note: 'Two strands of small circles weave past each other along a row of larger ones, like a drawing of the double helix of DNA. It is made of 89 circles and nothing else. It was 648 feet long, about the length of two football pitches.',
    sources: [
      { label: 'Lucy Pringle', url: 'https://cropcircles.lucypringle.co.uk/photos/1996/uk1996ak.shtml' },
      { label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/crop-circles/1996-crop-circles' },
    ],
  },
  stage: { stem: '#5f7a3c', head: '#718a48', leaf: '#4b6a34', laid: '#93a972', green: '#58803a', through: '#c0d480' },
  items: [
    ...ENDS.map(at => circle(at, END, 0, 5)),
    ...MIDDLE.map((at, i) => circle(at, ROW, 3.5 + i, 2.6)),
    ...STRANDS.map(([x, y, radius]) => circle([x, y], radius, WEAVE + (x - STRANDS[0][0]) / PACE, 1 + radius * 0.5)),
  ],
  air: { yaw: 1.3, pitch: 0.7, dist: 217, x: 0, z: 0 },
  walk: { x: 29.7, z: -85.5, yaw: 2.77, pitch: -0.13 }, // in the end circle, looking down the row
};
