import { CanvasTexture, type Texture } from 'three';
import { mulberry32 } from '../../../src/shared/letter/math';
import { plain } from './paint';

/**
 * Five still lifes, one behind each story window. Each is painted in two layers, the wall and the things
 * on the table, so the room has depth when the view moves. No people: the letter is the subject.
 */
type G = CanvasRenderingContext2D;
type Pt = readonly [number, number];
const W = 720;
const H = 1000;
const TABLE = 690;

const WAX = '#a01522';
const PAPER = '#f4e8cf';

export interface Brush {
  g: G;
  rnd: () => number;
}

export function sheet(seed: number, w = W, h = H): Brush & { c: HTMLCanvasElement } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d') as G, rnd: mulberry32(seed) };
}

export function outline(pts: readonly Pt[], round = true): Path2D {
  const p = new Path2D();
  const n = pts.length;
  if (!round) {
    pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])));
    p.closePath();
    return p;
  }
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const s = mid(pts[n - 1], pts[0]);
  p.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) {
    const m = mid(pts[i], pts[(i + 1) % n]);
    p.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
  }
  p.closePath();
  return p;
}

export function oval(x: number, y: number, rx: number, ry: number, turn = 0): Path2D {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  return p;
}

/** Fills a shape, then works over it with a loaded brush: a light side, a dark side, visible bristles. */
export function paint(b: Brush, p: Path2D, base: string, box: readonly [number, number, number, number], o: { light?: string; dark?: string; angle?: number; load?: number; from?: number } = {}): void {
  const { g, rnd } = b;
  const [x, y, w, h] = box;
  const angle = o.angle ?? 0.1;
  const from = o.from ?? -1;
  g.save();
  g.fillStyle = base;
  g.fill(p);
  g.clip(p);
  const n = Math.round(((w * h) / 900) * (o.load ?? 1)) + 14;
  for (let i = 0; i < n; i++) {
    const u = rnd();
    const px = x + u * w;
    const py = y + rnd() * h;
    // the lamp is on the side given by "from"; tones follow it across the form
    const lit = from < 0 ? 1 - u : u;
    const pick = lit + (rnd() - 0.5) * 0.7;
    const col = pick > 0.78 ? (o.light ?? '#ffe9c4') : pick < 0.3 ? (o.dark ?? '#2a0c16') : base;
    const len = 18 + rnd() * Math.min(110, w * 0.6);
    const a = angle + (rnd() - 0.5) * 0.35;
    for (let k = 0; k < 7; k++) {
      if (rnd() < 0.3) continue;
      g.strokeStyle = col;
      g.globalAlpha = 0.09 + rnd() * 0.2;
      g.lineWidth = 0.8 + rnd() * 2.4;
      const s = k * 2.6;
      const sx = px - Math.sin(a) * s;
      const sy = py + Math.cos(a) * s;
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len);
      g.stroke();
    }
  }
  g.restore();
}

export function line(b: Brush, pts: readonly Pt[], colour: string, width: number, alpha = 1): void {
  const { g } = b;
  g.save();
  g.strokeStyle = colour;
  g.globalAlpha = alpha;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const m: Pt = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
    g.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
  }
  const e = pts[pts.length - 1];
  g.lineTo(e[0], e[1]);
  g.stroke();
  g.restore();
}

/** The dark a thing leaves on the table, laid down in a few dry strokes. */
function grounded(b: Brush, x: number, y: number, rx: number, ry = 12): void {
  const { g, rnd } = b;
  for (let i = 0; i < 16; i++) {
    line(b, [[x - rx + rnd() * rx * 0.5, y + (rnd() - 0.5) * ry * 2], [x + rx * (0.4 + rnd() * 0.8), y + (rnd() - 0.5) * ry * 2]], '#1f0a12', 3 + rnd() * 5, 0.16);
  }
  void g;
}

function wall(b: Brush, base: string, light: string, dark: string, lampX: number): void {
  const all = new Path2D();
  all.rect(0, 0, W, H);
  paint(b, all, base, [0, 0, W, H], { light, dark, angle: 0.12, load: 1.3, from: lampX > 0.5 ? 1 : -1 });
}

function table(b: Brush, base: string, light: string, dark: string): void {
  paint(b, outline([[-20, TABLE], [W + 20, TABLE - 4], [W + 20, H + 20], [-20, H + 20]], false), base, [0, TABLE, W, H - TABLE], { light, dark, angle: 0.02, load: 1.5 });
  line(b, [[-10, TABLE + 2], [W / 2, TABLE - 1], [W + 10, TABLE - 3]], light, 5, 0.7);
}

/** The letter: a folded sheet with a few lines of writing, and the envelope it came in with its seal still whole. */
function letter(b: Brush, x: number, y: number, s: number, tilt: number): void {
  const { g } = b;
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.scale(s, s);
  grounded(b, 0, 2, 84, 8);
  paint(b, outline([[-78, -112], [76, -116], [82, 0], [-82, 4]], false), PAPER, [-80, -116, 160, 120], { light: '#fff8e6', dark: '#c9ac84', angle: 0.02 });
  line(b, [[-78, -112], [-4, -46], [76, -116]], '#c3a57c', 4);
  line(b, [[-82, 4], [-22, -58]], '#d6bf98', 3);
  line(b, [[82, 0], [18, -60]], '#d6bf98', 3);
  paint(b, outline([[-24, -62], [-8, -78], [14, -75], [25, -58], [20, -38], [2, -29], [-19, -37]]), WAX, [-26, -80, 54, 54], { light: '#dd4a4e', dark: '#5c0812', angle: 0.9, load: 2 });
  g.strokeStyle = '#6d0b16';
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(0, -54, 14, 13, 0.2, 0, Math.PI * 2);
  g.stroke();
  line(b, [[-14, -66], [-4, -72], [8, -70]], '#f0a19a', 3.5, 0.8);
  g.restore();
}

function curtain(b: Brush, side: -1 | 1, base: string, light: string, dark: string): void {
  const X = (v: number): number => (side < 0 ? v : W - v);
  const body = outline([[X(-30), -20], [X(150), -20], [X(158), 200], [X(112), 430], [X(70), 560], [X(94), 760], [X(120), H + 20], [X(-30), H + 20]]);
  paint(b, body, base, side < 0 ? [0, 0, 170, H] : [W - 170, 0, 170, H], { light, dark, angle: 1.5, load: 2.2, from: side < 0 ? 1 : -1 });
  for (const [a, c] of [[30, 20], [68, 34], [104, 48]]) line(b, [[X(a), -10], [X(a + 8), 220], [X(c), 520], [X(a - 4), H]], dark, 7, 0.5);
  paint(b, outline([[X(-10), 548], [X(84), 540], [X(88), 572], [X(-10), 584]]), '#c99a4a', side < 0 ? [0, 540, 90, 44] : [W - 90, 540, 90, 44], { light: '#f3d48b', dark: '#7c4a1c' });
}

function sprig(b: Brush, x0: number, y0: number, x1: number, y1: number, leaf: string, bloom: string | null): void {
  const { g, rnd } = b;
  const bend: Pt = [(x0 + x1) / 2 + (rnd() - 0.5) * 50, (y0 + y1) / 2];
  line(b, [[x0, y0], bend, [x1, y1]], '#4b5a3a', 4);
  for (let i = 1; i < 7; i++) {
    const t = i / 7;
    const px = (1 - t) ** 2 * x0 + 2 * t * (1 - t) * bend[0] + t * t * x1;
    const py = (1 - t) ** 2 * y0 + 2 * t * (1 - t) * bend[1] + t * t * y1;
    for (const s of [-1, 1]) {
      g.save();
      g.translate(px, py);
      g.rotate(Math.atan2(y1 - y0, x1 - x0) + s * 0.9);
      paint(b, oval(17, 0, 17, 6.5), leaf, [0, -7, 34, 14], { light: '#b9c190', dark: '#2c3a2a', load: 3 });
      g.restore();
    }
  }
  if (bloom) flower(b, x1, y1, 22 + rnd() * 9, bloom);
}

function flower(b: Brush, x: number, y: number, r: number, colour: string): void {
  const { g, rnd } = b;
  paint(b, oval(x, y, r, r * 0.92), colour, [x - r, y - r, r * 2, r * 2], { light: '#fff3e2', dark: '#9c4a52', angle: 0.7, load: 3 });
  g.save();
  g.strokeStyle = '#a65560';
  g.lineWidth = Math.max(1.6, r * 0.08);
  g.globalAlpha = 0.65;
  for (let k = 0; k < 4; k++) {
    const rr = r * (0.8 - k * 0.19);
    const a = rnd() * 6.28;
    g.beginPath();
    g.ellipse(x + (rnd() - 0.5) * r * 0.15, y + (rnd() - 0.5) * r * 0.15, rr, rr * 0.86, 0, a, a + 3.6);
    g.stroke();
  }
  g.restore();
}

function steam(b: Brush, x: number, y: number): void {
  for (const [dx, k] of [[-14, 1], [10, -1]]) {
    line(b, [[x + dx, y], [x + dx + 18 * k, y - 40], [x + dx - 14 * k, y - 84], [x + dx + 10 * k, y - 128]], '#fff1da', 9, 0.16);
    line(b, [[x + dx, y], [x + dx + 15 * k, y - 40], [x + dx - 11 * k, y - 84], [x + dx + 8 * k, y - 118]], '#fff6e6', 3, 0.35);
  }
}

function picture(b: Brush, x: number, y: number, w: number, h: number): void {
  paint(b, outline([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], false), '#a9783c', [x, y, w, h], { light: '#e9c27a', dark: '#4e2a14', load: 2 });
  paint(b, outline([[x + 13, y + 13], [x + w - 13, y + 13], [x + w - 13, y + h - 13], [x + 13, y + h - 13]], false), '#8fa2a0', [x + 13, y + 13, w - 26, h - 26], { light: '#d8dccb', dark: '#4a6060' });
  paint(b, outline([[x + 13, y + h * 0.66], [x + w * 0.4, y + h * 0.5], [x + w - 13, y + h * 0.7], [x + w - 13, y + h - 13], [x + 13, y + h - 13]], false), '#4f6248', [x + 13, y + h * 0.5, w - 26, h * 0.45], { light: '#8d9a62', dark: '#26352c' });
}

function teaRoom(back: Brush, front: Brush): void {
  wall(back, '#4c5a4e', '#8b8f68', '#22302e', 0.2);
  picture(back, 390, 190, 180, 230);
  table(front, '#7a4427', '#c98a4e', '#3a1a14');
  // jar of winter stems
  for (const [x, y] of [[470, 330], [530, 290], [590, 350], [505, 400], [566, 420]] as const) sprig(front, 532, 610, x, y, '#6f7f56', x % 2 ? '#e9d6b4' : null);
  grounded(front, 540, 742, 60);
  paint(front, outline([[492, 600], [576, 600], [584, 640], [578, 738], [490, 738], [484, 640]]), '#8fa6a3', [484, 600, 100, 140], { light: '#e4ecdf', dark: '#3e5759', angle: 1.4, load: 2 });
  // teapot
  grounded(front, 270, 786, 130, 16);
  line(front, [[152, 690], [96, 660], [100, 742], [168, 756]], '#e6d4b2', 17);
  paint(front, outline([[372, 690], [420, 640], [446, 630], [452, 642], [420, 700], [384, 748]]), '#ead9b9', [370, 630, 84, 120], { light: '#fff7e4', dark: '#a98a64', load: 2 });
  paint(front, outline([[176, 640], [270, 616], [362, 640], [394, 706], [366, 778], [270, 794], [172, 778], [146, 706]]), '#efe0c2', [146, 616, 250, 180], { light: '#fffaeb', dark: '#a68762', angle: 1.2, load: 1.6 });
  line(front, [[158, 704], [270, 722], [386, 704]], '#6f8c93', 13, 0.85);
  line(front, [[166, 730], [270, 748], [378, 730]], '#6f8c93', 4, 0.8);
  paint(front, outline([[212, 628], [270, 598], [330, 628], [270, 646]]), '#e8d7b6', [210, 598, 122, 48], { light: '#fff7e4', dark: '#a98a64', load: 2 });
  paint(front, oval(270, 598, 15, 13), '#6f8c93', [255, 585, 30, 26], { load: 3 });
  // cup
  grounded(front, 420, 884, 84);
  paint(front, oval(420, 876, 88, 18), '#e6d5b3', [332, 858, 176, 36], { light: '#fffaeb', dark: '#a68762' });
  line(front, [[476, 812], [516, 806], [508, 850], [468, 856]], '#e6d5b3', 11);
  paint(front, outline([[360, 796], [482, 796], [474, 846], [448, 876], [392, 876], [368, 846]]), '#efe0c2', [360, 796, 124, 82], { light: '#fffaeb', dark: '#a68762', angle: 1.3, load: 2 });
  paint(front, oval(421, 798, 60, 13), '#8a4320', [361, 785, 120, 26], { light: '#d18a45', dark: '#4e1f10' });
  steam(front, 420, 782);
  letter(front, 200, 936, 1.12, -0.1);
}

function soupRoom(back: Brush, front: Brush): void {
  wall(back, '#96602f', '#e0a75a', '#4c2417', 0.5);
  // a shelf of plates
  paint(back, outline([[330, 330], [W, 326], [W, 350], [330, 352]], false), '#5c301b', [330, 326, 390, 28], { light: '#a8693a', dark: '#2c130e' });
  for (const x of [400, 492, 584]) paint(back, oval(x, 278, 44, 48), '#d9cfae', [x - 44, 230, 88, 96], { light: '#fff6dd', dark: '#8f7a58', load: 2 });
  for (const x of [400, 492, 584]) line(back, [[x - 26, 278], [x, 252], [x + 26, 278], [x, 304], [x - 26, 278]], '#6b8790', 4, 0.7);
  // lamp over the table
  line(back, [[262, -10], [262, 80], [262, 172]], '#2a1410', 5);
  paint(back, outline([[214, 172], [310, 172], [372, 262], [152, 262]], false), '#8f1d25', [152, 172, 220, 90], { light: '#e0605a', dark: '#4a0a14', angle: 1.3, load: 2 });
  paint(back, oval(262, 262, 108, 13), '#ffe7a8', [154, 249, 216, 26], { light: '#fff6d2', dark: '#f0b45c' });
  table(front, '#8a5230', '#dca264', '#43200f');
  // the pot
  grounded(front, 300, 792, 176, 18);
  line(front, [[134, 668], [92, 664], [94, 706], [140, 708]], '#701420', 18);
  line(front, [[466, 668], [508, 664], [506, 706], [460, 708]], '#701420', 18);
  paint(front, outline([[130, 624], [470, 624], [474, 700], [452, 776], [380, 798], [220, 798], [148, 776], [126, 700]]), '#a31f2a', [126, 624, 348, 174], { light: '#e8675c', dark: '#4f0a15', angle: 1.35, load: 1.8 });
  paint(front, oval(300, 628, 172, 36), '#c6b18c', [128, 592, 344, 72], { light: '#fff1d0', dark: '#7c5f42' });
  paint(front, oval(300, 630, 154, 27), '#d07b2d', [146, 603, 308, 54], { light: '#f7bd62', dark: '#8d3f16', load: 2 });
  for (const [x, y] of [[230, 628], [292, 640], [356, 624], [318, 616], [260, 616]] as const) paint(front, oval(x, y, 11, 5), '#6f7f3a', [x - 11, y - 5, 22, 10], { load: 3 });
  line(front, [[386, 626], [446, 540], [494, 474]], '#caa56a', 13);
  steam(front, 250, 590);
  steam(front, 330, 600);
  // two bowls, because he hopes someone is coming
  for (const [x, y] of [[560, 834], [196, 912]] as const) {
    grounded(front, x, y + 34, 86);
    paint(front, outline([[x - 84, y - 26], [x + 84, y - 26], [x + 66, y + 22], [x + 30, y + 38], [x - 30, y + 38], [x - 66, y + 22]]), '#e9dabb', [x - 84, y - 26, 168, 66], { light: '#fffaeb', dark: '#9c7d5a', angle: 1.3, load: 2 });
    paint(front, oval(x, y - 25, 82, 17), '#c4ab84', [x - 82, y - 42, 164, 34], { light: '#fff3d6', dark: '#7c5f42' });
  }
  letter(front, 420, 950, 1.1, 0.07);
}

function cakeRoom(back: Brush, front: Brush): void {
  wall(back, '#5a4660', '#a77d83', '#2a1e36', 0.5);
  // bunting
  line(back, [[-10, 150], [180, 236], [370, 256], [560, 230], [W + 10, 140]], '#e9d6b4', 4);
  const cols = ['#c5404a', '#e7c069', '#7f9b98', '#e9d6b4', '#b4596a', '#e7c069', '#c5404a', '#7f9b98'];
  cols.forEach((c, i) => {
    const t = (i + 0.5) / cols.length;
    const x = t * W;
    const y = 146 + Math.sin(t * Math.PI) * 108;
    paint(back, outline([[x - 32, y - 2], [x + 32, y + 1], [x + 2, y + 74]], false), c, [x - 32, y, 64, 74], { angle: 1.3, load: 3 });
  });
  table(front, '#d9c6a4', '#fff2d3', '#957453');
  // cake
  grounded(front, 350, 846, 200, 16);
  paint(front, oval(350, 838, 206, 30), '#8fa6a3', [144, 808, 412, 60], { light: '#e4ecdf', dark: '#46605f' });
  paint(front, outline([[196, 664], [504, 664], [508, 740], [504, 828], [350, 846], [196, 828], [192, 740]]), '#f0dcc0', [192, 664, 316, 180], { light: '#fff8ea', dark: '#b58a6a', angle: 1.4, load: 1.6 });
  line(front, [[196, 752], [350, 772], [504, 752]], '#b03442', 14, 0.9);
  paint(front, oval(350, 664, 156, 32), '#fbeed8', [194, 632, 312, 64], { light: '#fffaf0', dark: '#d2ae90' });
  for (let i = 0; i < 9; i++) {
    const x = 206 + i * 36;
    const y = 676 + Math.sin((i / 8) * Math.PI) * 22;
    paint(front, outline([[x - 19, y - 14], [x + 19, y - 14], [x + 15, y + 22], [x, y + 34 + (i % 3) * 9], [x - 15, y + 22]]), '#fdf2de', [x - 19, y - 14, 38, 60], { light: '#ffffff', dark: '#d8b596', angle: 1.4, load: 2 });
  }
  for (let i = 0; i < 7; i++) {
    const x = 236 + i * 38;
    const y = 660 - Math.sin((i / 6) * Math.PI) * 16 + (i % 2) * 12;
    line(front, [[x, y], [x, y - 40], [x, y - 82]], i % 2 ? '#c5404a' : '#7f9b98', 10);
    paint(front, oval(x, y - 106, 20, 28), '#f5a94a', [x - 20, y - 134, 40, 56], { light: '#ffd889', dark: '#e07a2c', angle: 1.5, load: 2 });
    paint(front, outline([[x, y - 134], [x + 9, y - 104], [x, y - 86], [x - 9, y - 104]]), '#fff3c4', [x - 9, y - 134, 18, 48], { light: '#ffffff', dark: '#ffd27a' });
  }
  // present
  grounded(front, 600, 922, 90);
  paint(front, outline([[528, 800], [684, 796], [688, 920], [526, 924]], false), '#7f9b98', [526, 796, 162, 128], { light: '#d5dfd2', dark: '#3d5656', load: 1.8 });
  line(front, [[606, 798], [606, 860], [607, 922]], '#c5404a', 20);
  line(front, [[606, 798], [560, 752], [548, 786], [606, 798], [656, 750], [668, 784], [606, 798]], '#c5404a', 12);
  letter(front, 196, 962, 1.16, -0.08);
}

function chairRoom(back: Brush, front: Brush): void {
  wall(back, '#7a2b34', '#c76a55', '#3a0f1c', 0.8);
  picture(back, 120, 170, 190, 150);
  paint(back, outline([[-10, 700], [W + 10, 700], [W + 10, H], [-10, H]], false), '#50251f', [0, 700, W, 300], { light: '#9a5a3a', dark: '#26100f' });
  // standing lamp
  line(front, [[588, 1000], [588, 700], [590, 330]], '#3a2018', 11);
  paint(front, outline([[538, 178], [642, 178], [700, 344], [480, 344]], false), '#f0c777', [480, 178, 220, 166], { light: '#fff0b8', dark: '#cf8436', angle: 1.35, load: 2 });
  line(front, [[482, 343], [590, 350], [699, 343]], '#a86428', 7);
  // armchair
  paint(front, outline([[120, 470], [180, 372], [320, 342], [450, 376], [506, 480], [512, 760], [500, 900], [112, 900], [104, 740]]), '#56684f', [104, 342, 408, 558], { light: '#a9b07a', dark: '#26352c', angle: 1.3, load: 1.5, from: 1 });
  for (const [x, y] of [[232, 470], [320, 456], [408, 474], [276, 556], [364, 554]] as const) paint(front, oval(x, y, 9, 8), '#2f4033', [x - 9, y - 8, 18, 16], { load: 3 });
  paint(front, outline([[150, 742], [310, 716], [474, 742], [490, 806], [310, 832], [136, 806]]), '#6c7f5e', [136, 716, 354, 116], { light: '#bcc18c', dark: '#34463a', load: 1.6, from: 1 });
  for (const s of [-1, 1]) {
    const x = 312 + s * 212;
    paint(front, outline([[x - 52, 660], [x, 628], [x + 52, 660], [x + 54, 800], [x + 46, 970], [x - 46, 970], [x - 54, 800]]), '#5d7056', [x - 54, 628, 108, 342], { light: '#b3b983', dark: '#28382e', angle: 1.45, load: 1.8, from: 1 });
  }
  paint(front, outline([[150, 836], [474, 836], [476, 960], [148, 960]]), '#4c5e47', [148, 836, 328, 124], { light: '#8f9a68', dark: '#24322a', load: 1.4, from: 1 });
  // the cat, asleep
  paint(front, outline([[196, 756], [226, 698], [300, 676], [376, 692], [416, 738], [408, 782], [330, 800], [230, 796]]), '#d39a5a', [196, 676, 220, 124], { light: '#f7d59c', dark: '#7d4620', angle: 0.4, load: 2, from: 1 });
  line(front, [[404, 764], [350, 806], [262, 806], [214, 784]], '#c08345', 26);
  for (const [x, y] of [[276, 694], [308, 690], [340, 696]] as const) line(front, [[x, y], [x + 7, y + 24], [x + 4, y + 46]], '#94592c', 7, 0.8);
  paint(front, outline([[196, 742], [212, 712], [250, 706], [282, 722], [288, 756], [262, 782], [218, 778]]), '#dda766', [196, 706, 92, 76], { light: '#fbe0ac', dark: '#8d5327', load: 3, from: 1 });
  paint(front, outline([[206, 726], [208, 686], [232, 710]], false), '#c98d4e', [204, 686, 30, 40], { load: 3 });
  paint(front, outline([[250, 708], [274, 688], [276, 724]], false), '#c98d4e', [250, 688, 28, 36], { load: 3 });
  line(front, [[214, 746], [222, 752], [231, 747]], '#5a2f17', 3.5);
  line(front, [[250, 748], [258, 754], [267, 749]], '#5a2f17', 3.5);
  paint(front, oval(241, 761, 5, 4), '#8d3f35', [236, 757, 10, 8], { load: 4 });
  letter(front, 524, 652, 0.98, 0.05);
}

function flowerRoom(back: Brush, front: Brush): void {
  wall(back, '#b97c74', '#f0c3a3', '#6a3440', 0.5);
  // little lights on a string
  for (const [y, sag] of [[90, 90], [190, 120]] as const) {
    line(back, [[-10, y], [W * 0.3, y + sag * 0.8], [W * 0.5, y + sag], [W * 0.7, y + sag * 0.8], [W + 10, y]], '#5a2a30', 4);
    for (let i = 0; i < 9; i++) {
      const t = (i + 0.5) / 9;
      const x = t * W;
      const ly = y + Math.sin(t * Math.PI) * sag * 0.86 + 14;
      paint(back, oval(x, ly, 21, 22), '#f3b868', [x - 21, ly - 22, 42, 44], { light: '#ffe0a0', dark: '#e59a50', load: 2 });
      paint(back, oval(x, ly, 9, 11), '#fff6d6', [x - 9, ly - 11, 18, 22], { load: 2 });
    }
  }
  table(front, '#efe2cb', '#fffaf0', '#b9967a');
  // vase and flowers
  const heads: Array<[number, number, number, string]> = [
    [232, 470, 50, '#f3ddcb'], [330, 402, 58, '#fbf0e2'], [432, 452, 54, '#e8b7a8'], [276, 548, 54, '#e3a49a'], [384, 540, 62, '#fbf0e2'], [476, 556, 46, '#f3ddcb'], [196, 570, 42, '#fbf0e2'], [330, 616, 48, '#efc9b8'],
  ];
  for (const [x, y] of [[130, 420], [190, 340], [300, 280], [420, 300], [520, 380], [566, 480], [130, 540], [548, 600]] as const) sprig(front, 340, 640, x, y, '#6f7f56', null);
  heads.forEach(([x, y, r, c]) => flower(front, x, y, r, c));
  grounded(front, 340, 858, 100);
  paint(front, outline([[282, 646], [398, 646], [386, 690], [424, 772], [396, 856], [284, 856], [256, 772], [294, 690]]), '#7f9b98', [256, 646, 168, 210], { light: '#e4ecdf', dark: '#3e5759', angle: 1.4, load: 2 });
  // two glasses
  for (const x of [540, 624]) {
    grounded(front, x, 868, 36, 7);
    line(front, [[x, 760], [x, 820], [x, 862]], '#f6ead2', 5, 0.85);
    paint(front, oval(x, 866, 30, 7), '#e5d3b4', [x - 30, 859, 60, 14], { load: 3 });
    paint(front, outline([[x - 27, 640], [x + 27, 640], [x + 24, 720], [x, 768], [x - 24, 720]]), '#edc987', [x - 27, 640, 54, 128], { light: '#fff3cf', dark: '#c98d4e', angle: 1.4, load: 2.4 });
    line(front, [[x - 14, 656], [x - 15, 690], [x - 10, 722]], '#fffaf0', 5, 0.8);
  }
  letter(front, 190, 950, 1.24, -0.07);
}

const ROOMS = [teaRoom, soupRoom, cakeRoom, chairRoom, flowerRoom] as const;
const DRAPES: ReadonlyArray<readonly [string, string, string]> = [
  ['#c9a45f', '#f3dc9c', '#7a5226'],
  ['#6f2430', '#b4545a', '#34101a'],
  ['#d8c4a0', '#fff1d0', '#8f7050'],
  ['#c98f4a', '#f3cf87', '#6f3f1c'],
  ['#efe0ca', '#fffaf0', '#b08d74'],
];

export interface Room {
  back: Texture;
  front: Texture;
  drapes: Texture;
}

export function paintRoom(i: number): Room {
  const back = sheet(300 + i);
  const front = sheet(400 + i);
  const drapes = sheet(500 + i);
  ROOMS[i % ROOMS.length](back, front);
  curtain(drapes, -1, ...DRAPES[i % DRAPES.length]);
  curtain(drapes, 1, ...DRAPES[i % DRAPES.length]);
  const tex = (s: { c: HTMLCanvasElement }): Texture => plain(new CanvasTexture(s.c), 8);
  return { back: tex(back), front: tex(front), drapes: tex(drapes) };
}

/** A bare winter tree, painted branch by branch. */
export function treeTexture(): Texture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 1024;
  const b: Brush = { g: c.getContext('2d') as G, rnd: mulberry32(64) };
  const grow = (x: number, y: number, a: number, len: number, w: number, depth: number): void => {
    const bend = a + (b.rnd() - 0.5) * 0.34;
    const mx = x + Math.cos(a) * len * 0.5;
    const my = y + Math.sin(a) * len * 0.5;
    const ex = mx + Math.cos(bend) * len * 0.5;
    const ey = my + Math.sin(bend) * len * 0.5;
    line(b, [[x, y], [mx, my], [ex, ey]], '#3a2a33', w);
    line(b, [[x - w * 0.2, y], [mx - w * 0.2, my], [ex - w * 0.2, ey]], '#7a6468', w * 0.28, 0.6);
    if (w > 7) line(b, [[mx - w * 0.3, my - w * 0.1], [ex - w * 0.3, ey - w * 0.1]], '#f2ece6', w * 0.22, 0.75);
    if (depth <= 0 || w < 1.1) return;
    const n = depth > 4 ? 2 : 2 + (b.rnd() > 0.55 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const spread = 0.3 + b.rnd() * 0.42;
      grow(ex, ey, bend + (i === 0 ? -spread : i === 1 ? spread : (b.rnd() - 0.5) * 0.3) - Math.cos(bend) * 0.06, len * (0.72 + b.rnd() * 0.14), w * 0.64, depth - 1);
    }
  };
  grow(384, 1030, -Math.PI / 2, 226, 34, 7);
  return plain(new CanvasTexture(c));
}
