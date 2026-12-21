// The curtain raiser: on the first visit of a session the page opens behind a pair of engraved velvet curtains.
// A wax seal sits across the seam; it presses in, cracks, and the curtains gather to the sides as the page
// draws itself in. A tap, a key or a scroll opens it at once. The inline script in index.html decides whether
// it plays (adding html.curtain-on before first paint), so nothing flashes for anyone who does not see it.

import { Hand, seal, type P } from './pencraft';

const NS = 'http://www.w3.org/2000/svg';
const KEY = 'curtain';

// ---- drawing --------------------------------------------------------------------------------------------------

const svgEl = (attrs: Record<string, string>): SVGSVGElement => {
  const s = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('focusable', 'false');
  return s;
};
const pathEl = (parent: Element, cls: string, d: string): void => {
  if (!d) return;
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('class', cls);
  p.setAttribute('d', d);
  parent.appendChild(p);
};

/** One drape, 500 wide by 1000 tall, its seam on the right (the left curtain; the right one is mirrored). */
function drape(seed: number): SVGSVGElement {
  const h = new Hand(seed);
  const s = svgEl({ viewBox: '0 0 500 1000', preserveAspectRatio: 'none', class: 'drape' });
  pathEl(s, 'cv-cloth', 'M0 0H500V1000H0Z');
  // Velvet in engraving: each fold's crest catches the light as a bundle of fine lines; the troughs stay dark.
  const folds = 9;
  let lit = '';
  let soft = '';
  let faint = '';
  for (let i = 0; i < folds; i++) {
    const xc = ((i + 0.5) / folds) * 500 + h.range(-8, 8);
    const amp = h.range(4, 11);
    const phase = h.range(0, 6.28);
    const flare = (i - folds / 2) * 2.6; // folds spread a little where the cloth meets the floor
    const width = h.range(9, 15);
    for (let k = -5; k <= 5; k++) {
      const off = (k / 5) * width;
      const pts: P[] = [];
      const top = h.range(-10, 40) + Math.abs(k) * h.range(4, 14);
      const bottom = 1000 - Math.abs(k) * h.range(2, 9) - h.range(0, 20);
      for (let y = top; y <= bottom; y += 70) {
        const t = y / 1000;
        pts.push([xc + off * (1 + t * 0.5) + amp * Math.sin(t * Math.PI * 0.9 + phase) + flare * t * t * 6, y]);
      }
      pts.push([xc + off * 1.5 + amp * Math.sin(0.9 * Math.PI + phase) + flare * 6, bottom]);
      const d = h.curve(pts);
      if (Math.abs(k) <= 1) lit += d;
      else if (Math.abs(k) <= 3) soft += d;
      else faint += d;
    }
  }
  pathEl(s, 'cv-faint', faint);
  pathEl(s, 'cv-soft', soft);
  pathEl(s, 'cv-lit', lit);
  // the hem, scalloped where each fold meets the floor, with a gold bullion fringe below it
  const hem: P[] = [];
  for (let x = 0; x <= 500; x += 500 / folds / 2) hem.push([x, 968 + (Math.round(x / (500 / folds / 2)) % 2 ? 9 : 0) + h.range(-2, 2)]);
  pathEl(s, 'cv-lit', h.curve(hem));
  let fringe = '';
  for (let x = 2; x < 500; x += 4.2) {
    const y0 = 972 + h.range(-2, 4);
    fringe += h.line([x, y0], [x + h.range(-1, 1), 1000 + h.range(0, 6)], { over: 0 });
  }
  pathEl(s, 'cv-gold', fringe);
  // a gold braid down the seam edge
  let braid = h.line([491, -5], [491, 1005], { over: 0 }) + h.line([497, -5], [497, 1005], { over: 0 });
  for (let y = 0; y < 1000; y += 9) braid += `M491 ${y}L497 ${y + 6}`;
  pathEl(s, 'cv-gold', braid);
  return s;
}

/** The pelmet across the top: swags of the same velvet, a gold fringe and tassels where they meet. */
function valance(): SVGSVGElement {
  const h = new Hand(23);
  const s = svgEl({ viewBox: '0 0 1600 150', preserveAspectRatio: 'xMidYMin slice', class: 'valance-art' });
  const swags = 5;
  const w = 1600 / swags;
  let outline = `M-10 -10H1610V40`;
  const edge: P[] = [];
  for (let i = 0; i < swags; i++) {
    const x0 = i * w;
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      edge.push([x0 + t * w, 40 + Math.sin(t * Math.PI) * 78]);
    }
  }
  outline += edge
    .slice()
    .reverse()
    .map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`)
    .join('');
  outline += 'L-10 40Z';
  pathEl(s, 'cv-cloth', outline);
  // each swag drapes in concentric folds
  let lit = '';
  let soft = '';
  for (let i = 0; i < swags; i++) {
    const x0 = i * w;
    for (let f = 1; f <= 7; f++) {
      const depth = 40 + f * 10;
      const pts: P[] = [];
      for (let k = 0; k <= 10; k++) {
        const t = 0.06 + (k / 10) * 0.88;
        pts.push([x0 + t * w, 12 + Math.sin(t * Math.PI) * (depth - 12) * (0.4 + f * 0.085) + h.range(-1, 1)]);
      }
      if (f % 3 === 0) lit += h.curve(pts);
      else soft += h.curve(pts);
    }
  }
  pathEl(s, 'cv-soft', soft);
  pathEl(s, 'cv-lit', lit);
  pathEl(s, 'cv-lit', h.curve(edge));
  // fringe along the scalloped edge, and a cord along the top
  let fringe = '';
  for (let i = 0; i < edge.length - 1; i++) {
    const [ax, ay] = edge[i];
    const [bx, by] = edge[i + 1];
    for (let t = 0; t < 1; t += 0.34) {
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      fringe += `M${x.toFixed(1)} ${y.toFixed(1)}L${(x + h.range(-0.6, 0.6)).toFixed(1)} ${(y + h.range(9, 13)).toFixed(1)}`;
    }
  }
  pathEl(s, 'cv-gold', fringe);
  let cord = h.line([-10, 10], [1610, 10], { over: 0 }) + h.line([-10, 15], [1610, 15], { over: 0 });
  for (let x = 0; x < 1600; x += 7) cord += `M${x} 10L${x + 5} 15`;
  pathEl(s, 'cv-gold', cord);
  // tassels where the swags meet
  let tassels = '';
  for (let i = 0; i <= swags; i++) {
    const x = i * w;
    tassels += h.ellipse(x, 46, 6, 6, { wobble: 0.04 });
    tassels += h.curve([[x - 7, 54], [x - 9, 66], [x - 4, 74], [x + 4, 74], [x + 9, 66], [x + 7, 54]]);
    for (let k = -4; k <= 4; k++) tassels += h.line([x + k * 1.6, 74], [x + k * 2, 102 + h.range(-3, 3)], { over: 0 });
    tassels += h.line([x - 8, 79], [x + 8, 79], { over: 0 });
  }
  pathEl(s, 'cv-gold', tassels);
  return s;
}

/** One half of the seal; the crack runs down its middle. */
function sealHalf(side: 'left' | 'right', initial: string): SVGSVGElement {
  const h = new Hand(71);
  const s = svgEl({ viewBox: '0 0 200 200', class: `seal-half seal-${side}` });
  const crack: P[] = [[101, -4], [97, 30], [104, 58], [96, 88], [103, 118], [97, 146], [102, 172], [99, 204]];
  const clip = document.createElementNS(NS, 'clipPath');
  clip.id = `seal-clip-${side}`;
  const cp = document.createElementNS(NS, 'path');
  const edge = side === 'left' ? -10 : 210;
  cp.setAttribute('d', `M${edge} -10${crack.map(([x, y]) => `L${x} ${y}`).join('')}L${edge} 210Z`);
  clip.appendChild(cp);
  s.appendChild(clip);
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('clip-path', `url(#seal-clip-${side})`);
  s.appendChild(g);
  for (const item of seal(h, 100, 100, 78, initial, { start: 0.3 })) {
    if (item.text) {
      const t = document.createElementNS(NS, 'text');
      t.setAttribute('class', 'cv-initial');
      t.setAttribute('x', String(item.text.x));
      t.setAttribute('y', String(item.text.y + 6));
      t.setAttribute('font-size', String(item.text.size * 1.1));
      t.setAttribute('text-anchor', 'middle');
      t.textContent = item.text.value;
      g.appendChild(t);
    } else {
      pathEl(g, `cv-seal-${item.cls}`, item.d ?? '');
    }
  }
  // a ring of pressed beading, as a brass die leaves on good wax
  let beads = '';
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * Math.PI * 2;
    const r = 61;
    beads += `M${(100 + Math.cos(a) * r).toFixed(1)} ${(100 + Math.sin(a) * r).toFixed(1)}m-1.4 0a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0`;
  }
  pathEl(g, 'cv-seal-bead', beads);
  // the broken edge shows a lighter core of wax
  pathEl(s, 'cv-crack', h.curve(crack));
  return s;
}

// ---- playing it ---------------------------------------------------------------------------------------------------

export interface Curtain {
  /** Resolves when the curtains start to part: the page can start drawing itself in. */
  parting: Promise<void>;
  /** Resolves when the curtain has gone. */
  done: Promise<void>;
}

const resolved: Curtain = { parting: Promise.resolve(), done: Promise.resolve() };

export function raiseCurtain(initial: string): Curtain {
  const root = document.documentElement;
  const host = document.querySelector<HTMLElement>('.curtain');
  if (!host || !root.classList.contains('curtain-on')) {
    host?.remove();
    return resolved;
  }
  try {
    sessionStorage.setItem(KEY, '1');
  } catch {
    /* private mode: it may play again, which is fine */
  }

  const left = document.createElement('div');
  left.className = 'cv-panel cv-left';
  const right = document.createElement('div');
  right.className = 'cv-panel cv-right';
  const gather = (svg: SVGSVGElement): HTMLElement => {
    const g = document.createElement('div');
    g.className = 'cv-gather';
    g.append(svg);
    return g;
  };
  left.append(gather(drape(11)), sealHalf('left', initial));
  right.append(gather(drape(29)), sealHalf('right', initial));
  const top = document.createElement('div');
  top.className = 'cv-valance';
  top.append(valance());
  host.append(left, right, top);
  host.classList.add('cv-ready');

  let partingDone: () => void = () => undefined;
  let finished: () => void = () => undefined;
  const parting = new Promise<void>((r) => (partingDone = r));
  const done = new Promise<void>((r) => (finished = r));

  const timers: number[] = [];
  const at = (ms: number, fn: () => void): void => {
    timers.push(window.setTimeout(fn, ms));
  };
  let stage = 0;
  let skipped = false;
  const SKIP = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
  // a tap, a key or a scroll opens it at once
  function skip(): void {
    if (skipped || stage >= 3) return;
    skipped = true;
    timers.forEach(clearTimeout);
    timers.length = 0;
    host?.classList.add('cv-fast');
    open();
    at(650, leave);
    at(1300, finish);
  }
  const open = (): void => {
    if (stage >= 2) return;
    stage = 2;
    host.classList.add('cv-pressed', 'cv-open');
    root.classList.add('curtain-opening');
    partingDone();
  };
  const leave = (): void => {
    if (stage >= 3) return;
    stage = 3;
    host.classList.add('cv-gone');
  };
  const finish = (): void => {
    if (stage >= 4) return;
    stage = 4;
    timers.forEach(clearTimeout);
    host.remove();
    root.classList.remove('curtain-on', 'curtain-opening');
    for (const ev of SKIP) window.removeEventListener(ev, skip, true);
    finished();
  };
  // the sequence: press the seal, crack it, part the curtains, lift the pelmet
  at(60, () => {
    stage = 1;
    host.classList.add('cv-pressed');
  });
  at(1150, open);
  at(2550, leave);
  at(3350, finish);

  for (const ev of SKIP) window.addEventListener(ev, skip, { capture: true, passive: true });
  host.addEventListener('transitionend', (e) => {
    if (stage === 3 && e.target === top) finish();
  });

  return { parting, done };
}
