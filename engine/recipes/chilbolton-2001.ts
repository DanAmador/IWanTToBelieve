import type { Item, Pair, Recipe } from '../types';

// One character for each block of the field, 23 across and 73 down, as seen from above with the counting numbers at the top.
// Base: the public bits of the 1974 Arecibo message. On the ground they lie in mirror image of the usual online picture, with the
// population block on the left. Lucy Pringle's and Temporary Temples' photos agree on this.
// Changed from 1974, each read by eye on Temporary Temples' near-overhead photo and checked on a second and Lucy Pringle's:
//   silicon among the elements (rows 5 to 9), one more block in the middle bar (row 38), the zigzag strand,
//   the figure and its height, the planets (54 to 57), and everything below them.
// The population block (48 to 53) is partly crossed by a tractor line. Its rows follow Paul Vigay's published reading, and the parts
// that show in the photos agree, except that the lone block in its last row (53) sits one column further in. In the last two rows the three blocks beside the other tractor line are the least certain.
// Popular drawings of the "reply" differ from the photos in the last two rows, the height mark and the row count. The photos have 73.
const FIELD = `
..........#.#.#.#......
..#.......#.#.....#.#..
.#..##.#..#...#...#...#
..#..#..#.#.#.#.#.#.#.#
.......................
........###............
........##.##..........
........##.##..........
........#..#.#.........
........######.........
.......................
...##....##...###....##
....#..##.............#
.#.##....##...##...#.##
#####.#####.#####.#####
.......................
.#.................#...
.......................
#.................#....
#####.............#####
.......................
...##...###....##....##
....#.........#.......#
.#.##..###...##....#.##
#####.#####.#####.#####
.......................
.#.........##......#...
...........##..........
#..........##.....#....
#####......##.....#####
...........##..........
...##......#........#..
.....##....##......#...
.......##..##....##....
.....##....#...##......
...##......##..........
.##........#...##......
...##......##....##....
.....##....##......#...
.......##..##.......#..
.....##....##........#.
...##......#.........#.
.##.........#.......#..
...##..............#...
.....##....###...##..#.
.......##.#####.#....#.
..........#####......#.
..........#.#.#......#.
#####.#....###.........
####.#......#.....#...#
#.#.##.....###.........
.#####....#.#.#......#.
##.###......#........#.
..#.##.....#.#.......#.
.........#.............
........#.#.#.#.....##.
#.#.#.#..#......#.#.##.
....#.#................
.......................
...#..#.........#..#...
....##...........##....
.#..##...#####...##..#.
..##..#.#.....#.#..##..
..##..##.......##..##..
.#..###.#..#..#.###..#.
........#.#.#.#........
.#..###.#..#..#.###..#.
..##..##.......##..##..
..##..#.#.....#.#..##..
.#..##...#####...##..#.
....##...........##....
...#......#.##.....#...
#......#..###.#.......#`.trim().split('\n');

// Scale: 90 x 265 ft recorded by Lucy Pringle, which is 27 x 81 m. With the bare margins counted in blocks, both give 1.01 m a block.
const CELL = 1.01, LEFT = 1.8 * CELL, RIGHT = 1.8 * CELL, HEAD = 3 * CELL, END = 4 * CELL; // margins, by eye from the photos
const COLS = FIELD[0].length, ROWS = FIELD.length, SHIFT = (LEFT - RIGHT) / 2, RISE = (END - HEAD) / 2; // these put the whole rectangle on the origin
const x = (col: number) => (col - COLS / 2) * CELL + SHIFT, y = (row: number) => (ROWS / 2 - row) * CELL + RISE;
const box = (x0: number, y0: number, x1: number, y1: number): Pair[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const W0 = x(0) - LEFT, W1 = x(COLS) + RIGHT, TOP = y(0) + HEAD, FOOT = y(ROWS) - END;

/** Standing blocks: every run along a row, and every run of two or more down a column, so that neighbours join without a seam. */
function blocks(): Item[] {
  const out: Item[] = [], on = (r: number, c: number) => FIELD[r]?.[c] === '#', grow = 0.03;
  const add = (c0: number, r0: number, c1: number, r1: number) => out.push({ shape: 'polygon', points: box(x(c0) - grow, y(r1) - grow, x(c1) + grow, y(r0) + grow), action: 'stand' });
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!on(r, c)) continue;
    let n = 1; if (!on(r, c - 1)) { while (on(r, c + n)) n++; add(c, r, c + n, r + 1); }
    n = 1; if (!on(r - 1, c)) { while (on(r + n, c)) n++; if (n > 1) add(c, r, c + 1, r + n); }
  }
  return out;
}

/** The message beside the Chilbolton radio telescope. The face that lay in the same field is not included. */
export const chilbolton: Recipe = {
  id: 'chilbolton-2001', name: 'Chilbolton message', size: 98, seconds: 44, plan: 90, tram: 41, tramGap: 24, // lines counted in blocks: about 24 m
  facts: {
    place: 'Chilbolton radio telescope', county: 'Hampshire', country: 'England', date: '2001-08-20', crop: 'wheat', stage: 'ripe wheat',
    across: 81, size: 'recorded',
    sources: [
      { label: 'Lucy Pringle', url: 'https://cropcircles.lucypringle.co.uk/the-village-of-chilbolton-in-hampshire-lies-in-the-test-valley-situated-between-the-a3057-stockbridge/' },
      { label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/crop-circles/2001-crop-circles' },
      { label: 'The Skeptic', url: 'https://www.skeptic.org.uk/2023/11/the-arecibo-reply-how-we-know-aliens-arent-calling-us-through-crop-circles/' },
    ],
    note: 'In 1974 the Arecibo telescope beamed a picture made of 1,679 bits towards the stars. This copy, 23 blocks wide and 73 long, lay beside another radio telescope with some of the blocks changed: silicon joins the list of elements and the human figure has a large head. A face made of dots lay in the same field and is not shown here, and a few blocks crossed by tractor lines are our best reading of the photographs.',
  },
  items: [
    // Photos show both long margins laid lengthwise and everything between combed across. Which way, and the order, are a guess.
    { shape: 'polygon', points: box(W0, FOOT, W0 + LEFT, TOP), across: -90, start: 0, seconds: 6, lay: { type: 'fixed', angle: -90 } },
    { shape: 'polygon', points: box(W1 - RIGHT, FOOT, W1, TOP), across: 90, start: 3, seconds: 6, lay: { type: 'fixed', angle: 90 } },
    { shape: 'polygon', points: box(W0 + LEFT - 0.05, FOOT, W1 - RIGHT + 0.05, TOP), across: -90, start: 7, seconds: 37, lay: { type: 'fixed', angle: 0 } },
    ...blocks(),
  ],
  air: { yaw: 1.3, pitch: 0.85, dist: 92, x: 0, z: 0 }, walk: { x: 16.0, z: 35.6, yaw: 0.47, pitch: -0.13 }, // on the bare margin at the foot of the message, looking up its length
};
