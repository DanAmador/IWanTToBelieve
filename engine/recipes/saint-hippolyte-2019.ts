import type { Item, Recipe } from '../types';

// Two chains of discs and crescents on one straight line, in neighbouring fields.
// Measured by eye on three aerial photos on Crop Circle Connector: points read round every edge, then the slant of each photo
// taken out by asking that all the circles come out round. They fit to about 1% of the length. The first field is from the
// nearly overhead film frame (Agriculture innovante) and the second from the closest photo of it (credited there to Ilona Bonjean). The distance between
// the two comes from a photo that shows both, and is good to a few metres.
// Scale: the tractor lines taken as 12 m apart. That gives 225 m in all, against "approximately 200 metres" in the report there.
// It also makes the flattened area about 20 ares, where the farmer judged 20 to 30.
// Drawn along the line from left to right, the first field first. One tractor line runs right along it.

const MID = 97, NEXT = 159;                      // from the first crescent's centre to the middle of the drawing, and to the first disc of the second field
const LINE = 0.95;                               // width of the thin rings
type Circle = [along: number, radius: number];
/** Each circle by its place along the line, in metres from the first crescent's centre. */
const FIRST: Circle = [0, 15.65], C: Circle = [24.05, 7.85], I: Circle = [66.75, 13.05], K: Circle = [87.9, 7.7];

const deg = 180 / Math.PI;
const disc = ([x, radius]: Circle, start: number, seconds: number, turn = 1): Item => ({ shape: 'circle', radius, at: [x - MID, 0], start, seconds, lay: { type: 'swirl', turn, out: 12 } });
/** A crescent: a circle, less a standing one that touches it on the left (-1) or right (1). */
const crescent = ([x, radius]: Circle, hole: number, touch: number, start: number, seconds: number): Item[] =>
  [disc([x, radius], start, seconds), { shape: 'circle', radius: hole, at: [x + touch * (radius - hole + 0.05) - MID, 0], action: 'stand' }];
/** Where a thin arc centred on the line runs into a circle: the angle round the arc's centre, a little way inside. */
const into = ([x, r]: Circle, [c, big]: Circle) => { const d = c - x, u = (r * r + d * d - big * big) / (2 * d), v = Math.sqrt(r * r - u * u); return Math.atan2(v, u - d) * deg + (d > 0 ? 1 : -1); };
/** A thin arc between two of the circles, above the line (1) or below it (-1). */
const link = (big: Circle, from: Circle, to: Circle, way: number, start: number, seconds: number): Item => {
  const a = into(from, big), b = into(to, big); return { shape: 'arc', radius: big[1], width: LINE, at: [big[0] - MID, 0], from: way * a, sweep: way * (b - a), start, seconds, lay: { type: 'along', turn: 1 } };
};
const ring = ([x, radius]: Circle, start: number, seconds: number): Item => ({ shape: 'ring', radius, width: LINE, at: [x - MID, 0], from: 180, start, seconds, lay: { type: 'along', turn: 1 } });

export const saintHippolyte: Recipe = {
  id: 'saint-hippolyte-2019', name: 'Saint-Hippolyte double chain', size: 238, seconds: 51, plan: 232, tram: 0, tramGap: 12,
  facts: {
    place: 'Saint-Hippolyte, near Colmar', county: 'Haut-Rhin', country: 'France', date: '2019-06-11', crop: 'wheat', stage: 'green wheat in ear',
    across: 225, size: 'estimated',
    sources: [
      { label: 'Crop Circle Connector', url: 'https://www.cropcircleconnector.com/2019/Hippolyte/Hippolyte2019a.html' },
      { label: 'Patrick Gross, Alsace catalogue', url: 'https://ufology.patrickgross.org/alsacat/2019-06-11-sainthippolyte.htm' },
      { label: 'Réussir', url: 'https://www.reussir.fr/phenomene-etrange-en-alsace-tu-prenais-des-plaisirs-faire-des-ronds-dans-le-ble' },
    ],
    note: 'This one spreads over two neighbouring wheat fields, with every disc and crescent strung along the same straight line. The farmer put out boxes for donations, and what visitors gave made up for the wheat he lost. The discs mirror neatly across the line, but look at the thin arcs in the longer chain: they do not match from one side to the other. The size is our estimate, from the tractor lines.',
  },
  stage: { stem: '#6f8a45', head: '#8a9a4e', leaf: '#55753a', laid: '#a9bb86', green: '#6b8b3c', through: '#cfdc82' },
  items: [
    // Photos show the discs swirled and the crescents following their curve. The order and the direction are guesses.
    // The thin rings go first because the discs and crescents interrupt them.
    link([36.2, 32.9], FIRST, I, 1, 0, 14), link([50, 42.5], FIRST, K, -1, 0, 18), link([49.4, 26.9], C, I, -1, 6, 10), ring([35, 16.5], 8, 9),
    ring([NEXT + 25.3, 25.5], 2, 16),
    { shape: 'arc', radius: 40.1, width: LINE, at: [NEXT - 2.5 - MID, 0], from: 93, sweep: -186.5, start: 6, seconds: 14, lay: { type: 'along', turn: 1 } },
    // First field: big crescent and the one inside it, crescent and disc, three small ones, crescent and disc, crescent, two discs.
    ...crescent(FIRST, 11.9, 1, 16, 10), ...crescent([7.6, 8.05], 6.25, -1, 23, 5),
    ...crescent(C, 5.85, 1, 25, 5), disc([28.2, 3.7], 28, 3, -1),
    disc([34.4, 2.25], 30, 2), ...crescent([40.6, 3.95], 3.3, -1, 31, 3), disc([47.15, 2.1], 33, 2), disc([51.5, 2], 34, 2, -1),
    ...crescent(I, 9.8, -1, 34, 9), disc([60.2, 6.4], 40, 5, -1),
    ...crescent(K, 5.8, -1, 42, 5), disc([100.05, 4.1], 45, 4), disc([109, 4.1], 47, 4),
    // Second field: disc, broad crescent with a disc in it, disc.
    disc([NEXT, 4.15], 28, 4), ...crescent([NEXT + 18.8, 12.7], 8.75, -1, 30, 10), disc([NEXT + 19.2, 4.4], 38, 4, -1), disc([NEXT + 37.9, 4.75], 42, 4),
  ],
  air: { yaw: 1.3, pitch: 0.7, dist: 235, x: 0, z: 0 }, walk: { x: 1.6, z: -4.3, yaw: 2.79, pitch: -0.13 },
};
