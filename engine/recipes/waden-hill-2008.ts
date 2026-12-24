import type { Pair, Recipe } from '../types';

// Six equal bands, each part of a circle whose centre sits OFF metres from the middle.
// Size: 180 feet (Charles Mallett's field report), which also fits 24 m tractor lines in the overhead photo (2.3 gaps across).
// Peter Sorensen says close to 200 feet.
const EDGE = 27.5, DISC = 7;       // outer rim, and the standing centre (a quarter of the width in photos and diagrams)
const WIDTH = 2.5;                 // band width, by eye from the overhead photo and diagrams
const OFF = (EDGE - DISC - WIDTH) / 2, R = EDGE - OFF - WIDTH / 2; // so each circle touches both the rim and the disc
const TRAM = -14;                  // tractor lines in the overhead photo, after stretching out its foreshortening
const FACING = TRAM + 7;           // direction of one circle's centre: judged by eye from where the bands part, good to about 5 degrees

// Each circle is only part drawn. Clockwise from the rim it runs in to the disc and stops on its neighbour's band. The rest is
// absent, not hidden: the crop there is standing in the photos. Both ends lie where neighbouring centre lines cross.
const rad = Math.PI / 180, reach = Math.sqrt(R * R - (OFF / 2) ** 2);
const seen = (r: number, a: number) => Math.atan2(r * Math.sin(a * rad), r * Math.cos(a * rad) - OFF) / rad; // angle round the band's own centre
const outer = seen(OFF * Math.cos(30 * rad) + reach, 30), inner = seen(reach - OFF * Math.cos(30 * rad), 150); // inner is met on the far side, at -210
const at: Pair = [OFF * Math.cos(FACING * rad), OFF * Math.sin(FACING * rad)];

/** Six crescents round a standing disc, Waden Hill, April 2008. Drawn as in the Temporary Temples overhead photo. */
export const wadenHill: Recipe = {
  id: 'waden-hill-2008', name: 'Waden Hill', size: 64, seconds: 34, plan: 58, tram: TRAM, tramGap: 24,
  facts: {
    place: 'Waden Hill, near Avebury', county: 'Wiltshire', country: 'England', date: '2008-04-19', crop: 'rapeseed', stage: 'oilseed rape coming into flower',
    across: 55, size: 'recorded',
    sources: [
      { label: 'Crop Circle Archives', url: 'https://cropcirclearchives.co.uk/archives/2008/wadenhill/wadenhill2008a.html' },
      { label: 'Crop Decoder', url: 'https://cropdecoder.com/formation/2008-04-19-waden-hill-wiltshire/' },
      { label: 'Lucy Pringle', url: 'https://cropcircles.lucypringle.co.uk/photos/2008/uk2008aa.shtml' },
      { label: 'Peter Sorensen', url: 'https://www.cropcircleconnector.com/Sorensen/2008AD/golden2008i.html' },
    ],
    note: 'Six equal curved paths sweep out from a standing disc and divide the crop into six crescents. Every path is part of the same size of circle, moved a little off centre and turned by a sixth of a turn. Follow one outwards and it becomes the scalloped rim.',
  },
  stage: { height: 1.15, petal: '#cdbb1c', canopy: '#a9a92a', head: '#7f9a3e', green: '#8fa63a', laid: '#869d62', leaf: '#4c7044' }, // by eye from ground photos and the first aerials
  items: [
    // The order and lay are a guess: ground photos show rough, broken stems and no clear direction.
    { shape: 'ring', radius: DISC + 0.7, width: 1.4, from: FACING, seconds: 7, lay: { type: 'along', turn: 1 } }, // keeps the disc round, as it is in the photos
    { turns: 6, start: 4, parts: [{ shape: 'arc', radius: R, width: WIDTH, at, from: FACING + inner - 360, sweep: outer - inner + 360, seconds: 30, lay: { type: 'along', turn: 1 } }] },
  ],
  air: { yaw: 1.3, pitch: 0.7, dist: 70, x: 0, z: 0 }, walk: { x: 7.7, z: 0, yaw: 0.6, pitch: -0.13 },
};
