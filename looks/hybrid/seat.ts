import { smoothClosed, type Pt } from './geometry';

/** How far the seal's real outline reaches in each direction, as a fraction of half the image size. */
export interface Silhouette {
  radii: number[];
  /** the seal's visible width as a fraction of the image width, before any rotation */
  width: number;
}

const STEPS = 72;

/** The drawn seal fills its box this far, used when there is no rendered image. */
export const FALLBACK: Silhouette = { radii: Array.from({ length: STEPS }, () => 0.92), width: 0.92 };

/** Reads the seal's outline from the alpha channel of its image, by walking outwards along rays. */
export async function readSilhouette(url: string): Promise<Silhouette> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const n = 256;
  const canvas = document.createElement('canvas');
  canvas.width = n;
  canvas.height = n;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return FALLBACK;
  ctx.drawImage(img, 0, 0, n, n);
  const data = ctx.getImageData(0, 0, n, n).data;
  const half = n / 2;
  const alpha = (x: number, y: number): number => data[(Math.round(y) * n + Math.round(x)) * 4 + 3];
  const radii: number[] = [];
  let minX = n;
  let maxX = 0;
  for (let i = 0; i < STEPS; i++) {
    const a = (i / STEPS) * Math.PI * 2;
    let r = 0;
    for (let d = half - 1; d > 0; d -= 0.5) {
      if (alpha(half + d * Math.cos(a), half + d * Math.sin(a)) > 60) {
        r = d;
        break;
      }
    }
    radii.push(r / half);
    minX = Math.min(minX, half + r * Math.cos(a));
    maxX = Math.max(maxX, half + r * Math.cos(a));
  }
  return { radii, width: (maxX - minX) / n };
}

/**
 * The place a seal rests on a drawing, as the seal's own outline: a dashed phantom line, and hatching for the
 * shadow it casts to the lower right. The hatching is only the part of the shifted outline the seal does not cover,
 * so it hugs the wax with no gap.
 */
export function seatMarkup(id: string, x: number, y: number, size: number, rot: number, s: Silhouette): string {
  const half = size / 2;
  const outline = (ox: number, oy: number): Pt[] =>
    s.radii.map((r, i) => {
      const a = (i / s.radii.length) * Math.PI * 2 + (rot * Math.PI) / 180;
      return [x + ox + half * r * Math.cos(a), y + oy + half * r * Math.sin(a)];
    });
  const own = smoothClosed(outline(0, 0));
  const cast = smoothClosed(outline(half * 0.09, half * 0.12));
  const reach = half + 14;
  const lines: string[] = [];
  const gap = 2.2;
  for (let k = -Math.ceil((reach * 2) / gap); k <= Math.ceil((reach * 2) / gap); k++) {
    const c = k * gap;
    // 45 degree lines through the box around the seal
    lines.push(`M${(x - reach + c).toFixed(1)} ${(y - reach).toFixed(1)}L${(x + reach + c).toFixed(1)} ${(y + reach).toFixed(1)}`);
  }
  return (
    `<g class="seat" data-seat="${id}">` +
    `<clipPath id="seatclip-${id}"><path clip-rule="evenodd" d="${cast}${own}"/></clipPath>` +
    `<path class="h" clip-path="url(#seatclip-${id})" d="${lines.join('')}"/>` +
    `<path class="c" d="${own}"/>` +
    `</g>`
  );
}
