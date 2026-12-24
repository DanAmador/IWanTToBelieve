import type { Item, Pair, Recipe } from '../types';

// Read by eye from ArtoisDrones' nearly overhead photo (Crop Circle Connector), drawn the way up of that photo. Each radius is
// the average of several places round the picture, and every curve was checked at three or more points.
// Scale: no source gives a size. Three pairs of tractor lines cross the photo, and taking them as 24 m apart makes the whole
// thing 64 m wide. The wheel tracks then come out 1.7 m apart, which is about right for a tractor.
const RIM = 32.1;                               // the circle the four outer blades end on
const OUTER = [19.6, 22.6], INNER = [16.2, 18.4]; // edges of the two flattened rings, with a thin standing ring between them
// All other edges are parts of circles whose centres sit on the two axes, this far out: [centre, radius].
const PETAL = [16.3, 15.7], CAP = [24, 12.65], BLADE = [16, 16.6];

const rad = Math.PI / 180;
/** Points along a circle centred on the x axis (or the y axis when `up`), from angle to angle. */
const arc = ([c, r]: number[], from: number, to: number, up = false, n = 9): Pair[] => Array.from({ length: n + 1 }, (_, i) => {
  const a = (from + (to - from) * i / n) * rad; return up ? [r * Math.cos(a), c + r * Math.sin(a)] : [c + r * Math.cos(a), r * Math.sin(a)];
});
/** Where a circle centred `c` out along x comes `far` from the middle: the angle round its own centre. */
const reach = ([c, r]: number[], far: number) => { const x = (far * far + c * c - r * r) / (2 * c); return Math.atan2(Math.sqrt(far * far - x * x), x - c) / rad; };
const flip = (p: Pair[]): Pair[] => p.map(([x, y]): Pair => [-x, y]).reverse();

/** One arm of the cross, pointing up. Its two horns run into the inner ring. */
const HORN = INNER[0] + 0.4, side = arc(PETAL, 182, reach(PETAL, HORN));
const capFrom = 90 - reach(CAP, HORN);           // the same meeting point, seen from the cap's centre on the y axis
const arm: Pair[] = [...side, ...arc(CAP, capFrom, -180 - capFrom, true), ...flip(side)];

/** Half of the upper right blade, from the diagonal to the tip near the top. The halves overlap a little so that no seam is left. */
const corner = (BLADE[0] + Math.sqrt(2 * BLADE[1] ** 2 - BLADE[0] ** 2)) / 2, tip = 90 - reach(BLADE, RIM);
const tipOut = Math.atan2(BLADE[0] + BLADE[1] * Math.sin(tip * rad), BLADE[1] * Math.cos(tip * rad)) / rad;
const blade: Pair[] = [...arc(BLADE, Math.atan2(corner - BLADE[0], corner) / rad, tip, true), ...arc([0, RIM], tipOut, 43)];

const ring = ([a, b]: number[], start: number, seconds: number): Item => ({ shape: 'ring', radius: (a + b) / 2, width: b - a, from: 90, start, seconds, lay: { type: 'along', turn: 1 } });

/** A cross of four flared arms in a double ring, with four curved blades outside it. */
export const vimy: Recipe = {
  id: 'vimy-2020', name: 'Vimy cross', size: 78, seconds: 40, plan: 70, tram: 26.5, tramGap: 24,
  facts: {
    place: 'Vimy, near Lens', county: 'Pas-de-Calais', country: 'France', date: '2020-07-05', crop: 'wheat', stage: 'ripening brown wheat',
    across: 64, size: 'estimated',
    sources: [
      { label: 'Crop Circle Connector', url: 'https://www.cropcircleconnector.com/2020/Vimy/Vimy2020a.html' },
      { label: 'Euro Weekly News', url: 'https://euroweeklynews.com/2020/07/12/thousands-flock-to-gigantic-templar-sign-that-suddenly-appeared-on-a-farm-in-northern-france/' },
      { label: 'CGTN', url: 'https://news.cgtn.com/news/2020-07-12/Mysterious-crop-circle-appears-in-France--S3UB15cneM/index.html' },
    ],
    note: 'Thousands of people came to see this one, and some of them saw a Templar cross in it. Every edge looks like part of a circle, even the four standing petals between the arms. Reports disagree on whether it was found on 5 or 6 July, and we found no published size, so ours comes from the tractor lines in a photo.',
  },
  stage: { stem: '#a8905c', head: '#ab8a54', leaf: '#978358', laid: '#dcc99c', green: '#8a8248' },
  items: [
    // Photos show the crop following the rings, fanning along the arms and running out to the tips of the blades. The order, and which way round the rings go, are guesses.
    ring(OUTER, 0, 12), ring(INNER, 5, 11),
    { turns: 4, start: 14, parts: [{ shape: 'polygon', points: arm, across: 90, seconds: 10, lay: { type: 'fixed', angle: 90 } }] },
    { turns: 4, start: 24, parts: [
      { shape: 'path', points: [[OUTER[1] * 0.7, OUTER[1] * 0.7], [18.4, 18.4]], width: 0.6, start: 0, seconds: 1.5, lay: { type: 'along', turn: 1 } }, // each blade just touches the ring
      { mirror: 45, start: 1, parts: [{ shape: 'polygon', points: blade, across: 140, seconds: 15, lay: { type: 'fixed', angle: 140 } }] },
    ] },
  ],
  air: { yaw: 1.3, pitch: 0.85, dist: 72, x: 0, z: 0 }, walk: { x: -6.5, z: -6.9, yaw: -2.38, pitch: -0.13 },
};
