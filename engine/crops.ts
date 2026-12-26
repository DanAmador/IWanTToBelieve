// What each crop looks like. A plant is a list of ribbons; the vertex shader in crop.ts bends, places and lights them.
// A ribbon has a part (stem, head, leaf, petal, awn) and points [s, halfWidth, q]:
//   s is the place along the stem. If the ribbon leaves the stem, q runs along it, and `len` (as a share of plant height),
//   `el` (degrees above horizontal), `droop` and `az` (degrees round the stem) say which way it goes.
import type { CropId, CropSpec, Detail, PartName, Ribbon, RibbonPoint } from './types';

/** Which way a ribbon goes once it leaves the stem. */
type Way = Partial<Pick<Ribbon, 'len' | 'el' | 'droop' | 'az'>>;
type Ribbons = (d: Detail) => Ribbon[];
type DryLeaf = [s: number, az: number, len: number, halfWidth: number, droop: number];

const line = (part: PartName, pts: RibbonPoint[], o: Way = {}): Ribbon => ({ part, pts, len: 0, el: 0, droop: 0, az: 0, ...o });
const off = (part: PartName, s: number, widths: number[], o: Way) => line(part, widths.map((w, i) => [s, w, i / (widths.length - 1)]), o);
const spray = <T>(n: number, f: (i: number, t: number) => T) => Array.from({ length: n }, (_, i) => f(i, i / Math.max(1, n - 1)));
const wobble = (i: number) => Math.sin(i * 12.9898 + 4.1) * 43758.5453 % 1; // stable pseudo-random, -1..1
const blossom = (s: number, at: number, size: number, o: Way & { len: number }): Ribbon => ({ ...line('petal', [[s, size, at], [s, size, at + size * 2 / o.len]], o), flower: true });

const cereal = (stem: number, leaves: Ribbons, head: Ribbons): Ribbons => d => d === 2 ? head(2) : [
  line('stem', (d ? [0, 0.12, 0.5, 0.9] : [0, 0.06, 0.14, 0.4, 0.68, 0.9]).map(s => [s, stem * (1 - s * 0.35)])), ...leaves(d), ...head(d)];
const dryLeaves = (list: DryLeaf[]): Ribbons => d => (d ? list.slice(1) : list).map(([s, az, len, w, droop]) => off('leaf', s, d ? [w * 0.6, w, 0.0004] : [w * 0.5, w, w * 0.9, w * 0.5, 0.0003], { len, az, el: 58, droop }));

export const CROPS: Record<CropId, CropSpec> = {
  wheat: {
    name: 'Wheat', match: [0.58, 0.62, 0.3], speckle: [0.5, 0.5], spacing: [0.06, 0.06], height: 0.92, vary: 0.26, jitter: 1, sway: 1, nod: 1, reach: 1, exposure: 1,
    stem: '#b9a26c', head: '#cbb076', leaf: '#ab9a6c', laid: '#cdb886', green: '#9a9a52', through: '#ffd79a', sigma: [1.0, 1.15, 1.45], patchy: 0.6, rowGap: 0.125, rowDepth: 0.12, rough: 1, shine: 0.6,
    ribbons: cereal(0.0023, dryLeaves([[0.22, 20, 0.2, 0.004, 1.1], [0.42, 160, 0.25, 0.0048, 1], [0.64, 290, 0.24, 0.005, 0.85]]), d => d === 2
      ? [line('head', [[0, 0.0026], [0.14, 0.003], [0.84, 0.0038], [0.93, 0.0082], [1, 0.0022]])]
      : d === 1 ? [line('head', [[0.88, 0.003], [0.94, 0.0082], [1, 0.0012]])]
        : [line('head', [[0.885, 0.0022], [0.93, 0.005], [1, 0.0008]]),
          ...spray(10, (i, t) => off('head', 0.893 + t * 0.098, [0.0016, 0.0046, 0.0009], { len: 0.026, el: 58 + t * 18, az: i % 2 * 180 + wobble(i) * 24 })),
          ...spray(3, i => off('awn', 0.97 + i * 0.012, [0.0006, 0.0002], { len: 0.035, el: 74, az: i * 120 }))]),
  },
  barley: {
    name: 'Barley', match: [0.45, 0.42, 0.35], spacing: [0.055, 0.055], height: 0.8, vary: 0.22, jitter: 1, sway: 1.45, nod: 2.4, reach: 0.95, exposure: 1,
    stem: '#a59a58', head: '#c0a45c', leaf: '#94964f', laid: '#d8c78e', green: '#7f9a48', through: '#f6e08a', sigma: [1.05, 1.2, 1.6], patchy: 0.65, rowGap: 0.125, rowDepth: 0.06, rough: 0.7, shine: 1.25,
    ribbons: cereal(0.0019, dryLeaves([[0.25, 70, 0.2, 0.004, 1], [0.5, 230, 0.22, 0.0045, 0.9]]), d => d === 2
      ? [line('head', [[0, 0.0024], [0.14, 0.0027], [0.8, 0.0035], [0.92, 0.0098], [1, 0.0042]])]
      : d === 1 ? [line('head', [[0.88, 0.003], [0.94, 0.0062], [1, 0.0016]]), ...spray(5, (i, t) => off('awn', 0.92 + t * 0.075, [0.0019, 0.0013, 0.0004], { len: 0.17, el: 66 + t * 16, az: i * 137 }))]
        : [line('head', [[0.885, 0.002], [0.92, 0.0052], [0.97, 0.005], [1, 0.0008]]),
          ...spray(16, (i, t) => off('awn', 0.895 + t * 0.1, [0.0011, 0.0007, 0.0002], { len: 0.17 - t * 0.02, el: 58 + t * 24, droop: 0.12, az: i % 2 * 180 + wobble(i) * 40 }))]),
  },
  rapeseed: {
    name: 'Rapeseed', match: [0.64, 0.5, -0.06], speckle: [0.4, 0.28], spacing: [0.115, 0.115], height: 1.3, vary: 0.22, jitter: 1, sway: 0.6, nod: 0, reach: 1.5, exposure: 0.74,
    stem: '#6f8a3a', head: '#8aa040', leaf: '#4f7338', petal: '#e6c20a', laid: '#8f9a44', green: '#c4b424', through: '#dfe68a', sigma: [2.0, 1.6, 2.8], patchy: 0.45, rowGap: 0.25, rowDepth: 0.05, rough: 1.5, shine: 0.35,
    ribbons: d => {
      const arms = [[0.5, 20, 0.46], [0.57, 160, 0.4], [0.63, 275, 0.35], [0.7, 85, 0.28], [0.77, 215, 0.2]];
      if (d === 2) return [line('stem', [[0, 0.004], [0.7, 0.005]]), ...spray(4, (i, t) => line('petal', [[0.55, 0.018, 0.55], [0.55, 0.024, 0.8], [0.55, 0.012, 1]], { len: 0.46 - t * 0.12, el: 62, az: i * 137 })), line('petal', [[0.84, 0.014], [0.93, 0.024], [1, 0.012]])];
      const out = [line('stem', (d ? [0, 0.12, 0.98] : [0, 0.06, 0.14, 0.45, 0.75, 0.99]).map(s => [s, 0.0052 * (1 - s * 0.6)]))];
      arms.forEach(([s, az, len], a) => {
        const o = { len, el: 62, az, droop: -0.12 };
        out.push(off('stem', s, d ? [0.003, 0.0016] : [0.0032, 0.0025, 0.0014], o));
        spray(d ? 3 : 8, (i, t) => { const k = a * 9 + i; out.push(blossom(s, 0.66 + t * 0.34, d ? 0.017 : 0.0092, { ...o, az: az + wobble(k) * (d ? 9 : 17), el: 62 + wobble(k + 50) * 12 })); });
      });
      spray(d ? 3 : 9, (i, t) => out.push(blossom(0.86 + t * 0.13, 0.2, d ? 0.017 : 0.0095, { len: d ? 0.03 : 0.04, el: 28, az: i * 137 })));
      if (!d) spray(5, i => out.push(off('stem', 0.8 + i * 0.022, [0.0016, 0.0013, 0.0003], { len: 0.05, el: 32, az: i * 137 + 40 }))); // young pods
      [[0.12, 40, 0.24, 0.03], [0.25, 180, 0.2, 0.025], [0.38, 300, 0.15, 0.018]].slice(d).forEach(([s, az, len, w]) => out.push(off('leaf', s, d ? [w * 0.4, w, 0.002] : [w * 0.3, w * 0.8, w, w * 0.6, 0.002], { len, el: 38, droop: 0.8, az })));
      return out;
    },
  },
  maize: {
    name: 'Maize', match: [0.7, 0.86, 0.3], speckle: [0.6, 0.75], spacing: [0.75, 0.17], height: 2.3, vary: 0.26, jitter: 0.17, sway: 0.35, nod: 0, reach: 2.6, exposure: 1.08,
    stem: '#7b8648', head: '#a48d58', leaf: '#4d6b30', petal: '#d8c06a', laid: '#9a9c55', green: '#7f8542', through: '#d3e27c', sigma: [1.5, 1.1, 2.2], patchy: 0.8, rowGap: 0.75, rowDepth: 0.75, rough: 1.6, shine: 0.85,
    ribbons: d => {
      const n = [11, 8, 5][d], out = [line('stem', (d === 2 ? [0, 0.88] : d ? [0, 0.12, 0.9] : [0, 0.06, 0.14, 0.4, 0.7, 0.9]).map(s => [s, 0.0125 * (1 - s * 0.6)]))];
      spray(n, (i, t) => {
        const big = Math.sin((0.18 + t * 0.72) * Math.PI), w = 0.041 * (0.45 + big * 0.55), len = 0.19 + big * 0.2;
        out.push(off('leaf', 0.16 + t * 0.7, d === 2 ? [w * 0.7, w, 0.003] : d ? [w * 0.3, w * 0.92, w, w * 0.62, 0.002] : Array.from({ length: 14 }, (_, k) => { const x = k / 13; return w * Math.max(0.03, Math.min(1, 0.22 + x * 3.4) * (1 - x ** 3.2)); }), { len, el: 56 + t * 14, droop: 1.25 - t * 0.45, az: i % 2 * 180 + wobble(i) * 26 }));
      });
      if (d === 2) out.push(line('head', [[0.86, 0.004], [0.95, 0.03], [1, 0.012]]));
      else spray(d ? 4 : 8, (i, t) => out.push(off('head', 0.88 + t * 0.04, d ? [0.004, 0.005, 0.001] : [0.0022, 0.0042, 0.0036, 0.0008], { len: 0.115, el: i ? 58 + wobble(i) * 14 : 88, droop: 0.3, az: i * 137 })));
      if (d < 2) { out.push(off('leaf', 0.43, [0.014, 0.027, 0.02, 0.004], { len: 0.105, el: 72, az: 95 })); if (!d) spray(4, i => out.push(off('petal', 0.485, [0.0016, 0.0013, 0.0004], { len: 0.032, el: 60, droop: 1.6, az: 70 + i * 17 }))); }
      return out;
    },
  },
  meadow: {
    name: 'Meadow', match: [0.39, 0.53, 0.45], spacing: [0.07, 0.07], height: 0.62, vary: 0.5, jitter: 1, sway: 1.7, nod: 1.3, reach: 1.15, exposure: 1.05, blooms: 0.09,
    stem: '#7f8c4a', head: '#a3986f', leaf: '#58743a', petal: '#ece6d2', laid: '#a5b25c', green: '#a3a04c', through: '#d8e588', sigma: [2.0, 1.5, 2.7], patchy: 1, rowGap: 1, rowDepth: 0, rough: 1.3, shine: 0.9,
    ribbons: d => {
      const blades = spray([9, 5, 2][d], i => off('leaf', 0.004, d === 2 ? [0.0062, 0.0062, 0.0016] : d ? [0.0026, 0.0025, 0.0003] : [0.002, 0.0026, 0.0024, 0.0016, 0.0002], { len: 0.62 + wobble(i) * 0.24, el: 74 + wobble(i + 9) * 11, droop: 0.42 + wobble(i + 20) * 0.22, az: i * 137 }));
      if (d === 2) return [...blades, line('head', [[0, 0.0012], [0.8, 0.0012], [0.92, 0.0036], [1, 0.0008]])];
      return [...blades, line('stem', [[0, 0.0012], [0.14, 0.0012], [0.5, 0.001], [0.86, 0.0008]]),
        line('head', [[0.8, 0.0008], [0.87, 0.0042], [0.95, 0.0034], [1, 0.0005]]),
        ...(d ? [] : spray(7, (i, t) => off('head', 0.82 + t * 0.14, [0.0006, 0.0024, 0.0004], { len: 0.05, el: 55, az: i * 137 }))),
        ...spray(d ? 3 : 6, i => off('petal', 0.995, [0.004, 0.0098, 0.0072], { len: 0.032, el: 22, az: i * (d ? 120 : 60) }))];
    },
  },
};
