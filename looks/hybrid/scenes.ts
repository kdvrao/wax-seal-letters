/**
 * The drawn world of the hybrid look: inline SVG plates in the manner of an old patent sheet.
 * Fine blue-black line, exact outlines, parallel hatching, orthographic views, centre lines, cutaways.
 * There is no text in any drawing. Every scene is 480 units wide so the line weights and the seal scale together.
 */
import { handleDetail, handleOutline, hatch, hatchSide, heartPath, scribble } from './geometry';

export interface AnchorDef {
  name: string;
  /** centre of the seal in scene units */
  x: number;
  y: number;
  /** the seal's resting angle in degrees */
  rot: number;
  /** the seal's diameter in scene units */
  size: number;
}

export interface Scene {
  /** viewBox origin, when the drawing is cropped */
  x?: number;
  y?: number;
  w: number;
  h: number;
  svg: string;
  anchors: AnchorDef[];
}

/** The usual diameter of the seal in scene units. The hero seal is larger. */
export const SEAL_UNITS = 104;

const W = 480;

/** Outline stroke that draws on as it scrolls into view. */
const o = (d: string, cls = 'o'): string => `<path class="${cls}" data-draw pathLength="1" d="${d}"/>`;
const t = (d: string): string => `<path class="t" d="${d}"/>`;
const h = (d: string): string => `<path class="h" d="${d}"/>`;
const c = (d: string): string => `<path class="c" d="${d}"/>`;
const rect = (x: number, y: number, w: number, hh: number, cls = 'o', rx = 0): string =>
  `<rect class="${cls}" data-draw pathLength="1" x="${x}" y="${y}" width="${w}" height="${hh}"${rx ? ` rx="${rx}"` : ''}/>`;
const reveal = (inner: string): string => `<g data-reveal>${inner}</g>`;
const arrows = (x0: number, x1: number, y: number): string =>
  `<path class="f" d="M${x0} ${y}l9 -3v6zM${x1} ${y}l-9 -3v6z"/>`;

function candle(cx: number, top: number, bottom: number): string {
  const body = `M${cx - 17} ${top}V${bottom}A17 4.5 0 0 0 ${cx + 17} ${bottom}V${top}Z`;
  return (
    `<ellipse class="o p" cx="${cx}" cy="${bottom}" rx="40" ry="7"/>` +
    o(`M${cx - 40} ${bottom}C${cx - 40} ${bottom + 11} ${cx - 20} ${bottom + 15} ${cx} ${bottom + 15}C${cx + 20} ${bottom + 15} ${cx + 40} ${bottom + 11} ${cx + 40} ${bottom}`) +
    o(body, 'o p') +
    reveal(
      hatchSide(body, [cx - 17, top, cx + 17, bottom + 5], [cx + 6, top - 4, 14, bottom - top + 12], 90, 2.2) +
        hatchSide(body, [cx - 17, top, cx + 17, bottom + 5], [cx - 2, top - 4, 8, bottom - top + 12], 90, 4.4),
    ) +
    `<ellipse class="o p" cx="${cx}" cy="${top}" rx="17" ry="4.5"/><ellipse class="t" cx="${cx}" cy="${top}" rx="10" ry="2.4"/>` +
    o(`M${cx} ${top}V${top - 9}`) +
    o(`M${cx - 8} ${top + 4}V${top + 24}C${cx - 8} ${top + 29} ${cx - 2} ${top + 29} ${cx - 2} ${top + 24}V${top + 5}`, 'o p')
  );
}

function flame(cx: number, tip: number, scale: number): string {
  const tr = `translate(${cx} ${tip}) scale(${scale}) translate(-190 -372)`;
  return (
    `<g transform="${tr}">` +
    o('M190 372C198 386 204 398 200 410C198 418 194 424 190 424C186 424 182 418 180 410C176 398 182 386 190 372Z', 'o p') +
    t('M190 396C194 404 196 412 192 418C191 420 189 420 188 418C184 412 186 404 190 396Z') +
    `</g>`
  );
}

/* ---------- hero: the finished product, a sealed envelope, in plan and edge views ---------- */
function hero(): Scene {
  const flap = 'M30 70L450 70L240 226Z';
  const wax = 'M165 404C165 392 176 378 192 378C206 378 212 384 224 384H256C268 384 274 378 288 378C304 378 315 392 315 404Z';
  const svg =
    // overall width and height, as dimensions
    t('M30 62V30M450 62V30M30 42H450') +
    arrows(30, 450, 42) +
    t('M458 70H478M458 330H478M470 70V330') +
    `<path class="f" d="M470 70l-3 9h6zM470 330l-3 -9h6z"/>` +
    // centre lines
    c('M240 14V470') +
    c('M10 222H470') +
    // the envelope, back face
    rect(30, 70, 420, 260, 'o p') +
    t('M450 70L455 76V336H35L30 330') +
    t('M30 330L222 186M450 330L258 186') +
    reveal(hatch('<path d="M30 82L240 238L450 82Z"/>', [30, 70, 450, 240], 45, 3)) +
    o(flap, 'o p') +
    t('M48 76L240 218L432 76') +
    // projection from the seal down to the edge view
    `<path class="c" data-proj d="M165 300V376M315 300V376"/>` +
    // edge view: two layers of paper, the flap, and the wax in section
    rect(30, 412, 420, 7, 'o p') +
    rect(30, 405, 420, 7, 'o p') +
    t('M30 408.5H450') +
    reveal(hatch('<rect x="30" y="405" width="420" height="14"/>', [30, 405, 450, 419], 45, 2.6)) +
    `<g data-wax>` +
    o(wax, 'o p') +
    reveal(hatch(`<path d="${wax}"/>`, [160, 376, 320, 406], 45, 3.6)) +
    rect(220, 390, 40, 15, 'o p') +
    rect(230, 395, 20, 6, 'o p') +
    reveal(hatch('<rect x="230" y="395" width="20" height="6"/>', [230, 395, 250, 401], 90, 2)) +
    t('M222 398H214M258 398H266') +
    `</g>` +
    // thickness of the wax
    `<path class="t" data-ext d="M322 378H352M322 404H352"/>` +
    t('M346 366V418') +
    `<path class="f" d="M346 378l-3 -9h6zM346 404l3 9h-6z"/>`;
  return { w: W, h: 450, svg, anchors: [{ name: 'hero', x: 240, y: 222, rot: -4, size: 150 }] };
}

/* ---------- step 1: a sheet written on, a pen resting on it ---------- */
function write(): Scene {
  const lines = [50, 72, 94, 116, 138, 160, 182, 204];
  const ends = [196, 308, 300, 312, 290, 306, 296, 232];
  const starts = [140, 140, 140, 140, 140, 140, 140, 140];
  const sheet = lines.map((y, i) => t(scribble(starts[i], ends[i], y, 11 + i * 7))).join('');
  const pen =
    `<g transform="translate(237 205) rotate(-26)">` +
    o('M0 0C12 -3 26 -7 36 -8.5L36 8.5C26 7 12 3 0 0Z', 'o p') +
    t('M2 0H34') +
    `<circle class="t" cx="26" cy="0" r="1.7"/>` +
    o('M36 -8.5L74 -9.5V9.5L36 8.5Z', 'o p') +
    t('M46 -9V9M54 -9.2V9.2') +
    o('M74 -10.5H232C242 -10.5 248 -6 248 0C248 6 242 10.5 232 10.5H74Z', 'o p') +
    t('M79 -10.5V10.5M83 -10.5V10.5M208 -10.5V10.5M212 -10.5V10.5') +
    o('M150 -10.5V-15H228V-10.5', 'o p') +
    reveal(h('M88 4H204M88 6.4H204M88 8.6H204M216 4H242M216 6.4H240') + h('M12 2.4L32 5.6M16 3.4L34 6.4')) +
    `</g>`;
  const svg =
    `<g transform="rotate(-4 220 150)">` +
    reveal(hatch('<rect x="117" y="25" width="220" height="262"/>', [117, 25, 337, 287], 45, 3)) +
    rect(110, 18, 220, 262, 'o p') +
    t('M128 18V280') +
    sheet +
    `</g>` +
    pen;
  return { w: W, h: 300, svg, anchors: [] };
}

/** A brass-collared seal stamp with a turned wooden knob, standing on the vertical axis x = 200. */
function stamp(): string {
  const knob = 'M187 150V104C187 96 176 92 176 76C176 56 188 42 200 42C212 42 224 56 224 76C224 92 213 96 213 104V150Z';
  const head = 'M144 156H256V165L248 172H152L144 165Z';
  return (
    o(knob, 'o p') +
    reveal(hatchSide(`<path d="${knob}"/>`, [176, 42, 224, 150], [201, 40, 26, 112], 90, 2.2) + hatchSide(`<path d="${knob}"/>`, [176, 42, 224, 150], [190, 40, 11, 112], 90, 4.4)) +
    t('M187 112H213M187 117H213M178 80H222M180 66H220') +
    rect(184, 148, 32, 8, 'o p', 1.5) +
    o(head, 'o p') +
    reveal(hatchSide(`<path d="${head}"/>`, [144, 156, 256, 172], [216, 154, 44, 20], 90, 2.2)) +
    t('M144 165H256')
  );
}

/** A small deep wax-melting spoon with a pouring lip and a long thin turned handle, drawn in side view. */
function meltingSpoon(): string {
  const bowl = 'M-28 0C-28 22 -14 28 0 28C13 28 25 22 28 8L42 -5L29 -2Z';
  return (
    `<g transform="translate(392 262) rotate(25)">` +
    `<g transform="translate(-31 0) scale(-1 1)">${o(handleOutline(150, 0.55), 'o p')}${t(handleDetail(150, 0.55).grooves)}${reveal(h(handleDetail(150, 0.55).shade))}</g>` +
    `<g transform="scale(1.25)">` +
    o(bowl, 'o p') +
    reveal(hatchSide(`<path d="${bowl}"/>`, [-28, -6, 42, 30], [4, -8, 40, 40], 60, 2.6) + hatch('<ellipse cx="0" cy="2" rx="22" ry="3.5"/>', [-22, -2, 22, 6], 0, 1.4)) +
    `<ellipse class="o p" data-draw pathLength="1" cx="0" cy="0" rx="28" ry="5"/>` +
    reveal(hatch('<ellipse cx="0" cy="0.5" rx="22" ry="3.4"/>', [-22, -3, 22, 4], 0, 1.4)) +
    `</g></g>` +
    o('M440 293C440 288 444 285 444 282C444 288 448 291 448 296C448 302 440 302 440 293Z', 'o p')
  );
}

/* ---------- step 2: the stamp, the spoon over its flame, and the envelope they are for ---------- */
function seal(): Scene {
  const flapTop = 250;
  const flapTip = 355;
  const svg =
    c('M180 120V470') +
    rect(30, 250, 300, 170, 'o p') +
    t('M30 420L170 306M330 420L190 306') +
    reveal(hatch(`<path d="M30 ${flapTop + 9}L180 ${flapTip + 9}L330 ${flapTop + 9}Z"/>`, [30, 250, 330, 365], 45, 3)) +
    o(`M30 ${flapTop}L330 ${flapTop}L180 ${flapTip}Z`, 'o p') +
    t(`M44 ${flapTop + 5}L180 ${flapTip - 7}L316 ${flapTop + 5}`) +
    `<g transform="translate(-20 106)">${stamp()}</g>` +
    // the spoon, held over a small flame
    candle(380, 342, 410) +
    flame(380, 296, 0.88) +
    meltingSpoon() +
    // width of the envelope
    t('M30 428V470M330 428V470M30 462H330') +
    arrows(30, 330, 462);
  return { w: W, h: 500, svg, anchors: [{ name: 'envelope', x: 180, y: 350, rot: 5, size: SEAL_UNITS }] };
}

/* ---------- step 3: a pillar box, and the letter leaning against it ---------- */
function send(): Scene {
  const body = '<rect x="96" y="127" width="108" height="203"/>';
  const dome = '<path d="M90 120C90 62 210 62 210 120Z"/>';
  // the envelope stands on a corner at P and leans on the box, tilted by 20 degrees
  const P = { x: 252, y: 350 };
  const a = (-20 * Math.PI) / 180;
  const at = (lx: number, ly: number): [number, number] => [
    Math.round((P.x + lx * Math.cos(a) - ly * Math.sin(a)) * 10) / 10,
    Math.round((P.y + lx * Math.sin(a) + ly * Math.cos(a)) * 10) / 10,
  ];
  const tip = at(115, -62);
  const svg =
    o('M16 350H470') +
    reveal(hatch('<rect x="16" y="350" width="454" height="24"/>', [16, 350, 470, 374], 45, 7)) +
    rect(84, 330, 132, 20, 'o p') +
    t('M84 337H216') +
    rect(96, 127, 108, 203, 'o p') +
    reveal(
      hatchSide(body, [96, 127, 204, 330], [184, 127, 22, 203], 90, 2.2) +
        hatchSide(body, [96, 127, 204, 330], [170, 127, 14, 203], 90, 4.4) +
        hatchSide(body, [96, 127, 204, 330], [96, 127, 7, 203], 90, 4.4),
    ) +
    rect(90, 120, 120, 7, 'o p') +
    o('M90 120C90 62 210 62 210 120Z', 'o p') +
    reveal(hatchSide(dome, [90, 62, 210, 120], [170, 60, 44, 64], 70, 2.6)) +
    o('M146 77V72A4 4 0 1 1 154 72V77', 'o p') +
    rect(112, 150, 76, 40, 'o p', 4) +
    rect(122, 162, 56, 12, 'o p', 6) +
    reveal(hatch('<rect x="122" y="162" width="56" height="12" rx="6"/>', [122, 162, 178, 174], 90, 1.5)) +
    t('M120 158H180') +
    o('M116 300V222C116 208 184 208 184 222V300Z', 'o p') +
    t('M122 294V224C122 214 178 214 178 224V294Z') +
    t('M111 232h5v10h-5zM111 278h5v10h-5z') +
    `<circle class="t" cx="170" cy="262" r="4"/>` +
    t('M170 262V267') +
    // the shadow it throws on the ground
    reveal(hatch('<path d="M252 350L482 350L482 356L264 356Z"/>', [250, 348, 482, 358], 45, 2.4)) +
    // the letter itself, back face with its flap
    `<g transform="translate(${P.x} ${P.y}) rotate(-20)">` +
    rect(0, -165, 230, 165, 'o p') +
    t('M0 0L100 -78M230 0L130 -78') +
    reveal(hatch('<path d="M0 -156L115 -62L230 -156Z"/>', [0, -165, 230, -60], 45, 3)) +
    o('M0 -165L230 -165L115 -71Z', 'o p') +
    t('M10 -161L115 -80L220 -161') +
    `</g>` +
    c(`M${at(0, -120)[0]} ${at(0, -120)[1]}C188 190 194 176 188 170`);
  return { w: W, h: 400, svg, anchors: [{ name: 'postbox', x: tip[0], y: tip[1], rot: -20, size: SEAL_UNITS }] };
}

/* ---------- step 4: a cutaway through the wax, the chip inside, a phone above ---------- */
function tapStep(): Scene {
  const wax = 'M128 172C126 150 138 136 156 136C176 136 182 146 200 146H280C298 146 304 136 324 136C342 136 354 150 352 172Z';
  const arc = (r: number): string => {
    const a0 = (-125 * Math.PI) / 180;
    const a1 = (-55 * Math.PI) / 180;
    const f = (n: number): number => Math.round(n * 100) / 100;
    return `M${f(240 + r * Math.cos(a0))} ${f(162 + r * Math.sin(a0))}A${r} ${r} 0 0 1 ${f(240 + r * Math.cos(a1))} ${f(162 + r * Math.sin(a1))}`;
  };
  const coil = [146, 158, 170, 182, 194, 286, 298, 310, 322, 334]
    .map((x) => `<circle class="t" cx="${x}" cy="162" r="2.6"/>`)
    .join('');
  const svg =
    c('M240 14V232') +
    // paper in section, with its torn ends
    o('M30 172H450M30 178H450') +
    reveal(hatch('<rect x="30" y="172" width="420" height="6"/>', [30, 172, 450, 178], 45, 3)) +
    o(wax, 'o p') +
    reveal(hatch(`<path d="${wax}"/>`, [126, 134, 354, 174], 45, 4.2)) +
    rect(208, 150, 64, 22, 'o p') +
    rect(226, 156, 28, 12, 'o p') +
    reveal(hatch('<rect x="226" y="156" width="28" height="12"/>', [226, 156, 254, 168], 90, 2.2)) +
    t('M196 162H208M272 162H284M214 162H226M254 162H266') +
    coil +
    // the phone, edge on
    rect(96, 40, 288, 14, 'o p', 7) +
    t('M104 47H376') +
    rect(324, 54, 44, 6, 'o p', 3) +
    reveal(hatch('<rect x="96" y="40" width="288" height="14" rx="7"/>', [96, 40, 384, 54], 90, 3)) +
    o(arc(40)) +
    o(arc(64)) +
    o(arc(88));
  return { w: W, h: 240, svg, anchors: [] };
}

/* ---------- the tap demo: a phone facing the seal ---------- */
function tapDemo(): Scene {
  const px = 270;
  const sx = 120;
  const sy = 230;
  const wave = (r: number, n: number): string => {
    const a = (38 * Math.PI) / 180;
    const f = (n: number): number => Math.round(n * 100) / 100;
    return `<path class="o wave w${n}" d="M${f(sx + r * Math.cos(a))} ${f(sy - r * Math.sin(a))}A${r} ${r} 0 0 1 ${f(sx + r * Math.cos(a))} ${f(sy + r * Math.sin(a))}"/>`;
  };
  const screen = '<rect x="282" y="96" width="166" height="272" rx="6"/>';
  const svg =
    c(`M16 ${sy}H464`) +
    wave(56, 1) +
    wave(70, 2) +
    wave(84, 3) +
    `<g class="phone">` +
    rect(px, 62, 190, 340, 'o p phone-body', 28) +
    t('M276 92V372M454 92V372') +
    rect(282, 96, 166, 272, 'o p', 6) +
    `<g class="screen-off">${hatch(screen, [282, 96, 448, 368], 45, 4.4)}</g>` +
    `<g class="screen-on">` +
    t('M282 122H448') +
    `<circle class="t" cx="298" cy="109" r="4.5"/>` +
    t('M420 104H438M420 109H438M420 114H438') +
    // an opened letter, drawn in the same line: the flap, the sheet drawn up, the envelope in front
    o('M298 216L365 164L432 216Z', 'o p') +
    rect(310, 138, 110, 108, 'o p') +
    t(scribble(324, 384, 158, 5)) +
    t(scribble(324, 406, 171, 9)) +
    t(scribble(324, 398, 184, 13)) +
    t(scribble(324, 372, 197, 17)) +
    `<path class="o" transform="translate(396 205)" d="${heartPath(6)}"/>` +
    rect(298, 216, 134, 64, 'o p') +
    t('M298 280L342 246M432 280L388 246') +
    `</g>` +
    t('M340 80H390') +
    `<circle class="t" cx="326" cy="80" r="3.4"/>` +
    t('M268 140V176M462 160V204') +
    `</g>`;
  return { w: W, h: 460, svg, anchors: [{ name: 'phone', x: sx, y: sy, rot: 4, size: SEAL_UNITS }] };
}

/* ---------- uses ---------- */
function rings(): Scene {
  const annulus = (cx: number): string =>
    `M${cx + 40} 78A40 40 0 1 0 ${cx - 40} 78A40 40 0 1 0 ${cx + 40} 78ZM${cx + 31} 78A31 31 0 1 0 ${cx - 31} 78A31 31 0 1 0 ${cx + 31} 78Z`;
  const band = (cx: number): string =>
    `<path class="o p" fill-rule="evenodd" d="${annulus(cx)}"/>` +
    reveal(
      hatch(`<path clip-rule="evenodd" d="${annulus(cx)}"/>`, [cx - 40, 38, cx + 40, 118], 45, 3.4) +
        hatchSide(`<path clip-rule="evenodd" d="${annulus(cx)}"/>`, [cx - 40, 38, cx + 40, 118], [cx, 40, 42, 80], -45, 3.4),
    ) +
    `<circle class="t" cx="${cx}" cy="78" r="35.5"/>`;
  const topId = 'ringTop';
  const svg =
    band(93) +
    band(147) +
    `<clipPath id="${topId}"><rect x="106" y="30" width="60" height="48"/></clipPath>` +
    `<g clip-path="url(#${topId})">${band(93)}</g>`;
  return { x: 46, y: 10, w: 150, h: 130, svg, anchors: [] };
}

function note(): Scene {
  const heart = heartPath(9);
  const svg =
    reveal(hatch('<rect x="60" y="34" width="132" height="96"/>', [60, 34, 192, 130], 45, 3)) +
    rect(54, 28, 132, 96, 'o p') +
    t(scribble(70, 120, 50, 21)) +
    t(scribble(70, 150, 68, 23)) +
    t(scribble(70, 160, 84, 29)) +
    t(scribble(70, 144, 100, 31)) +
    o('M158 28L186 56L158 56Z', 'o p') +
    reveal(hatch('<path d="M158 56L186 56L158 28Z"/>', [158, 28, 186, 56], 135, 2.6)) +
    `<path class="o" transform="translate(166 104)" d="${heart}"/>`;
  return { x: 46, y: 10, w: 150, h: 130, svg, anchors: [] };
}

/* ---------- contact: a pen, and the line it has just drawn ---------- */
function contact(): Scene {
  const svg =
    o('M24 104C56 84 78 118 112 100C138 86 150 80 168 90C176 94 184 94 190 92') +
    o('M150 100C160 112 176 112 182 100', 't') +
    `<g transform="translate(192 92) rotate(-14)">` +
    o('M0 0C12 -3 26 -7 36 -8.5L36 8.5C26 7 12 3 0 0Z', 'o p') +
    t('M2 0H34') +
    `<circle class="t" cx="26" cy="0" r="1.7"/>` +
    o('M36 -8.5L74 -9.5V9.5L36 8.5Z', 'o p') +
    t('M46 -9V9M54 -9.2V9.2') +
    o('M74 -10.5H232C242 -10.5 248 -6 248 0C248 6 242 10.5 232 10.5H74Z', 'o p') +
    t('M79 -10.5V10.5M83 -10.5V10.5M208 -10.5V10.5M212 -10.5V10.5') +
    reveal(h('M88 4H204M88 6.4H204M88 8.6H204M216 4H242M216 6.4H240')) +
    `</g>`;
  return { w: W, h: 150, svg, anchors: [] };
}

export const scenes: Record<string, Scene> = {
  hero: hero(),
  write: write(),
  seal: seal(),
  send: send(),
  tapStep: tapStep(),
  tap: tapDemo(),
  rings: rings(),
  note: note(),
  contact: contact(),
};
