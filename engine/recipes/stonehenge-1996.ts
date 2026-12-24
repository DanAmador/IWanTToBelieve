import type { Item, Pair, Recipe } from '../types';

// The Stonehenge "Julia set": one chain of 34 circles, small at both ends and largest a little past the middle, with arms of
// smaller circles on both sides of it.
//
// Read by eye from Temporary Temples' near-overhead photo and checked against Peter Sorensen's overhead and Lucy Pringle's
// oblique, which agree on the handedness and on every arm. The overhead was taken about 18 degrees off vertical, which is undone here.
// Scale: the tractor lines taken as 24 m apart. That makes the formation 508 ft along the lines, the width Lucy Pringle records.
//
// Count: 34 in the chain + 113 in the arms + 1 large circle in the curl + 1 stray = 149. The often repeated figure is 151, but
// 149 is what the photos show, and Temporary Temples say so too on their print page
// (temporarytemples.co.uk/product/stonehenge-julia-set-1996-overhead, in a reply to a review).

/** [x, y, radius] in metres. */
type Circle = [x: number, y: number, radius: number];
/** One circle of the chain and the arms growing from it, each listed from the chain outwards. */
interface Link { main: Circle; inner?: Circle[]; outer?: Circle[] }

/** From the tip of the tail to the end curled round the central circle. */
const CHAIN: Link[] = [
  { main: [-64.3, 40.2, 0.72] },
  { main: [-64.6, 37.5, 1.03] },
  { main: [-65.8, 34.4, 1.03] },
  { main: [-67.2, 31, 1.34] },
  { main: [-69.1, 27.7, 1.68], inner: [[-65.5, 27.3, 1.12]], outer: [[-72.2, 28.5, 1.04]] },
  { main: [-69.6, 21.5, 2.94], inner: [[-63.9, 21.6, 1.11]], outer: [[-74.4, 22, 1.12]] },
  { main: [-69.4, 15.1, 2.92], inner: [[-64.3, 15.7, 1.22]], outer: [[-74.4, 15.1, 1.11]] },
  { main: [-68.6, 8.6, 3.1], inner: [[-63.5, 8.9, 1.11]], outer: [[-73.3, 9, 1.1]] },
  { main: [-66.8, 2.1, 2.81], inner: [[-62.3, 4.1, 1.15], [-59.2, 4.1, 1.11]], outer: [[-71, 0.9, 0.98], [-73.3, 1.7, 0.96]] },
  { main: [-64.6, -3.7, 2.91], inner: [[-59.7, -1.2, 1.02], [-56.8, -1.2, 0.97]], outer: [[-68.9, -4.8, 1.09], [-71.6, -4.7, 1.06]] },
  { main: [-60.9, -10.4, 3.74], inner: [[-55.7, -7.1, 1.1], [-52.9, -7.1, 1.1]], outer: [[-65.5, -13.4, 1.2], [-68.3, -13.4, 1.1]] },
  { main: [-55.7, -17.2, 4.17], inner: [[-51.4, -12.3, 1.43], [-48.2, -11.1, 1.21]], outer: [[-59.9, -21.7, 1.41], [-62.7, -22.4, 0.97]] },
  { main: [-48.4, -24.3, 5.15], inner: [[-44.9, -17.8, 1.42], [-42.2, -16, 1.1]], outer: [[-51.9, -30.6, 1.41], [-54.6, -32.2, 1.2]] },
  { main: [-37.4, -31.5, 7.07], inner: [[-34.8, -20.8, 3.01], [-30.2, -17.3, 1.53]], outer: [[-41.7, -41.6, 2.92], [-46.2, -43.9, 1.61]] },
  { main: [-22.3, -36.5, 8.18], inner: [[-20.5, -24.3, 2.92], [-16.7, -21.3, 1.42], [-13.4, -20.1, 1.2]], outer: [[-24.6, -48.6, 2.96], [-28.5, -51.6, 1.45], [-30.7, -53.9, 1.08], [-32.5, -55.5, 0.8]] },
  { main: [-5.3, -38.3, 8.06], inner: [[-6.3, -26.1, 3.02], [-3.3, -21.7, 1.31], [-1.2, -19.9, 0.92]], outer: [[-5.4, -50.3, 2.85], [-7.8, -54.3, 1.32], [-10, -55.8, 0.81]] },
  { main: [12.5, -35.1, 9.37], inner: [[7.3, -22.4, 3.06], [7.6, -17.5, 1.32], [9.4, -15, 0.88]], outer: [[14.1, -48.5, 2.94], [12.2, -52.9, 1.3], [9.8, -53.9, 0.87]] },
  { main: [29, -25.2, 9.14], inner: [[20, -15.3, 3.07], [17.6, -9.9, 1.39], [17, -6.3, 1.1]], outer: [[36.3, -36.1, 2.93], [36.1, -41.1, 1.48], [34.4, -43.8, 0.87]] },
  { main: [42.4, -10.4, 9.89], inner: [[29.2, -1.6, 3.75], [23.3, 3.4, 2.99], [20.2, 7.6, 1.44]], outer: [[55.5, -18.4, 3.73], [60.3, -23.8, 2.91], [61.3, -28.7, 1.42]] },
  { main: [50.1, 8.9, 10.16], inner: [[34.6, 9.3, 3.77], [27.7, 12.7, 2.95], [23.9, 15.9, 1.49]], outer: [[65.1, 7, 3.7], [72.1, 5.3, 2.81], [77, 4.2, 1.66]] },
  { main: [47.8, 28.5, 8.85], inner: [[36.3, 22.9, 2.96], [31.4, 23.7, 1.45], [28.5, 24.3, 0.94]], outer: [[60.8, 29.4, 3.09], [65.6, 27.6, 1.53], [67.6, 25.5, 0.87]] },
  { main: [38.6, 43.4, 7.84], inner: [[30.4, 35, 2.76], [27, 31.8, 1.39], [23.9, 31.7, 1.12]], outer: [[46, 52.7, 2.93], [49.7, 56, 1.44], [52.7, 56.5, 1.06]] },
  { main: [25, 50.6, 6.7], inner: [[23.2, 40.4, 2.41], [20.5, 37, 1.41]], outer: [[25.5, 60.5, 1.92], [27.8, 63.5, 1.34]] },
  { main: [12.6, 52.7, 5.23], inner: [[12.7, 45.1, 1.3], [10.1, 43.8, 1.14]], outer: [[12.2, 60.5, 1.49], [13.7, 63.2, 1.07]] },
  { main: [2.6, 51.4, 4.1], inner: [[4, 45.3, 1.18], [3.6, 42.6, 0.99]], outer: [[2.1, 57.8, 1.34], [2.4, 60.7, 1.12]] },
  { main: [-4.1, 46.9, 3.53], inner: [[-1.2, 42.3, 1.03], [-0.7, 39.7, 1.08]], outer: [[-7.1, 51.5, 1.16], [-6.9, 54.6, 1.18]] },
  { main: [-9.2, 41.6, 2.79], inner: [[-4.8, 39.7, 1.12], [-3, 37.7, 1.03]], outer: [[-12.5, 44.5, 1.08], [-12.9, 47.5, 1.24]] },
  { main: [-11.3, 35.8, 2.75], inner: [[-6.7, 35.8, 1.1], [-4.2, 35.2, 0.9]], outer: [[-15.7, 37.9, 1.35], [-18.3, 39.8, 1.12]] },
  { main: [-12, 29.9, 2.76], inner: [[-7.3, 30.9, 1.12]], outer: [[-16.8, 29.9, 1.03]] },
  { main: [-9.5, 24.3, 2.79], inner: [[-5.8, 27.1, 1.23]], outer: [[-13.7, 23.4, 1.02]] },
  { main: [-5.6, 21, 1.49], inner: [[-4.3, 23.7, 1.02]], outer: [[-6.5, 18, 1.02]] },
  { main: [-2.2, 20, 1.49], inner: [[-1.7, 23.5, 1.11]], outer: [[-3.1, 16.9, 1.02]] },
  { main: [1.3, 19.5, 1.56] },
  { main: [5.2, 19.4, 1.3] },
];
const CENTRE: Circle = [7, 28.7, 7.72];
const STRAY: Circle = [-75.1, -19.4, 1.1]; // a lone small circle off the outside of the tail, in all three photos

// Everything below, the order, timing and lay, is a guess. The curl comes first and the chain runs outwards from it, each circle
// putting out its arms as soon as it is down.
const secondsFor = (radius: number) => 0.7 + 0.3 * radius;
const circle = ([x, y, radius]: Circle, start: number): Item => ({ shape: 'circle', radius, at: [x, y], start, seconds: secondsFor(radius), lay: { type: 'swirl', turn: -1, out: 20 } });

/** The narrow trodden line that shows between neighbouring circles of the chain through the thin wall. It reaches 0.4 m into each,
 *  and is a wide opening between the two largest. */
function join(a: Circle, b: Circle, start: number): Item[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy); if (d < a[2] + b[2]) return [];
  const on = (r: number): Pair => [a[0] + dx * r / d, a[1] + dy * r / d];
  return [{ shape: 'path', points: [on(a[2] - 0.4), on(d - b[2] + 0.4)], width: a[2] > 9.5 && b[2] > 9.5 && a[1] > 0 && b[1] < 0 ? 3 : 0.5, start, seconds: 0.4, lay: { type: 'along', turn: 1 } }];
}

function grow(): Item[] {
  const out: Item[] = [circle(CENTRE, 0)], order = [...CHAIN].reverse(); let t = secondsFor(CENTRE[2]) * 0.6;
  order.forEach(({ main, inner = [], outer = [] }, i) => {
    out.push(circle(main, t));
    const down = t + secondsFor(main[2]);
    for (const arm of [inner, outer]) { let s = down - 0.3; for (const c of arm) { out.push(circle(c, s)); s += secondsFor(c[2]) * 0.6; } }
    if (order[i + 1]) out.push(...join(main, order[i + 1].main, down - 0.4));
    t += secondsFor(main[2]) * 0.62;
  });
  return [...out, circle(STRAY, t)];
}

/** The great spiral of circles beside the A303, opposite Stonehenge. */
export const stonehenge: Recipe = {
  id: 'stonehenge-1996', name: 'Stonehenge Julia set', size: 168, seconds: 48, plan: 162, tram: -3, tramGap: 24,
  facts: {
    place: 'Opposite Stonehenge', county: 'Wiltshire', country: 'England', date: '1996-07-07', crop: 'wheat', stage: 'wheat turning from green to gold',
    across: 157, size: 'estimated', // recorded as 915 x 508 ft: 915 is said to be along the curve, 508 matches our width. Temporary Temples say about 550 ft
    note: 'A curling chain of circles in the field across the road from Stonehenge, named after a kind of fractal it resembles. Older accounts give 151 circles, but we could count 149 in the photographs. Look at how nearly every circle in the chain carries its own little arms of smaller ones.',
    sources: [
      { label: 'Crop Decoder', url: 'https://cropdecoder.com/formation/1996-07-07-stonehenge-wiltshire/' },
      { label: 'Lucy Pringle', url: 'https://cropcircles.lucypringle.co.uk/photos/1996/uk1996ay.shtml' },
      { label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/crop-circles/1996-crop-circles' },
    ],
  },
  stage: { stem: '#9c9a55', head: '#a9a557', leaf: '#7f8a48', laid: '#cfc88a', green: '#7f8a3e', canopy: '#858a42' },
  items: grow(),
  air: { yaw: 1.3, pitch: 0.7, dist: 178, x: 0, z: 0 },
  walk: { x: 10, z: -47.5, yaw: -2.25, pitch: -0.13 }, // in the largest circle, by the neck to the next one
};
