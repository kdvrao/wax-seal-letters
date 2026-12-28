import { defaultLetterStyle, mergeStyle, type LetterStyle } from '../../src/shared/letter';

/** Heavy cream paper and glossy dark wax, lit softly so it sits in the evening. */
export const letterStyle: LetterStyle = mergeStyle(defaultLetterStyle, {
  paper: { color: '#f3ead9', edgeColor: '#dccfb4', curl: 0.8, cornerLift: 0.65, grain: 0.4 },
  note: { fontFamily: '"La Belle Aurore"', fontSizePx: 48, lineHeight: 1.5, inkColor: '#2a2644', backTextColor: '#2a2644', slantDeg: 0 },
  seal: { color: '#8e0f1c', sheen: 0.8, irregularity: 0.6, relief: 0.95, seed: 5 },
  render: { shading: 'realistic', lighting: 'studio', background: null, contactShadow: true, outline: null, exposure: 0.92 },
});
