import type { Item, Pair, Part, Recipe } from '../types';

// Measured by eye on Steve Alexander's nearly overhead photo, as shares of the outer radius.
const R = 45.7;                            // "300 ft approx" on Temporary Temples' print page, which also says about 400 ft
const DISC = 0.832 * R, L = DISC / 6;      // the cube's six corners touch the disc, and each face is six cells wide
const LINE = 0.3, FRAME = 0.17;            // width of the trodden lines (a guess), and thickness of a small cube's frame as a share of a cell
const TRAM = 48;

// The upper face of the cube is a diamond with its lowest corner in the middle. The other two faces are the same, turned by a third.
const deg = Math.PI / 180, right: Pair = [Math.cos(30 * deg) * L, L / 2], left: Pair = [-right[0], L / 2];
const on = (s: number, t: number): Pair => [s * right[0] + t * left[0], s * right[1] + t * left[1]];
const line = (points: Pair[], start: number, seconds: number): Part => ({ shape: 'path', points, width: LINE, start, seconds, lay: { type: 'along', turn: 1 } });

/** One small see-through cube in cell (i, j) of the face. We look into it past its near edges, `near` the middle or away from it. */
function cube(i: number, j: number, near: boolean, start: number): Part[] {
  const to = ([s, t]: Pair): Pair => near ? on(i + s, j + t) : on(i + 1 - s, j + 1 - t);
  const f = FRAME, g = 2 * f, h = 1 - f, bar = 0.17; // the upright bar is two standing strips, one either side of a trodden line
  const gap = (points: Pair[]): Part => ({ shape: 'polygon', points: points.map(to), start: start + 1, seconds: 2, lay: { type: 'swirl', turn: 1, out: 30 } });
  return [
    line(([[f, h], [f, f], [h, f]] as Pair[]).map(to), start, 2), line(([[f, f], [h, h]] as Pair[]).map(to), start, 2),
    gap([[g + bar, g], [h, g], [h, h - bar]]), gap([[g, g + bar], [h - bar, h], [g, h]]), // what shows through, either side of the bar
  ];
}
/** Twenty small cubes round the edge of a face. The nine beside the middle face one way, and the eleven at the outside the other. */
const cubes: Part[] = Array.from({ length: 36 }, (_, k): Pair => [k % 6, Math.floor(k / 6)]).filter(([i, j]) => i % 5 === 0 || j % 5 === 0)
  .flatMap(([i, j]) => { const outer = i === 5 || j === 5; return cube(i, j, !outer, (outer ? 1 : 0) * 5 + (i + j) * 0.8); });
/** Lines between the cells, and one of the three long edges that meet in the middle. */
const grid: Part[] = [line([[0, 0], on(6, 0)], 0, 4), ...[1, 2, 3, 4, 5].flatMap(k => [line([on(k, 0), on(k, 6)], 1 + k * 0.8, 4), line([on(0, k), on(6, k)], 1 + k * 0.8, 4)])];
const hexagon: Item = { shape: 'polygon', points: Array.from({ length: 6 }, (_, i): Pair => [DISC * Math.cos((30 + 60 * i) * deg), DISC * Math.sin((30 + 60 * i) * deg)]), action: 'stand' };

/** A cube made of small cubes, Hackpen Hill, August 2012. */
export const hackpenHill: Recipe = {
  id: 'hackpen-hill-2012', name: 'Hackpen Hill cube', size: 100, seconds: 48, plan: 96, tram: TRAM, tramGap: 21.6, // gap measured in the photo at this scale
  facts: {
    place: 'Hackpen Hill, near Avebury', county: 'Wiltshire', country: 'England', date: '2012-08-26', crop: 'wheat', stage: 'ripe wheat, late in the season',
    across: 91, size: 'recorded',
    sources: [
      { label: 'Temporary Temples, print page', url: 'https://temporarytemples.co.uk/product/hackpen-hill-temporal-cube-2012' },
      { label: 'Temporary Temples, 2012 gallery', url: 'https://temporarytemples.co.uk/crop-circles/2012-crop-circles' },
      { label: 'Crop Circle Connector', url: 'https://cropcircleconnector.com/anasazi/fringe2014r.html' },
    ],
    note: 'One large cube, with a small see-through cube in every cell along its edges. The small cubes by the middle face the opposite way to those at the outside, so the large one seems to flip between a corner coming at you and a corner going away. Its size is given as both 300 and 400 feet, and we use the smaller.',
  },
  stage: { stem: '#a08b58', head: '#9c8757', leaf: '#8c7f52', laid: '#d6c68f', green: '#878049' }, // dull brown standing crop in the photos
  items: [
    // The order and lay are a guess. Photos show the floor outside the cube woven, which we do not.
    { shape: 'ring', radius: 0.98 * R, width: 0.04 * R, from: 90, seconds: 10, lay: { type: 'along', turn: -1 } },
    // A thin circle, off centre, that runs from the disc's edge on the left to the ring on the right.
    { shape: 'ring', radius: 0.885 * R, width: LINE, at: [0.067 * R, 0.05 * R], from: 180, start: 5, seconds: 8, lay: { type: 'along', turn: -1 } },
    { shape: 'circle', radius: DISC, start: 8, seconds: 13, lay: { type: 'swirl', turn: -1, out: 20 } },
    hexagon,
    { turns: 3, start: 21, parts: grid },
    { turns: 3, start: 29, parts: cubes },
  ],
  air: { yaw: 1.3, pitch: 0.95, dist: 100, x: 0, z: 0 }, walk: { x: 0, z: 36.5, yaw: 0.9, pitch: -0.13 },
};
