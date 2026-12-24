import type { Item, Pair, Recipe } from '../types';

// One solid flattened shape with seven broad petals. Each petal has three blunt lobes, a small dip on each side of the middle one, and
// is parted from the next by a deep notch. Small circles, each with a tiny one either side, follow every edge.
//
// Read by eye from Temporary Temples' steep aerial photo and Colin Andrews' photo on circlemakers.org: all seven petals were fitted to one
// petal, the same on both sides of its middle and turned seven times, which they match to about 0.5 m.
// Scale: the flattened part is reported as about 300 ft, 91 m. The tractor lines then come out 20 m apart.
// Count: 49 small + 98 tiny = 147, the reported number. The tiny ones show best in the second photo.

const SEVENTH = 360 / 7, NOTCH = 97;                           // the notch near the top of the photo
/** A point at `r` metres from the middle, `share` of the way clockwise across a petal. */
const at = (r: number, share: number): Pair => { const a = (NOTCH - share * SEVENTH) * Math.PI / 180; return [r * Math.cos(a), r * Math.sin(a)]; };

/** Corners of half a petal, [r, share]: the deep notch, two corners of the side lobe, the dip, and a corner of the middle lobe. */
const HALF: Pair[] = [[34.7, 0], [39.9, 0.046], [43.1, 0.18], [41.5, 0.322], [45.7, 0.428]];
const both = (half: Pair[]): Pair[] => [...half, ...half.map(([r, s]): Pair => [r, 1 - s]).reverse()];
const MIDDLE = 34.6, PETAL = [...both(HALF), [24, 1], [24, 0]].map(([r, s]) => at(r, s)); // the middle reaches the notches, and the petals start inside it

const SMALL = 1.3, TINY = 0.5;                                 // radii
/** The small circles of half a petal, one outside each edge, then the tiny ones. In a dip one tiny circle sits inside the pair of small ones and one outside. */
const SMALLS: Pair[] = [...both([[43.4, 0.079], [44.5, 0.255], [45.4, 0.342]]), [47.7, 0.5]];
const TINIES = both([[42, 0.03], [44.6, 0.133], [45.2, 0.203], [43, 0.305], [46.9, 0.295], [47.2, 0.388], [47.7, 0.449]]);

// The photo shows the crop lying round the middle, following the outline, but not which way. Anticlockwise is a guess, and so are the order and timing.
const AXIS = NOTCH - SEVENTH / 2;                              // the way the petal points
const circle = (radius: number, start: number, step: number) => ([r, share]: Pair): Item => ({ shape: 'circle', radius, at: at(r, share), start: start + share * step, seconds: 1.6, lay: { type: 'swirl', turn: 1, out: 15 } });

/** The seven-petalled shape in East Field. */
export const eastField1998: Recipe = {
  id: 'east-field-1998', name: 'East Field seven petals', size: 106, seconds: 36, plan: 102, tram: -1.7, tramGap: 20,
  facts: {
    place: 'East Field, Alton Barnes', county: 'Wiltshire', country: 'England', date: '1998-07-09', crop: 'wheat', stage: 'green wheat',
    across: 91, size: 'recorded', // about 300 ft for the flattened part. The small circles add 3 m all round
    note: 'Seven matching petals pressed flat in one piece, said to be the largest area of flattened crop in a single formation for a while. Reports give 147 circles around the edge, and the photographs agree: 49 small ones, each with a tiny one on either side. Seven is an awkward number to build on: an exact seven-sided figure cannot be drawn with only a compass and a straight edge.',
    sources: [
      { label: 'Circlemakers.org', url: 'https://www.circlemakers.org/top98.html' },
      { label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/crop-circles/1998-crop-circles' },
    ],
  },
  stage: { stem: '#7f8b47', head: '#8b9450', leaf: '#5f7a3a', laid: '#b9c784', green: '#6f8438', canopy: '#6d7c3c' },
  items: [
    { shape: 'circle', radius: MIDDLE, start: 0, seconds: 15, lay: { type: 'swirl', turn: 1, out: 0 } },
    { turns: 7, start: 13, parts: [{ shape: 'polygon', points: PETAL, across: AXIS, seconds: 9, lay: { type: 'fixed', angle: AXIS + 90 } }] },
    { turns: 7, start: 21, parts: [...SMALLS.map(circle(SMALL, 0, 6)), ...TINIES.map(circle(TINY, 7.5, 6))] },
  ],
  air: { yaw: 1.3, pitch: 0.7, dist: 108, x: 0, z: 0 },
  walk: { x: 0.7, z: 23.4, yaw: 0.03, pitch: -0.13 }, // out in one petal, looking across the middle
};
