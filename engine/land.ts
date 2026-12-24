// The lie of the land, kept apart from the shaders so that recipes, the flight and tests can use it.
/** How far the field's rows are turned from the world's axes, in radians. */
export const TURN = 0.35;
/** The direction its tractor lines run, in degrees on a drawing seen from above. */
export const TRAM = 90 - TURN * 180 / Math.PI;
/** Height of the ground. shared.ts has the same for the GPU. */
export const terrainAt = (x: number, z: number) => {
  const far = Math.min(1, Math.max(0, (Math.hypot(x, z) - 260) / 1500));
  return 1.9 * Math.sin(x * 0.017 + 1) * Math.cos(z * 0.014) + 0.6 * Math.sin(x * 0.036 + z * 0.027)
    + far * far * (3 - 2 * far) * (58 + 44 * Math.sin(x * 0.0024 + 2) * Math.cos(z * 0.0021 + 0.4) + 19 * Math.sin(x * 0.0061 - z * 0.0047) + 5 * Math.sin(x * 0.013 + z * 0.011));
};
