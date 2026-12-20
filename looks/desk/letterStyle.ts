import { defaultLetterStyle, mergeStyle, type LetterStyle } from '../../src/shared/letter';

// Paper reads as cream under the candle's orange light because the paper colour here is a pale cool white;
// a warm paper colour would come out orange. Lower seal sheen keeps the pressed disc from blowing out.
export const letterStyle: LetterStyle = mergeStyle(defaultLetterStyle, {
  paper: { color: '#d3e4ff', edgeColor: '#c2d0e6', curl: 0.9, cornerLift: 0.7, grain: 0.7, roughness: 0.9 },
  note: {
    fontFamily: '"Cedarville Cursive"',
    fontWeight: 400,
    fontSizePx: 50,
    inkColor: '#2a1b14',
    backTextColor: '#2a1b14',
    lineHeight: 1.45,
    slantDeg: 1.5,
  },
  seal: {
    color: '#a0101d',
    sheen: 0.5,
    irregularity: 0.7,
    relief: 1,
    seed: 6,
    emblem: { kind: 'initials' },
  },
  render: {
    shading: 'realistic',
    lighting: 'candle',
    background: null,
    contactShadow: true,
    exposure: 1.0,
    flicker: 0.3,
  },
});
