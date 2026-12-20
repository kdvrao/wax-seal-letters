import { blob, heartPath } from './geometry';

/**
 * A drawn wax seal for visitors with no WebGL: built from layered, solid shapes, with a raised rim,
 * a pressed disc, a heart in relief and a small highlight. It matches the letter's wax colour.
 */
export function sealSvg(): string {
  const heart = heartPath(15);
  return (
    `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">` +
    `<path d="${blob(50, 50, 46, 3, 0.05, 15)}" fill="#5d0f18"/>` +
    `<path d="${blob(49, 49, 44, 3, 0.05, 15)}" fill="#8a1c28"/>` +
    `<path d="${blob(50, 51, 35.5, 8, 0.015, 12)}" fill="#5d0f18"/>` +
    `<path d="${blob(50, 50, 34, 8, 0.015, 12)}" fill="#7a1420"/>` +
    `<path d="M24 38A28 28 0 0 1 40 22" fill="none" stroke="#b8505b" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>` +
    `<path d="M80 62A28 28 0 0 1 62 79" fill="none" stroke="#3d0910" stroke-width="2.6" stroke-linecap="round" opacity="0.5"/>` +
    `<g transform="translate(50 51.5)">` +
    `<path d="${heart}" transform="translate(1.4 1.6)" fill="#3d0910"/>` +
    `<path d="${heart}" transform="translate(-0.9 -1)" fill="#b8505b" opacity="0.7"/>` +
    `<path d="${heart}" fill="#8f1f2c"/>` +
    `</g>` +
    `<ellipse cx="33" cy="27" rx="9" ry="3.6" transform="rotate(-35 33 27)" fill="#ffffff" opacity="0.16"/>` +
    `</svg>`
  );
}
