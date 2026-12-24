import type { Pair, Part, Recipe } from '../types';

// Measured by eye on Markus Neubauer's oblique photo after allowing for its slant, as shares of the outer radius.
const R = 38;            // nearly 250 ft across (NBC News). The balloonists' estimate was 90 m
const C = 0.46 * R;      // one circle size makes nearly everything: the big eyes, the chequers, and the circle through the eyes' middles
const FACING = 11;       // direction of one eye from the middle
const TRAM = 37;         // tractor lines, good to about 5 degrees
const LINE = 0.55;       // the narrow path round each eye

// 24 circles of radius C, with their middles spaced 15 degrees apart on another circle of radius C. All of them pass through the
// middle and touch the outer path. Three are the eyes. The rest show only between the eyes, as chequers.
const deg = Math.PI / 180, STEP = 15, SIDE = 3;
const polar = (r: number, a: number, [x, y]: Pair = [0, 0]): Pair => [x + r * Math.cos(a * deg), y + r * Math.sin(a * deg)];
const range = (a: number, b: number, n = SIDE): number[] => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

/** Between the eyes, circle u's leading side and circle v's trailing side cross here (u and v count circles from one eye to the next). */
const cross = (u: number, v: number): Pair => polar(2 * C * Math.cos((v - u) / 2 * STEP * deg), FACING + (u + v) / 2 * STEP);
/** The chequer between circles i and i+1 one way and j and j+1 the other. On the outside, i = j, it is a triangle. */
function chequer(i: number, j: number): Pair[] {
  const down = (v: number, a: number, b: number) => range(a, b).map(u => cross(u, v)), up = (u: number, a: number, b: number) => range(a, b).map(v => cross(u, v));
  return i === j ? [...up(i, i, i + 1), ...down(i + 1, i, i + 1)] : [...up(i, j, j + 1), ...down(j + 1, i, i + 1), ...up(i + 1, j + 1, j), ...down(j, i + 1, i)].filter((_, k) => k % (SIDE + 1) > 0);
}
/** Flattened chequers, from the outside in. A cell is laid when an even number of the circles cover it. */
const chequers: Part[] = [0, 2, 4, 6].flatMap(d => Array.from({ length: 8 - d }, (_, i): Part =>
  ({ shape: 'polygon', points: chequer(i, i + d), start: d * 1.3, seconds: 3, lay: { type: 'swirl', turn: 1, out: 15 } })));

// An eye is four circles, each a quarter of C bigger than the last. The circle through the eyes' middles cuts across it, and
// standing and flattened change places at that line.
const eye = polar(C, FACING);
/** Between radii a and b of the eye, on the outer side of the line (side 1) or the inner side (-1). */
function band(a: number, b: number, side: 1 | -1): Part {
  const half = (r: number) => side > 0 ? Math.acos(-r / (2 * C)) / deg : 180 - Math.acos(-r / (2 * C)) / deg; // where radius r meets the line
  const mid = FACING + (side > 0 ? 0 : 180), arc = (r: number, s: number) => range(-s * half(r), s * half(r), 26).map(t => polar(r, mid + t, eye));
  const line = (s: number) => range(b, a, 4).slice(1, -1).map(r => polar(r, mid + s * half(r), eye));
  return { shape: 'polygon', points: [...arc(b, 1), ...line(1), ...(a ? arc(a, -1) : [eye]), ...line(-1).reverse()], action: 'stand' };
}

/** Three eyes set in curved chequers, beside the Raisting earth station, July 2014. */
export const raisting: Recipe = {
  id: 'raisting-ammersee-2014', name: 'Raisting three eyes', size: 84, seconds: 46, plan: 80, tram: TRAM, tramGap: 15,
  facts: {
    place: 'Raisting, near the Ammersee', county: 'Bavaria', country: 'Germany', date: '2014-07-18', crop: 'wheat', stage: 'ripe wheat',
    across: 76, size: 'recorded',
    sources: [
      { label: 'NBC News', url: 'https://www.nbcnews.com/science/weird-science/germans-flock-mysterious-crop-circle-n169336' },
      { label: 'Crop Circle Connector', url: 'https://cropcircleconnector.com/2014/Ammersee/Ammersee2014a.html' },
      { label: 'Abendzeitung', url: 'https://www.abendzeitung-muenchen.de/bayern/experte-ueber-den-kornkreis-das-waren-menschen-art-247241' },
    ],
    note: 'A balloon crew spotted this one beside the big satellite dishes at Raisting, and thousands of people came to walk in it. A single size of circle draws almost everything, from the three eyes to the chequers that seem to wrap round a ball. Reports of the width differ, from about 76 to 90 metres.',
  },
  items: [
    // Photos show the crop swirled in rings and a small swirl in each chequer. The directions and the order are a guess.
    { shape: 'ring', radius: (R + 2 * C) / 2 - 0.05, width: R - 2 * C + 0.1, from: 150, seconds: 11, lay: { type: 'along', turn: 1 } },
    { turns: 3, start: 9, parts: [
      { shape: 'circle', radius: 0.75 * C + 0.05, at: eye, seconds: 15, lay: { type: 'swirl', turn: 1, out: 8 } },
      { shape: 'arc', radius: C, width: LINE, at: eye, from: FACING - 120, sweep: 240, start: 6, seconds: 12, lay: { type: 'along', turn: 1 } }, // the eye's outer band stands between these two
    ] },
    { shape: 'circle', radius: C, start: 21, seconds: 10, lay: { type: 'swirl', turn: 1, out: 25 } },
    { turns: 3, start: 0, parts: [band(0.25 * C, 0.5 * C, 1), band(0.5 * C, 0.75 * C, -1), band(0, 0.25 * C, -1)] },
    { turns: 3, start: 32, parts: chequers },
  ],
  air: { yaw: 1.3, pitch: 0.8, dist: 84, x: 0, z: 0 }, walk: { x: 0, z: 0, yaw: -0.8, pitch: -0.13 },
};
