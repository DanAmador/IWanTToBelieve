import type { Item, Pair, Recipe } from '../types';

// The formation as first found on 15 July 2008. Changes made about a week later are left out.
// Points on every ring were read by eye from Temporary Temples' aerial photo and the camera's tilt undone by requiring eight rings
// and the sun to be circles round one point. They then agree to better than half a percent of the width. Directions are as in that
// photo, good to a degree or two, and Lucy Pringle's and another aerial show the same order the same way round.
// Scale: no recorded size was found. The tractor lines are 0.41 of the outermost full ring's radius apart. The gap within a pair of wheel lines
// suggests about 20 m, a common working width, which makes that radius 49 m. With 24 m lines everything would be a fifth larger.
const R = 49;
const SUN = 0.236 * R;
const THICK = 1.1, THIN = 0.4;                  // widths of the outer and inner orbits, by eye
interface Planet { orbit: number; deg: number }
const INNER: Planet[] = [{ orbit: 0.328, deg: -146 }, { orbit: 0.386, deg: -153.8 }, { orbit: 0.445, deg: 77.9 }, { orbit: 0.5, deg: -63.6 }];
const OUTER: Planet[] = [{ orbit: 0.697, deg: 57.3 }, { orbit: 0.795, deg: -158.5 }, { orbit: 0.894, deg: -3.3 }, { orbit: 0.997, deg: -45 }];
const PLUTO: Pair = [0.488 * R, -0.926 * R];

const rad = Math.PI / 180, at = ({ orbit, deg }: Planet): Pair => [orbit * R * Math.cos(deg * rad), orbit * R * Math.sin(deg * rad)];
/** Pluto's thin line, very nearly a circle but centred up and to the right of the sun, so that it crosses the outermost ring twice. */
const plutoLine: Pair[] = Array.from({ length: 121 }, (_, i) => {
  const a = (-95 + i * 3) * rad, u = 1.117 * R * Math.cos(a), v = 1.091 * R * Math.sin(a), t = 40 * rad;
  return [0.12 * R + u * Math.cos(t) - v * Math.sin(t), 0.101 * R + u * Math.sin(t) + v * Math.cos(t)];
});

// Order and timing are a guess: outwards from the sun, each orbit leaving from its planet.
const START = 6, PACE = 3;                      // seconds before the first orbit, and between orbits
const orbit = (p: Planet, k: number, width: number): Item => ({ shape: 'ring', radius: p.orbit * R, width, from: p.deg, start: START + PACE * k, seconds: 5 + k * 0.7, lay: { type: 'along', turn: 1 } });
/** A planet: the orbit stops at it, and a flattened ring goes round standing crop. The four inner ones have a flattened spot as well. */
const planet = (centre: Pair, outside: number, width: number, start: number, spot = 0): Item[] => [
  { shape: 'circle', radius: outside - width / 2, at: centre, action: 'stand' },
  { shape: 'ring', radius: outside - width / 2, width, at: centre, start, seconds: 2, lay: { type: 'along', turn: 1 } },
  ...spot ? [{ shape: 'circle', radius: spot, at: centre, start: start + 1.6, seconds: 0.8, lay: { type: 'swirl', turn: 1, out: 20 } } satisfies Item] : [],
];

/** The sun and nine planets, in wheat beside Avebury Manor. */
export const aveburyManor: Recipe = {
  id: 'avebury-manor-2008', name: 'Avebury solar system', size: 132, seconds: 45, plan: 126, tram: 43, tramGap: 20,
  facts: {
    place: 'Avebury Manor, Avebury', county: 'Wiltshire', country: 'England', date: '2008-07-15', crop: 'wheat',
    across: 110, size: 'estimated',
    sources: [
      { label: 'Crop Circle Archives', url: 'https://cropcirclearchives.co.uk/archives/2008/aveburymanor/aveburymanor2008a.html' },
      { label: 'Crop Decoder', url: 'https://cropdecoder.com/formation/2008-07-15-avebury-manor-2-wiltshire/' },
      { label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/crop-circles/2008-crop-circles' },
    ],
    note: 'A big sun with nine planets round it: four small ones on thin lines, four large ones on broad paths, and little Pluto on a line of its own that crosses inside its neighbour\'s. At the time some people read the planets\' places as a date in December 2012, though not everyone agreed. The size here is worked out from the tractor lines, as we found none on record.',
  },
  items: [
    // Peter Sorensen noted that the sun's swirl reverses. Which part goes which way is a guess.
    { shape: 'circle', radius: SUN * 0.5, start: 0, seconds: 2.5, lay: { type: 'swirl', turn: -1, out: 35 } },
    { shape: 'circle', radius: SUN, start: 0.5, seconds: 6, lay: { type: 'swirl', turn: 1, out: 35 } },
    ...INNER.map((p, k) => orbit(p, k, THIN)), ...OUTER.map((p, k) => orbit(p, k + 4, THICK)),
    { shape: 'path', points: plutoLine, width: THIN, start: START + PACE * 8, seconds: 13, lay: { type: 'along', turn: 1 } },
    ...INNER.flatMap((p, k) => planet(at(p), 1.45, 0.45, START + PACE * k - 1, 0.45)),
    ...OUTER.flatMap((p, k) => planet(at(p), 3, 0.75, START + PACE * (k + 4) - 1)),
    ...planet(PLUTO, 1.45, 0.4, START + PACE * 8 - 1),
  ],
  air: { yaw: 1.3, pitch: 0.75, dist: 125, x: 0, z: 0 }, walk: { x: -0.9, z: 8.9, yaw: -0.11, pitch: -0.13 }, // inside the sun, facing Jupiter
};
