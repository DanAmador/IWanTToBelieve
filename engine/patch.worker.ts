// Draws the pictures of a crop on a thread of its own: the full set takes a few seconds.
import { bakePatch, quick as rough } from './patch';
import { CROPS } from './crops';
import type { CropId } from './types';

self.onmessage = ({ data: { id, quick } }: MessageEvent<{ id: CropId; quick: boolean }>) => {
  const patch = quick ? bakePatch(CROPS[id], ...rough(CROPS[id])) : bakePatch(CROPS[id]);
  (self as unknown as { postMessage(m: unknown, moved: Transferable[]): void }).postMessage({ id, patch }, [patch.texels.buffer as ArrayBuffer]);
};
