// The lie of the home field, kept apart from the shaders so that recipes and tests can use it.
/** How far the field's rows are turned from the world's axes, in radians. */
export const TURN = 0.35;
/** The direction its tractor lines run, in degrees on a drawing seen from above. */
export const TRAM = 90 - TURN * 180 / Math.PI;
