import type { Item, Pair, Recipe } from '../types';

// Read by eye from two slanting aerial photos taken from different sides (High Plains Journal; first page of the ICCRA report). Points were
// read round every line, and the slant taken out by asking one mirror-symmetric plan to fit both. It does, to about 1% of the picture's width.
// All sizes below are in units of the large ring's radius, with that ring's centre at the origin, then scaled up.
// Scale: 271 ft from the far side of the large ring to the edge of the small ringed circle, as Earthfiles records. That makes the
// large ring 200 ft across, which is the size ICCRA gives. A local newspaper said 300 ft for the whole.
const UNIT = 30.6, UP = -10.7;                   // metres in one unit, and a shift that puts the drawing in the middle of the map
const LID = 0.72, TOP = 0.385, LOW = 1.145;       // two equal circles, one centred above the other, overlap to make the eye
const IRIS = 0.33, SLIT = 0.08;                  // the standing circle in the eye, and half the width of the flattened slit through it
const EYE = (TOP + LOW) / 2, HALF = LID - (LOW - TOP) / 2; // the eye's middle, and half its height
const LINE = 0.046;                              // width of the thin lines, about 1.4 m

const rad = Math.PI / 180;
const at = (x: number, y: number): Pair => [x * UNIT, y * UNIT + UP];
const arc = (x: number, y: number, r: number, from: number, to: number, n = 14): Pair[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = (from + (to - from) * i / n) * rad; return at(x + r * Math.cos(a), y + r * Math.sin(a)); });

const lift = Math.asin((EYE - TOP) / LID) / rad;  // the eye's corners, seen from the middle of either lid circle
const corner = [LID * Math.cos(lift * rad), EYE];
const cornerOnRing = Math.atan2(corner[1], corner[0]) / rad;
const eye: Pair[] = [...arc(0, TOP, LID + LINE / 2, lift, 180 - lift), ...arc(0, LOW, LID + LINE / 2, 180 + lift, 360 - lift)];
// The slit: two shallow arcs through the top and bottom of the eye.
const slitR = (HALF ** 2 + SLIT ** 2) / (2 * SLIT), slitA = Math.asin(HALF / slitR) / rad;
const slit: Pair[] = [...arc(SLIT - slitR, EYE, slitR, -slitA, slitA), ...arc(slitR - SLIT, EYE, slitR, 180 - slitA, 180 + slitA)];

const spot = (x: number, y: number, r: number, start: number, seconds: number): Item => ({ shape: 'circle', radius: r * UNIT, at: at(x, y), start, seconds, lay: { type: 'swirl', turn: -1, out: 20 } });
/** A thin line round part of a circle, clockwise from one corner of the eye to the other by the far side. */
const round = (y: number, r: number, corner: number, start: number, seconds: number): Item =>
  ({ shape: 'arc', radius: r * UNIT, width: LINE * UNIT, at: at(0, y), from: corner - 1.5, sweep: -177 - 2 * corner, start, seconds, lay: { type: 'along', turn: 1 } });

/** An eye resting on two nested rings, drawn mostly in thin lines, in a field of soybeans. */
export const serpentMound: Recipe = {
  id: 'serpent-mound-2003', name: 'Serpent Mound eye', size: 98, seconds: 42, plan: 90,
  facts: {
    place: 'Locust Grove, near the Great Serpent Mound', county: 'Ohio', country: 'USA', date: '2003-08-24', crop: 'rapeseed', grown: 'soybeans', stage: 'leafy green soybeans',
    across: 83, size: 'recorded',
    sources: [
      { label: 'ICCRA', url: 'https://iccra.org/bystate/Ohio/ICCRA%20-%20Ohio%20-%20Locust%20Grove,%20Adams%20County%20(August%2024,%202003).htm' },
      { label: 'Earthfiles', url: 'https://www.earthfiles.com/2005/05/09/mysterious-lights-and-2003-serpent-mound-soybean-formation/' },
      { label: 'The Ledger Independent, Maysville', url: 'https://maysville-online.com/news/5583/soybean-field-a-bit-too-popular-since-design-discovered' },
      { label: 'High Plains Journal', url: 'https://hpj.com/2026/10/30/crop-circles-remain-a-mystery-for-researchers-and-farmers/' },
    ],
    note: 'An eye with a narrow upright pupil, drawn in soybeans near the Great Serpent Mound, a huge snake shaped from earth in ancient times. Photos from the air show the flattened plants as thin dark lines, with tan patches in the corners of the eye. Reported sizes run from 200 to 300 feet, and we used the most detailed one, 271 feet.',
  },
  // Waist-high, leafy and never yellow, unlike the rapeseed it is grown from here. Laid areas look tan from the air.
  stage: { height: 0.85, petal: '#5f7a45', canopy: '#66804a', head: '#6b8449', stem: '#6d7c42', leaf: '#4c6a38', green: '#68824a', laid: '#a08f62', through: '#b9cc78' },
  items: [
    // The large ring is recorded as laid clockwise. The order, and every other direction, are guesses.
    round(0, 1, cornerOnRing, 0, 14), round(TOP, LID, lift, 9, 10),
    { shape: 'polygon', points: eye, start: 18, seconds: 9, lay: { type: 'radial' } },
    { shape: 'circle', radius: IRIS * UNIT, at: at(0, EYE), action: 'stand' },
    { shape: 'polygon', points: slit, across: 90, start: 26, seconds: 5, lay: { type: 'fixed', angle: 90 } },
    spot(0, 0, 0.053, 30, 3), spot(-0.81, 0.78, 0.07, 32, 3), spot(0.81, 0.78, 0.07, 32, 3),
    { shape: 'ring', radius: 0.18 * UNIT, width: 0.035 * UNIT, at: at(0, 1.525), from: 90, start: 34, seconds: 6, lay: { type: 'along', turn: -1 } },
    spot(0, 1.525, 0.085, 38, 4),
  ],
  air: { yaw: 1.3, pitch: 0.8, dist: 92, x: 0, z: 0 }, walk: { x: -14.1, z: -12.7, yaw: -1.57, pitch: -0.13 },
};
