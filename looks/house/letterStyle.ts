import { defaultLetterStyle, mergeStyle, type LetterStyle } from '../../src/shared/letter';

/** Crisp cool-white stock, black Cormorant note, studio light, transparent so the page paper shows round it. */
export const letterStyle: LetterStyle = mergeStyle(defaultLetterStyle, {
  paper: { color: '#f8f9fb', edgeColor: '#e4e7ec', curl: 0.45, cornerLift: 0.35, grain: 0.12, roughness: 0.9 },
  note: {
    fontFamily: '"Cormorant Garamond"',
    fontWeight: 500,
    fontSizePx: 56,
    inkColor: '#15161a',
    backTextColor: '#15161a',
    lineHeight: 1.32,
    marginPx: 128,
    slantDeg: 9,
  },
  seal: { color: '#7c0e17', sheen: 0.62, irregularity: 0.5, relief: 0.8, emblem: { kind: 'initials' }, side: 'back', seed: 7 },
  render: { shading: 'realistic', lighting: 'studio', background: null, contactShadow: true, exposure: 1, fov: 21 },
  motion: { idleSway: false },
});
