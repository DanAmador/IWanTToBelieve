// Imported first: starts drawing the first formation's map while the rest of the page is still loading.
import { FORMATIONS } from './formations';
import type { BakedMap, FormationId } from './types';

export const FIRST = FORMATIONS['milk-hill-2001'] ? 'milk-hill-2001' : Object.keys(FORMATIONS)[0];
/** The formation named in the address, if there is one. */
export const asked = (): FormationId | undefined => { const id = location.hash.replace(/^#\/?/, ''); return Object.hasOwn(FORMATIONS, id) ? id : undefined; };
export interface Drawn { id: FormationId; map: BakedMap }

/** The worker, or null where there is none. One that cannot start says so only once, so it is noted here. */
export const link: { worker: Worker | null } = { worker: null };
export const early: { id: FormationId; map: Promise<BakedMap | null> } = { id: asked() ?? FIRST, map: Promise.resolve(null) };
try {
  const worker = link.worker = new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' });
  early.map = new Promise(done => {
    worker.addEventListener('message', (e: MessageEvent<Drawn>) => { if (e.data.id === early.id) done(e.data.map); });
    worker.addEventListener('error', () => { worker.terminate(); link.worker = null; done(null); });
  });
  worker.postMessage(early.id);
} catch { /* not allowed here */ }
