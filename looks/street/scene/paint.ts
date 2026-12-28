import {
  CanvasTexture,
  Color,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  Vector4,
  type Texture,
} from 'three';
import { mulberry32 } from '../../../src/shared/letter/math';

/** Everything the painted world shares: the hour, the lamps and the clock. */
export interface Sky {
  uTime: { value: number };
  /** 0 is a pale winter afternoon, 1 is evening. */
  uDusk: { value: number };
  /** 0 is plain evening, 1 is the deep wine red of the last scene. */
  uWine: { value: number };
  uLamps: { value: Vector3[] };
  /** The window being looked at: its centre, its size, and how much the rest of the wall falls into shadow. */
  uFocus: { value: Vector4 };
}

export const LAMPS = 4;

export function makeSky(): Sky {
  return {
    uTime: { value: 0 },
    uDusk: { value: 0 },
    uWine: { value: 0 },
    uLamps: { value: Array.from({ length: LAMPS }, () => new Vector3(0, -99, 0)) },
    uFocus: { value: new Vector4(0, 0, 1, 0) },
  };
}

const noise = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
`;

/** Light in flat strokes: a value is laid down in a few tones, and bristles break the edge between them. */
export const strokes = /* glsl */ `
  float laid(float v, float tones, float bristle) {
    float y = clamp(v, 0.0, 1.0) * tones + (bristle - 0.5) * 1.5;
    return clamp((floor(y) + smoothstep(0.32, 0.68, fract(y))) / tones, 0.0, 1.0);
  }
`;

/** One light for every painted surface, so all the separate pieces sit in the same hour. */
const grade = /* glsl */ `
  uniform float uDusk;
  uniform float uWine;
  vec3 atHour(vec3 c) {
    float l = dot(c, vec3(0.3, 0.59, 0.11));
    vec3 dusk = mix(c, vec3(l), 0.12) * vec3(0.47, 0.335, 0.45) + vec3(0.034, 0.014, 0.046);
    vec3 night = mix(c, vec3(l), 0.35) * vec3(0.34, 0.135, 0.18) + vec3(0.046, 0.006, 0.016);
    return mix(mix(c, dusk, uDusk), night, uWine);
  }
`;

const paintVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const paintFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform sampler2D uGlass;
  uniform sampler2D uBrush;
  uniform float uTime;
  uniform float uHasGlass;
  uniform float uHaze;
  uniform float uBoil;
  uniform float uDetail;
  uniform vec4 uHole;
  uniform vec4 uDoor;
  uniform float uHome;
  uniform vec4 uFrame;
  uniform vec3 uTint;
  uniform vec3 uLamps[${LAMPS}];
  uniform vec4 uFocus;
  uniform float uFade;
  uniform float uKeep;
  varying vec2 vUv;
  varying vec3 vWorld;
  ${noise}
  ${strokes}
  ${grade}
  void main() {
    vec2 uv = uFrame.xy + vUv * uFrame.zw;
    // The edges of a painting breathe a little, four times a second, the way drawn animation does.
    float beat = floor(uTime * 4.0);
    // The outer edges hold still, so the seam between two houses never flickers.
    float held = smoothstep(0.0, 0.03, min(vUv.x, 1.0 - vUv.x));
    uv += (vec2(vnoise(vWorld.xy * 5.0 + beat * 7.1), vnoise(vWorld.yx * 5.0 - beat * 3.7)) - 0.5) * uBoil * held;
    if (vUv.x > uHole.x && vUv.x < uHole.z && vUv.y > uHole.y && vUv.y < uHole.w) discard;
    if (vUv.x > uDoor.x && vUv.x < uDoor.z && vUv.y > uDoor.y && vUv.y < uDoor.w) discard;
    vec4 t = texture2D(uMap, uv);
    if (t.a < 0.02) discard;
    vec3 c = t.rgb * uTint;
    float bristle = texture2D(uBrush, vWorld.xy * 0.9 + vWorld.z * 0.3).r - 0.5;
    c *= 1.0 + bristle * uDetail;
    float lum = dot(t.rgb, vec3(0.3, 0.59, 0.11));
    vec3 lit = atHour(c);
    float away = length((vWorld.xy - uFocus.xy) / vec2(1.0, 1.25)) / uFocus.z;
    // while one window is open, the others go to sleep
    float asleep = uFocus.w * smoothstep(1.0, 1.5, away);

    // window frames sit in the light of their own room, so they stay cream at night
    lit = mix(lit, c * vec3(0.90, 0.80, 0.66), uKeep * uDusk * (1.0 - 0.45 * uWine) * (1.0 - asleep));

    // street lamps throw a warm pool on whatever is near them
    float mark = texture2D(uBrush, vWorld.xy * vec2(0.42, 0.55) + vWorld.z * 0.2).r;
    mark = clamp(0.5 + (mark - 0.5) * 2.6, 0.0, 1.0);
    float on = smoothstep(0.35, 0.75, uDusk) * (1.0 - 0.9 * uFocus.w);
    for (int i = 0; i < ${LAMPS}; i++) {
      vec3 d = vWorld - uLamps[i];
      float fall = 1.0 / (1.0 + dot(d, d) * vec3(2.4, 2.4, 0.5).x);
      lit += c * vec3(1.0, 0.54, 0.24) * laid(fall, 5.0, mark) * on * 0.72;
    }

    // glass: the red channel says when this window is lit, the green channel is the shape
    if (uHasGlass > 0.5) {
      vec4 g = texture2D(uGlass, vUv);
      float when = smoothstep(g.r - 0.05, g.r + 0.05, uDusk) * smoothstep(g.r * 0.7, g.r * 0.7 + 0.3, uHome);
      // panes are the dark parts, or the parts already painted yellow; the bars between them stay
      float hue = max(t.r, max(t.g, t.b)) - min(t.r, min(t.g, t.b));
      float pane = g.g * max(1.0 - smoothstep(0.42, 0.66, lum), smoothstep(0.22, 0.36, hue));
      float room = 0.78 + 0.35 * vnoise(vUv * vec2(26.0, 34.0));
      float breath = 0.96 + 0.04 * sin(uTime * 1.7 + g.r * 60.0);
      vec3 glow = mix(vec3(0.98, 0.60, 0.24), vec3(1.0, 0.80, 0.46), vnoise(vUv * 14.0)) * room * breath;
      lit = mix(lit, glow, pane * when);
      lit += vec3(0.42, 0.20, 0.06) * g.b * when * 0.55 * (1.0 - uFocus.w);
      lit = mix(lit, atHour(vec3(0.20, 0.15, 0.24)), pane * uFocus.w);
      lit = mix(lit, atHour(vec3(0.36, 0.25, 0.32)), g.g * (1.0 - pane) * uFocus.w * 0.7);
    }
    vec3 far = mix(mix(vec3(0.79, 0.83, 0.85), vec3(0.50, 0.36, 0.45), uDusk), vec3(0.17, 0.025, 0.05), uWine);
    lit = mix(lit, far, uHaze);
    lit += c * vec3(0.95, 0.60, 0.30) * uFocus.w * laid(1.0 - smoothstep(0.35, 1.1, away), 3.0, mark) * 0.26;
    lit *= 1.0 - uFocus.w * 0.82 * laid(smoothstep(0.55, 2.3, away), 5.0, mark);
    gl_FragColor = vec4(lit, t.a * uFade);
  }
`;

export interface PaintOptions {
  map: Texture;
  brush: Texture;
  glass?: Texture;
  haze?: number;
  boil?: number;
  detail?: number;
  tint?: string;
  /** 0 follows the hour, 1 keeps its own warm colour after dark. */
  keep?: number;
  /** Part of the face that is cut away, in uv: left, bottom, right, top. */
  hole?: [number, number, number, number];
  door?: [number, number, number, number];
}

export function paintMaterial(sky: Sky, o: PaintOptions): ShaderMaterial {
  const tint = new Color(o.tint ?? '#ffffff');
  tint.convertLinearToSRGB();
  return new ShaderMaterial({
    vertexShader: paintVertex,
    fragmentShader: paintFragment,
    transparent: true,
    uniforms: {
      ...sky,
      uMap: { value: o.map },
      uGlass: { value: o.glass ?? null },
      uHasGlass: { value: o.glass ? 1 : 0 },
      uBrush: { value: o.brush },
      uHaze: { value: o.haze ?? 0 },
      uBoil: { value: o.boil ?? 0.0022 },
      uDetail: { value: o.detail ?? 0.16 },
      uFade: { value: 1 },
      uKeep: { value: o.keep ?? 0 },
      uHole: { value: new Vector4(...(o.hole ?? [2, 2, 2, 2])) },
      uDoor: { value: new Vector4(...(o.door ?? [2, 2, 2, 2])) },
      uHome: { value: 1 },
      uFrame: { value: new Vector4(0, 0, 1, 1) },
      uTint: { value: new Vector3(tint.r, tint.g, tint.b) },
    },
  });
}

/** The room behind an open window. It is painted light, so the hour only dims it by day. */
export function roomMaterial(sky: Sky, map: Texture): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: paintVertex,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uDusk;
      uniform float uHome;
      uniform vec4 uFocus;
      varying vec2 vUv;
      varying vec3 vWorld;
      ${noise}
      void main() {
        float beat = floor(uTime * 4.0);
        vec2 uv = vUv;
        uv += (vec2(vnoise(vUv * 9.0 + beat * 5.3), vnoise(vUv.yx * 9.0 - beat * 2.9)) - 0.5) * 0.0028;
        vec4 t = texture2D(uMap, uv);
        if (t.a < 0.01) discard;
        float asleep = uFocus.w * smoothstep(1.0, 1.5, length((vWorld.xy - uFocus.xy) / vec2(1.0, 1.25)) / uFocus.z);
        float candle = 0.97 + 0.03 * sin(uTime * 5.1) * sin(uTime * 2.3 + 1.0);
        gl_FragColor = vec4(t.rgb * mix(0.6, 1.06, smoothstep(0.1, 0.6, uDusk)) * candle * (1.0 - 0.86 * asleep) * mix(vec3(0.17, 0.10, 0.15), vec3(1.0), uHome), t.a);
      }
    `,
    transparent: true,
    uniforms: { ...sky, uMap: { value: map }, uHome: { value: 1 } },
  });
}

/** A painted sky that drifts and changes hour. It fills the screen behind everything. */
export function skyMaterial(sky: Sky, map: Texture, brush: Texture): ShaderMaterial {
  return new ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: { ...sky, uMap: { value: map }, uBrush: { value: brush }, uAspect: { value: 1.6 }, uLift: { value: 0 }, uShift: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy * 2.0, 1.0, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uMap;
      uniform sampler2D uBrush;
      uniform float uTime, uDusk, uWine, uAspect, uLift, uShift;
      varying vec2 vUv;
      ${noise}
      ${strokes}
      void main() {
        float beat = floor(uTime * 3.0);
        vec2 q = vec2((vUv.x - 0.5) * uAspect, vUv.y);
        vec2 uv = vec2(q.x * 0.34 + 0.5 + uShift + uTime * 0.0016, q.y * 0.62 + 0.18 + uLift * 0.16);
        uv += (vec2(vnoise(q * 5.0 + beat), vnoise(q.yx * 5.0 - beat)) - 0.5) * 0.002;
        vec3 paint = texture2D(uMap, uv).rgb;
        float body = dot(paint, vec3(0.3, 0.59, 0.11));
        // a wash in wide horizontal strokes, one tone at a time
        vec2 drag = vec2(q.x * 0.30 + uShift, q.y * 1.15 + uLift * 0.3);
        float mark = clamp(0.5 + (texture2D(uBrush, drag).r - 0.5) * 2.4 + (vnoise(vec2(q.x * 1.3, q.y * 5.0)) - 0.5) * 1.1, 0.0, 1.0);
        float h = laid(vUv.y * 0.85 + uLift * 0.35, 7.0, mark);
        vec3 day = mix(vec3(0.905, 0.895, 0.870), vec3(0.700, 0.772, 0.808), smoothstep(0.15, 0.95, h));
        vec3 dusk = mix(vec3(0.560, 0.290, 0.320), vec3(0.190, 0.125, 0.235), smoothstep(0.12, 0.72, h));
        vec3 wine = mix(vec3(0.360, 0.050, 0.090), vec3(0.120, 0.014, 0.034), smoothstep(0.05, 0.95, h));
        vec3 c = mix(mix(day, dusk, uDusk), wine, uWine);
        c *= 1.0 + (body - 0.74) * mix(0.95, 0.7, uDusk);
        c *= 1.0 + (texture2D(uBrush, drag * 1.7 + 0.31).r - 0.5) * 0.16;
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });
}

/** A tile of bristle marks. It keeps the paint looking like paint when the view moves close. */
export function brushTile(): Texture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = 'rgb(128,128,128)';
  g.fillRect(0, 0, size, size);
  const rnd = mulberry32(77);
  for (let i = 0; i < 900; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const len = 40 + rnd() * 120;
    const v = rnd() > 0.5 ? 255 : 0;
    const tilt = (rnd() - 0.5) * 0.5;
    for (let b = 0; b < 7; b++) {
      if (rnd() < 0.35) continue;
      g.strokeStyle = `rgba(${v},${v},${v},${0.05 + rnd() * 0.09})`;
      g.lineWidth = 0.7 + rnd() * 1.6;
      const oy = y + b * 2.4;
      for (const wx of [0, -size]) {
        for (const wy of [0, -size]) {
          g.beginPath();
          g.moveTo(x + wx, oy + wy);
          g.quadraticCurveTo(x + wx + len / 2, oy + wy + tilt * len * 0.3 + 2, x + wx + len, oy + wy + tilt * len);
          g.stroke();
        }
      }
    }
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  return t;
}

/** The colours in the paint shaders are display colours, so textures are read as they are. */
export function plain<T extends Texture>(t: T, anisotropy = 4): T {
  t.colorSpace = '' as typeof SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = anisotropy;
  return t;
}

/** A thread of chimney smoke, in a few flat tones, leaning with the wind. */
export function smokeMaterial(sky: Sky, seed: number): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...sky, uAmount: { value: 0 }, uSeed: { value: seed * 3.7 } },
    vertexShader: paintVertex,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime, uAmount, uSeed;
      varying vec2 vUv;
      varying vec3 vWorld;
      ${noise}
      ${strokes}
      void main() {
        float t = floor(uTime * 8.0) / 8.0;
        float up = vUv.y;
        float mid = 0.34 + up * 0.34 + (vnoise(vec2(up * 3.2 - t * 0.42, uSeed)) - 0.5) * 0.46 * up;
        float wide = 0.045 + up * 0.17 * (0.7 + 0.6 * vnoise(vec2(up * 6.0 - t * 0.7, uSeed + 9.0)));
        float body = 1.0 - smoothstep(0.55, 1.0, abs(vUv.x - mid) / wide);
        body *= 0.55 + 0.75 * vnoise(vec2(vUv.x * 9.0, up * 6.0 - t * 0.75) + uSeed);
        body *= smoothstep(0.0, 0.05, up) * (1.0 - smoothstep(0.35, 0.96, up)) * smoothstep(up * 0.8, up * 0.8 + 0.2, uAmount);
        float a = laid(body, 4.0, vnoise(vWorld.xy * vec2(9.0, 26.0))) * smoothstep(0.02, 0.2, body);
        gl_FragColor = vec4(0.80, 0.62, 0.60, a * 0.5);
      }
    `,
  });
}
