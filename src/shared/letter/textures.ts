import type { LetterNote } from '../content';
import { mulberry32 } from './math';
import type { NoteLayout } from './noteLayout';
import type { LetterStyle } from './types';

export const NOTE_W = 1024;
export const NOTE_H = 1434;

function canvas(w: number, h: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2d context unavailable');
  return { c, ctx };
}

/** Paper colour with mottling, fibres, speckle, aged edges and two fold creases. */
export function paperBaseCanvas(style: LetterStyle, flat: boolean, ruledLines: number[], ruleColor: string | null): HTMLCanvasElement {
  const { c, ctx } = canvas(NOTE_W, NOTE_H);
  const rnd = mulberry32(4242);
  const g = style.paper.grain * (flat ? 0.3 : 1);
  ctx.fillStyle = style.paper.color;
  ctx.fillRect(0, 0, NOTE_W, NOTE_H);

  // Soft cloudy mottling.
  for (let i = 0; i < 70; i++) {
    const x = rnd() * NOTE_W;
    const y = rnd() * NOTE_H;
    const r = 80 + rnd() * 220;
    const light = rnd() > 0.5;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    const col = light ? '255,250,238' : '150,118,70';
    grad.addColorStop(0, `rgba(${col},${(light ? 0.07 : 0.05) * g})`);
    grad.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fibres.
  ctx.lineCap = 'round';
  for (let i = 0; i < 3400 * g; i++) {
    const x = rnd() * NOTE_W;
    const y = rnd() * NOTE_H;
    const a = rnd() * Math.PI;
    const len = 6 + rnd() * 26;
    ctx.strokeStyle = rnd() > 0.45 ? `rgba(255,251,240,${0.1 + rnd() * 0.12})` : `rgba(110,88,56,${0.05 + rnd() * 0.07})`;
    ctx.lineWidth = 0.5 + rnd() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a + 0.5) * len * 0.5, y + Math.sin(a + 0.5) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  // Fine speckle.
  const img = ctx.getImageData(0, 0, NOTE_W, NOTE_H);
  const d = img.data;
  const amp = 7 * g;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * amp;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n * 0.9;
  }
  ctx.putImageData(img, 0, 0);
  // Aged edges.
  const edge = 70;
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [
    [0, 0, edge, 0, 0, 0, edge, NOTE_H],
    [NOTE_W, 0, NOTE_W - edge, 0, NOTE_W - edge, 0, edge, NOTE_H],
    [0, 0, 0, edge, 0, 0, NOTE_W, edge],
    [0, NOTE_H, 0, NOTE_H - edge, 0, NOTE_H - edge, NOTE_W, edge],
  ] as const) {
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, `rgba(120,90,50,${0.09 * (flat ? 0.4 : 1)})`);
    grad.addColorStop(1, 'rgba(120,90,50,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(rx, ry, rw, rh);
  }
  // Ruled lines.
  if (ruleColor) {
    ctx.strokeStyle = ruleColor;
    ctx.lineWidth = 2;
    for (const y of ruledLines) {
      ctx.beginPath();
      ctx.moveTo(60, y + 8);
      ctx.lineTo(NOTE_W - 60, y + 8);
      ctx.stroke();
    }
  }
  // Two fold creases, a dark valley with a light lip and a broad soft shade.
  for (const cy of [NOTE_H / 3, (NOTE_H * 2) / 3]) {
    const wob = (x: number): number => cy + Math.sin(x * 0.011 + cy) * 1.1 + Math.sin(x * 0.037) * 0.5;
    const fade = ctx.createLinearGradient(0, 0, NOTE_W, 0);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(0.06, 'rgba(0,0,0,1)');
    fade.addColorStop(0.94, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    const layer = canvas(NOTE_W, 90);
    const l = layer.ctx;
    const strip = (offset: number, width: number, color: string): void => {
      l.strokeStyle = color;
      l.lineWidth = width;
      l.beginPath();
      for (let x = 0; x <= NOTE_W; x += 8) l[x === 0 ? 'moveTo' : 'lineTo'](x, 45 + (wob(x) - cy) + offset);
      l.stroke();
    };
    const band = l.createLinearGradient(0, 45 - 30, 0, 45 + 30);
    band.addColorStop(0, 'rgba(90,65,35,0)');
    band.addColorStop(0.5, 'rgba(90,65,35,0.05)');
    band.addColorStop(1, 'rgba(90,65,35,0)');
    l.fillStyle = band;
    l.fillRect(0, 15, NOTE_W, 60);
    strip(0, 3, 'rgba(70,48,24,0.16)');
    strip(2.5, 2.5, 'rgba(255,252,240,0.55)');
    l.globalCompositeOperation = 'destination-in';
    l.fillStyle = fade;
    l.fillRect(0, 0, NOTE_W, 90);
    ctx.globalAlpha = flat ? 0.5 : 1;
    ctx.drawImage(layer.c, 0, cy - 45);
    ctx.globalAlpha = 1;
  }
  return c;
}

/** Height map shared by both faces: fibres, speckle and the two creases. */
export function bumpCanvas(style: LetterStyle): HTMLCanvasElement {
  const { c, ctx } = canvas(NOTE_W, NOTE_H);
  const rnd = mulberry32(99);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, NOTE_W, NOTE_H);
  ctx.lineCap = 'round';
  for (let i = 0; i < 5000; i++) {
    const x = rnd() * NOTE_W;
    const y = rnd() * NOTE_H;
    const a = rnd() * Math.PI;
    const len = 8 + rnd() * 30;
    ctx.strokeStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 0.8 + rnd();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  const img = ctx.getImageData(0, 0, NOTE_W, NOTE_H);
  const d = img.data;
  const amp = 26 * style.paper.grain;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * amp;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  for (const cy of [NOTE_H / 3, (NOTE_H * 2) / 3]) {
    const g = ctx.createLinearGradient(0, cy - 22, 0, cy + 22);
    g.addColorStop(0, 'rgba(128,128,128,0)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.35)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.65)');
    g.addColorStop(0.58, 'rgba(255,255,255,0.25)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, cy - 22, NOTE_W, 44);
  }
  return c;
}

interface InkOptions {
  color: string;
  size: number;
  align?: 'left' | 'center';
  rotate?: number;
  /** Multiplies the per-word ink strength. */
  strength?: number;
  seed: number;
}

/** Draws a line word by word with small changes in weight, baseline, lean and spacing so it does not look typed. */
function drawInkLine(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, style: LetterStyle, o: InkOptions): void {
  const rnd = mulberry32(o.seed);
  ctx.font = `${style.note.fontWeight} ${o.size}px ${style.note.fontFamily}, cursive`;
  ctx.textBaseline = 'alphabetic';
  const words = text.split(' ');
  const space = ctx.measureText(' ').width;
  const widths = words.map((w) => ctx.measureText(w).width);
  const total = widths.reduce((a, b) => a + b, 0) + space * 0.96 * (words.length - 1);
  let cx = o.align === 'center' ? x - total / 2 : x;
  const slant = (style.note.slantDeg * Math.PI) / 180;
  const phase = rnd() * 6;
  words.forEach((w, i) => {
    const drift = Math.sin(cx * 0.006 + phase) * o.size * 0.03 + (rnd() - 0.5) * o.size * 0.045;
    ctx.save();
    ctx.translate(cx, y + drift);
    ctx.rotate((o.rotate ?? 0) + (rnd() - 0.5) * 0.018);
    ctx.transform(1, 0, -Math.tan(slant), 1, 0, 0);
    ctx.fillStyle = o.color;
    ctx.strokeStyle = o.color;
    ctx.globalAlpha = (0.82 + rnd() * 0.18) * (o.strength ?? 1);
    ctx.fillText(w, 0, 0);
    ctx.globalAlpha *= 0.55;
    ctx.lineWidth = 0.2 + rnd() * 1.0;
    ctx.lineJoin = 'round';
    ctx.strokeText(w, 0, 0);
    ctx.restore();
    cx += widths[i] + space * (0.86 + rnd() * 0.1);
  });
}

export function drawFront(base: HTMLCanvasElement, target: HTMLCanvasElement, style: LetterStyle, layout: NoteLayout): void {
  const ctx = target.getContext('2d')!;
  ctx.globalAlpha = 1;
  ctx.drawImage(base, 0, 0);
  layout.lines.forEach((l, i) =>
    drawInkLine(ctx, l.text, l.x, l.y, style, { color: style.note.inkColor, size: layout.fontPx, seed: 100 + i * 31 }),
  );
}

export function drawBack(base: HTMLCanvasElement, target: HTMLCanvasElement, style: LetterStyle, note: LetterNote, layout: NoteLayout): void {
  const ctx = target.getContext('2d')!;
  ctx.globalAlpha = 1;
  ctx.drawImage(base, 0, 0);
  // Faint show-through of the front writing, mirrored as it would be seen through the sheet.
  ctx.save();
  ctx.translate(NOTE_W, 0);
  ctx.scale(-1, 1);
  layout.lines.forEach((l, i) =>
    drawInkLine(ctx, l.text, l.x, l.y, style, { color: style.note.inkColor, size: layout.fontPx, strength: 0.045, seed: 100 + i * 31 }),
  );
  ctx.restore();
  const size = layout.fontPx * 1.3;
  const y = NOTE_H * 0.27;
  drawInkLine(ctx, note.addressee, NOTE_W / 2, y, style, { color: style.note.backTextColor, size, align: 'center', rotate: -0.008, seed: 7 });
  ctx.strokeStyle = style.note.backTextColor;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(NOTE_W * 0.3, y + size * 0.35);
  ctx.bezierCurveTo(NOTE_W * 0.42, y + size * 0.22, NOTE_W * 0.58, y + size * 0.5, NOTE_W * 0.7, y + size * 0.3);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Soft radial falloff for the contact shadow, alpha only. */
export function shadowCanvas(): HTMLCanvasElement {
  const { c, ctx } = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.45)');
  g.addColorStop(0.65, 'rgba(0,0,0,0.38)');
  g.addColorStop(0.85, 'rgba(0,0,0,0.08)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return c;
}

export interface EmblemField {
  size: number;
  data: Float32Array;
}

function blur(src: Float32Array, size: number, radius: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const norm = 1 / (radius * 2 + 1);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let s = 0;
      for (let k = -radius; k <= radius; k++) s += src[y * size + Math.min(size - 1, Math.max(0, x + k))];
      tmp[y * size + x] = s * norm;
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let s = 0;
      for (let k = -radius; k <= radius; k++) s += tmp[Math.min(size - 1, Math.max(0, y + k)) * size + x];
      out[y * size + x] = s * norm;
    }
  }
  return out;
}

/** Emblem as a blurred height field, 0..1, so its edges are softened like pressed wax. */
export function emblemField(kind: 'initials' | 'heart' | 'laurel', text: string, size = 256): EmblemField {
  const { ctx } = canvas(size, size);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  const s = size;
  if (kind === 'initials') {
    const t = text.slice(0, 2).toUpperCase();
    const px = s * (t.length > 1 ? 0.5 : 0.68);
    ctx.font = `700 ${px}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const m = ctx.measureText(t);
    const h = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) || px * 0.7;
    ctx.fillText(t, s / 2, s / 2 + (m.actualBoundingBoxAscent || px * 0.7) - h / 2);
  } else if (kind === 'heart') {
    ctx.beginPath();
    const cx = s / 2;
    const top = s * 0.3;
    ctx.moveTo(cx, s * 0.78);
    ctx.bezierCurveTo(s * 0.1, s * 0.55, s * 0.18, top - s * 0.06, cx, top + s * 0.1);
    ctx.bezierCurveTo(s * 0.82, top - s * 0.06, s * 0.9, s * 0.55, cx, s * 0.78);
    ctx.fill();
    ctx.lineWidth = s * 0.014;
    ctx.beginPath();
    ctx.arc(cx, s / 2, s * 0.46, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const R = s * 0.33;
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const ang = 0.2 + i * 0.355;
        const px = s / 2 + dir * Math.sin(ang) * R;
        const py = s / 2 + Math.cos(ang) * R;
        const tangent = Math.atan2(-Math.sin(ang), dir * Math.cos(ang));
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(tangent + dir * 0.45);
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 0.075, s * 0.032, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.lineWidth = s * 0.016;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.33, Math.PI * 0.08, Math.PI * 0.92);
    ctx.stroke();
  }
  const px = ctx.getImageData(0, 0, size, size).data;
  const raw = new Float32Array(size * size);
  for (let i = 0; i < raw.length; i++) raw[i] = px[i * 4] / 255;
  let f = blur(raw, size, 2);
  f = blur(f, size, 2);
  return { size, data: f };
}

export function sampleField(f: EmblemField, u: number, v: number): number {
  if (u < 0 || v < 0 || u > 1 || v > 1) return 0;
  const x = u * (f.size - 1);
  const y = v * (f.size - 1);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(f.size - 1, x0 + 1);
  const y1 = Math.min(f.size - 1, y0 + 1);
  const tx = x - x0;
  const ty = y - y0;
  const a = f.data[y0 * f.size + x0] * (1 - tx) + f.data[y0 * f.size + x1] * tx;
  const b = f.data[y1 * f.size + x0] * (1 - tx) + f.data[y1 * f.size + x1] * tx;
  return a * (1 - ty) + b * ty;
}
