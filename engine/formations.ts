// Every formation the page can show, in the order the picker lists them.
import { place } from './field';
import { TRAM } from './land';
import { altonBarnesDna } from './recipes/alton-barnes-dna-1996';
import { stonehenge } from './recipes/stonehenge-1996';
import { windmillHill } from './recipes/windmill-hill-1996';
import { burderopTreeOfLife } from './recipes/burderop-tree-of-life-1997';
import { silburyKoch } from './recipes/silbury-koch-1997';
import { eastField1998 } from './recipes/east-field-1998';
import { edmonton } from './recipes/edmonton-1999';
import { aveburyTrusloe } from './recipes/avebury-trusloe-magnetic-2000';
import { milkHill } from './recipes/milk-hill-2001';
import { chilbolton } from './recipes/chilbolton-2001';
import { crookedSoley } from './recipes/crooked-soley-2002';
import { serpentMound } from './recipes/serpent-mound-2003';
import { waylandsSmithy } from './recipes/waylands-smithy-2006';
import { eastField2007 } from './recipes/east-field-2007';
import { wadenHill } from './recipes/waden-hill-2008';
import { barburyCastle } from './recipes/barbury-castle-2008';
import { aveburyManor } from './recipes/avebury-manor-2008';
import { wiltonWindmill } from './recipes/wilton-windmill-2010';
import { aveburyAvenue } from './recipes/avebury-avenue-2010';
import { hackpenHill } from './recipes/hackpen-hill-2012';
import { raisting } from './recipes/raisting-ammersee-2014';
import { saintHippolyte } from './recipes/saint-hippolyte-2019';
import { vimy } from './recipes/vimy-2020';
import { roundway2 } from './recipes/roundway-2-2026';
import { fiveCircles } from './recipes/five-circles';
import type { Formation, Recipe } from './types';

// Oldest first, then the invented one.
export const RECIPES: Recipe[] = [
  altonBarnesDna, stonehenge, windmillHill, burderopTreeOfLife, silburyKoch, eastField1998,
  edmonton, aveburyTrusloe, milkHill, chilbolton, crookedSoley, serpentMound,
  waylandsSmithy, eastField2007, wadenHill, barburyCastle, aveburyManor, wiltonWindmill,
  aveburyAvenue, hackpenHill, raisting, saintHippolyte, vimy, roundway2,
  fiveCircles,
];
// Turn each drawing so that its tractor lines run the way this field's do.
const ready = ({ items, ...r }: Recipe): Formation => ({ ...r, parts: () => place(items, r.tram === undefined ? 0 : TRAM - r.tram) });
export const FORMATIONS: Record<string, Formation> = Object.fromEntries(RECIPES.map(r => [r.id, ready(r)]));
