import type { Pair, Part, Recipe } from '../types';

// Measured by eye on Steve Alexander's nearly overhead photo, as shares of the outer radius.
const R = 30.5;                    // 200 ft across, as recorded
const TIPS = 0.957 * R;            // the thirteen star points stop just short of the edge, behind a narrow path
const RING = 0.49 * R;             // inner edge of the ring round the crescent
const FACING = 17, CRESCENT = 122; // direction of one star point, and of the thin side of the crescent
const TRAM = -7;                   // tractor lines in the same photo

// Each star point is joined by straight lines to the fourth point round on either side. Where two lines cross depends only on
// how far apart they are, so every crossing lies on one of a few circles: `cross(4)` is a point, `cross(1)` is next to the ring.
const deg = Math.PI / 180, STEP = 360 / 13, INNER = TIPS * Math.cos(4 * Math.PI / 13);
const polar = (r: number, a: number): Pair => [r * Math.cos(a * deg), r * Math.sin(a * deg)];
const cross = (k: number, steps: number): Pair => polar(INNER / Math.cos(k * Math.PI / 13), FACING + steps * STEP);

/** Basket weave, as in the photos: rows of blocks slanting across the tractor lines, laid by turns along the row and across it. Only whole blocks inside the circle. */
function weave([cx, cy]: Pair, radius: number, block: number, start: number, seconds: number): Part[] {
  const parts: Part[] = [], n = Math.ceil(radius / block), tilt = TRAM - 45, c = Math.cos(tilt * deg), s = Math.sin(tilt * deg);
  const at = (x: number, y: number): Pair => [cx + (x * c - y * s) * block, cy + (x * s + y * c) * block];
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
    if (Math.hypot(Math.max(-i, i + 1), Math.max(-j, j + 1)) * block > radius) continue;
    const angle = tilt + ((i + j) & 1 ? 0 : 90), far = Math.hypot(i + 0.5, j + 0.5) / n;
    parts.push({ shape: 'polygon', points: [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], across: angle, start: start + far * (seconds - 1), seconds: 1, lay: { type: 'fixed', angle } });
  }
  return parts;
}
const DISC = 0.372 * R, disc = polar(0.122 * R, CRESCENT); // the disc just breaks into the ring, which leaves the crescent

/** A thirteen-pointed star round a crescent, Roundway Hill, July 2026. */
export const roundway2: Recipe = {
  id: 'roundway-2-2026', name: 'Roundway star and crescent', size: 70, seconds: 44, plan: 64, tram: TRAM, tramGap: 26.7, // gap measured in the photo at this scale
  facts: {
    place: 'Roundway Hill, near Devizes', county: 'Wiltshire', country: 'England', date: '2026-07-18', crop: 'wheat', stage: 'ripe wheat, close to harvest',
    across: 61, size: 'recorded',
    sources: [{ label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/project/roundway-2-2026' }, { label: 'Edward Lithium, 2026 roundup', url: 'https://edwardlithium.substack.com/p/2026-crop-circle-roundup-linking' }],
    note: 'Thirteen points is a rare number for a star, because a circle cannot be cut into thirteen exactly equal parts with only a compass and ruler. Each point is joined by straight lines to the fourth point round on either side, and those lines make every kite and triangle here. The floor was woven like a basket, which we show only in the central disc.',
  },
  stage: { stem: '#a8905c', head: '#a98b5a', leaf: '#97845a', laid: '#d2bf90', green: '#8d8650' }, // dull brown standing crop and pale straw in the photos
  items: [
    { shape: 'ring', radius: (R + TIPS) / 2 - 0.05, width: R - TIPS + 0.1, from: FACING, seconds: 9, lay: { type: 'along', turn: 1 } },
    { shape: 'ring', radius: (RING + INNER) / 2, width: INNER - RING, from: FACING, start: 6, seconds: 8, lay: { type: 'along', turn: 1 } },
    // The order and most of the lay are a guess.
    { turns: 13, start: 13, parts: [
      // Between two points, out to the edge path.
      { shape: 'polygon', points: [cross(4, 0), ...[0.25, 0.5, 0.75].map(t => polar(TIPS + 0.3, FACING + t * STEP)), cross(4, 1), cross(3, 0.5)], across: FACING + STEP / 2 + 180, seconds: 9, lay: { type: 'fixed', angle: FACING + STEP / 2 + 90 } },
      // The smaller kite just inside it, whose corners touch its neighbours.
      { shape: 'polygon', points: [cross(3, 0.5), cross(2, 1), cross(1, 0.5), cross(2, 0)], across: FACING + STEP / 2 + 180, start: 8, seconds: 6, lay: { type: 'fixed', angle: FACING + STEP / 2 + 180 } },
      // Slivers that square off the ring where the star's lines run past it.
      { shape: 'polygon', points: [polar(INNER, FACING), cross(1, 0.5), polar(INNER, FACING + STEP), polar(INNER * 0.97, FACING + STEP / 2)], start: 12, seconds: 2, lay: { type: 'fixed', angle: FACING + STEP / 2 + 90 } },
    ] },
    ...weave(disc, DISC, 1.9, 27, 15),
    { shape: 'circle', radius: DISC, at: disc, start: 28, seconds: 16, lay: { type: 'swirl', turn: 1, out: 10 } },
  ],
  air: { yaw: 1.3, pitch: 0.8, dist: 67, x: 0, z: 0 }, walk: { x: 0, z: 0, yaw: 0.6, pitch: -0.13 },
};
