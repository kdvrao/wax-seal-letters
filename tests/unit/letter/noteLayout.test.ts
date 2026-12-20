import { describe, expect, it } from 'vitest';
import { layoutNote } from '../../../src/shared/letter/noteLayout';
import { defaultLetterStyle, mergeStyle } from '../../../src/shared/letter/defaults';
import { content } from '../../../src/shared/content';

const W = 1024;
const H = 1434;
const measure = (s: string, px: number): number => s.length * px * 0.42;

function boxes(side: 'front' | 'back', ruled = false) {
  const style = mergeStyle(defaultLetterStyle, {
    seal: { side },
    note: ruled ? { ruled: { color: '#ccc', spacingPx: 64 } } : {},
  });
  const layout = layoutNote(measure, style, content.note, W, H);
  const rects = layout.lines.map((l) => ({
    x0: l.x,
    x1: l.x + measure(l.text, layout.fontPx),
    y0: l.y - layout.fontPx * 0.95,
    y1: l.y + layout.fontPx * 0.35,
  }));
  return { layout, rects, style };
}

describe('layoutNote', () => {
  it('keeps every line inside the margins and the sheet', () => {
    for (const side of ['front', 'back'] as const) {
      const { layout, rects, style } = boxes(side);
      for (const r of rects) {
        expect(r.x0).toBeGreaterThanOrEqual(style.note.marginPx - 1);
        expect(r.x1).toBeLessThanOrEqual(W - style.note.marginPx + 1);
        expect(r.y1).toBeLessThanOrEqual(H - style.note.marginPx + 1);
      }
      expect(layout.lines.map((l) => l.text).join(' ')).toContain('Dear Mara,');
      expect(layout.lines.map((l) => l.text).join(' ')).toContain('Love, Jo');
    }
  });
  it('front seal: a seal rect inside the sheet that overlaps no text line', () => {
    for (const ruled of [false, true]) {
      const { layout, rects } = boxes('front', ruled);
      const s = layout.seal!;
      expect(s).not.toBeNull();
      expect(s.cx - s.r).toBeGreaterThan(0);
      expect(s.cx + s.r).toBeLessThan(W);
      expect(s.cy + s.r).toBeLessThan(H);
      for (const r of rects) {
        const overlap = r.x0 < s.cx + s.r && r.x1 > s.cx - s.r && r.y0 < s.cy + s.r && r.y1 > s.cy - s.r;
        expect(overlap, `line at ${r.y0} overlaps the seal`).toBe(false);
      }
    }
  });
  it('front seal: the sign-off sits beside the seal', () => {
    const { layout } = boxes('front');
    const so = layout.lines[layout.lines.length - 1];
    expect(so.text).toBe('Love, Jo');
    expect(Math.abs(so.y - layout.seal!.cy)).toBeLessThan(layout.seal!.r);
  });
  it('ruled paper: the font never exceeds the rule spacing, so lines cannot overlap', () => {
    for (const side of ['front', 'back'] as const) {
      const { layout } = boxes(side, true);
      expect(layout.fontPx).toBeLessThanOrEqual(64);
      expect(layout.step).toBe(64);
    }
  });
  it('back seal: no front seal is reserved', () => {
    expect(boxes('back').layout.seal).toBeNull();
  });
  it('fills a good part of the sheet', () => {
    const { layout } = boxes('back');
    const last = layout.lines[layout.lines.length - 1];
    expect(last.y).toBeGreaterThan(H * 0.55);
  });
});
