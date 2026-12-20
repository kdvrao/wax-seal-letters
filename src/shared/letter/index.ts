import {
  Color,
  Group,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { content } from '../content';
import { prefersReducedMotion } from '../motion';
import { createWebglLetter } from './engine';
import { createFallbackLetter } from './fallback';
import { buildSeal } from './seal';
import { addLights, configureRenderer, toonGradient } from './stage';
import type { LetterHandle, LetterOptions, LetterStyle } from './types';
import { webglAvailable } from './webgl';

export type { LetterStyle, LetterOptions, LetterHandle, LetterStats, DeepPartial } from './types';
export { defaultLetterStyle, mergeStyle } from './defaults';
export { webglAvailable } from './webgl';

/**
 * Mounts the letter. The returned handle delegates to the current implementation: if WebGL fails or the
 * context is lost later, the plain letter replaces the canvas in the same container and the handle keeps working.
 */
export function createLetter(opts: LetterOptions): LetterHandle {
  const reduced = opts.reducedMotion ?? prefersReducedMotion();
  let impl: LetterHandle | null = null;
  const swapToFallback = (): void => {
    if (!impl || impl.mode === 'fallback') return;
    impl.dispose();
    impl = createFallbackLetter(opts);
  };
  if (!opts.forceFallback && webglAvailable()) {
    try {
      impl = createWebglLetter(opts, reduced, swapToFallback);
    } catch (e) {
      console.warn('letter: WebGL setup failed, using the plain letter', e);
      opts.container.replaceChildren();
    }
  }
  impl ??= createFallbackLetter(opts);
  const first = impl;
  const current = (): LetterHandle => impl as LetterHandle;
  return {
    get mode() {
      return current().mode;
    },
    ready: first.ready.then(() => current().ready),
    flip: () => current().flip(),
    rotateBy: (yaw, pitch) => current().rotateBy(yaw, pitch),
    reset: () => current().reset(),
    getState: () => current().getState(),
    stats: () => current().stats(),
    snapshot: () => current().snapshot(),
    dispose: () => current().dispose(),
  };
}

/**
 * Disposes the letter when the page is really going away. A page that goes into the back/forward cache
 * (`persisted`) keeps its letter, so Back brings it back. Returns the unsubscribe function.
 */
export function disposeOnPageHide(handle: { dispose(): void }): () => void {
  const onHide = (e: PageTransitionEvent): void => {
    if (!e.persisted) handle.dispose();
  };
  window.addEventListener('pagehide', onHide);
  return () => window.removeEventListener('pagehide', onHide);
}

/**
 * The seal alone as a transparent PNG data URL, or null without WebGL. The GL context is released
 * before returning.
 */
export async function renderSealImage(style: LetterStyle, sizePx: number): Promise<string | null> {
  if (!webglAvailable()) return null;
  let renderer: WebGLRenderer | null = null;
  try {
    const canvas = document.createElement('canvas');
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(sizePx, sizePx, false);
    const flatShading = { ...style, render: { ...style.render, contactShadow: false, outline: null } };
    configureRenderer(renderer, flatShading);
    renderer.setClearColor(new Color(0), 0);
    const scene = new Scene();
    const rig = addLights(scene, flatShading, renderer);
    const gradient = style.render.shading === 'flat-ink' ? toonGradient() : null;
    const seal = buildSeal(flatShading, {
      text: style.seal.emblem.text ?? content.note.sealText,
      conform: () => 0,
      gradient,
      mirror: false,
    });
    const tilt = new Group();
    tilt.add(seal.group);
    tilt.rotation.set(-0.16, 0.1, 0);
    scene.add(tilt);
    const camera = new PerspectiveCamera(18, 1, 0.1, 20);
    const extent = style.seal.radius * (1 + 0.25 * style.seal.irregularity) * 1.04;
    camera.position.set(0, 0, extent / Math.tan((18 * Math.PI) / 360) + style.seal.thickness);
    camera.lookAt(0, 0, 0);
    rig.update(0, true);
    renderer.render(scene, camera);
    const url = canvas.toDataURL('image/png');
    seal.dispose();
    rig.dispose();
    gradient?.dispose();
    return url;
  } catch (e) {
    console.warn('renderSealImage failed', e);
    return null;
  } finally {
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
  }
}
