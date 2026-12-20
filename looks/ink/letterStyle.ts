import { defaultLetterStyle, mergeStyle } from '../../src/shared/letter/defaults';
import type { LetterStyle } from '../../src/shared/letter/types';

/** Flat ink: toon steps and a pen outline on the paper and the seal, over a transparent canvas. */
export const letterStyle: LetterStyle = mergeStyle(defaultLetterStyle, {
  paper: { color: '#f6efdd', edgeColor: '#e6dcc2', curl: 0.8, cornerLift: 0.7, grain: 0.3 },
  note: {
    fontFamily: '"La Belle Aurore"',
    fontSizePx: 50,
    lineHeight: 1.45,
    inkColor: '#1d1814',
    backTextColor: '#1d1814',
    ruled: null,
  },
  seal: { color: '#7d1520', sheen: 0.35, irregularity: 0.55, emblem: { kind: 'initials' } },
  render: {
    shading: 'flat-ink',
    lighting: 'studio',
    background: null,
    outline: { color: '#1d1814', width: 0.006 },
    contactShadow: false,
    exposure: 1,
  },
});
