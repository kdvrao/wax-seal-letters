import type { P } from './pencraft';

const NS = 'http://www.w3.org/2000/svg';

interface Anchor {
  p: P;
  kind: string;
}

interface Chunk {
  el: SVGPathElement;
  start: number;
  len: number;
}

/** Catmull-Rom through the waypoints, sampled densely. */
function sample(pts: P[], per = 10): P[] {
  const out: P[] = [];
  const at = (i: number): P => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const steps = Math.max(per, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 5));
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** A downward loop, like the curl a pen makes when it changes its mind. Starts and ends on x = mx. */
function loop(mx: number, my: number, r: number, side: number): P[] {
  const k = r * 0.5;
  const pts: P[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    pts.push([mx + side * r * (1 - Math.cos(a)), my + k * a + r * Math.sin(a)]);
  }
  return pts;
}

const fmt = (n: number): string => (Math.round(n * 10) / 10).toString();

export interface Pen {
  refresh(): void;
  destroy(): void;
}

/**
 * One pen line. It is rebuilt from the real positions of every `[data-pen]` anchor, so it joins the
 * drawings at any width. It is revealed as the page scrolls.
 */
export function createPen(reduced: () => boolean): Pen {
  const svg = document.createElementNS(NS, 'svg');
  svg.id = 'pen';
  svg.setAttribute('aria-hidden', 'true');
  const trace = document.createElementNS(NS, 'path');
  trace.id = 'pen-trace';
  trace.setAttribute('fill', 'none');
  const group = document.createElementNS(NS, 'g');
  group.setAttribute('class', 'line');
  svg.append(trace, group);
  document.body.prepend(svg);

  let chunks: Chunk[] = [];
  let lens: number[] = [];
  let ymax: number[] = [];
  let total = 0;
  let shown = -1;
  let raf = 0;

  function route(A: P, B: P, index: number, W: number, laneX: number, boxes: DOMRect[], ox: number, oy: number): P[] {
    const hits = (pts: P[]): number => {
      let n = 0;
      for (let i = 4; i < pts.length - 4; i += 2) {
        const [x, y] = pts[i];
        for (const b of boxes) {
          if (x > b.left - ox - 6 && x < b.right - ox + 6 && y > b.top - oy - 4 && y < b.bottom - oy + 4) {
            n++;
            break;
          }
        }
      }
      return n;
    };
    const dy = B[1] - A[1];
    const dx = B[0] - A[0];
    const side = index % 2 === 0 ? 1 : -1;
    const mid: P = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
    const wob = 14 * side;
    const way: P[] = [A, [A[0], A[1] + 20]];
    if (index % 3 === 1 && dy > 220 && Math.abs(dx) < W * 0.5) {
      way.push([mid[0] + wob * 0.2, mid[1] - 70], [mid[0], mid[1] - 36], ...loop(mid[0], mid[1] - 36, 20, side).slice(1), [mid[0] + wob * 0.3, mid[1] + 86]);
    } else {
      way.push([A[0] + dx * 0.3 + wob, A[1] + dy * 0.34], mid, [A[0] + dx * 0.7 - wob, A[1] + dy * 0.66]);
    }
    way.push([B[0], B[1] - 20], B);
    const direct = sample(way);
    if (hits(direct) === 0) return direct;
    // the direct way crosses writing: take the margin instead
    let best = direct;
    let bestHits = hits(direct);
    for (const lane of [laneX, W - laneX]) {
      const far = [A, [A[0], A[1] + 12], [lane + (A[0] - lane) * 0.4, A[1] + 26], [lane, A[1] + 46], [lane + 3 * side, (A[1] + B[1]) / 2], [lane, B[1] - 76], [lane + (B[0] - lane) * 0.45, B[1] - 52], [B[0], B[1] - 30], B] as P[];
      const pts = sample(far);
      const n = hits(pts);
      if (n < bestHits) {
        best = pts;
        bestHits = n;
      }
      if (n === 0) break;
    }
    return best;
  }

  function build(): void {
    const body = document.body.getBoundingClientRect();
    const W = Math.round(body.width);
    const H = Math.round(body.height);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const anchors: Anchor[] = [...document.querySelectorAll<SVGElement>('[data-pen]')].map((el) => {
      const r = el.getBoundingClientRect();
      return { p: [r.left + r.width / 2 - body.left, r.top + r.height / 2 - body.top] as P, kind: el.dataset.pen ?? '' };
    });
    const boxes = [...document.querySelectorAll<HTMLElement>('main h1, main h2, main h3, main p, main button, main a, .stage-phone, [data-testid="letter"]')]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0);
    const main = document.querySelector('main')?.getBoundingClientRect();
    const laneX = Math.max(8, Math.min(40, ((main?.left ?? 24) - body.left) * 0.5));

    const parts: P[][] = [];
    let idx = 0;
    for (let i = 0; i + 1 < anchors.length; i++) {
      if (anchors[i].kind === 'out' && anchors[i + 1].kind === 'in') {
        parts.push(route(anchors[i].p, anchors[i + 1].p, idx++, W, laneX, boxes, body.left, body.top));
      }
    }

    // a hand never travels in a straight line: a slow sway that dies away at both ends
    const all: P[] = [];
    const partsDense: P[][] = [];
    let d = '';
    lens = [];
    ymax = [];
    total = 0;
    chunks.forEach((c) => c.el.remove());
    chunks = [];
    let phase = 1.7;
    for (const pts of parts) {
      const dense: P[] = [];
      const lenAt: number[] = [0];
      for (let i = 1; i < pts.length; i++) lenAt.push(lenAt[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const L = lenAt[lenAt.length - 1];
      for (let i = 0; i < pts.length; i++) {
        const s = lenAt[i];
        const taper = Math.min(1, s / 40, (L - s) / 40);
        dense.push([pts[i][0] + 1.6 * Math.sin(s / 61 + phase) * taper, pts[i][1] + 1.2 * Math.sin(s / 47 + phase * 2) * taper]);
      }
      phase += 2.3;
      dense[0] = pts[0];
      dense[dense.length - 1] = pts[pts.length - 1];
      d += `M${fmt(dense[0][0])} ${fmt(dense[0][1])}` + dense.slice(1).map((p) => `L${fmt(p[0])} ${fmt(p[1])}`).join('');
      all.push(...dense);
      partsDense.push(dense);
      // chunks of a pen stroke, each a little thicker or thinner than the one before
      let start = total;
      let acc: P[] = [dense[0]];
      let accLen = 0;
      const flush = (): void => {
        if (acc.length < 2) return;
        const mid = start + accLen / 2;
        const press = 0.5 + 0.5 * Math.sin(mid / 53 + 0.7) * (0.65 + 0.35 * Math.sin(mid / 19 + 2));
        const width = 1.7 + 1.5 * press;
        const el = document.createElementNS(NS, 'path');
        el.setAttribute('d', 'M' + acc.map((p) => `${fmt(p[0])} ${fmt(p[1])}`).join('L'));
        el.setAttribute('stroke-width', width.toFixed(2));
        group.appendChild(el);
        chunks.push({ el, start, len: accLen });
        start += accLen;
        acc = [acc[acc.length - 1]];
        accLen = 0;
      };
      for (let i = 1; i < dense.length; i++) {
        const seg = Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
        acc.push(dense[i]);
        accLen += seg;
        total += seg;
        if (accLen > 26) flush();
      }
      flush();
    }
    // length along the whole line at every sample
    lens = [];
    let run = 0;
    for (const part of partsDense) {
      for (let i = 0; i < part.length; i++) {
        if (i > 0) run += Math.hypot(part[i][0] - part[i - 1][0], part[i][1] - part[i - 1][1]);
        lens.push(run);
      }
    }
    trace.setAttribute('d', d);
    // how far down the page the pen has got at every sample
    ymax = [];
    let top = -Infinity;
    for (const p of all) {
      top = Math.max(top, p[1]);
      ymax.push(top);
    }
    shown = -1;
    svg.dataset.ready = 'true';
    update();
  }

  function revealLength(): number {
    if (reduced()) return total;
    const bottom = window.scrollY + window.innerHeight;
    if (bottom >= document.documentElement.scrollHeight - 2) return total;
    const target = window.scrollY + window.innerHeight * 0.86;
    let lo = 0;
    let hi = ymax.length - 1;
    if (ymax[hi] < target) return total;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (ymax[mid] >= target) hi = mid;
      else lo = mid + 1;
    }
    return lens[lo] ?? 0;
  }

  function update(): void {
    raf = 0;
    const len = revealLength();
    const key = Math.round(len);
    svg.dataset.progress = total ? (len / total).toFixed(3) : '0';
    if (key === shown) return;
    shown = key;
    for (const c of chunks) {
      const el = c.el;
      if (c.start + c.len <= len) {
        el.style.visibility = 'visible';
        el.style.strokeDasharray = '';
        el.style.strokeDashoffset = '';
      } else if (c.start < len) {
        el.style.visibility = 'visible';
        el.style.strokeDasharray = `${c.len}`;
        el.style.strokeDashoffset = `${c.len - (len - c.start)}`;
      } else {
        el.style.visibility = 'hidden';
      }
    }
  }

  const schedule = (): void => {
    if (!raf) raf = requestAnimationFrame(update);
  };
  let rebuild = 0;
  const refresh = (): void => {
    cancelAnimationFrame(rebuild);
    rebuild = requestAnimationFrame(build);
  };
  const ro = new ResizeObserver(refresh);
  ro.observe(document.body);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', refresh);
  window.addEventListener('load', refresh);
  void document.fonts?.ready.then(refresh);
  refresh();

  return {
    refresh,
    destroy() {
      ro.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', refresh);
      window.removeEventListener('load', refresh);
      svg.remove();
    },
  };
}
