import type { Part, Recipe } from '../types';

const satellite = (deg: number, turn: number): Part => ({ shape: 'circle', radius: 3.4, at: [20.4 * Math.cos(deg * Math.PI / 180), 20.4 * Math.sin(deg * Math.PI / 180)], seconds: 3, with: 0.45, lay: { type: 'swirl', turn, out: 18 } });

/** The classic large circle with a ring and four satellites sitting on it. Not a particular field. */
export const fiveCircles: Recipe = {
  id: 'five-circles', name: 'Five circles', size: 64, seconds: 24, plan: 50,
  items: [
    { shape: 'circle', radius: 13, seconds: 11, lay: { type: 'swirl', turn: -1, out: 24 } },
    { shape: 'ring', radius: 20.4, width: 1.2, seconds: 7, from: 160, lay: { type: 'along', turn: 1 } },
    satellite(-20, -1), satellite(-110, 1), satellite(-200, -1), satellite(-290, 1),
  ],
  air: { yaw: 1.3, pitch: 0.3, dist: 62, x: 0, z: 0 }, walk: { x: 20.3, z: 8.4, yaw: 1.2, pitch: -0.13 },
};
