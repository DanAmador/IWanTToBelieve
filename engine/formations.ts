// Every formation the page can show, in the order the picker lists them.
import { place } from './field';
import { TRAM } from './land';
import { fiveCircles } from './recipes/five-circles';
import { milkHill } from './recipes/milk-hill-2001';
import { stonehenge } from './recipes/stonehenge-1996';
import { barburyCastle } from './recipes/barbury-castle-2008';
import { wadenHill } from './recipes/waden-hill-2008';
import { aveburyAvenue } from './recipes/avebury-avenue-2010';
import type { Formation, Recipe } from './types';

export const RECIPES: Recipe[] = [milkHill, stonehenge, barburyCastle, wadenHill, aveburyAvenue, fiveCircles];
// Turn each drawing so that its tractor lines run the way this field's do.
const ready = ({ items, ...r }: Recipe): Formation => ({ ...r, parts: () => place(items, r.tram === undefined ? 0 : TRAM - r.tram) });
export const FORMATIONS: Record<string, Formation> = Object.fromEntries(RECIPES.map(r => [r.id, ready(r)]));
