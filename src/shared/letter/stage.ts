import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  NeutralToneMapping,
  NoToneMapping,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  RedFormat,
  Scene,
  SRGBColorSpace,
  type Light,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { LetterStyle } from './types';

type Lighting = LetterStyle['render']['lighting'];

function panel(scene: Scene, w: number, h: number, pos: [number, number, number], rgb: [number, number, number], gain: number): void {
  const m = new MeshBasicMaterial({ side: BackSide });
  m.color = new Color().setRGB(rgb[0] * gain, rgb[1] * gain, rgb[2] * gain);
  const mesh = new Mesh(new PlaneGeometry(w, h), m);
  mesh.position.set(...pos);
  mesh.lookAt(0, 0, 0);
  mesh.rotateY(Math.PI);
  scene.add(mesh);
}

/** A small generated room of softboxes. It becomes the reflection and ambient light through PMREM. */
function environmentScene(lighting: Lighting): Scene {
  const scene = new Scene();
  const room = new MeshBasicMaterial({ side: BackSide });
  const box = new Mesh(new BoxGeometry(14, 14, 14), room);
  scene.add(box);
  if (lighting === 'studio') {
    // Neutral white softboxes: a near-white paper must render near-white, not warm grey.
    room.color.setRGB(0.14, 0.14, 0.14);
    panel(scene, 5, 3.5, [-4, 4, 4.5], [1, 1, 1], 9);
    panel(scene, 2.5, 5, [5.5, 0.5, 3], [1, 1, 1], 3.2);
    panel(scene, 6, 1, [0, 5.5, -2.5], [1, 1, 1], 5);
    panel(scene, 4, 2, [0, -5, 3], [1, 1, 1], 0.9);
  } else if (lighting === 'daylight') {
    room.color.setRGB(0.62, 0.62, 0.62);
    for (const [dx, dy] of [[-1.05, 1.1], [1.05, 1.1], [-1.05, -1.1], [1.05, -1.1]]) {
      panel(scene, 1.9, 2.1, [-5.2, 1 + dy, 2.5 + dx * 1.2], [1, 0.98, 0.92], 7);
    }
    panel(scene, 8, 8, [0, 6.5, 0], [0.95, 0.97, 1], 1.6);
    panel(scene, 8, 4, [0, -6, 2], [0.78, 0.66, 0.52], 0.7);
  } else {
    room.color.setRGB(0.012, 0.007, 0.004);
    panel(scene, 0.5, 0.9, [3.2, 0.2, 2.6], [1, 0.55, 0.2], 28);
    panel(scene, 6, 4, [-5, 1, 3], [1, 0.5, 0.2], 0.22);
  }
  return scene;
}

export function createEnvironment(renderer: WebGLRenderer, lighting: Lighting): { texture: Texture; dispose(): void } {
  const pmrem = new PMREMGenerator(renderer);
  const env = environmentScene(lighting);
  const target = pmrem.fromScene(env, 0.02);
  env.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      (o.material as MeshBasicMaterial).dispose();
    }
  });
  pmrem.dispose();
  return { texture: target.texture, dispose: () => target.dispose() };
}

export function toonGradient(steps: readonly number[] = [225, 255]): DataTexture {
  const t = new DataTexture(new Uint8Array(steps), steps.length, 1, RedFormat);
  t.minFilter = NearestFilter;
  t.magFilter = NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

export function configureRenderer(renderer: WebGLRenderer, style: LetterStyle): void {
  renderer.outputColorSpace = SRGBColorSpace;
  const flat = style.render.shading === 'flat-ink';
  renderer.toneMapping = flat ? NoToneMapping : NeutralToneMapping;
  renderer.toneMappingExposure = style.render.exposure;
  renderer.shadowMap.enabled = !flat;
  renderer.shadowMap.type = PCFShadowMap;
  if (style.render.background) renderer.setClearColor(style.render.background, 1);
  else renderer.setClearColor(0x000000, 0);
}

export interface Rig {
  update(timeSeconds: number, reduced: boolean): void;
  animated: boolean;
  dispose(): void;
}

/** Adds the lights, the environment and the camera light rig to the scene. */
export function addLights(scene: Scene, style: LetterStyle, renderer: WebGLRenderer): Rig {
  const flat = style.render.shading === 'flat-ink';
  const lights: Light[] = [];
  const add = <T extends Light>(l: T): T => {
    scene.add(l);
    lights.push(l);
    return l;
  };
  const disposables: Array<{ dispose(): void }> = [];
  let candle: PointLight | null = null;
  let candleBase = 0;

  const shadowed = (l: DirectionalLight): void => {
    l.castShadow = true;
    l.shadow.mapSize.set(1024, 1024);
    const c = l.shadow.camera;
    c.left = -0.9;
    c.right = 0.9;
    c.top = 1.1;
    c.bottom = -1.1;
    c.near = 0.5;
    c.far = 12;
    l.shadow.bias = -0.0003;
    l.shadow.normalBias = 0.003;
    l.shadow.radius = 2;
  };

  if (flat) {
    add(new AmbientLight('#ffffff', Math.PI * 0.62));
    const key = add(new DirectionalLight('#ffffff', Math.PI * 0.55));
    key.position.set(-2, 3, 4);
  } else {
    const env = createEnvironment(renderer, style.render.lighting);
    disposables.push(env);
    scene.environment = env.texture;
    if (style.render.lighting === 'studio') {
      scene.environmentIntensity = 0.8;
      const key = add(new DirectionalLight('#ffffff', 2.3));
      key.position.set(-2.4, 3, 4.5);
      shadowed(key);
    } else if (style.render.lighting === 'daylight') {
      scene.environmentIntensity = 1.0;
      const key = add(new DirectionalLight('#fff1dc', 2.2));
      key.position.set(-3.4, 2.2, 3.4);
      shadowed(key);
      add(new HemisphereLight('#ffffff', '#d8c8ae', 0.9));
    } else {
      scene.environmentIntensity = 0.3;
      candleBase = 6.2;
      candle = add(new PointLight('#ffd2a0', candleBase, 0, 2));
      candle.position.set(0.95, 0.5, 1.0);
      candle.castShadow = true;
      candle.shadow.mapSize.set(1024, 1024);
      candle.shadow.bias = -0.0004;
      candle.shadow.normalBias = 0.004;
      candle.shadow.camera.near = 0.3;
      candle.shadow.camera.far = 6;
      add(new AmbientLight('#5a3d28', 0.3));
    }
  }

  const flicker = style.render.lighting === 'candle' && !flat ? style.render.flicker : 0;
  return {
    animated: flicker > 0,
    update(t, reduced) {
      if (!candle) return;
      if (reduced || flicker <= 0) {
        candle.intensity = candleBase;
        return;
      }
      const n = 0.5 * Math.sin(t * 13.1) + 0.3 * Math.sin(t * 7.3 + 1.2) + 0.2 * Math.sin(t * 23.7 + 2.1);
      candle.intensity = candleBase * (1 + flicker * 0.5 * n);
    },
    dispose() {
      for (const l of lights) {
        scene.remove(l);
        l.dispose?.();
        (l as DirectionalLight).shadow?.dispose();
      }
      disposables.forEach((d) => d.dispose());
      scene.environment = null;
    },
  };
}

export function makeCamera(style: LetterStyle): PerspectiveCamera {
  return new PerspectiveCamera(style.render.fov, 1, 0.1, 40);
}
