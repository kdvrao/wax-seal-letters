import { layoutNote, type NoteLayout } from './noteLayout';
import { NOTE_H, NOTE_W } from './textures';
import type { LetterHandle, LetterOptions } from './types';

// A still picture of the letter, made of real text. The sheet is sized in JS to fit the host the way the 3D sheet
// sits at rest; everything inside it is positioned in percent of the sheet and sized in container units, so
// the layout is the 3D note's layout at any size.
const CSS = `
.letter-fallback{box-sizing:border-box;margin:0;width:100%;height:100%;min-height:100%;display:flex;flex-direction:column;
  align-items:center;justify-content:center;gap:8px;position:relative}
.letter-fallback .lf-sheet{position:relative;flex:none;container-type:inline-size;overflow:hidden;border-radius:2px;
  box-shadow:0 1px 0 var(--lf-edge),0 2px 0 var(--lf-edge),0 3px 2px rgba(0,0,0,.18),0 10px 24px rgba(0,0,0,.22)}
.letter-fallback .lf-face{position:absolute;inset:0}
.letter-fallback .lf-face[hidden]{display:none}
.letter-fallback p{margin:0;position:absolute;white-space:nowrap}
.letter-fallback .lf-line{display:block}
.letter-fallback .lf-rule{position:absolute;left:0;width:100%;height:0;opacity:.55}
.letter-fallback .lf-seal{position:absolute;transform:translate(-50%,-50%);aspect-ratio:1;display:grid;place-items:center;
  border-radius:50% 46% 52% 48% / 48% 52% 46% 50%;font-weight:700;font-family:Georgia,"Times New Roman",serif;line-height:1}
.letter-fallback button{flex:none;font:inherit;font-size:1rem;min-height:44px;padding:.4rem .9rem;cursor:pointer;
  background:transparent;border:1px solid currentColor;border-radius:3px;color:inherit}
`;

const BUTTON_ROW = 52;
const FILL = 0.94;

/** A DOM letter for browsers without WebGL. It makes no WebGL calls. */
export function createFallbackLetter(opts: LetterOptions): LetterHandle {
  const { container, style, note } = opts;
  let side: 'front' | 'back' = 'front';
  let disposed = false;

  container.classList.add('letter-root');
  const css = document.createElement('style');
  css.textContent = CSS;
  const fig = document.createElement('figure');
  fig.className = 'letter-fallback';
  fig.dataset.letterMode = 'fallback';
  fig.style.setProperty('--lf-edge', style.paper.edgeColor);

  const paperAspect = style.paper.height / style.paper.width;
  const sheet = document.createElement('div');
  sheet.className = 'lf-sheet';
  sheet.style.background = style.paper.color;
  sheet.style.aspectRatio = `${style.paper.width} / ${style.paper.height}`;
  sheet.style.fontFamily = `${style.note.fontFamily}, cursive`;
  sheet.style.fontWeight = String(style.note.fontWeight);
  if (style.render.outline) sheet.style.outline = `2px solid ${style.render.outline.color}`;

  const front = document.createElement('div');
  front.className = 'lf-face lf-front';
  const back = document.createElement('div');
  back.className = 'lf-face lf-back';
  sheet.append(front, back);

  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = opts.flipLabel;
  button.addEventListener('click', () => flip());

  const cq = (canvasPx: number): string => `${((canvasPx / NOTE_W) * 100).toFixed(3)}cqw`;
  const pct = (v: number): string => `${(v * 100).toFixed(3)}%`;

  let measureCtx: CanvasRenderingContext2D | null = null;
  try {
    measureCtx = document.createElement('canvas').getContext('2d');
  } catch {
    measureCtx = null;
  }
  const font = (px: number): string => `${style.note.fontWeight} ${px}px ${style.note.fontFamily}, cursive`;
  const measure = (s: string, px: number): number => {
    if (!measureCtx) return s.length * px * 0.45;
    measureCtx.font = font(px);
    return measureCtx.measureText(s).width;
  };

  /** A text block whose first baseline sits at `baseline` (canvas px). */
  const block = (cls: string, baseline: number, x: number, fontPx: number, lineRatio: number): HTMLElement => {
    const p = document.createElement('p');
    p.className = cls;
    p.style.fontSize = cq(fontPx);
    p.style.lineHeight = String(lineRatio);
    p.style.top = pct((baseline - ((lineRatio - 1) / 2 + 0.85) * fontPx) / NOTE_H);
    p.style.left = pct(x / NOTE_W);
    return p;
  };

  const seal = (leftFrac: number, topFrac: number): HTMLElement => {
    const s = document.createElement('span');
    s.className = 'lf-seal';
    s.setAttribute('aria-hidden', 'true');
    s.textContent = style.seal.emblem.kind === 'heart' ? '\u2665' : (style.seal.emblem.text ?? note.sealText);
    s.style.left = pct(leftFrac);
    s.style.top = pct(topFrac);
    s.style.width = pct(2 * style.seal.radius);
    s.style.fontSize = cq(2 * style.seal.radius * NOTE_W * 0.5);
    s.style.background = style.seal.color;
    s.style.color = 'rgba(255,255,255,.3)';
    s.style.boxShadow =
      'inset 0 0 0 .35cqw rgba(0,0,0,.25), inset 0 .5cqw .8cqw rgba(255,255,255,.28), inset 0 -.8cqw 1.2cqw rgba(0,0,0,.4), 0 .5cqw 1cqw rgba(0,0,0,.4)';
    return s;
  };

  const build = (): void => {
    const layout: NoteLayout = layoutNote(measure, style, note, NOTE_W, NOTE_H);
    front.replaceChildren();
    back.replaceChildren();
    if (style.note.ruled) {
      for (const y of layout.rules) {
        const r = document.createElement('div');
        r.className = 'lf-rule';
        r.setAttribute('aria-hidden', 'true');
        r.style.top = pct(y / NOTE_H);
        r.style.borderTop = `1px solid ${style.note.ruled.color}`;
        front.append(r);
      }
    }
    const lineOf = (kind: 'greeting' | 'body' | 'signoff') => layout.lines.filter((l) => l.kind === kind);
    const greeting = lineOf('greeting')[0];
    const g = block('lf-greeting', greeting.y, greeting.x, layout.fontPx, 1);
    g.textContent = greeting.text;
    const bodyLines = lineOf('body');
    const b = block('lf-body', bodyLines[0]?.y ?? greeting.y, bodyLines[0]?.x ?? greeting.x, layout.fontPx, layout.step / layout.fontPx);
    bodyLines.forEach((l) => {
      const span = document.createElement('span');
      span.className = 'lf-line';
      span.textContent = `${l.text} `;
      b.append(span);
    });
    const sign = lineOf('signoff')[0];
    const s = block('lf-sign', sign.y, sign.x, layout.fontPx, 1);
    s.textContent = sign.text;
    front.append(g, b, s);
    if (style.seal.side === 'front' && layout.seal) front.append(seal(layout.seal.cx / NOTE_W, layout.seal.cy / NOTE_H));

    const addr = block('lf-addressee', NOTE_H * 0.27, 0, layout.fontPx * 1.3, 1);
    addr.textContent = note.addressee;
    addr.style.left = '50%';
    addr.style.transform = 'translateX(-50%)';
    addr.style.textAlign = 'center';
    back.append(addr);
    if (style.seal.side !== 'front') back.append(seal(0.5 + style.seal.position.x, 0.5 - style.seal.position.y * paperAspect));
    show();
  };

  const attrs = (): void => {
    container.dataset.letterMode = 'fallback';
    container.dataset.side = side;
    container.dataset.yaw = '0.000';
    container.dataset.pitch = '0.000';
    container.dataset.running = 'false';
  };

  const show = (): void => {
    front.hidden = side !== 'front';
    back.hidden = side !== 'back';
    fig.style.color = side === 'front' ? style.note.inkColor : style.note.backTextColor;
    sheet.style.color = fig.style.color;
    attrs();
  };

  // The sheet fits the host like the 3D sheet at rest, leaving a row for the button when the host has a height.
  const fit = (): void => {
    const w = container.clientWidth;
    // With the sheet shrunk away, a host that still has a height has its own; one that collapses grows with its content.
    sheet.style.width = '1px';
    const h = container.clientHeight > BUTTON_ROW + 16 ? container.clientHeight : 0;
    if (w < 1) {
      sheet.style.width = pct(FILL);
      return;
    }
    const width = h >= 1 ? Math.min(w * FILL, (h - BUTTON_ROW) * FILL / paperAspect) : w * FILL;
    sheet.style.width = `${Math.max(1, Math.floor(width))}px`;
  };

  const flip = (): void => {
    if (disposed) return;
    side = side === 'front' ? 'back' : 'front';
    show();
  };

  fig.append(sheet, button);
  container.append(css, fig);
  fig.setAttribute('aria-label', opts.ariaLabel);
  build();
  fit();
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
  ro?.observe(container);
  // The note's line breaks depend on the font, so lay it out again once it has loaded.
  if (typeof document !== 'undefined' && document.fonts?.load) {
    const text = `${note.greeting} ${note.body} ${note.signoff} ${note.addressee}`;
    document.fonts
      .load(font(style.note.fontSizePx), text)
      .then(() => {
        if (disposed) return;
        measureCtx = document.createElement('canvas').getContext('2d');
        build();
      })
      .catch(() => undefined);
  }

  return {
    mode: 'fallback',
    ready: Promise.resolve(),
    flip,
    rotateBy: () => {},
    reset: () => {
      if (side !== 'front') flip();
    },
    getState: () => ({ yaw: 0, pitch: 0, side, running: false }),
    stats: () => ({ renders: 0, loopActive: false, pixelRatio: 1, visible: true }),
    snapshot: () => '',
    dispose: () => {
      if (disposed) return;
      disposed = true;
      ro?.disconnect();
      css.remove();
      fig.remove();
      container.classList.remove('letter-root');
      for (const k of ['letterMode', 'side', 'yaw', 'pitch', 'running']) delete container.dataset[k];
    },
  };
}
