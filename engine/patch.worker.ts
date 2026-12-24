// Draws the pictures of a crop on a thread of its own: the full set takes a few seconds.
import { bakePatch, QUICK } from './patch';
import { CROPS } from './crops';
import type { CropId } from './types';

self.onmessage = ({ data: { id, quick } }: MessageEvent<{ id: CropId; quick: boolean }>) => {
  const patch = quick ? bakePatch(CROPS[id], ...QUICK) : bakePatch(CROPS[id]);
  (self as unknown as { postMessage(m: unknown, moved: Transferable[]): void }).postMessage({ id, patch }, [patch.texels.buffer as ArrayBuffer]);
};
