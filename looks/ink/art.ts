import { fillPoly, Hand, roundRect, seal, xf, type Art, type Item, type P } from './pencraft';

const add = (items: Item[], cls: string, d: string): void => {
  if (d) items.push({ cls, d });
};

/** A dip-pen nib, tip at `tip`, leaning by `rot` degrees. Optionally with the holder running off to the upper right. */
function nib(h: Hand, tip: P, rot: number, scale: number, holder: number): { items: Item[]; hit: P } {
  const items: Item[] = [];
  const base = (pts: P[]): P[] => xf(pts.map(([x, y]) => [x - 120, y - 322] as P), { rot, scale, move: tip });
  const left: P[] = [[120, 322], [101, 268], [82, 210], [66, 152], [62, 108], [74, 70], [120, 50]];
  const right: P[] = [[120, 50], [166, 70], [178, 108], [174, 152], [158, 210], [139, 268], [120, 322]];
  const outline = base([...left, ...right.slice(1)]);
  const dense = h.dense(outline, false, 5);
  items.push({ cls: 'paperfill', d: h.curve(outline) + 'Z' });
  // shade down the right half
  const half = dense.filter((_, i) => i > dense.length / 2 - 2);
  const spine = base([[122, 322], [123, 200], [122, 60]]);
  items.push({ cls: 'h', d: h.hatch([...half, ...spine.reverse()], 58, 5.5 * scale + 1.5) });
  add(items, 'k', h.curve(outline));
  add(items, 'm', h.curve(base([[118, 54], [86, 62], [68, 92]])));
  // the slit, the breather hole and the two engraved lines running to it
  add(items, 'm', h.line(base([[120, 168]])[0], base([[120, 318]])[0], { bow: 0.006 }));
  const hole = base([[120, 150]])[0];
  add(items, 'm', h.ellipse(hole[0], hole[1], 10 * scale, 12 * scale, { rot: (rot * Math.PI) / 180 }));
  add(items, 'm', h.curve(base([[84, 86], [100, 120], [112, 140]])));
  add(items, 'm', h.curve(base([[156, 86], [140, 120], [128, 140]])));
  add(items, 'm', h.curve(base([[78, 190], [98, 182], [118, 200]])));
  const top = base([[84, 54], [158, 54]]);
  if (holder > 0) {
    const dir = xf([[0, -1]], { rot })[0];
    const end: P[] = [[top[0][0] + dir[0] * holder, top[0][1] + dir[1] * holder], [top[1][0] + dir[0] * holder * 1.02, top[1][1] + dir[1] * holder * 1.02]];
    items.push({ cls: 'paperfill', d: `M${top[0][0].toFixed(1)} ${top[0][1].toFixed(1)}L${end[0][0].toFixed(1)} ${end[0][1].toFixed(1)}L${end[1][0].toFixed(1)} ${end[1][1].toFixed(1)}L${top[1][0].toFixed(1)} ${top[1][1].toFixed(1)}Z` });
    add(items, 'k', h.line(top[0], end[0], { bow: 0.004 }));
    add(items, 'k', h.line(top[1], end[1], { bow: 0.004 }));
    const band: P[] = [top[0], top[1], [top[1][0] + dir[0] * 36, top[1][1] + dir[1] * 36], [top[0][0] + dir[0] * 36, top[0][1] + dir[1] * 36]];
    add(items, 'k', h.line(band[3], band[2], { bow: 0.02 }));
    add(items, 'h', h.hatch(band, rot + 90, 4.2));
    const grain: P[] = [end[0], end[1], [end[1][0] - dir[0] * (holder - 60), end[1][1] - dir[1] * (holder - 60)], [end[0][0] - dir[0] * (holder - 60), end[0][1] - dir[1] * (holder - 60)]];
    add(items, 'h', h.hatch([grain[0], [grain[0][0] * 0.4 + grain[1][0] * 0.6, grain[0][1] * 0.4 + grain[1][1] * 0.6], grain[2], grain[3]], rot - 4, 11));
  }
  return { items, hit: tip };
}

/** Cursive-looking handwriting: words of humps and a few tall loops. */
function writing(h: Hand, x0: number, x1: number, y: number): string {
  let d = '';
  let x = x0;
  while (x < x1) {
    const pts: P[] = [[x, y + 1]];
    const letters = Math.round(h.range(2, 5));
    for (let i = 0; i < letters && x < x1; i++) {
      const w = h.range(6.5, 9);
      const tall = h.r() < 0.13;
      const amp = tall ? h.range(11, 14) : h.range(3.5, 5.5);
      pts.push([x + w * 0.25, y - amp * 0.85], [x + w * 0.5, y - amp], [x + w * 0.75, y - amp * 0.7], [x + w, y + h.range(-0.5, 1.2)]);
      x += w;
    }
    d += h.curve(pts);
    x += h.range(9, 14);
  }
  return d;
}

export function heroEnvelope(initial: string): Art {
  const h = new Hand(11);
  const items: Item[] = [];
  const TL: P = [58, 176];
  const TR: P = [612, 130];
  const BR: P = [636, 436];
  const BL: P = [84, 484];
  const apex: P = [352, 336];
  const footL: P = [236, 276];
  const footR: P = [452, 258];
  // ground shadow: a hatched slab under the envelope
  add(items, 'h', h.hatch([[BL[0] + 14, BL[1] + 6], [BR[0] + 6, BR[1] + 6], [BR[0] + 40, BR[1] + 40], [BL[0] + 30, BL[1] + 46]], 38, 7));
  add(items, 'h', h.hatch([[BR[0] - 4, BR[1] - 6], [BR[0] + 22, BR[1] - 4], [BR[0] + 40, BR[1] + 40], [BR[0] + 6, BR[1] + 6]], 80, 5));
  items.push({ cls: 'paperfill', d: fillPoly([TL, TR, BR, BL]) });
  // the body, drawn as four separate strokes so the corners overshoot
  add(items, 'k', h.poly([TL, TR, BR, BL], true, { over: 1.6 }));
  add(items, 'm', h.poly([[TL[0] + 4, TL[1] + 5], [TR[0] - 3, TR[1] + 6], [BR[0] - 4, BR[1] - 4], [BL[0] + 5, BL[1] - 5]], true, { over: 1.2, bow: 0.008 }));
  // the flap and the two side folds
  add(items, 'k', h.poly([TL, apex, TR], false, { over: 1.4 }));
  add(items, 'm', h.poly([[TL[0] + 6, TL[1] + 8], [apex[0] - 3, apex[1] - 14], [TR[0] - 6, TR[1] + 8]], false, { over: 1, bow: 0.01 }));
  add(items, 'm', h.line(BL, footL, { over: 1.4 }));
  add(items, 'm', h.line(BR, footR, { over: 1.4 }));
  // shade on the flap, and under it
  add(items, 'h', h.hatch([[TL[0] + 24, TL[1] + 10], [apex[0] - 20, apex[1] - 40], [apex[0] - 8, apex[1] - 70], [TL[0] + 150, TL[1] + 10]], 35, 9));
  add(items, 'h', h.hatch([[apex[0] + 40, apex[1] + 6], [footR[0] + 24, footR[1] + 14], [BR[0] - 24, BR[1] - 20], [apex[0] + 110, apex[1] + 100]], 62, 8.5));
  add(items, 'h', h.hatch([[BL[0] + 24, BL[1] - 14], [footL[0] + 6, footL[1] + 40], [footL[0] + 80, BL[1] - 24]], 66, 8.5));
  add(items, 'h2', h.hatch([[TL[0] + 20, TL[1] + 40], [footL[0] - 30, footL[1] + 4], [footL[0] - 60, footL[1] + 60], [TL[0] + 20, TL[1] + 130]], 62, 15));
  // the wax: poured at the point of the flap, dripping a little
  const sealItems = seal(h, apex[0], apex[1] + 4, 66, initial, { start: 0 });
  items.push(...sealItems);
  items.push({ cls: 'wax', d: `M${apex[0] + 22} ${apex[1] + 62}C${apex[0] + 20} ${apex[1] + 80} ${apex[0] + 16} ${apex[1] + 92} ${apex[0] + 24} ${apex[1] + 96}C${apex[0] + 34} ${apex[1] + 90} ${apex[0] + 30} ${apex[1] + 78} ${apex[0] + 30} ${apex[1] + 62}Z` });
  add(items, 'm', h.curve([[apex[0] + 22, apex[1] + 62], [apex[0] + 20, apex[1] + 82], [apex[0] + 25, apex[1] + 96], [apex[0] + 31, apex[1] + 80], [apex[0] + 30, apex[1] + 62]]));
  return { w: 680, h: 560, items, anchors: {} };
}

export function heroNib(): Art {
  const h = new Hand(7);
  const tip: P = [70, 424];
  const n = nib(h, tip, 17, 1.1, 105);
  const items = n.items;
  // a drop at the tip where the line begins
  items.push({ cls: 'ink', d: `M${tip[0] - 2} ${tip[1] + 2}C${tip[0] - 5} ${tip[1] - 6} ${tip[0] + 3} ${tip[1] - 6} ${tip[0] + 2} ${tip[1] + 2}Z` });
  return { w: 300, h: 440, items, anchors: { out: [tip[0], tip[1] + 1] } };
}

export function stepWrite(): Art {
  const h = new Hand(23);
  const items: Item[] = [];
  const A: P = [66, 52];
  const B: P = [292, 38];
  const C: P = [310, 294];
  const D: P = [82, 310];
  const inP: P = [A[0] + (B[0] - A[0]) * 0.3, A[1] + (B[1] - A[1]) * 0.3];
  const outP: P = [D[0] + (C[0] - D[0]) * 0.55, D[1] + (C[1] - D[1]) * 0.55];
  add(items, 'h', h.hatch([[D[0] + 10, D[1] + 6], [C[0] + 4, C[1] + 6], [C[0] + 26, C[1] + 26], [D[0] + 24, D[1] + 28]], 20, 6.5));
  add(items, 'h', h.hatch([[C[0] - 2, C[1]], [C[0] + 4, C[1] + 6], [B[0] + 22, B[1] + 14], [B[0] + 2, B[1] + 4]], 80, 5));
  items.push({ cls: 'paperfill', d: fillPoly([A, B, C, D]) });
  add(items, 'k', h.line(A, B, { exact: true, over: 1.5 }) + h.line(B, C, { over: 1.5 }) + h.line(C, D, { over: 1.5 }) + h.line(D, A, { over: 1.5 }));
  // lines of handwriting, the last one unfinished
  const rows = 6;
  for (let i = 0; i < rows; i++) {
    const y = 98 + i * 33;
    add(items, 'm', writing(h, 98 + h.range(-3, 4), i === rows - 1 ? 164 : 270 - h.range(0, 30), y + i * -1.2));
  }
  const n = nib(h, [176, 258], 38, 0.62, 150);
  items.push(...n.items);
  items.push({ cls: 'ink', d: 'M168 262C165 255 174 253 173 261Z' });
  return { w: 440, h: 340, items, anchors: { in: inP, out: outP } };
}

export function stepSeal(initial: string): Art {
  const h = new Hand(31);
  const items: Item[] = [];
  // ground
  add(items, 'h', h.hatch([[40, 338], [470, 338], [500, 354], [20, 354]], 5, 6.5));
  // the candle
  items.push({ cls: 'paperfill', d: 'M120 284L180 284L184 336L116 336Z' });
  add(items, 'k', h.line([120, 284], [116, 336]) + h.line([180, 284], [184, 336]) + h.curve([[116, 336], [150, 342], [184, 336]]));
  add(items, 'k', h.ellipse(150, 284, 30, 7, { start: 1.2 }));
  add(items, 'h', h.hatch([[162, 290], [182, 288], [184, 336], [165, 340]], 84, 4.5));
  add(items, 'm', h.curve([[128, 288], [127, 306], [131, 312], [134, 296]]));
  add(items, 'm', h.line([150, 280], [151, 262], { bow: 0.05 }));
  // the flame
  const flame: P[] = [[150, 270], [133, 257], [128, 242], [137, 229], [146, 220], [153, 212], [158, 224], [168, 236], [172, 250], [165, 263]];
  items.push({ cls: 'paperfill', d: h.curve(flame, true) });
  add(items, 'k', h.curve([...flame, flame[0]]));
  add(items, 'm', h.curve([[150, 264], [143, 255], [146, 243], [152, 236], [158, 250], [154, 261], [150, 264]]));
  add(items, 'h', h.hatch([[138, 240], [150, 232], [150, 266], [136, 256]], 60, 4.5));
  for (const [p, q] of [[[118, 236], [106, 230]], [[182, 240], [196, 232]], [[170, 218], [180, 206]]] as [P, P][]) add(items, 'm', h.line(p, q, { bow: 0.05 }));
  // the spoon: a short handle, ending in the first pen point
  const handle: P[] = [[206, 150], [312, 100], [318, 122], [212, 176]];
  items.push({ cls: 'paperfill', d: fillPoly(handle) });
  add(items, 'k', h.line(handle[0], handle[1], { bow: 0.004 }) + h.line(handle[3], handle[2], { bow: 0.004 }) + h.curve([[312, 100], [323, 109], [318, 122]]));
  add(items, 'h', h.hatch([handle[0], [handle[0][0] + 50, handle[0][1] - 22], [handle[3][0] + 50, handle[3][1] - 22], handle[3]], 78, 8, { trim: 3 }));
  const bowl: P[] = [[84, 160], [110, 194], [150, 206], [192, 196], [214, 164]];
  items.push({ cls: 'paperfill', d: h.curve([...bowl, [190, 138], [150, 134], [108, 138]], true) });
  add(items, 'k', h.curve(bowl));
  add(items, 'k', h.ellipse(150, 160, 66, 23, { start: 4.2, rot: -0.06 }));
  add(items, 'h', h.hatch(h.dense([[104, 190], [150, 205], [192, 196], [208, 172], [180, 184], [140, 190]], true, 4), 40, 5.2));
  items.push({ cls: 'wax', d: h.curve(h.blob(150, 163, 50, 0.05, 10, 0.28), true) });
  add(items, 'hl', h.curve([[116, 160], [130, 156], [150, 155]]));
  items.push({ cls: 'wax', d: 'M104 190C101 204 97 212 104 218C113 214 111 202 108 190Z' });
  items.push({ cls: 'wax', d: 'M97 238C93 248 91 256 98 262C107 256 104 246 99 238Z' });
  add(items, 'm', h.curve([[97, 238], [93, 250], [98, 262], [105, 250], [99, 238]]));
  // the stamp, standing on its own beside the seal it pressed
  const X = (x: number): number => x + 150;
  items.push({ cls: 'paperfill', d: `M${X(190)} 150a32 28 0 1 0 64 0a32 28 0 1 0 -64 0Z` });
  add(items, 'k', h.ellipse(X(222), 150, 32, 28, { start: 0.3 }));
  add(items, 'h', h.hatch(h.dense([[X(228), 124], [X(252), 146], [X(242), 170], [X(222), 178], [X(238), 158]], true, 4), 50, 5));
  items.push({ cls: 'paperfill', d: `M${X(206)} 176L${X(238)} 176L${X(240)} 262L${X(204)} 262Z` });
  add(items, 'k', h.line([X(208), 176], [X(205), 262], { bow: 0.01 }) + h.line([X(236), 176], [X(240), 262], { bow: 0.01 }));
  add(items, 'h', h.hatch([[X(224), 180], [X(238), 180], [X(240), 262], [X(224), 262]], 84, 4));
  items.push({ cls: 'paperfill', d: `M${X(182)} 262L${X(262)} 262L${X(266)} 292L${X(178)} 292Z` });
  add(items, 'k', h.poly([[X(182), 262], [X(262), 262], [X(266), 292], [X(178), 292]], true, { over: 1.4 }));
  add(items, 'h', h.hatch([[X(234), 264], [X(263), 264], [X(265), 291], [X(230), 291]], 70, 4));
  // the pressed seal at its foot
  const pool = seal(h, X(222), 326, 50, initial, { squash: 0.34 });
  items.push(...pool);
  return { w: 520, h: 372, items, anchors: { in: [320, 112], out: [150, 342] } };
}

export function stepSend(): Art {
  const h = new Hand(41);
  const items: Item[] = [];
  add(items, 'h', h.hatch([[60, 392], [250, 392], [290, 408], [30, 408]], 6, 6));
  // plinth
  items.push({ cls: 'paperfill', d: 'M76 354L224 354L232 380L68 380Z' });
  add(items, 'k', h.poly([[76, 354], [224, 354], [232, 380], [68, 380]], true, { over: 1.6 }));
  add(items, 'h', h.hatch([[192, 356], [226, 356], [231, 379], [188, 379]], 72, 4.5));
  // the body of the box
  const bodyL: P[] = [[90, 136], [88, 250], [87, 354]];
  const bodyR: P[] = [[210, 136], [212, 250], [214, 354]];
  items.push({ cls: 'paperfill', d: 'M90 136L210 136L214 354L87 354Z' });
  add(items, 'k', h.curve(bodyL) + h.curve(bodyR));
  add(items, 'h', h.hatch([[184, 150], [211, 148], [213, 352], [188, 352]], 90, 6.4));
  add(items, 'h', h.hatch([[201, 150], [211, 148], [213, 352], [204, 352]], 92, 3.4));
  // the cap
  const dome: P[] = [[90, 136], [97, 98], [122, 70], [150, 62], [178, 70], [203, 98], [210, 136]];
  items.push({ cls: 'paperfill', d: h.curve(dome) + 'Z' });
  add(items, 'k', h.curve(dome, false));
  add(items, 'k', h.curve([[82, 138], [112, 154], [150, 158], [188, 154], [218, 138]]));
  add(items, 'k', h.curve([[90, 136], [120, 144], [150, 146], [180, 144], [210, 136]]));
  add(items, 'h', h.hatch(h.dense([[180, 72], [202, 98], [209, 134], [180, 142], [186, 104]], true, 4), 70, 4.6));
  add(items, 'k', h.ellipse(150, 52, 11, 8, { start: 0 }) + h.line([150, 60], [150, 64], { exact: true, exactEnd: true }));
  // the slot, with a letter going in
  add(items, 'k', h.poly([[112, 176], [190, 176], [192, 192], [110, 192]], true, { over: 1.4 }));
  add(items, 'ink', h.curve([[113, 178], [189, 178], [190, 190], [112, 190]], true));
  const env: P[] = [[118, 182], [192, 172], [200, 120], [124, 130]];
  items.push({ cls: 'paperfill', d: fillPoly(env) });
  add(items, 'k', h.poly(env, true, { over: 1.4 }));
  add(items, 'm', h.poly([env[3], [160, 156], env[2]], false, { over: 1.2 }));
  items.push({ cls: 'wax', d: h.curve(h.blob(160, 158, 11, 0.12, 8), true) });
  add(items, 'k', h.ellipse(160, 158, 11, 11, { start: 0.5, wobble: 0.04 }));
  // the door
  const door: P[] = [[112, 346], [112, 232], [118, 214], [132, 204], [150, 200], [168, 204], [182, 214], [188, 232], [188, 346]];
  add(items, 'k', h.curve(door));
  add(items, 'm', h.curve(door.map(([x, y]) => [x + (x < 150 ? 5 : -5), y + (y < 340 ? 6 : 0)] as P)));
  add(items, 'h', h.hatch([[150, 240], [182, 236], [182, 344], [150, 344]], 86, 8));
  add(items, 'm', h.ellipse(174, 276, 4, 4, {}));
  return { w: 300, h: 420, items, anchors: { in: [150, 44], out: [150, 392] } };
}

export function stepTap(initial: string): Art {
  const h = new Hand(53);
  const items: Item[] = [];
  const cx = 150;
  const cy = 158;
  add(items, 'h', h.hatch([[90, 232], [226, 232], [262, 252], [66, 252]], 7, 6));
  items.push(...seal(h, cx, cy, 78, initial, { start: 0 }));
  // the chip underneath: a coil, as an x-ray in paper colour
  const coil: P[] = [];
  for (let i = 0; i < 4; i++) {
    const r = 44 - i * 9;
    coil.push([cx - r * 0.7, cy - r * 0.55 + 6], [cx + r * 0.7, cy - r * 0.55 + 6], [cx + r * 0.7, cy + r * 0.6 + 6], [cx - r * 0.55 - 1, cy + r * 0.6 + 6]);
  }
  items.push({ cls: 'hl', d: h.curve(coil.slice(0, 15)) });
  for (let k = 0; k < 3; k++) {
    const r = 128 + k * 34;
    const pts: P[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = (-42 + (84 * i) / 8) * (Math.PI / 180);
      const rr = r * (1 + h.range(-0.012, 0.012));
      pts.push([cx + 14 + rr * Math.cos(a), cy + rr * Math.sin(a)]);
    }
    add(items, 'm', h.curve(pts));
  }
  return { w: 380, h: 280, items, anchors: { in: [cx, cy - 78], out: [cx, 252] } };
}

/** One loose, slightly overlapping rounded line instead of four straight strokes. */
function loose(h: Hand, pts: P[]): string {
  const n = pts.length;
  const k = Math.floor(h.range(0, n));
  const ring = [...pts.slice(k), ...pts.slice(0, k)];
  const tail = ring.slice(0, 3).map(([x, y]) => [x + h.range(0.8, 2), y + h.range(0.8, 2)] as P);
  return h.curve([...ring, ...tail]);
}

export function tapPhone(): Art {
  const h = new Hand(61);
  const items: Item[] = [];
  const body = roundRect(14, 12, 172, 376, 30, 6);
  items.push({ cls: 'paperfill', d: h.curve(body, true) });
  add(items, 'k', loose(h, body));
  add(items, 'm', loose(h, roundRect(30, 50, 140, 300, 8, 4)));
  add(items, 'h', h.hatch([[174, 56], [186, 46], [186, 366], [174, 346]], 84, 4.2));
  add(items, 'm', h.line([82, 32], [116, 32], { bow: 0.02 }));
  add(items, 'm', h.ellipse(146, 32, 4, 4, {}));
  add(items, 'k', h.line([190, 110], [190, 150], { bow: 0.02 }));
  add(items, 'm', h.line([92, 372], [108, 372], { bow: 0.02 }));
  return { w: 200, h: 400, items, anchors: {} };
}

/** A letter sliding out of an opened envelope: what the phone shows once the seal is tapped. */
export function tapOpened(initial: string): Art {
  const h = new Hand(73);
  const items: Item[] = [];
  items.push({ cls: 'paperfill', d: fillPoly([[10, 62], [60, 20], [110, 62]]) });
  add(items, 'm', h.poly([[10, 62], [60, 20], [110, 62]], false, { over: 1 }));
  items.push({ cls: 'paperfill', d: fillPoly([[28, 54], [94, 48], [98, 6], [32, 12]]) });
  add(items, 'k', h.poly([[28, 54], [94, 48], [98, 6], [32, 12]], true, { over: 1.2 }));
  for (let i = 0; i < 3; i++) add(items, 'm', h.line([40, 24 + i * 9], [86 - i * 6, 22 + i * 9], { bow: 0.04 }));
  items.push({ cls: 'paperfill', d: fillPoly([[8, 60], [112, 60], [114, 112], [6, 112]]) });
  add(items, 'k', h.poly([[8, 60], [112, 60], [114, 112], [6, 112]], true, { over: 1.4 }));
  add(items, 'm', h.poly([[8, 62], [60, 94], [112, 62]], false, { over: 1 }));
  add(items, 'h', h.hatch([[10, 100], [58, 96], [58, 111], [8, 111]], 20, 4.5));
  items.push(...seal(h, 60, 92, 9, initial.slice(0, 1)).slice(0, 2));
  return { w: 120, h: 120, items, anchors: {} };
}

export function tapSeal(initial: string): Art {
  const h = new Hand(67);
  const items: Item[] = [];
  add(items, 'h', h.hatch([[30, 210], [170, 210], [200, 228], [8, 228]], 6, 6));
  items.push(...seal(h, 100, 110, 82, initial, { start: 0 }));
  return { w: 200, h: 240, items, anchors: { in: [100, 28], out: [100, 230] } };
}

export function tapArcs(): Art {
  const h = new Hand(71);
  const items: Item[] = [];
  for (let k = 0; k < 3; k++) {
    const r = 40 + k * 26;
    const pts: P[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = (-48 + (96 * i) / 8) * (Math.PI / 180);
      const rr = r * (1 + h.range(-0.015, 0.015));
      pts.push([20 + rr * Math.cos(a), 100 + rr * Math.sin(a)]);
    }
    add(items, 'm', h.curve(pts));
  }
  return { w: 140, h: 200, items, anchors: {} };
}

/** An opened envelope the letter lies on, with a loose hatched shadow under it. */
export function opensFrame(): Art {
  const h = new Hand(83);
  const items: Item[] = [];
  const top: P = [285, 64];
  const bottom: P = [285, 742];
  const L: P = [24, 330];
  const R: P = [546, 322];
  const BL: P = [34, 742];
  const BR: P = [538, 736];
  add(items, 'h', h.hatch([[70, 748], [510, 742], [556, 774], [40, 780]], 6, 6.5));
  items.push({ cls: 'paperfill', d: fillPoly([L, R, BR, BL]) });
  items.push({ cls: 'paperfill', d: fillPoly([L, top, R]) });
  add(items, 'k', h.line(top, L, { exact: true, over: 1.6 }) + h.line(top, R, { exact: true, over: 1.6 }));
  add(items, 'k', h.line(L, BL, { over: 1.6 }) + h.line(BL, bottom, { exact: false, over: 1.2, exactEnd: true }) + h.line(bottom, BR, { exact: true, over: 1.2 }) + h.line(BR, R, { over: 1.6 }));
  add(items, 'm', h.line([L[0] + 6, L[1] + 4], [R[0] - 6, R[1] + 4], { over: 1 }));
  add(items, 'm', h.line(BL, [285, 560], { over: 1 }) + h.line(BR, [285, 560], { over: 1 }));
  add(items, 'h', h.hatch([[L[0] + 8, L[1] + 12], [100, 330], [100, 700], [BL[0] + 4, BL[1] - 8]], 80, 9));
  add(items, 'h', h.hatch([[470, 330], [R[0] - 8, R[1] + 12], [BR[0] - 4, BR[1] - 8], [470, 700]], 100, 9));
  add(items, 'h', h.hatch([[L[0] + 30, L[1] - 20], [top[0] - 40, top[1] + 56], [top[0] - 90, top[1] + 150], [L[0] + 40, L[1] - 4]], 58, 8));
  // a curling arrow: turn it
  add(items, 'k', h.curve([[552, 190], [572, 160], [566, 124], [538, 100]]));
  add(items, 'k', h.curve([[548, 110], [538, 100], [542, 116]]));
  return { w: 580, h: 800, items, anchors: { in: top, out: bottom } };
}

export function useRings(): Art {
  const h = new Hand(97);
  const items: Item[] = [];
  const r1 = h.ellipse(120, 124, 62, 70, { start: 0, rot: -0.2, wobble: 0.02 });
  items.push({ cls: 'k', d: r1 });
  add(items, 'k', h.ellipse(206, 134, 62, 70, { rot: 0.18, wobble: 0.02 }));
  add(items, 'm', h.ellipse(120, 124, 48, 56, { rot: -0.2 }));
  add(items, 'm', h.ellipse(206, 134, 48, 56, { rot: 0.18 }));
  add(items, 'h', h.hatch(h.dense([[78, 120], [92, 176], [120, 192], [150, 172], [140, 186], [100, 190]], true, 4), 55, 5));
  add(items, 'h', h.hatch(h.dense([[246, 90], [262, 130], [252, 180], [230, 202], [262, 160]], true, 4), 62, 5));
  add(items, 'h2', h.hatch([[158, 80], [178, 76], [182, 196], [160, 198]], 72, 6));
  // the stone
  add(items, 'k', h.poly([[120, 46], [134, 30], [150, 36], [138, 52]], true, { over: 1 }));
  add(items, 'm', h.line([134, 30], [128, 52], { bow: 0.02 }));
  add(items, 'h', h.hatch([[130, 52], [138, 52], [150, 36], [140, 32]], 40, 3.5));
  add(items, 'h', h.hatch([[70, 224], [260, 224], [286, 238], [50, 238]], 6, 6));
  return { w: 320, h: 250, items, anchors: { in: [120, 54], out: [140, 238] } };
}

export function useNote(initial: string): Art {
  const h = new Hand(103);
  const items: Item[] = [];
  const A: P = [60, 56];
  const B: P = [270, 44];
  const C: P = [280, 212];
  const D: P = [70, 222];
  add(items, 'h', h.hatch([[D[0] + 10, D[1] + 4], [C[0] + 4, C[1] + 4], [C[0] + 24, C[1] + 20], [D[0] + 22, D[1] + 22]], 10, 6.5));
  items.push({ cls: 'paperfill', d: fillPoly([A, B, C, D]) });
  add(items, 'k', h.line(A, B, { exact: true }) + h.line(B, C) + h.line(C, D) + h.line(D, A));
  // the folds of a letter folded in three
  add(items, 'm', h.line([A[0] + 4, A[1] + 70], [B[0] - 2, B[1] + 76], { over: 1.4 }));
  add(items, 'm', h.line([A[0] + 6, A[1] + 118], [B[0] + 2, B[1] + 124], { over: 1.4 }));
  add(items, 'h', h.hatch([[A[0] + 2, A[1] + 72], [B[0] - 2, B[1] + 78], [B[0], B[1] + 90], [A[0] + 4, A[1] + 84]], 5, 4));
  add(items, 'h', h.hatch([[A[0] + 8, A[1] + 120], [B[0] + 2, B[1] + 126], [B[0] + 4, B[1] + 136], [A[0] + 10, A[1] + 132]], 5, 4));
  const lines = [[96, 108], [96, 128]];
  for (const [x, y] of lines) add(items, 'm', h.line([x, y], [x + h.range(80, 120), y + h.range(-1, 2)], { bow: 0.03 }));
  items.push(...seal(h, 168, 154, 26, initial, { start: 0 }));
  return { w: 340, h: 250, items, anchors: { in: [A[0] + (B[0] - A[0]) * 0.45, A[1] + (B[1] - A[1]) * 0.45 - 1], out: [140, 232] } };
}

export function flourish(): Art {
  const h = new Hand(113);
  const items: Item[] = [];
  const pts: P[] = [[14, 26], [60, 54], [130, 60], [220, 40], [300, 52], [380, 70], [420, 40], [396, 14], [372, 34], [396, 62], [470, 66], [560, 46], [640, 56], [704, 50]];
  add(items, 'k', h.curve(pts));
  add(items, 'm', h.curve(pts.map(([x, y], i) => [x + h.range(-2, 2), y + 5 + (i % 3)] as P).slice(1, 13)));
  items.push({ cls: 'ink', d: 'M706 44C713 42 718 49 712 55C705 58 700 50 706 44Z' });
  return { w: 730, h: 90, items, anchors: { in: [14, 26] } };
}

export function underline(seed: number, w: number): Art {
  const h = new Hand(seed);
  const items: Item[] = [];
  add(items, 'k', h.curve([[2, 8], [w * 0.3, 5], [w * 0.62, 9], [w - 2, 4]]));
  add(items, 'm', h.curve([[w * 0.2, 12], [w * 0.5, 11], [w * 0.8, 13]]));
  return { w, h: 16, items, anchors: {} };
}

/**
 * The footer: an evening landscape in engraving lines. Far hills under a night sky, a road climbing to a
 * cottage with one lit window, grass in the foreground, and a mailbox holding a sealed letter.
 * Wide on purpose; the footer crops it from the middle on narrow screens.
 */
export function footerScene(initial: string): Art {
  const h = new Hand(97);
  const items: Item[] = [];
  const W = 1600;
  const H = 440;
  const far: P[] = [[-20, 214], [110, 196], [240, 180], [360, 198], [500, 172], [640, 150], [760, 160], [880, 190], [990, 178], [1100, 132], [1210, 118], [1320, 152], [1450, 170], [1620, 186]];
  const mid: P[] = [[-20, 284], [190, 258], [410, 274], [620, 246], [830, 266], [1060, 252], [1290, 272], [1620, 258]];
  const farD = h.dense(far, false, 6);
  const midD = h.dense(mid, false, 6);

  // the land, as paper, against the dark sky of the footer
  items.push({ cls: 'paperfill', d: fillPoly([...farD, [W + 20, H + 20], [-20, H + 20]]) });

  // the sky: a moon and a few stars, in paper-coloured strokes
  add(items, 'hl', h.ellipse(640, 66, 24, 24, { start: 0.4, wobble: 0.02 }));
  add(items, 'hl', h.curve([[628, 48], [618, 66], [628, 86]]));
  for (const [x, y, s] of [[300, 60, 6], [420, 104, 4], [880, 52, 5], [1010, 92, 4], [1180, 44, 6], [1380, 84, 4], [150, 120, 4]] as [number, number, number][]) {
    add(items, 'hl', h.line([x - s, y], [x + s, y], { over: 0.2 }) + h.line([x, y - s], [x, y + s], { over: 0.2 }));
  }

  // far hills: outline, then long horizontal engraving lines down to the middle ridge
  add(items, 'k', h.curve(far));
  add(items, 'h', h.hatch([...farD, ...midD.slice().reverse()], 2, 7, { jitter: 0.6 }));
  add(items, 'h2', h.hatch([...farD.filter((p) => p[0] > 1080 && p[0] < 1400), [1400, 230], [1100, 230]], -24, 4.5));
  add(items, 'm', h.curve(mid));

  // the field below: sparse level strokes that thicken toward the viewer
  for (let row = 0; row < 7; row++) {
    const y = 300 + row * 20;
    let d = '';
    for (let x = -10; x < W; x += h.range(26, 60)) {
      const len = h.range(10, 26 + row * 4);
      d += h.line([x, y + h.range(-5, 5)], [x + len, y + h.range(-4, 4)], { over: 0.3, bow: 0.04 });
    }
    add(items, row < 3 ? 'h2' : 'h', d);
  }

  // the road: wide at the bottom, narrowing as it climbs to the cottage
  const roadL: P[] = [[700, H + 10], [760, 392], [880, 340], [980, 296], [1040, 250], [1062, 210]];
  const roadR: P[] = [[1010, H + 10], [1000, 396], [1048, 344], [1098, 300], [1100, 254], [1082, 210]];
  items.push({ cls: 'paperfill', d: fillPoly([...h.dense(roadL, false, 6), ...h.dense(roadR, false, 6).reverse()]) });
  add(items, 'm', h.curve(roadL));
  add(items, 'm', h.curve(roadR));
  add(items, 'h2', h.curve([[850, H + 10], [880, 380], [960, 330], [1040, 280], [1072, 222]]));

  // the cottage on the hill, with one lit window
  const cx = 1060;
  const base = 204;
  items.push({ cls: 'paperfill', d: fillPoly([[cx - 34, base], [cx - 34, base - 30], [cx, base - 58], [cx + 34, base - 30], [cx + 34, base]]) });
  add(items, 'k', h.poly([[cx - 34, base], [cx - 34, base - 30], [cx + 34, base - 30], [cx + 34, base]], false, { over: 0.6 }));
  add(items, 'k', h.poly([[cx - 42, base - 26], [cx, base - 60], [cx + 42, base - 26]], false, { over: 0.8 }));
  add(items, 'h', h.hatch([[cx, base - 58], [cx + 40, base - 27], [cx + 34, base - 27]], 70, 3.2));
  add(items, 'm', h.poly([[cx + 16, base - 52], [cx + 16, base - 70], [cx + 26, base - 70], [cx + 26, base - 44]], false, { over: 0.4 }));
  items.push({ cls: 'wax', d: fillPoly([[cx - 22, base - 20], [cx - 8, base - 20], [cx - 8, base - 8], [cx - 22, base - 8]]) });
  add(items, 'm', h.poly([[cx + 8, base], [cx + 8, base - 18], [cx + 20, base - 18], [cx + 20, base]], false, { over: 0.3 }));
  add(items, 'h', h.hatch([[cx + 22, base - 28], [cx + 34, base - 28], [cx + 34, base], [cx + 22, base]], 90, 3));
  // a wisp from the chimney
  add(items, 'hl', h.curve([[cx + 21, base - 74], [cx + 30, base - 92], [cx + 20, base - 108], [cx + 34, base - 128]]));

  // grass in the foreground, taller toward the bottom edge
  let tufts = '';
  let fine = '';
  for (let i = 0; i < 170; i++) {
    const x = h.range(-10, W + 10);
    const y = h.range(318, H + 6);
    if (x > roadL[0][0] - 40 + (H - y) * 0.6 && x < roadR[0][0] + 10 - (H - y) * 0.2 && y > 340) continue;
    const tall = 8 + (y - 300) * h.range(0.12, 0.26);
    const blades = Math.round(h.range(3, 6));
    let d = '';
    for (let b = 0; b < blades; b++) {
      const lean = h.range(-0.7, 0.7);
      const t = tall * h.range(0.55, 1);
      d += h.curve([[x + b * 2.2, y], [x + b * 2.2 + lean * t * 0.3, y - t * 0.5], [x + b * 2.2 + lean * t * 0.8, y - t]]);
    }
    if (y > 380) tufts += d;
    else fine += d;
  }
  add(items, 'h', fine);
  add(items, 'm', tufts);

  // the mailbox on its post, a sealed letter waiting in it
  const px = 560;
  const ground = H - 14;
  items.push({ cls: 'paperfill', d: fillPoly([[px - 7, ground], [px - 7, 330], [px + 7, 330], [px + 7, ground]]) });
  add(items, 'k', h.line([px - 7, ground], [px - 7, 332], { over: 0.6 }) + h.line([px + 7, ground], [px + 7, 332], { over: 0.6 }));
  add(items, 'h', h.hatch([[px, ground], [px, 332], [px + 7, 332], [px + 7, ground]], 80, 3.5));
  const boxTop = 262;
  const box: P[] = [[px - 64, 330], [px - 64, boxTop + 20], [px - 52, boxTop + 4], [px - 30, boxTop - 2], [px + 30, boxTop - 2], [px + 52, boxTop + 4], [px + 64, boxTop + 20], [px + 64, 330]];
  items.push({ cls: 'paperfill', d: h.curve(box) + 'Z' });
  add(items, 'k', h.curve(box) + h.line([px + 64, 330], [px - 64, 330], { over: 0.8 }));
  add(items, 'h', h.hatch([[px + 20, boxTop + 2], [px + 52, boxTop + 6], [px + 64, boxTop + 22], [px + 64, 328], [px + 26, 328]], 76, 4.2));
  add(items, 'm', h.curve([[px - 64, boxTop + 22], [px - 44, boxTop + 30], [px + 44, boxTop + 30], [px + 64, boxTop + 22]]));
  // the flag, raised: there is post
  items.push({ cls: 'wax', d: fillPoly([[px + 66, 300], [px + 66, 268], [px + 96, 268], [px + 96, 284], [px + 74, 284], [px + 74, 300]]) });
  add(items, 'm', h.line([px + 66, 302], [px + 66, 266], { over: 0.4 }));
  // the letter, half out of the box, tipped toward the viewer
  const L: P[] = xf([[0, 0], [104, 0], [104, 62], [0, 62]], { rot: -9, move: [px - 118, 276] });
  items.push({ cls: 'paperfill', d: fillPoly(L) });
  add(items, 'k', h.poly(L, true, { over: 0.8 }));
  const flapTip: P = [(L[0][0] + L[1][0]) / 2 + 4, (L[0][1] + L[1][1]) / 2 + 30];
  add(items, 'm', h.poly([L[0], flapTip, L[1]], false, { over: 0.6 }));
  add(items, 'h2', h.hatch([L[3], L[2], [L[2][0] - 6, L[2][1] - 14], [L[3][0] + 6, L[3][1] - 14]], -9, 3.6));
  items.push(...seal(h, flapTip[0], flapTip[1] + 2, 15, initial, { start: 0.2 }));

  return { w: W, h: H, items, anchors: {} };
}

/** A wax seal stamp: a turned wooden handle, a brass collar and the round die at the bottom (at 100, 402). */
export function heroStamp(): Art {
  const h = new Hand(61);
  const items: Item[] = [];
  const prof: [number, number][] = [[18, 0], [24, 30], [44, 46], [74, 42], [100, 22], [118, 16], [140, 22], [200, 31], [260, 37], [300, 40]];
  const right: P[] = prof.map(([y, x]) => [100 + x, y]);
  const left: P[] = prof.map(([y, x]) => [100 - x, y] as P).reverse();
  const outline: P[] = [...left, ...right];
  items.push({ cls: 'paperfill', d: h.curve(outline) + 'Z' });
  add(items, 'k', h.curve(outline));
  // shade the right side of the wood, then a few lines of grain
  const rd = h.dense(right, false, 6);
  add(items, 'h', h.hatch([...rd, [104, 300], [104, 20]], 68, 5.5));
  add(items, 'h2', h.curve([[88, 130], [84, 200], [80, 290]]) + h.curve([[112, 128], [118, 210], [116, 292]]));
  add(items, 'hl', h.curve([[72, 50], [64, 64], [66, 78]]));
  // the brass collar
  const collar: P[] = [[58, 300], [142, 300], [142, 332], [58, 332]];
  items.push({ cls: 'paperfill', d: fillPoly(collar) });
  add(items, 'k', h.poly(collar, true, { over: 0.6 }));
  add(items, 'h', h.hatch(collar, 0, 3.4));
  // the die
  const die: P[] = [[36, 332], [164, 332], [164, 398], [36, 398]];
  items.push({ cls: 'paperfill', d: fillPoly(die) });
  add(items, 'k', h.line([36, 332], [36, 398], { over: 0.5 }) + h.line([164, 332], [164, 398], { over: 0.5 }) + h.line([36, 332], [164, 332], { over: 0.5 }));
  add(items, 'k', h.ellipse(100, 398, 64, 9, { start: 1.6, wobble: 0.02 }));
  add(items, 'h', h.hatch([[112, 334], [164, 334], [164, 396], [112, 396]], 84, 4));
  add(items, 'm', h.line([42, 352], [158, 352], { over: 0.4, bow: 0.02 }));
  return { w: 200, h: 440, items, anchors: {} };
}
