import { describe, expect, it } from 'vitest';
import { defaultLetterStyle, mergeStyle } from '../../../src/shared/letter/defaults';

describe('mergeStyle', () => {
  it('merges deeply', () => {
    const m = mergeStyle(defaultLetterStyle, { seal: { color: '#123456', emblem: { kind: 'heart' } }, render: { exposure: 2 } });
    expect(m.seal.color).toBe('#123456');
    expect(m.seal.emblem.kind).toBe('heart');
    expect(m.seal.radius).toBe(defaultLetterStyle.seal.radius);
    expect(m.render.exposure).toBe(2);
    expect(m.paper).toEqual(defaultLetterStyle.paper);
  });
  it('does not mutate the base', () => {
    const before = JSON.stringify(defaultLetterStyle);
    const m = mergeStyle(defaultLetterStyle, { seal: { position: { x: 0.2 } } });
    expect(JSON.stringify(defaultLetterStyle)).toBe(before);
    expect(m.seal.position).not.toBe(defaultLetterStyle.seal.position);
  });
  it('can replace a nullable object', () => {
    const m = mergeStyle(defaultLetterStyle, { note: { ruled: { color: '#ccc', spacingPx: 60 } } });
    expect(m.note.ruled).toEqual({ color: '#ccc', spacingPx: 60 });
  });
});

describe('defaultLetterStyle', () => {
  it('puts the seal on the back by default (amendment A3)', () => {
    expect(defaultLetterStyle.seal.side).toBe('back');
  });
  it('has the specified paper size and a deep oxblood seal', () => {
    expect(defaultLetterStyle.paper.width).toBe(1);
    expect(defaultLetterStyle.paper.height).toBe(1.4);
    expect(defaultLetterStyle.seal.radius).toBe(0.14);
  });
});
