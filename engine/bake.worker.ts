// Draws formation maps on a thread of its own, so the field on screen never waits for the next one.
import { bakeMap } from './field';
import { FORMATIONS } from './formations';
import type { FormationId } from './types';

self.onmessage = ({ data: id }: MessageEvent<FormationId>) => {
  const map = bakeMap(FORMATIONS[id]);
  (self as unknown as { postMessage(m: unknown, moved: Transferable[]): void }).postMessage({ id, map }, [map.texels.buffer, map.plan.buffer] as ArrayBuffer[]);
};
