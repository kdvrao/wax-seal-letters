import { CanvasTexture, type Texture } from 'three';
import { mulberry32 } from '../../../src/shared/letter/math';
import { plain } from './paint';

type G = CanvasRenderingContext2D;
type P = [number, number];

function canvas(w: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d') as G];
}

/** Lays bristle marks over whatever is already painted, and nowhere else. */
function bristles(g: G, w: number, h: number, seed: number, count: number, angle: number, light = 0.16): void {
  const rnd = mulberry32(seed);
  g.save();
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < count; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const len = 14 + rnd() * 46;
    const a = angle + (rnd() - 0.5) * 0.5;
    const v = rnd() > 0.5 ? '255,240,225' : '30,8,20';
    for (let b = 0; b < 5; b++) {
      if (rnd() < 0.3) continue;
      g.strokeStyle = `rgba(${v},${light * (0.3 + rnd() * 0.7)})`;
      g.lineWidth = 0.6 + rnd() * 1.6;
      const o = b * 2.1;
      g.beginPath();
      g.moveTo(x - Math.sin(a) * o, y + Math.cos(a) * o);
      g.lineTo(x - Math.sin(a) * o + Math.cos(a) * len, y + Math.cos(a) * o + Math.sin(a) * len);
      g.stroke();
    }
  }
  g.restore();
}

function shape(g: G, fill: string, start: P, ...curves: Array<[number, number, number, number, number, number]>): void {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(...start);
  for (const c of curves) g.bezierCurveTo(...c);
  g.closePath();
  g.fill();
}

export const FRAMES = 12;
export const FRAME_W = 256;
export const FRAME_H = 384;

function leg(g: G, hip: P, swing: number, lift: number, far: boolean): void {
  const thigh = 52;
  const shin = 58;
  const a = swing * 0.5;
  const knee: P = [hip[0] + Math.sin(a) * thigh, hip[1] + Math.cos(a) * thigh];
  const b = a - lift * 0.95;
  const foot: P = [knee[0] + Math.sin(b) * shin, knee[1] + Math.cos(b) * shin];
  g.strokeStyle = far ? '#2a1722' : '#3a1f2b';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = 17;
  g.beginPath();
  g.moveTo(...hip);
  g.lineTo(...knee);
  g.lineTo(...foot);
  g.stroke();
  g.save();
  g.translate(foot[0], foot[1]);
  g.rotate(-b * 0.55 + lift * 0.5);
  shape(g, far ? '#1c0f17' : '#261420', [-10, -9], [-13, 8, -12, 12, -8, 12], [8, 13, 22, 13, 27, 9], [27, 2, 12, 0, 9, -9]);
  g.restore();
}

/** A small sealed envelope, drawn round the point where she holds it. */
function drawLetter(g: G): void {
  g.fillStyle = '#f6ead2';
  g.fillRect(-20, -15, 52, 35);
  g.strokeStyle = '#cdb58e';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-20, -15);
  g.lineTo(6, 5);
  g.lineTo(32, -15);
  g.stroke();
  g.fillStyle = '#a3131f';
  g.beginPath();
  g.arc(6, 4, 6.4, 0, Math.PI * 2);
  g.fill();
}

/** The figure in the red coat, in profile, carrying one letter. Twelve drawings make one stride. */
function drawFigure(g: G, k: number, carrying: boolean): void {
  const t = (k / FRAMES) * Math.PI * 2;
  const bob = Math.abs(Math.sin(t)) * 5;
  const sway = Math.sin(t);
  g.save();
  g.translate(118, 12 - bob + 5);
  leg(g, [2, 242], -Math.sin(t), Math.max(0, Math.cos(t)) * 0.9, true);
  leg(g, [8, 242], Math.sin(t), Math.max(0, -Math.cos(t)) * 0.9, false);

  // coat: a long bell with a hem that follows the stride
  const hem = sway * 7;
  shape(
    g,
    '#7c1522',
    [-16, 84],
    [-34, 120, -36, 190, -50 - hem * 0.6, 268],
    [-22, 280, 26, 281, 54 + Math.abs(hem), 268],
    [44, 206, 38, 150, 30, 88],
    [20, 72, -4, 70, -16, 84],
  );
  shape(g, '#5f0e1a', [-16, 96], [-32, 140, -36, 200, -50 - hem * 0.6, 268], [-36, 275, -26, 275, -18, 273], [-18, 210, -14, 150, -4, 100], [-8, 92, -12, 90, -16, 96]);
  shape(g, '#96222f', [22, 100], [32, 150, 38, 210, 47 + Math.abs(hem), 262], [40, 266, 34, 268, 28, 268], [28, 210, 22, 150, 14, 104], [16, 98, 20, 96, 22, 100]);

  // the arm reaches forward and the letter rides on it
  g.save();
  g.translate(6, 104);
  g.rotate(sway * 0.05);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = '#6b111d';
  g.lineWidth = 23;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(4, 44, 26, 52);
  g.lineTo(46, 44);
  g.stroke();
  g.strokeStyle = '#8b1c29';
  g.lineWidth = 13;
  g.beginPath();
  g.moveTo(2, 0);
  g.quadraticCurveTo(7, 40, 27, 47);
  g.lineTo(45, 40);
  g.stroke();
  g.translate(62, 30);
  g.rotate(-0.16);
  if (carrying) drawLetter(g);
  g.fillStyle = '#d9a583';
  g.beginPath();
  g.ellipse(-17, 11, 8, 6, 0.3, 0, Math.PI * 2);
  g.fill();
  g.restore();

  // head, in profile
  shape(g, '#d9a583', [-6, 40], [-8, 14, 26, 6, 30, 32], [32, 38, 38, 44, 36, 47], [33, 49, 34, 58, 28, 62], [20, 68, 8, 66, 4, 62], [0, 56, -4, 50, -6, 40]);
  shape(g, '#c98a6c', [20, 50], [24, 47, 29, 49, 29, 53], [27, 57, 21, 56, 20, 50]);
  shape(g, '#2c1820', [-14, 40], [-16, 4, 24, -6, 31, 20], [22, 18, 14, 22, 11, 30], [10, 42, 4, 52, 2, 60], [-8, 58, -13, 50, -14, 40]);
  g.fillStyle = '#2c1820';
  g.beginPath();
  g.ellipse(-18, 46, 12, 11, 0.2, 0, Math.PI * 2);
  g.fill();

  // scarf with one end in the wind
  shape(g, '#efe2c8', [-14, 66], [0, 58, 22, 60, 32, 68], [34, 78, 30, 86, 22, 88], [6, 92, -10, 90, -17, 84], [-19, 76, -18, 70, -14, 66]);
  const w = Math.sin(t * 2 + 0.6) * 6;
  shape(g, '#e2d1b1', [-12, 76], [-34, 72 + w, -50, 84 - w, -72, 78 + w * 1.6], [-70, 88 + w, -68, 94 + w, -70, 98 + w * 1.4], [-48, 102 - w, -32, 92 + w, -12, 90], [-10, 86, -10, 80, -12, 76]);
  g.restore();
}

/** Two rows: with a letter in her hand, and without. */
export function figureTexture(): Texture {
  const [c, g] = canvas(FRAME_W * FRAMES, FRAME_H * 2);
  for (let k = 0; k < FRAMES * 2; k++) {
    const [fc, fg] = canvas(FRAME_W, FRAME_H);
    drawFigure(fg, k % FRAMES, k < FRAMES);
    bristles(fg, FRAME_W, FRAME_H, 40 + (k % 3), 150, 1.45, 0.13);
    g.drawImage(fc, (k % FRAMES) * FRAME_W, k < FRAMES ? 0 : FRAME_H);
  }
  return plain(new CanvasTexture(c));
}

export function letterTexture(): Texture {
  const [c, g] = canvas(112, 80);
  g.translate(44, 33);
  g.scale(2, 2);
  drawLetter(g);
  return plain(new CanvasTexture(c));
}

/** The lit hall behind a front door, and whoever comes to answer it. */
export function hallTexture(i: number): Texture {
  const w = 256;
  const h = 640;
  const [c, g] = canvas(w, h);
  g.fillStyle = ['#e9a24d', '#e4a45c', '#eeb35f', '#e2974c', '#f0b768'][i % 5];
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#c9743a';
  g.fillRect(0, 400, w, 150);
  g.fillStyle = '#a4502d';
  g.fillRect(0, 392, w, 9);
  g.fillStyle = '#7a3324';
  g.fillRect(0, 548, w, 92);
  g.fillStyle = '#ffe3a6';
  g.beginPath();
  g.ellipse(128, 86, 66, 58, 0, 0, Math.PI * 2);
  g.fill();
  shape(g, '#fff6da', [102, 92], [108, 62, 148, 62, 154, 92], [140, 98, 116, 98, 102, 92]);
  g.fillStyle = '#7a3324';
  g.fillRect(126, 0, 4, 68);
  const top = ['#33506b', '#efe2c8', '#5b3a5e', '#8f2130', '#3f5a4c'][i % 5];
  const skirt = ['#27384f', '#7a4b3a', '#40284a', '#6b1723', '#2f4438'][i % 5];
  const hair = ['#e6ddd2', '#3a1f1a', '#7b3f22', '#22161c', '#5a3423'][i % 5];
  g.save();
  g.translate(150, 196);
  shape(g, skirt, [-42, 196], [-50, 270, -58, 330, -60, 392], [-20, 402, 30, 402, 62, 392], [58, 330, 50, 270, 42, 196]);
  shape(g, top, [-34, 84], [-56, 110, -54, 180, -46, 214], [-16, 224, 20, 224, 48, 214], [56, 170, 54, 108, 32, 84], [14, 74, -16, 74, -34, 84]);
  g.strokeStyle = top;
  g.lineCap = 'round';
  g.lineWidth = 24;
  g.beginPath();
  g.moveTo(-34, 106);
  g.quadraticCurveTo(-56, 160, -88, 158);
  g.stroke();
  g.fillStyle = '#c98a6c';
  g.beginPath();
  g.ellipse(-100, 157, 12, 10, 0, 0, Math.PI * 2);
  g.fill();
  shape(g, '#d9a583', [-30, 36], [-32, 4, 28, 0, 30, 36], [30, 62, 16, 78, -2, 78], [-18, 78, -30, 62, -30, 36]);
  shape(g, hair, [-34, 34], [-40, -16, 38, -20, 36, 40], [38, 58, 32, 68, 24, 70], [26, 46, 14, 26, -4, 24], [-16, 24, -26, 28, -34, 34]);
  g.restore();
  bristles(g, w, h, 90 + i, 420, 0.3, 0.12);
  return plain(new CanvasTexture(c));
}

/** The moon, in thick cream paint with a few bare patches. */
export function moonTexture(): Texture {
  const [c, g] = canvas(512, 512);
  const rnd = mulberry32(63);
  g.fillStyle = '#f0dcb4';
  g.beginPath();
  for (let i = 0; i <= 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const r = 214 + Math.sin(a * 3 + 1) * 3 + Math.sin(a * 7) * 2 + (rnd() - 0.5) * 4;
    g.lineTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r);
  }
  g.fill();
  g.globalCompositeOperation = 'source-atop';
  for (const [n, x, y, spread, colours] of [
    [150, 330, 340, 150, ['#c9a47c', '#d8b78c']],
    [170, 180, 180, 130, ['#fff3d6', '#fbe8c2']],
    [46, 230, 300, 60, ['#c49d78']],
    [34, 320, 190, 46, ['#cfab83']],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.3;
      const at = Math.sqrt(rnd()) * spread;
      const px = x + Math.cos(a) * at;
      const py = y + Math.sin(a) * at;
      const len = 34 + rnd() * 60;
      for (let b = 0; b < 6; b++) {
        if (rnd() < 0.3) continue;
        g.globalAlpha = 0.16 + rnd() * 0.3;
        g.strokeStyle = colours[Math.floor(rnd() * colours.length)];
        g.lineWidth = 1.5 + rnd() * 3;
        g.beginPath();
        g.moveTo(px - len / 2, py + b * 3.2);
        g.quadraticCurveTo(px, py + b * 3.2 - 7, px + len / 2, py + b * 3.2 - 12);
        g.stroke();
      }
    }
  }
  return plain(new CanvasTexture(c));
}

/** A cast-iron street lamp. The glow is added in the scene, so it can come on at dusk. */
export function lampTexture(): Texture {
  const [c, g] = canvas(256, 1024);
  const iron = '#2d2230';
  g.fillStyle = iron;
  g.strokeStyle = iron;
  g.lineCap = 'round';
  shape(g, iron, [119, 230], [116, 480, 116, 700, 112, 880], [121, 890, 136, 890, 144, 880], [140, 700, 140, 480, 137, 230], [132, 226, 124, 226, 119, 230]);
  shape(g, iron, [108, 860], [102, 930, 84, 960, 78, 1012], [100, 1022, 156, 1022, 178, 1012], [172, 960, 154, 930, 148, 860], [140, 852, 116, 852, 108, 860]);
  for (const y of [300, 520, 850]) {
    g.beginPath();
    g.ellipse(128, y, 20, 8, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(74, 292);
  g.quadraticCurveTo(128, 274, 182, 292);
  g.stroke();
  // lantern
  g.fillStyle = '#e9dcb9';
  g.beginPath();
  g.moveTo(90, 92);
  g.lineTo(166, 92);
  g.lineTo(150, 214);
  g.lineTo(106, 214);
  g.closePath();
  g.fill();
  g.lineWidth = 8;
  g.stroke();
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(128, 92);
  g.lineTo(128, 214);
  g.stroke();
  shape(g, iron, [78, 94], [96, 70, 108, 52, 118, 44], [120, 28, 136, 28, 138, 44], [148, 52, 160, 70, 178, 94], [150, 100, 106, 100, 78, 94]);
  shape(g, iron, [100, 212], [104, 230, 116, 236, 120, 246], [126, 250, 130, 250, 136, 246], [140, 236, 152, 230, 156, 212], [140, 208, 116, 208, 100, 212]);
  bristles(g, 256, 1024, 9, 260, 1.5, 0.16);
  return plain(new CanvasTexture(c));
}

/** Snow on the pavement, the kerb and the road, running away from the viewer. */
export function groundTexture(): Texture {
  const w = 2048;
  const h = 1024;
  const [c, g] = canvas(w, h);
  const rnd = mulberry32(501);
  const band = (y0: number, y1: number, colour: string): void => {
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(0, y0);
    for (let x = 0; x <= w; x += 32) g.lineTo(x, y0 + Math.sin(x * 0.013) * 3 + (rnd() - 0.5) * 5);
    g.lineTo(w, y1);
    g.lineTo(0, y1);
    g.closePath();
    g.fill();
  };
  band(-10, h, '#d9d6d3');
  band(430, h, '#aba3a9');
  band(462, h, '#8d828d');
  const dabs = (n: number, y0: number, y1: number, cols: string[], len: number, alpha: number): void => {
    for (let i = 0; i < n; i++) {
      const x = rnd() * w;
      const y = y0 + rnd() * (y1 - y0);
      const l = len * (0.4 + rnd());
      const col = cols[Math.floor(rnd() * cols.length)];
      for (let b = 0; b < 6; b++) {
        if (rnd() < 0.3) continue;
        g.strokeStyle = col;
        g.globalAlpha = alpha * (0.3 + rnd() * 0.7);
        g.lineWidth = 1 + rnd() * 3;
        g.beginPath();
        g.moveTo(x, y + b * 3);
        g.lineTo(x + l, y + b * 3 + (rnd() - 0.5) * 5);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  };
  dabs(900, 0, 430, ['#f4f0ea', '#c4c6cd', '#e8e1da', '#b9b2b6'], 90, 0.5);
  dabs(1100, 470, h, ['#a79ca5', '#756a77', '#c9c2c6', '#8f7f86'], 150, 0.45);
  dabs(260, 500, h, ['#e6e2e0'], 230, 0.4);
  return plain(new CanvasTexture(c), 8);
}

/** A window frame in thick cream paint: one leaf of a casement, hinged on its outer edge. */
export function leafTexture(): Texture {
  const [c, g] = canvas(256, 768);
  const wood = '#efe4cd';
  g.fillStyle = 'rgba(214,226,232,0.16)';
  g.fillRect(0, 0, 256, 768);
  g.fillStyle = wood;
  g.fillRect(0, 0, 256, 26);
  g.fillRect(0, 742, 256, 26);
  g.fillRect(0, 0, 26, 768);
  g.fillRect(230, 0, 26, 768);
  g.fillRect(26, 248, 204, 13);
  g.fillRect(26, 505, 204, 13);
  g.fillStyle = 'rgba(120,88,72,0.55)';
  g.fillRect(24, 26, 4, 716);
  g.fillRect(26, 24, 204, 4);
  g.fillRect(26, 261, 204, 3);
  g.fillRect(26, 518, 204, 3);
  bristles(g, 256, 768, 21, 320, 1.5, 0.14);
  return plain(new CanvasTexture(c));
}

/** Light round a lamp, a window or the seal: a few loose rings of dry brush, never an airbrushed fade. */
export function glowTexture(): Texture {
  const size = 512;
  const [c, g] = canvas(size, size);
  const rnd = mulberry32(12);
  const mid = size / 2;
  for (const [r, strength, count] of [
    [228, 0.05, 90],
    [176, 0.08, 90],
    [122, 0.13, 80],
    [70, 0.26, 60],
    [30, 0.7, 30],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const at = Math.sqrt(rnd()) * r;
      const x = mid + Math.cos(a) * at;
      const y = mid + Math.sin(a) * at;
      const turn = a + Math.PI / 2;
      const len = r * (0.3 + rnd() * 0.35);
      for (let b = 0; b < 8; b++) {
        if (rnd() < 0.25) continue;
        g.strokeStyle = `rgba(255,255,255,${strength * (0.4 + rnd() * 0.6)})`;
        g.lineWidth = 1.5 + rnd() * 3.5;
        const o = (b - 4) * 3.4;
        const ox = x + Math.cos(a) * o;
        const oy = y + Math.sin(a) * o;
        const cx = Math.cos(turn) * len * 0.5;
        const cy = Math.sin(turn) * len * 0.5;
        g.beginPath();
        g.moveTo(ox - cx, oy - cy);
        g.quadraticCurveTo(ox + Math.cos(a) * len * 0.12, oy + Math.sin(a) * len * 0.12, ox + cx, oy + cy);
        g.stroke();
      }
    }
  }
  return new CanvasTexture(c);
}
