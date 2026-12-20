import { defaultLetterStyle, mergeStyle, type LetterStyle } from '../../src/shared/letter';

/** Daylight, a warm white sheet on a transparent canvas, a blue-black fountain pen, a heart in deep red wax. */
export const letterStyle: LetterStyle = mergeStyle(defaultLetterStyle, {
  paper: { color: '#ebf0f2', edgeColor: '#d3dadb', curl: 0.7, cornerLift: 0.55, grain: 0.35 },
  note: {
    fontFamily: '"La Belle Aurore"',
    fontWeight: 400,
    fontSizePx: 46,
    inkColor: '#1b2748',
    backTextColor: '#1b2748',
    lineHeight: 1.55,
    slantDeg: 0,
  },
  seal: { color: '#7a1420', sheen: 0.62, irregularity: 0.55, seed: 5, emblem: { kind: 'heart' } },
  render: { shading: 'realistic', lighting: 'daylight', background: null, contactShadow: true, outline: null },
});
