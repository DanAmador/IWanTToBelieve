import type { Item, Recipe } from '../types';

// Diameters are those of Mike and Judy Arndt's ground survey, published on Judy Arndt's Crop Circle Quest: 100, 36, 33, 33, 33, 19 and 19 ft.
// Their places were read by eye from the survey diagram, which is to scale, and drawn the same way up. Checks: the two separate
// circles come out 0.6 m clear of the large one, as recorded (2 ft), and the length comes out at 58 m, as recorded (191 ft).
const FT = 0.3048;
/** [x, y, diameter in feet, when it starts]. */
const CIRCLES: [x: number, y: number, feet: number, start: number][] = [
  [0, 0, 100, 0],
  [-6.95, 18.95, 36, 14.5], [-6.95, 26.8, 19, 22],   // the chain at the top
  [12.5, -14.9, 33, 14.5], [12.6, -21.7, 19, 22],  // the chain at the bottom
  [18, 10.5, 33, 17.5], [-18.1, -10.45, 33, 17.5],   // the two that stand apart
];

/** The report says a narrow clockwise ring was laid first at the edge, then the rest straight outwards from the centre, over it. */
const circle = ([x, y, feet, start]: typeof CIRCLES[number]): Item[] => {
  const radius = feet * FT / 2, width = 0.12 + 0.0033 * feet, rim = 2 + feet * 0.04; // 45 cm wide in the largest circle, 15 to 18 cm in the smallest
  return [
    { shape: 'ring', radius: radius - width / 2, width, at: [x, y], from: 90, start, seconds: rim, lay: { type: 'along', turn: -1 } },
    { shape: 'circle', radius: radius - width * 0.6, at: [x, y], start: start + rim * 0.7, seconds: 3 + feet * 0.07, lay: { type: 'radial' } },
  ];
};

/** Seven plain circles in a weedy barley field inside the city. */
export const edmonton: Recipe = {
  id: 'edmonton-1999', name: 'Edmonton seven circles', size: 74, seconds: 30, plan: 64,
  facts: {
    place: 'Edmonton', county: 'Alberta', country: 'Canada', date: '1999-09-21', crop: 'barley', stage: 'overripe barley full of thistles',
    across: 58, size: 'recorded',
    sources: [
      { label: 'Crop Circle Quest, report by Judy Arndt', url: 'https://cropcirclequest.com/edmonton99/edmontonreport.html' },
      { label: 'Crop Circle Quest, survey measurements', url: 'https://cropcirclequest.com/edmonton99/edmontonmeasure.html' },
      { label: 'The Western Producer article, copied by Patrick Gross', url: 'https://ufology.patrickgross.org/htm/cropfc.htm' },
    ],
    note: 'Farm workers found these seven circles while spraying a barley field inside the city limits, thick with prickly thistles. The crop lay straight outwards from each centre, like spokes, with one narrow clockwise ring round the edge. In the real field some tufts of barley were still standing inside the circles, which we have left out.',
  },
  stage: { stem: '#9a8a5a', head: '#a38d5c', leaf: '#6f7446', laid: '#cdb97f', green: '#7f7d48', through: '#e6cf90' },
  items: CIRCLES.flatMap(circle),
  air: { yaw: 1.3, pitch: 0.75, dist: 66, x: 0, z: 0 }, walk: { x: 6.0, z: 10.0, yaw: 0.42, pitch: -0.13 },
};
