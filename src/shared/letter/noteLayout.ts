import type { LetterNote } from '../content';
import { wrapText } from './math';
import type { LetterStyle } from './types';

export interface NoteLine {
  text: string;
  x: number;
  y: number; // baseline
  kind: 'greeting' | 'body' | 'signoff';
}

export interface NoteLayout {
  fontPx: number;
  step: number;
  lines: NoteLine[];
  /** Centre and clearance radius in canvas pixels, only when the seal is on the front. */
  seal: { cx: number; cy: number; r: number } | null;
  /** Baselines of the ruled lines, or an empty list. */
  rules: number[];
}

/**
 * Lays the note out on a W x H canvas. The font grows or shrinks around `fontSizePx` so the text fills the
 * sheet. With the seal on the front the sign-off sits beside the seal and the body ends above it.
 */
export function layoutNote(
  measure: (s: string, px: number) => number,
  style: LetterStyle,
  note: LetterNote,
  W: number,
  H: number,
): NoteLayout {
  const { marginPx: margin, lineHeight, ruled } = style.note;
  const front = style.seal.side === 'front';
  const rEff = style.seal.radius * W * (1 + 0.2 * style.seal.irregularity) * 1.08;
  const maxW = W - 2 * margin;
  let result: NoteLayout | null = null;

  for (let k = 0; k < 58; k++) {
    let px = style.note.fontSizePx * (1.5 - k * 0.022);
    // On ruled paper a line is one rule tall, so the type must stay smaller than the rule spacing.
    if (ruled) px = Math.min(px, ruled.spacingPx * 0.9);
    const step = ruled ? ruled.spacingPx : px * lineHeight;
    let first = margin + px * 0.85;
    if (ruled) first = Math.ceil(first / step) * step;
    const at = (n: number): number => first + n * step;
    const snap = (y: number): number => (ruled ? first + Math.ceil((y - first) / step - 1e-6) * step : y);

    // line breaks the writer made are kept
    const bodyLines = note.body.split('\n').flatMap((t) => {
      const wrapped = wrapText((s) => measure(s, px), t, maxW);
      return wrapped.length ? wrapped : [''];
    });
    const bodyStart = !note.greeting ? 0 : ruled ? 1 : 1.4;
    const lines: NoteLine[] = [{ text: note.greeting, x: margin, y: at(0), kind: 'greeting' }];
    bodyLines.forEach((text, i) => lines.push({ text, x: margin, y: at(bodyStart + i), kind: 'body' }));
    const lastBase = at(bodyStart + bodyLines.length - 1);
    let signBase = snap(lastBase + step * (ruled ? 2 : 1.55));

    let seal: NoteLayout['seal'] = null;
    let fits: boolean;
    if (front) {
      const cyMin = lastBase + px * 0.35 + px * 0.2 + rEff;
      signBase = snap(Math.max(signBase, cyMin + px * 0.3));
      const cy = signBase - px * 0.3;
      const cx = W - margin - rEff * 0.9;
      seal = { cx, cy, r: rEff };
      fits =
        cy + rEff <= H - margin * 0.7 && margin + measure(note.signoff, px) < cx - rEff - W * 0.03;
    } else {
      fits = signBase + px * 0.35 <= H - margin && measure(note.greeting, px) <= maxW && measure(note.signoff, px) <= maxW;
    }
    lines.push({ text: note.signoff, x: margin, y: signBase, kind: 'signoff' });

    const rules: number[] = [];
    if (ruled) for (let y = first; y < H - margin * 0.5; y += step) rules.push(y);
    result = { fontPx: px, step, lines, seal, rules };
    if (fits) return result;
  }
  return result as NoteLayout;
}
