import { defaultLetterStyle, mergeStyle, type LetterStyle } from '../../src/shared/letter';

/** Four sample styles that prove each look type is expressible. The real styles live in each look. */
export const presets: Record<'ink' | 'desk' | 'house' | 'hybrid', LetterStyle> = {
  ink: mergeStyle(defaultLetterStyle, {
    paper: { color: '#f6f1e6', edgeColor: '#e3dccb', curl: 0.8, cornerLift: 0.7 },
    note: { fontFamily: '"Caveat"', fontSizePx: 60, inkColor: '#1f1b2e', backTextColor: '#1f1b2e' },
    seal: { color: '#8a1c24', sheen: 0.4, irregularity: 0.5 },
    render: {
      shading: 'flat-ink',
      lighting: 'studio',
      background: null,
      outline: { color: '#14111f', width: 0.006 },
      contactShadow: false,
      exposure: 1,
    },
  }),
  desk: mergeStyle(defaultLetterStyle, {
    paper: { color: '#e9d9b8', edgeColor: '#d8c49a', curl: 0.95, cornerLift: 0.75, grain: 0.8 },
    note: { fontFamily: '"Homemade Apple"', fontSizePx: 38, inkColor: '#2a1a12', backTextColor: '#2a1a12', lineHeight: 1.7 },
    seal: { color: '#5a0d14', sheen: 0.85, irregularity: 0.8, seed: 4, emblem: { kind: 'laurel' } },
    render: { shading: 'realistic', lighting: 'candle', background: '#120d09', contactShadow: true, exposure: 1.1, flicker: 0.35 },
  }),
  house: mergeStyle(defaultLetterStyle, {
    paper: { color: '#faf6ee', edgeColor: '#ece4d3', curl: 0.8, cornerLift: 0.65, grain: 0.45 },
    note: { fontFamily: '"Cormorant Garamond"', fontWeight: 500, fontSizePx: 52, inkColor: '#2c2a33', backTextColor: '#2c2a33', slantDeg: 8 },
    seal: { color: '#6a1018', sheen: 0.7, emblem: { kind: 'initials' } },
    render: { shading: 'realistic', lighting: 'studio', background: '#e9e4da', contactShadow: true },
  }),
  hybrid: mergeStyle(defaultLetterStyle, {
    paper: { color: '#f3ead7', edgeColor: '#e2d5b8', curl: 0.9, cornerLift: 0.7 },
    note: { fontFamily: '"La Belle Aurore"', fontSizePx: 48, inkColor: '#2b2a4a', backTextColor: '#2b2a4a', lineHeight: 1.6 },
    seal: { color: '#701119', emblem: { kind: 'heart' } },
    render: { shading: 'realistic', lighting: 'daylight', background: null, contactShadow: true },
  }),
};
