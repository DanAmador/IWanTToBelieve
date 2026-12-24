// Draw a formation from above as a PNG, as a photographer would see it: npm run plan -- <id> <file.png> [pixels] [progress]
// Pale is flattened, dark is standing. Tractor lines are not drawn. The recipe's own directions are kept: x right, y up.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { bakeField, place, sampleField } from '../engine/field';
import { RECIPES } from '../engine/formations';

const [id, file, px = '900', progress = '1'] = process.argv.slice(2), r = RECIPES.find(x => x.id === id);
if (!r || !file) throw new Error('usage: plan <id> <file.png> [pixels] [progress]. ids: ' + RECIPES.map(x => x.id).join(', '));
const n = +px, grid = { size: r.size, res: 2048 }, data = bakeField(place(r.items), grid), raw = Buffer.alloc(n * (n * 3 + 1));
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
  const [x, z, t, sd] = sampleField(data, grid, ((i + 0.5) / n - 0.5) * r.plan, ((j + 0.5) / n - 0.5) * r.plan), k = j * (n * 3 + 1) + 1 + i * 3;
  const down = Math.min(1, Math.max(0, sd / (r.plan / n) + 0.5)) * (t <= +progress ? 1 : 0), light = 0.82 + 0.18 * (x * 0.6 - z * 0.8);
  [38 + 200 * light * down, 52 + 170 * light * down, 28 + 110 * light * down].forEach((v, c) => { raw[k + c] = v; });
}
const crc = (b: Buffer) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
const chunk = (type: string, body: Buffer) => { const b = Buffer.concat([Buffer.from(type), body]), out = Buffer.alloc(body.length + 12); out.writeUInt32BE(body.length); b.copy(out, 4); out.writeUInt32BE(crc(b), body.length + 8); return out; };
const head = Buffer.alloc(13); head.writeUInt32BE(n); head.writeUInt32BE(n, 4); head.set([8, 2], 8);
writeFileSync(file, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
