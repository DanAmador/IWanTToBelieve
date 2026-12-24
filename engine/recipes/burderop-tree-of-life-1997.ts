import type { Item, Pair, Recipe } from '../types';

// Ten circles in three columns, joined by 22 paths. Read by eye from Temporary Temples' near-overhead photo, where all 22 show, and
// checked against Lucy Pringle's oblique one. The photos' tilt was undone by taking the circles as truly round.
// Scale: no recorded size was found. Each column stands on a pair of tractor wheel lines. Taking a pair as about 1.8 m apart puts the
// columns 24 m apart, a real working width.
const COLUMN = 24, STEP = 20.4;                 // between the columns, and between neighbouring circles in one. STEP is good to about 5%
const RADIUS = 4.9, UPRIGHT = 1.9, SLANT = 1.4; // circles, the wider paths along the columns, and all the others

/** Column and height of each circle, in steps from the middle. The side columns sit half a step off the central one. */
const NODES: Pair[] = [[0, 2], [-1, 1.5], [1, 1.5], [-1, 0.5], [1, 0.5], [0, 0], [-1, -0.5], [1, -0.5], [0, -1], [0, -2]];
/** Paths, by circle, each from the end that is reached first. */
const LINKS = [[0, 1], [0, 2], [0, 5], [1, 2], [1, 3], [2, 4], [1, 5], [2, 5], [3, 4], [3, 5], [4, 5], [3, 6], [4, 7], [5, 6], [5, 7], [6, 7], [5, 8], [6, 8], [7, 8], [8, 9], [6, 9], [7, 9]];
const place = ([c, h]: Pair): Pair => [c * COLUMN, h * STEP];

// Order, timing and lay are a guess: from the top down, each circle followed by the paths that leave it.
const PACE = 8, clock = (n: number) => (2 - NODES[n][1]) * PACE;
const circle = (p: Pair, n: number): Item => ({ shape: 'circle', radius: RADIUS, at: place(p), start: clock(n), seconds: 4, lay: { type: 'swirl', turn: -1, out: 20 } });
function link([a, b]: number[]): Item {
  const p = place(NODES[a]), q = place(NODES[b]), d = Math.hypot(q[0] - p[0], q[1] - p[1]), on = (r: number): Pair => [p[0] + (q[0] - p[0]) * r / d, p[1] + (q[1] - p[1]) * r / d];
  return { shape: 'path', points: [on(RADIUS - 0.9), on(d - RADIUS + 0.9)], width: p[0] === q[0] ? UPRIGHT : SLANT, start: clock(a) + 3, seconds: Math.max(3, clock(b) - clock(a)), lay: { type: 'along', turn: 1 } };
}

/** The Tree of Life in flowering oilseed rape, Burderop Down. */
export const burderopTreeOfLife: Recipe = {
  id: 'burderop-tree-of-life-1997', name: 'Burderop Tree of Life', size: 104, seconds: 37, plan: 98, tram: 90, tramGap: COLUMN,
  facts: {
    place: 'Burderop Down, near Barbury Castle', county: 'Wiltshire', country: 'England', date: '1997-05-04', crop: 'rapeseed', stage: 'oilseed rape in full flower',
    across: 91, size: 'estimated',
    sources: [
      { label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/crop-circles/1997-crop-circles' },
      { label: 'Lucy Pringle', url: 'https://cropcircles.lucypringle.co.uk/photos/1997/uk1997ae.shtml' },
      { label: 'Crop Decoder', url: 'https://cropdecoder.com/formation/1997-05-04-burderop-down-wiltshire/' },
    ],
    note: 'Ten circles joined by 22 paths make the Tree of Life, a diagram from the Jewish mystical tradition of Kabbalah. Its three columns stand right on top of three pairs of tractor tracks, so the farmer\'s own lines set how wide it is. We found no recorded size, so this one is worked out from those tracks.',
  },
  items: [...NODES.map(circle), ...LINKS.map(link)],
  air: { yaw: 1.3, pitch: 0.8, dist: 100, x: 0, z: 0 }, walk: { x: -1.2, z: 3.4, yaw: -0.45, pitch: -0.13 }, // in the central circle, looking up the longest path
};
