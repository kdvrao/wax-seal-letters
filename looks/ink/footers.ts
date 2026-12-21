// The footer scene: a country postman of about 1900 on a safety bicycle, riding at dusk with a bundle of sealed
// letters. He stays in the middle of the frame; the road, the fence and the grass slide past him.
// footerRide() draws everything that does not move with his pedalling. startRide() then animates the rest:
// each frame it turns the cranks, works out where each knee must be for the foot to sit on its pedal
// (two-bone inverse kinematics), redraws both legs, spins the wheels and slides the road.

import { fillPoly, Hand, seal, type Art, type Item, type P } from './pencraft';

const W = 1600;
const H = 440;

// ---- the bicycle and rider, in drawing units ----
const GROUND = 404;
const R = 60; // wheel radius
const HUB_R: P = [712, GROUND - R];
const HUB_F: P = [898, GROUND - R];
const BB: P = [792, 352]; // bottom bracket, where the cranks turn
const CRANK = 21;
const RING = 19; // chainring radius
const COG = 8; // rear sprocket radius
const SEAT: P = [768, 240]; // top of the seat tube
const HIP: P = [770, 222];
const THIGH = 76;
const SHIN = 70;
const HEAD_TOP: P = [872, 250];
const HEAD_BOT: P = [880, 280];

// ---- timing ----
const CRANK_PERIOD = 1.6; // seconds for one turn of the pedals
const GEAR = 1.6; // wheel turns per pedal turn
const GROUND_SPEED = (GEAR * 2 * Math.PI * R) / CRANK_PERIOD; // drawing units a second
const FAR_TILE = 320; // the fence repeats every FAR_TILE; it moves slower, being further off
const ROAD_TILE = 240;
const NEAR_TILE = 400;
const SPEED = { far: 0.42, road: 1, near: 1.18 };

const add = (items: Item[], cls: string, d: string, g?: string): void => {
  if (d) items.push(g ? { cls, d, g } : { cls, d });
};

const oval = (cx: number, cy: number, rx: number, ry: number): string =>
  `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;

const plus = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
const polar = (c: P, r: number, a: number): P => [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];

/** A music note as one filled shape: head, stem and flag. */
function note(cx: number, cy: number, s: number): string {
  return (
    oval(cx, cy, 5.5 * s, 4 * s) +
    `M${cx + 4.2 * s} ${cy - 1}L${cx + 4.2 * s} ${cy - 24 * s}L${cx + 6.4 * s} ${cy - 24 * s}L${cx + 6.4 * s} ${cy - 1}Z` +
    `M${cx + 6.4 * s} ${cy - 24 * s}C${cx + 12 * s} ${cy - 20 * s} ${cx + 15 * s} ${cy - 15 * s} ${cx + 11 * s} ${cy - 9 * s}C${cx + 12 * s} ${cy - 14 * s} ${cx + 9 * s} ${cy - 18 * s} ${cx + 6.4 * s} ${cy - 19 * s}Z`
  );
}

/** A tree on a far hill: a crown of short engraved strokes over a trunk. */
function tree(h: Hand, items: Item[], x: number, base: number, size: number): void {
  const crown = h.blob(x, base - size * 1.25, size, 0.14, 13, 0.85);
  items.push({ cls: 'paperfill', d: h.curve(crown, true) });
  add(items, 'm', h.curve(crown, true));
  add(items, 'h', h.hatch(crown, 72, 2.6));
  add(items, 'h', h.hatch(crown.filter((p) => p[0] > x - size * 0.1), -20, 3.2));
  add(items, 'm', h.line([x, base - size * 0.5], [x, base], { over: 0.2 }) + h.line([x + 3, base - size * 0.5], [x + 3, base], { over: 0.2 }));
}

// ---- the static drawing ----------------------------------------------------------------------------------------

export function footerRide(initial: string): Art {
  const h = new Hand(1907);
  const items: Item[] = [];
  const pivots: Record<string, P> = {};

  // sky: an engraved moon and twinkling stars
  const moon: P = [1236, 66];
  add(items, 'hl', h.ellipse(moon[0], moon[1], 24, 24, { start: 0.4, wobble: 0.015 }));
  let shade = '';
  for (let k = 0; k < 7; k++) {
    const y = moon[1] - 16 + k * 5.2;
    const half = Math.sqrt(Math.max(0, 22 * 22 - (y - moon[1]) ** 2));
    shade += h.line([moon[0] - half + 2, y], [moon[0] - half * 0.25, y], { over: 0.1 });
  }
  add(items, 'hl', shade);
  const stars: [number, number, number][] = [
    [120, 40, 4], [210, 98, 5], [330, 56, 4], [452, 118, 3], [540, 36, 6], [640, 90, 4], [760, 50, 5], [880, 104, 3],
    [968, 38, 5], [1080, 82, 4], [1150, 30, 3], [1340, 120, 4], [1410, 44, 6], [1500, 96, 4], [1560, 34, 3], [40, 120, 3],
  ];
  stars.forEach(([x, y, s], i) => {
    const g = `star${(i % 5) + 1}x${i}`;
    pivots[g] = [x, y];
    add(items, 'hl', h.line([x - s, y], [x + s, y], { over: 0.2 }) + h.line([x, y - s], [x, y + s], { over: 0.2 }), g);
  });

  // far hills, engraved in long level lines, then the fields down to the fence
  const far: P[] = [[-20, 206], [140, 186], [300, 170], [430, 190], [580, 160], [720, 140], [860, 166], [1000, 182], [1150, 150], [1290, 128], [1420, 158], [1620, 176]];
  const near: P[] = [[-20, 268], [220, 252], [460, 264], [700, 242], [940, 258], [1180, 246], [1420, 262], [1620, 252]];
  const farD = h.dense(far, false, 6);
  const nearD = h.dense(near, false, 6);
  items.push({ cls: 'paperfill', d: fillPoly([...farD, [W + 20, H + 20], [-20, H + 20]]) });
  // engraved shading only along the top of the hills, fading out downhill so the rider stands clear
  const shadeBot = farD.map(([x, y]) => [x, y + 34] as P);
  add(items, 'h', h.hatch([...farD, ...shadeBot.slice().reverse()], 1.5, 4.6, { jitter: 0.4 }));
  const shadeBot2 = farD.map(([x, y]) => [x, y + 62] as P);
  add(items, 'h2', h.hatch([...shadeBot, ...shadeBot2.slice().reverse()], 1.5, 9, { jitter: 0.4 }));
  add(items, 'k', h.curve(far));

  // a village church and a cottage on the far hill, and trees along the ridges
  const nave: P[] = [[1300, 146], [1300, 124], [1352, 124], [1352, 146]];
  const tower: P[] = [[1284, 146], [1284, 104], [1302, 104], [1302, 146]];
  const spire: P[] = [[1281, 104], [1293, 64], [1305, 104]];
  for (const s of [nave, tower, spire]) items.push({ cls: 'paperfill', d: fillPoly(s) });
  add(items, 'm', h.poly(nave, false, { over: 0.3 }) + h.poly(tower, false, { over: 0.3 }) + h.poly(spire, false, { over: 0.3 }));
  add(items, 'm', h.poly([[1298, 124], [1326, 110], [1354, 124]], false, { over: 0.3 }));
  add(items, 'h', h.hatch(nave, 0, 3) + h.hatch(spire.map(([x, y]) => [Math.max(x, 1293), y] as P), 90, 2.4));
  add(items, 'm', h.line([1289, 118], [1289, 126], { over: 0 }) + h.line([1297, 118], [1297, 126], { over: 0 }));
  const cot: P[] = [[1384, 156], [1384, 140], [1414, 140], [1414, 156]];
  items.push({ cls: 'paperfill', d: fillPoly([...cot, [1399, 128]]) });
  add(items, 'm', h.poly(cot, false, { over: 0.2 }) + h.poly([[1380, 141], [1399, 128], [1418, 141]], false, { over: 0.2 }));
  items.push({ cls: 'wax', d: oval(1394, 149, 2.6, 2.6) });
  for (const [x, b, s] of [[262, 178, 15], [290, 180, 11], [612, 160, 13], [1046, 182, 14], [1476, 170, 16], [1506, 172, 11]] as [number, number, number][]) {
    tree(h, items, x, b, s);
  }

  // the near ridge and the ploughed fields below it
  add(items, 'm', h.curve(near));
  const fieldBot = h.dense([[-20, 340], [800, 338], [1620, 340]], false, 6);
  add(items, 'h2', h.hatch([...nearD, ...fieldBot.slice().reverse()], 3, 22, { jitter: 0.3 }));
  for (const x of [380, 1160]) {
    add(items, 'h', h.curve([[x - 120, 262], [x - 40, 300], [x + 10, 338]]));
  }

  // FAR: the fence, sliding by slowly
  {
    let posts = '';
    let rails = '';
    let shadow = '';
    const g = 'far';
    for (let x = -FAR_TILE; x < W + FAR_TILE; x += FAR_TILE / 4) {
      const lean = h.range(-1.5, 1.5);
      posts += h.line([x, 346], [x + lean, 304], { over: 0.3 });
      posts += h.line([x + 5, 346], [x + 5 + lean, 306], { over: 0.2 });
      shadow += h.line([x + 2.5, 344], [x + 2.5 + lean, 308], { over: 0.1 });
    }
    rails += h.curve([[-FAR_TILE, 314], [400, 312], [900, 315], [W + FAR_TILE, 313]]);
    rails += h.curve([[-FAR_TILE, 330], [400, 329], [900, 331], [W + FAR_TILE, 329]]);
    add(items, 'm', posts, g);
    add(items, 'h', shadow + rails, g);
    let tufts = '';
    for (let x = -FAR_TILE; x < W + FAR_TILE; x += h.range(18, 40)) {
      for (let b = 0; b < 4; b++) tufts += h.line([x + b * 2, 348], [x + b * 2 + h.range(-3, 3), 348 - h.range(5, 11)], { over: 0 });
    }
    add(items, 'h', tufts, g);
  }

  // the road: a pale band with ruts, and its texture sliding at full speed
  const roadTop: P[] = [[-20, 352], [500, 350], [1100, 353], [1620, 350]];
  const roadBot: P[] = [[-20, 426], [500, 423], [1100, 427], [1620, 424]];
  items.push({ cls: 'paperfill', d: fillPoly([...h.dense(roadTop, false, 6), ...h.dense(roadBot, false, 6).reverse()]) });
  add(items, 'm', h.curve(roadTop));
  add(items, 'k', h.curve(roadBot));
  {
    const g = 'road';
    let ruts = '';
    let stones = '';
    for (const y of [372, 410]) ruts += h.curve([[-ROAD_TILE, y], [300, y + 1.5], [900, y - 1], [W + ROAD_TILE, y + 1]]);
    for (let x = -ROAD_TILE; x < W + ROAD_TILE; x += h.range(16, 46)) {
      const y = h.range(358, 420);
      stones += h.line([x, y], [x + h.range(5, 13), y + h.range(-1, 1)], { over: 0.1 });
      if (h.r() < 0.35) stones += h.ellipse(x + h.range(0, 20), h.range(360, 420), h.range(2, 4), h.range(1.2, 2.2), { wobble: 0.1 });
    }
    add(items, 'h2', ruts, g);
    add(items, 'h', stones, g);
  }

  // the bicycle's shadow on the road
  add(items, 'h', h.hatch(h.blob(806, 412, 150, 0.04, 16, 0.06), 0, 2.4));

  // far leg and far crank go behind the bike; the page draws them each frame
  items.push({ cls: 'paperfill', d: 'M0 0', g: 'legB' });
  items.push({ cls: 'paperfill', d: 'M0 0', g: 'crankB' });

  // ---- wheels: tyres, rims and mudguards stay; spokes and hubs turn ----
  for (const [hub, g] of [[HUB_R, 'wheelR'], [HUB_F, 'wheelF']] as [P, string][]) {
    add(items, 'k', h.ellipse(hub[0], hub[1], R, R, { start: 0.3, wobble: 0.006 }));
    add(items, 'm', h.ellipse(hub[0], hub[1], R - 6, R - 6, { start: 2.2, wobble: 0.006 }));
    add(items, 'h', h.ellipse(hub[0], hub[1], R - 9, R - 9, { start: 4.1, wobble: 0.006 }));
    // shading on the underside of the tyre
    let tyre = '';
    for (let a = 0.35; a < 2.9; a += 0.09) tyre += h.line(polar(hub, R - 5.5, a), polar(hub, R - 0.5, a), { over: 0, exact: true, exactEnd: true });
    add(items, 'h', tyre);
    let spokes = '';
    for (let k = 0; k < 32; k++) {
      const a = (k * 2 * Math.PI) / 32;
      const twist = k % 2 ? 0.32 : -0.32;
      spokes += `M${polar(hub, 6, a).join(' ')}L${polar(hub, R - 9, a + twist).join(' ')}`;
    }
    add(items, 'h2', spokes, g);
    add(items, 'm', h.ellipse(hub[0], hub[1], 7, 7, { start: 0, wobble: 0.02 }), g);
    items.push({ cls: 'ink', d: oval(hub[0], hub[1], 2.8, 2.8), g });
    // the mudguard, a band over the top of the wheel
    add(items, 'm', h.ellipse(hub[0], hub[1], R + 7, R + 7, { start: -1.75, sweep: 2.5, wobble: 0.004 }));
    add(items, 'm', h.ellipse(hub[0], hub[1], R + 3, R + 3, { start: -1.7, sweep: 2.4, wobble: 0.004 }));
    let guard = '';
    for (let a = -1.7; a < 0.7; a += 0.06) guard += h.line(polar(hub, R + 3, a - Math.PI / 2), polar(hub, R + 7, a - Math.PI / 2), { over: 0, exact: true, exactEnd: true });
    add(items, 'h', guard);
  }

  // ---- the frame, chain and fittings ----
  const tube = (a: P, b: P, cls = 'k'): void => {
    add(items, cls, h.line(a, b, { over: 0.35, bow: 0.003 }));
  };
  // the chain runs from the chainring to the rear sprocket
  const chainTop = [[BB[0], BB[1] - RING], [HUB_R[0], HUB_R[1] - COG]] as P[];
  const chainBot = [[BB[0], BB[1] + RING], [HUB_R[0], HUB_R[1] + COG]] as P[];
  let links = '';
  for (const [a, b] of [chainTop, chainBot]) {
    const n = 20;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.2) / n;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      links += `M${x} ${y - 1.6}L${x} ${y + 1.6}`;
    }
  }
  add(items, 'h', h.line(chainTop[0], chainTop[1], { over: 0, exact: true, exactEnd: true }) + h.line(chainBot[0], chainBot[1], { over: 0, exact: true, exactEnd: true }) + links);
  add(items, 'm', h.ellipse(HUB_R[0], HUB_R[1], COG, COG, { wobble: 0.02 }));
  tube(HUB_R, BB);
  tube(BB, SEAT);
  tube(SEAT, HUB_R, 'm');
  tube([SEAT[0] + 2, SEAT[1] + 4], HEAD_TOP);
  tube(BB, HEAD_BOT);
  tube(HEAD_TOP, HEAD_BOT);
  add(items, 'm', h.line([HEAD_TOP[0] + 5, HEAD_TOP[1] + 1], [HEAD_BOT[0] + 5, HEAD_BOT[1] - 1], { over: 0.1 }));
  // the fork curves forward to the front hub
  add(items, 'k', h.curve([HEAD_BOT, [886, 304], [892, 328], HUB_F]));
  add(items, 'm', h.curve([[HEAD_BOT[0] + 5, HEAD_BOT[1]], [891, 304], [897, 326], [HUB_F[0] + 3, HUB_F[1] - 2]]));
  // seat post and a sprung leather saddle
  tube(SEAT, [766, 230], 'm');
  const saddle: P[] = [[744, 226], [760, 222], [778, 224], [794, 230], [778, 234], [756, 234]];
  items.push({ cls: 'paperfill', d: h.curve(saddle, true) });
  add(items, 'k', h.curve(saddle, true));
  add(items, 'h', h.hatch(saddle, 80, 2.2));
  let springs = '';
  for (const x of [750, 760]) {
    for (let k = 0; k < 4; k++) springs += h.ellipse(x, 237 + k * 2.6, 3.2, 1.3, { wobble: 0.05 });
  }
  add(items, 'h', springs);
  // stem, swept-back bars, grips and a bell
  add(items, 'k', h.curve([HEAD_TOP, [872, 236], [868, 226]]));
  add(items, 'k', h.curve([[866, 226], [858, 222], [846, 222], [840, 226]]));
  add(items, 'm', h.curve([[868, 228], [876, 228], [880, 232]]));
  items.push({ cls: 'ink', d: fillPoly([[836, 222], [846, 221], [846, 230], [836, 230]]) });
  add(items, 'm', h.ellipse(858, 216, 5.5, 4.5, { wobble: 0.04 }));
  add(items, 'h', h.hatch(h.blob(858, 216, 5, 0.02, 8), 70, 1.6));
  // a carbide lamp on the fork crown
  const lamp: P[] = [[886, 262], [906, 262], [906, 284], [886, 284]];
  items.push({ cls: 'paperfill', d: fillPoly(lamp) });
  add(items, 'k', h.poly(lamp, true, { over: 0.3 }));
  add(items, 'h', h.hatch([[886, 262], [893, 262], [893, 284], [886, 284]], 0, 2.4));
  items.push({ cls: 'glow', d: oval(908, 273, 5, 8) });
  add(items, 'm', h.ellipse(907, 273, 4, 8, { wobble: 0.03 }));
  add(items, 'm', h.poly([[884, 262], [896, 254], [908, 262]], false, { over: 0.2 }));
  add(items, 'm', h.line([896, 254], [896, 248], { over: 0 }));

  // the rear carrier and its bundle of letters, tied with string, the top one sealed
  add(items, 'm', h.line([676, 268], [758, 264], { over: 0.3 }) + h.line([676, 272], [758, 268], { over: 0.2 }));
  add(items, 'm', h.line([684, 272], HUB_R, { over: 0.2 }) + h.line([752, 268], [SEAT[0] - 6, SEAT[1] + 14], { over: 0.2 }));
  for (let k = 0; k < 4; k++) {
    const y = 262 - k * 7;
    const dx = h.range(-4, 4);
    const env: P[] = [[684 + dx, y], [750 + dx, y - 1], [752 + dx, y - 7], [686 + dx, y - 6]];
    items.push({ cls: 'paperfill', d: fillPoly(env) });
    add(items, k % 2 ? 'h' : 'm', h.poly(env, true, { over: 0.2 }));
  }
  add(items, 'm', h.line([716, 266], [718, 232], { over: 0.1 }) + h.line([682, 248], [752, 246], { over: 0.1 }));
  items.push(...seal(h, 718, 236, 6.5, initial, { start: 0.1, squash: 0.5 }));

  // the chainring turns with the cranks
  add(items, 'k', h.ellipse(BB[0], BB[1], RING, RING, { start: 0.4, wobble: 0.01 }), 'ring');
  add(items, 'h', h.ellipse(BB[0], BB[1], RING - 3, RING - 3, { start: 2, wobble: 0.01 }), 'ring');
  let spider = '';
  let teeth = '';
  for (let k = 0; k < 5; k++) {
    const a = (k * 2 * Math.PI) / 5;
    spider += `M${polar(BB, 4, a).join(' ')}L${polar(BB, RING - 3, a - 0.15).join(' ')}M${polar(BB, 4, a + 0.25).join(' ')}L${polar(BB, RING - 3, a + 0.15).join(' ')}`;
  }
  for (let k = 0; k < 36; k++) {
    const a = (k * 2 * Math.PI) / 36;
    teeth += `M${polar(BB, RING, a).join(' ')}L${polar(BB, RING + 2.2, a).join(' ')}`;
  }
  add(items, 'm', spider, 'ring');
  add(items, 'h', teeth, 'ring');

  // ---- the postman, from the waist up; he bobs a little with each stroke ----
  const g = 'bob';
  // coat tails falling over the saddle
  const coat: P[] = [[798, 142], [784, 168], [772, 196], [760, 222], [744, 246], [738, 262], [760, 262], [786, 246], [800, 226], [812, 200], [820, 172], [824, 152], [812, 140]];
  items.push({ cls: 'paperfill', d: h.curve(coat, true), g });
  add(items, 'k', h.curve(coat, true), g);
  const coatD = h.dense(coat, true, 5);
  add(items, 'h', h.hatch(coatD, 64, 3.4), g);
  add(items, 'h', h.hatch(coatD.filter((p) => p[0] < 800), -24, 4.2), g);
  // belt, buttons and the stand collar of a uniform tunic
  add(items, 'k', h.curve([[768, 204], [790, 208], [810, 206]]), g);
  add(items, 'm', h.curve([[766, 210], [790, 214], [808, 212]]), g);
  items.push({ cls: 'paperfill', d: fillPoly([[786, 205], [794, 206], [794, 213], [786, 212]]), g });
  add(items, 'm', h.poly([[786, 205], [794, 206], [794, 213], [786, 212]], true, { over: 0 }), g);
  for (const [x, y] of [[820, 162], [817, 176], [814, 190], [808, 222]] as P[]) items.push({ cls: 'paperfill', d: oval(x, y, 2.4, 2.4), g }, { cls: 'm', d: h.ellipse(x, y, 2.4, 2.4, { wobble: 0 }), g });
  const collar: P[] = [[804, 132], [824, 134], [826, 146], [806, 146]];
  items.push({ cls: 'paperfill', d: fillPoly(collar), g });
  add(items, 'k', h.poly(collar, true, { over: 0.2 }), g);
  add(items, 'h', h.hatch(collar, 90, 2.2), g);
  // the satchel strap across his chest, and the satchel at his back
  add(items, 'k', h.curve([[818, 140], [800, 170], [780, 196], [764, 214]]), g);
  add(items, 'm', h.curve([[824, 144], [806, 174], [786, 200], [770, 218]]), g);
  const bag: P[] = [[734, 196], [766, 200], [770, 238], [736, 240]];
  items.push({ cls: 'paperfill', d: fillPoly(bag), g });
  add(items, 'k', h.poly(bag, true, { over: 0.3 }), g);
  add(items, 'h', h.hatch(bag, 82, 2.6), g);
  const flap: P[] = [[732, 196], [768, 200], [766, 218], [734, 216]];
  items.push({ cls: 'paperfill', d: fillPoly(flap), g });
  add(items, 'k', h.poly(flap, true, { over: 0.3 }), g);
  add(items, 'h', h.hatch(flap, 10, 3.4), g);
  add(items, 'm', h.line([748, 216], [748, 224], { over: 0 }) + h.line([754, 216], [754, 224], { over: 0 }), g);
  // the head in profile: no face, a shadow behind the jaw and the ear
  const headC: P = [818, 116];
  items.push({ cls: 'paperfill', d: oval(headC[0], headC[1], 15, 17), g });
  add(items, 'k', h.curve([[830, 106], [834, 116], [832, 124], [826, 132], [816, 134], [806, 128], [802, 116], [806, 104]]), g);
  // hair at the back of the head and a shadow down the neck; the face is left blank
  add(items, 'h', h.hatch([[803, 104], [812, 104], [810, 122], [804, 126], [802, 116]], 70, 1.8), g);
  add(items, 'h', h.hatch([[806, 128], [818, 134], [814, 140], [806, 136]], 60, 1.8), g);
  // a peaked cap of the postal service, with its band
  const crown: P[] = [[802, 106], [804, 88], [830, 86], [834, 104]];
  items.push({ cls: 'paperfill', d: fillPoly(crown), g });
  add(items, 'k', h.poly(crown, true, { over: 0.2 }), g);
  add(items, 'h', h.hatch(crown, 90, 2) + h.hatch(crown, 20, 2.6), g);
  add(items, 'm', h.line([803, 99], [833, 98], { over: 0.1 }), g);
  items.push({ cls: 'ink', d: fillPoly([[830, 102], [850, 106], [848, 109], [832, 107]]), g });
  items.push({ cls: 'wax', d: oval(816, 94, 2.4, 2.8), g });
  // the near arm reaching to the grip
  const sleeve = limb([806, 152], [832, 186], [842, 222], 15, 11.7, 9.9);
  items.push({ cls: 'paperfill', d: fillPoly(sleeve.shape), g });
  add(items, 'k', h.curve(sleeve.left) + h.curve(sleeve.right), g);
  add(items, 'h', sleeve.hatch.map((l) => h.curve(l)).join(''), g);
  items.push({ cls: 'paperfill', d: oval(844, 224, 5, 4.4), g });
  add(items, 'k', h.ellipse(844, 224, 5, 4.4, { wobble: 0.08 }), g);
  add(items, 'm', h.line([834, 212], [846, 210], { over: 0.1 }), g);

  // near crank and near leg go in front; the page draws them each frame
  items.push({ cls: 'paperfill', d: 'M0 0', g: 'crankA' });
  items.push({ cls: 'paperfill', d: 'M0 0', g: 'legA' });

  // the tune drifts up from him
  for (let k = 1; k <= 3; k++) {
    const at: P = [842 + k * 3, 100 - k * 3];
    pivots[`n${k}`] = at;
    items.push({ cls: 'note', d: note(at[0], at[1], k === 2 ? 1.1 : 0.9), g: `n${k}` });
  }

  // NEAR: grass along the roadside, passing quickest
  {
    let tufts = '';
    let tall = '';
    for (let x = -NEAR_TILE; x < W + NEAR_TILE; x += h.range(10, 26)) {
      const y = h.range(428, 446);
      const blades = Math.round(h.range(3, 7));
      for (let b = 0; b < blades; b++) {
        const t = h.range(8, 22);
        const lean = h.range(-0.6, 0.5);
        const d = h.curve([[x + b * 2.4, y], [x + b * 2.4 + lean * t * 0.3, y - t * 0.55], [x + b * 2.4 + lean * t, y - t]]);
        if (t > 16) tall += d;
        else tufts += d;
      }
    }
    add(items, 'm', tall, 'near');
    add(items, 'h', tufts, 'near');
  }

  return { w: W, h: H, items, anchors: {}, pivots };
}

// ---- limbs -------------------------------------------------------------------------------------------------------

interface Limb {
  shape: P[];
  left: P[];
  right: P[];
  hatch: P[][];
}

/** A two-part limb from a through b to c, with widths at each joint: its fill, its two edges and shading lines. */
function limb(a: P, b: P, c: P, wa: number, wb: number, wc: number, shade: number[] = [-0.36, -0.2, -0.04]): Limb {
  const n1 = norm(a, b);
  const n2 = norm(b, c);
  const nb: P = unit([n1[0] + n2[0], n1[1] + n2[1]]);
  const off = (p: P, n: P, w: number, f: number): P => [p[0] + n[0] * w * f, p[1] + n[1] * w * f];
  const side = (f: number): P[] => [off(a, n1, wa, f), off(b, nb, wb, f), off(c, n2, wc, f)];
  const left = side(0.5);
  const right = side(-0.5);
  const shape = [...left, ...right.slice().reverse()];
  // shading stops short of the ends so it reads as engraving, not outline
  const hatch = shade.map((f) => {
    const s = side(f);
    return [mix(s[0], s[1], 0.12), s[1], mix(s[1], s[2], 0.88)];
  });
  return { shape, left, right, hatch };
}

function norm(a: P, b: P): P {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  return [-dy / l, dx / l];
}
function unit(p: P): P {
  const l = Math.hypot(p[0], p[1]) || 1;
  return [p[0] / l, p[1] / l];
}
function mix(a: P, b: P, t: number): P {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Where the knee goes so the thigh and shin reach from hip to ankle, bending forward. */
export function knee(hip: P, ankle: P, thigh = THIGH, shin = SHIN): P {
  const dx = ankle[0] - hip[0];
  const dy = ankle[1] - hip[1];
  const d = Math.min(Math.max(Math.hypot(dx, dy), Math.abs(thigh - shin) + 0.01), thigh + shin - 0.01);
  const len = Math.hypot(dx, dy) || 1;
  const a = (thigh * thigh - shin * shin + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, thigh * thigh - a * a));
  const ux = dx / len;
  const uy = dy / len;
  const px = hip[0] + ux * a;
  const py = hip[1] + uy * a;
  const k1: P = [px - uy * h, py + ux * h];
  const k2: P = [px + uy * h, py - ux * h];
  return k1[0] > k2[0] ? k1 : k2;
}

/** The pedal, ankle, toe and heel for one foot at crank angle `a` (radians, clockwise on screen from forward). */
export function footAt(a: number): { pedal: P; ankle: P; toe: P; heel: P } {
  const pedal = polar(BB, CRANK, a);
  // the foot tips a little through the stroke, as a rider's ankle does
  const tilt = 0.22 * Math.sin(a - 0.6) + 0.12;
  const rot = (p: P): P => [p[0] * Math.cos(tilt) - p[1] * Math.sin(tilt), p[0] * Math.sin(tilt) + p[1] * Math.cos(tilt)];
  return {
    pedal,
    ankle: plus(pedal, rot([-9, -13])),
    toe: plus(pedal, rot([17, -1])),
    heel: plus(pedal, rot([-17, -1])),
  };
}

export const rider = { HIP, THIGH, SHIN, BB, CRANK };

// ---- the animation ------------------------------------------------------------------------------------------------

const NS = 'http://www.w3.org/2000/svg';

interface LegEls {
  fill: SVGPathElement;
  edge: SVGPathElement;
  shade: SVGPathElement;
  clip: SVGPathElement;
  boot: SVGPathElement;
}
interface CrankEls {
  arm: SVGPathElement;
  pedal: SVGPathElement;
}

function el(parent: Element, cls: string): SVGPathElement {
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('class', cls);
  p.setAttribute('data-fill', '');
  parent.appendChild(p);
  return p;
}

function setUpLeg(g: Element, near: boolean): LegEls {
  g.replaceChildren();
  return { fill: el(g, 'paperfill'), shade: el(g, 'h'), edge: el(g, near ? 'k' : 'm'), clip: el(g, 'm'), boot: el(g, 'ink') };
}
function setUpCrank(g: Element, near: boolean): CrankEls {
  g.replaceChildren();
  return { arm: el(g, near ? 'k' : 'm'), pedal: el(g, near ? 'k' : 'm') };
}

const pen = new Hand(5);
const shapeD = (pts: P[]): string => `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z`;

function drawLeg(els: LegEls, hip: P, a: number, near: boolean): void {
  const f = footAt(a);
  const k = knee(hip, f.ankle);
  const shade = near ? [-0.38, -0.24, -0.1, 0.04] : [-0.4, -0.27, -0.14, -0.01, 0.12, 0.25, 0.38];
  const leg = limb(hip, k, f.ankle, 25, 17, 12, shade);
  els.fill.setAttribute('d', shapeD(leg.shape));
  els.edge.setAttribute('d', pen.curve(leg.left) + pen.curve(leg.right));
  els.shade.setAttribute('d', leg.hatch.map((l) => pen.curve(l)).join(''));
  // a bicycle clip holds the trouser leg at the ankle
  const n = norm(k, f.ankle);
  const c = mix(k, f.ankle, 0.86);
  els.clip.setAttribute('d', `M${(c[0] + n[0] * 7).toFixed(1)} ${(c[1] + n[1] * 7).toFixed(1)}L${(c[0] - n[0] * 7).toFixed(1)} ${(c[1] - n[1] * 7).toFixed(1)}`);
  // a boot from heel to toe, with the ankle inside it
  const boot: P[] = [plus(f.ankle, [-6, -4]), plus(f.ankle, [6, -2]), plus(f.toe, [-6, -4]), plus(f.toe, [2, -1]), plus(f.toe, [1, 3]), plus(f.heel, [3, 4]), plus(f.heel, [-1, -1])];
  els.boot.setAttribute('d', pen.curve(boot, true));
}

function drawCrank(els: CrankEls, a: number): void {
  const p = polar(BB, CRANK, a);
  els.arm.setAttribute('d', `M${BB[0]} ${BB[1]}L${p[0].toFixed(1)} ${p[1].toFixed(1)}`);
  // pedals stay level as the crank turns
  els.pedal.setAttribute('d', `M${(p[0] - 9).toFixed(1)} ${(p[1] - 2).toFixed(1)}h18v4h-18Z`);
}

/** Sets the scene going while it is on screen. With reduced motion it stays on one still frame.
 *  Returns a function to call when the reduced-motion setting changes. */
export function startRide(svg: SVGSVGElement, reduced: () => boolean): () => void {
  const q = (name: string): Element | null => svg.querySelector(`.mv-${name}`);
  const legA = q('legA');
  const legB = q('legB');
  const crankA = q('crankA');
  const crankB = q('crankB');
  if (!legA || !legB || !crankA || !crankB) return () => undefined;
  const la = setUpLeg(legA, true);
  const lb = setUpLeg(legB, false);
  const ca = setUpCrank(crankA, true);
  const cb = setUpCrank(crankB, false);
  const turn = (name: string, deg: number, c: P): void => q(name)?.setAttribute('transform', `rotate(${deg.toFixed(2)} ${c[0]} ${c[1]})`);
  const slide = (name: string, by: number, tile: number): void => q(name)?.setAttribute('transform', `translate(${(-(by % tile)).toFixed(1)} 0)`);

  const frame = (t: number): void => {
    const a = (t / CRANK_PERIOD) * 2 * Math.PI + 2.2;
    const bob = 1.3 * Math.sin(2 * a);
    const hip: P = [HIP[0], HIP[1] + bob * 0.4];
    drawLeg(lb, hip, a + Math.PI, false);
    drawCrank(cb, a + Math.PI);
    drawCrank(ca, a);
    drawLeg(la, hip, a, true);
    const deg = (a * 180) / Math.PI;
    turn('ring', deg, BB);
    turn('wheelR', deg * GEAR, HUB_R);
    turn('wheelF', deg * GEAR, HUB_F);
    q('bob')?.setAttribute('transform', `translate(0 ${bob.toFixed(2)})`);
    const dist = t * GROUND_SPEED;
    slide('far', dist * SPEED.far, FAR_TILE);
    slide('road', dist * SPEED.road, ROAD_TILE);
    slide('near', dist * SPEED.near, NEAR_TILE);
  };

  frame(0);
  let raf = 0;
  let visible = false;
  let start = 0;
  let elapsed = 0;
  const tick = (now: number): void => {
    elapsed = (now - start) / 1000;
    frame(elapsed);
    raf = requestAnimationFrame(tick);
  };
  const run = (): void => {
    if (raf || !visible || reduced()) return;
    start = performance.now() - elapsed * 1000;
    raf = requestAnimationFrame(tick);
  };
  const stop = (): void => {
    if (!raf) return;
    cancelAnimationFrame(raf);
    raf = 0;
  };
  new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    if (visible) run();
    else stop();
  }).observe(svg);
  return () => (reduced() ? stop() : run());
}
