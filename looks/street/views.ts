import type { Pose } from './scene/world';

/** The places the view can stand that do not depend on a window. Shared by every page set in the street. */
export function views(vw: number, vh: number) {
  const narrow = vw < 832;
  const aspect = vw / vh;
  const moon = narrow
    ? { moonX: 0.37 * aspect, moonY: 0.43, moonR: 0.026 }
    : { moonX: 0.3 * aspect, moonY: 0.32, moonR: 0.062 };
  const base: Pose = { x: 0, y: 0, h: 5.8, sx: 0, sy: 0, dusk: 0, wine: 0, moon: 0, ...moon };
  // wide screens see more street; never past where it ends
  const wide = Math.min(narrow ? 7 : 6.9, 14.5 / aspect);
  const street = { h: wide, y: wide * 0.5 - (narrow ? 0.42 : 0.5) };
  /** High above the roofs, in the snow. */
  const sky: Pose = { ...base, h: wide, y: 8.4, dusk: 1, wine: 0.85 };
  /** The street at night, with the moon out and the letters going round. */
  const end: Pose = { ...base, ...street, h: wide * (narrow ? 1.12 : 1.06), y: street.y + (narrow ? -0.6 : -0.25), x: narrow ? 0.6 : 0, dusk: 1, wine: 1, moon: 1 };
  return { narrow, aspect, wide, street, base, sky, end };
}
