import type { Item, Pair, Recipe } from '../types';

// Twelve lines of eight bars, one line for each character of the text and one bar for each bit of its code, the first bit nearest
// the middle. A bar on the clockwise side is a 1 and on the anticlockwise side a 0. Read by eye from Temporary Temples' near-overhead
// photo and checked on two more, by John Montgomery and Lucy Pringle, which settles the disagreement over the reading order.
// Drawn the way up of the first photo. The slips in the equation are in the field: the bars really do spell this.
const TEXT = 'e^(hi)pi)1=0';
const FIRST = 49.5;                             // direction of the first line; the others follow clockwise
const BITS = [...TEXT].map(c => c.charCodeAt(0).toString(2).padStart(8, '0'));

// Scale: 300 ft recorded. The windmill's tennis court in an aerial photo gives about the same. Tractor lines then come out 40 m apart.
const EDGE = 45.5, RING = 5, DISC = 3.8;        // outer edge, width of the outer ring, middle circle
const bar = (bit: number) => 8.8 + 4.2 * bit;   // radius of a bar
const GAP = 0.6;                                // a bar stops this far short of halfway to the next line, so facing bars do not quite touch
const WIDTH = 0.9;                              // of a bar, by eye
/** A bar as a short bent line, which the map draws much faster than a true arc. Its round end is allowed for in the length. */
const bent = (radius: number, from: number, side: number): Pair[] => Array.from({ length: 5 }, (_, i) => {
  const a = (from + side * (15 - (GAP + WIDTH / 2) / radius * 180 / Math.PI) * i / 4) * Math.PI / 180;
  return [radius * Math.cos(a), radius * Math.sin(a)];
});

// The order is a guess, chosen so that the text writes itself: ring, lines, then one character after another, outwards.
const LINES = 11, WRITE = 15, PACE = 2.3;       // seconds: when the lines start, when the text starts, and how long a character takes
const write = (bits: string, k: number): Item[] => [...bits].map((b, i): Item => ({
  shape: 'path', points: bent(bar(i), FIRST - 30 * k, b === '1' ? -1 : 1), width: WIDTH, start: WRITE + PACE * k + 0.24 * i, seconds: 0.6, lay: { type: 'along', turn: 1 },
}));

/** A ring of binary code in flowering oilseed rape, below Wilton Windmill. */
export const wiltonWindmill: Recipe = {
  id: 'wilton-windmill-2010', name: 'Wilton Windmill code', size: 104, seconds: 43, plan: 96, tram: 50, tramGap: 40,
  facts: {
    place: 'Wilton Windmill, near Wilton', county: 'Wiltshire', country: 'England', date: '2010-05-22', crop: 'rapeseed', stage: 'oilseed rape in full flower',
    across: 91, size: 'recorded', // 300 ft, The Independent as quoted by The Coozer Files
    sources: [
      { label: 'Crop Decoder', url: 'https://cropdecoder.com/formation/2010-05-22-wilton-windmill-wiltshire/' },
      { label: 'Temporary Temples', url: 'https://temporarytemples.co.uk/crop-circles/2010-crop-circles' },
      { label: 'The Daily Grail', url: 'https://www.dailygrail.com/?p=4480' },
      { label: 'The Coozer Files', url: 'https://coozer.blogspot.com/2010/05/new-crop-circle-contains-beautiful-and.html' },
    ],
    note: 'Each of the twelve lines carries eight short bars, and each bar is a 1 or a 0 depending on which side it sits. Read clockwise in standard computer code they spell e^(hi)pi)1=0, which looks like a famous equation, e^(i pi)+1=0, with a slip or two. Nobody can say for certain whether the slips were meant.',
  },
  items: [
    { shape: 'circle', radius: DISC, start: 0, seconds: 2, lay: { type: 'swirl', turn: -1, out: 20 } },
    { shape: 'ring', radius: EDGE - RING / 2, width: RING, from: FIRST, start: 1, seconds: 11, lay: { type: 'along', turn: -1 } },
    { turns: 12, start: LINES, parts: [{ shape: 'path', points: [[(DISC - 0.5) * Math.cos(FIRST * Math.PI / 180), (DISC - 0.5) * Math.sin(FIRST * Math.PI / 180)], [(EDGE - RING + 0.5) * Math.cos(FIRST * Math.PI / 180), (EDGE - RING + 0.5) * Math.sin(FIRST * Math.PI / 180)]], width: 0.7, seconds: 4, lay: { type: 'along', turn: 1 } }] },
    ...BITS.flatMap(write),
  ],
  air: { yaw: 1.3, pitch: 0.8, dist: 100, x: 0, z: 0 }, walk: { x: -0.9, z: 2.4, yaw: -0.36, pitch: -0.13 }, // in the middle circle, looking out along the first line
};
