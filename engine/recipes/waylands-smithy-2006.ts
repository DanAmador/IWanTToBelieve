import type { Item, Pair, Recipe } from '../types';

// Twelve towers seen from straight above, all drawn towards one vanishing point in the middle. Every corner of a tower's roof is the
// matching corner of its base moved straight outwards, so one number sets each tower: how many times bigger the roof is than the base.
// Read by eye from Temporary Temples' near-overhead photo and checked on a second aerial and on ground photos. Averaging the three
// towers of each kind cancels the photo's tilt and gives very nearly 6, 5, 4 and 3 times. A published measurement of the lengths
// (Crop Circle Connector essay) comes out in the same steps.
const ROOF = [4, 5, 6, 3];                      // a tower every 30 degrees anticlockwise, and the four repeat three times
const UNIT = 8;                                 // metres from the middle to the points of the star. Scale: 360 ft recorded by Wired
const NEAR = 0.79, FAR = 1.93 - NEAR;           // inner and outer corner of a base, against its side corners, 15 degrees either side
const WALL = 0.9, LINE = 0.45;                  // standing walls round the star and under each roof, and the trodden outlines, by eye

const at = (r: number, deg: number): Pair => [r * UNIT * Math.cos(deg * Math.PI / 180), r * UNIT * Math.sin(deg * Math.PI / 180)];
const edge = Math.atan2(Math.sin(Math.PI / 12), Math.cos(Math.PI / 12) - NEAR); // angle between a base's inner edge and its middle line
const wallNear = WALL / UNIT / Math.sin(edge), wallSide = WALL / UNIT / Math.sin(edge - Math.PI / 12); // the wall's thickness measured outwards along each

function tower(k: number): Item[] {
  const mid = 30 * k, s = ROOF[k], start = 6 + 5 * k, near = at(NEAR * s, mid), left = at(s, mid + 15), right = at(s, mid - 15);
  const line = (from: Pair, to: Pair): Item => ({ shape: 'path', points: [from, to], width: LINE, start, seconds: 0.55 * s, lay: { type: 'along', turn: 1 } });
  // On the largest roofs the laid crop is rippled in a grid of small round swirls, about 7 by 8. They show clearly on two of the three.
  const swirls = s < 6 ? [] : Array.from({ length: 56 }, (_, i): Item => {
    const u = (i % 7 + 0.5) / 7, v = (Math.floor(i / 7) + 0.5) / 8;
    return { shape: 'circle', radius: 0.75, at: [near[0] + (left[0] - near[0]) * u + (right[0] - near[0]) * v, near[1] + (left[1] - near[1]) * u + (right[1] - near[1]) * v], start: start + 4.2 + 0.03 * i, seconds: 0.5, lay: { type: 'swirl', turn: 1, out: 30 } };
  });
  return [
    line(at(NEAR, mid), near), line(at(1, mid - 15), right), line(at(1, mid + 15), left),
    // The face on the anticlockwise side is flattened. The other is standing crop, so half of every tower looks to be in shadow.
    { shape: 'polygon', points: [at(NEAR + wallNear, mid), at(NEAR * s - wallNear, mid), at(s - wallSide, mid + 15), at(1 + wallSide, mid + 15)], across: mid + 7.5, start: start + 1, seconds: 0.7 * s, lay: { type: 'fixed', angle: mid + 7.5 } },
    ...swirls,
    { shape: 'polygon', points: [near, right, at(FAR * s, mid), left], start: start + 0.7 * s + 1.2, seconds: 0.5 * s, lay: { type: 'radial' } },
  ];
}

/** "The Towers": a city of blocks seen from the air, near the Wayland's Smithy long barrow. */
export const waylandsSmithy: Recipe = {
  id: 'waylands-smithy-2006', name: 'Wayland\'s Smithy towers', size: 122, seconds: 33, plan: 114, tram: 12, tramGap: 36,
  facts: {
    place: 'Wayland\'s Smithy, near Ashbury', county: 'Oxfordshire', country: 'England', date: '2006-07-08', crop: 'wheat',
    across: 110, size: 'recorded',
    sources: [
      { label: 'Crop Decoder', url: 'https://cropdecoder.com/formation/2006-07-08-wayland-smithy-oxfordshire/' },
      { label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/crop-circles/2006-crop-circles' },
      { label: 'Integral Options, quoting Wired', url: 'https://integral-options.blogspot.com/2006/08/crop-circles-are-back.html' },
      { label: 'Circlemakers', url: 'https://www.circlemakers.org/totc2006.html' },
    ],
    note: 'Look straight down and twelve tower blocks seem to rise out of the field, but it is all flat. Each one has a roof, one side pressed down and one side left standing, and the standing crop does the work of the shadow. Four heights of tower repeat three times round a twelve-pointed star.',
  },
  items: [
    // The order, timing and lay are a guess, except that the laid sides look combed lengthwise.
    { shape: 'polygon', points: Array.from({ length: 24 }, (_, i) => at(i % 2 ? 1 : NEAR, 15 * i)), start: 0, seconds: 6.5, lay: { type: 'swirl', turn: 1, out: 25 } },
    { turns: 3, start: 0, parts: ROOF.flatMap((_, k) => tower(k)) },
  ],
  air: { yaw: 1.3, pitch: 0.95, dist: 120, x: 0, z: 0 }, walk: { x: 1.9, z: 2.9, yaw: 0.58, pitch: -0.13 }, // in the star, facing one of the tallest towers
};
