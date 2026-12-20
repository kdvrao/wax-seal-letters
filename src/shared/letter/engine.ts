import {
  CanvasTexture,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  Scene,
  SRGBColorSpace,
  Texture,
  WebGLRenderer,
  BackSide,
} from 'three';
import { onReducedMotionChange } from '../motion';
import { attachControls } from './controls';
import { clampPitch, effectivePixelRatio, fitDistanceAt, stepInertia } from './math';
import { layoutNote, type NoteLayout } from './noteLayout';
import { paperGeometry, paperHeight } from './paperGeometry';
import { buildSeal, type SealParts } from './seal';
import { addLights, configureRenderer, makeCamera, toonGradient } from './stage';
import { bumpCanvas, drawBack, drawFront, NOTE_H, NOTE_W, paperBaseCanvas } from './textures';
import type { LetterHandle, LetterOptions } from './types';

const FONT_TIMEOUT_MS = 3000;

/**
 * The WebGL letter. `onFatal` is called when the context is lost or the first frame fails, so the caller can
 * swap in the plain letter. It is never called for the engine's own dispose().
 */
export function createWebglLetter(opts: LetterOptions, initialReduced: boolean, onFatal: () => void): LetterHandle {
  let created: WebGLRenderer | null = null;
  try {
    return buildWebglLetter(opts, initialReduced, onFatal, (r) => {
      created = r;
    });
  } catch (e) {
    // Setup failed after the renderer existed: release its GL context so the caller's fallback does not leak it.
    const r = created as WebGLRenderer | null;
    if (r) {
      r.dispose();
      r.forceContextLoss();
    }
    throw e;
  }
}

function buildWebglLetter(
  opts: LetterOptions,
  initialReduced: boolean,
  onFatal: () => void,
  onRenderer: (r: WebGLRenderer) => void,
): LetterHandle {
  let reduced = initialReduced;
  const { container, style, note } = opts;
  const maxPR = opts.maxPixelRatio ?? 2;
  const ac = new AbortController();
  let disposed = false;

  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
  onRenderer(renderer);
  configureRenderer(renderer, style);
  const canvas = renderer.domElement;
  canvas.className = 'letter-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'group');
  canvas.setAttribute('aria-label', opts.ariaLabel);
  Object.assign(canvas.style, {
    display: 'block',
    width: '100%',
    height: '100%',
    touchAction: 'pan-y',
    cursor: 'grab',
    userSelect: 'none',
  });
  container.classList.add('letter-root');
  container.append(canvas);

  const scene = new Scene();
  const camera = makeCamera(style);
  const rig = addLights(scene, style, renderer);
  const world = new Group();
  scene.add(world);
  const flat = style.render.shading === 'flat-ink';
  const gradient = flat ? toonGradient() : null;
  const paperGradient = flat ? toonGradient([205, 232, 255]) : null;
  const owned: Array<{ dispose(): void }> = [];
  if (gradient && paperGradient) owned.push(gradient, paperGradient);

  // Paper.
  const p = style.paper;
  const frontCanvas = document.createElement('canvas');
  const backCanvas = document.createElement('canvas');
  for (const c of [frontCanvas, backCanvas]) {
    c.width = NOTE_W;
    c.height = NOTE_H;
  }
  const frontTex = new CanvasTexture(frontCanvas);
  const backTex = new CanvasTexture(backCanvas);
  const bumpTex = flat ? null : new CanvasTexture(bumpCanvas(style));
  const aniso = renderer.capabilities.getMaxAnisotropy();
  for (const t of [frontTex, backTex]) {
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = aniso;
  }
  if (bumpTex) bumpTex.anisotropy = aniso;
  const paperMat = (map: Texture): Material =>
    flat
      ? new MeshToonMaterial({ map, gradientMap: paperGradient })
      : new MeshStandardMaterial({ map, bumpMap: bumpTex, bumpScale: 0.8 * p.grain + 0.1, roughness: p.roughness, metalness: 0 });
  const edgeMat = flat
    ? new MeshToonMaterial({ color: p.edgeColor, gradientMap: paperGradient })
    : new MeshStandardMaterial({ color: p.edgeColor, roughness: 1, metalness: 0, emissive: p.edgeColor, emissiveIntensity: 0.2 });
  const geo = paperGeometry(p);
  const paper = new Mesh(geo, [paperMat(frontTex), paperMat(backTex), edgeMat]);
  paper.receiveShadow = true;
  world.add(paper);
  owned.push(geo, frontTex, backTex, edgeMat, ...(bumpTex ? [bumpTex] : []));
  for (const m of paper.material as Material[]) owned.push(m);

  // Flat-ink outline: a slightly larger slab seen from inside keeps an even width as the sheet turns.
  if (flat && style.render.outline) {
    const o = style.render.outline.width;
    const hull = paperGeometry({ ...p, width: p.width + 2 * o, height: p.height + 2 * o, thickness: p.thickness + 2 * o });
    hull.translate(0, 0, o);
    // Slight hand-drawn variation in the line weight.
    const hp = hull.getAttribute('position');
    for (let i = 0; i < hp.count; i++) {
      const x = hp.getX(i);
      const y = hp.getY(i);
      const t = Math.atan2(y / (p.height / 2), x / (p.width / 2));
      const d = o * (0.4 * Math.sin(7 * t + 0.7) + 0.28 * Math.sin(13 * t + 2.1) + 0.2 * Math.sin(23 * t));
      hp.setXY(i, x * (1 + d / (p.width / 2)), y * (1 + d / (p.height / 2)));
    }
    const m = new MeshBasicMaterial({ color: style.render.outline.color, side: BackSide, toneMapped: false });
    world.add(new Mesh(hull, m));
    owned.push(hull, m);
  }

  // Seal, placed once the note layout is known.
  let seal: SealParts | null = null;
  let sealKey = '';
  const placeSeal = (layout: NoteLayout): void => {
    const front = style.seal.side === 'front';
    let u0: number;
    let v0: number;
    if (front && layout.seal) {
      u0 = layout.seal.cx / NOTE_W;
      v0 = 1 - layout.seal.cy / NOTE_H;
    } else {
      u0 = 0.5 - style.seal.position.x;
      v0 = 0.5 + style.seal.position.y;
    }
    const key = `${front}:${u0.toFixed(4)}:${v0.toFixed(4)}`;
    if (key === sealKey) return;
    sealKey = key;
    if (seal) {
      world.remove(seal.group);
      seal.dispose();
    }
    const h0 = paperHeight(p, u0, v0);
    const W = p.width;
    const H = p.height;
    const onFront = front;
    const conform = onFront
      ? (lx: number, ly: number): number => paperHeight(p, clamp01(u0 + lx / W), clamp01(v0 + ly / H)) - h0
      : (lx: number, ly: number): number => -(paperHeight(p, clamp01(u0 - lx / W), clamp01(v0 + ly / H)) - h0);
    seal = buildSeal(style, {
      text: style.seal.emblem.text ?? note.sealText,
      conform,
      gradient,
      mirror: !onFront,
    });
    const wx = (u0 - 0.5) * W;
    const wy = (v0 - 0.5) * H;
    seal.group.position.set(wx, wy, onFront ? h0 : h0 - p.thickness);
    if (!onFront) seal.group.rotation.y = Math.PI;
    world.add(seal.group);
  };

  // Drawing the note.
  const measureCtx = document.createElement('canvas').getContext('2d')!;
  const font = (px: number): string => `${style.note.fontWeight} ${px}px ${style.note.fontFamily}, cursive`;
  const measure = (s: string, px: number): number => {
    measureCtx.font = font(px);
    return measureCtx.measureText(s).width;
  };
  let plainBase: HTMLCanvasElement | null = null;
  let ruledBase: HTMLCanvasElement | null = null;
  const redraw = (): void => {
    if (disposed) return;
    const layout = layoutNote(measure, style, note, NOTE_W, NOTE_H);
    const rule = style.note.ruled?.color ?? null;
    // The plain sheet is the same on both faces, so it is drawn once and reused. Ruled lines are front only.
    plainBase ??= paperBaseCanvas(style, flat, [], null);
    const frontBase = rule ? (ruledBase ??= paperBaseCanvas(style, flat, layout.rules, rule)) : plainBase;
    drawFront(frontBase, frontCanvas, style, layout);
    drawBack(plainBase, backCanvas, style, note, layout);
    frontTex.needsUpdate = true;
    backTex.needsUpdate = true;
    placeSeal(layout);
  };

  // State.
  const init = { yaw: 0, pitch: 0 };
  let yaw = init.yaw;
  let pitch = init.pitch;
  let vYaw = 0;
  let vPitch = 0;
  let dragging = false;
  let flipAnim: { from: number; to: number; t: number } | null = null;
  let swayK = 0;
  let time = 0;
  let visible = true;
  let renders = 0;
  let raf = 0;
  let last = 0;
  let pixelRatio = 1;
  // Drops below 1 only while the user is turning the letter and frames are slow, then returns to 1 at rest.
  let renderScale = 1;
  let sizeKey = '';
  let camDist = 0;
  const swayOn = (): boolean => style.motion.idleSway && !reduced;
  const flickerOn = (): boolean => rig.animated && !reduced;
  // Nothing is drawn until the fonts, the textures and the shaders are ready, so no black sheet shows first.
  let prepared = false;

  const sideOf = (y: number): 'front' | 'back' => (Math.cos(y) >= 0 ? 'front' : 'back');
  const logicalYaw = (): number => (flipAnim ? flipAnim.to : yaw);
  const moving = (): boolean => dragging || flipAnim !== null || Math.abs(vYaw) > 0.01 || Math.abs(vPitch) > 0.01;
  const animating = (): boolean => moving() || swayOn() || flickerOn() || (camDist > 0 && !reduced && Math.abs(camDist - camNeed()) > 0.0005);

  const writeAttrs = (): void => {
    container.dataset.letterMode = 'webgl';
    container.dataset.side = sideOf(logicalYaw());
    container.dataset.yaw = yaw.toFixed(3);
    container.dataset.pitch = pitch.toFixed(3);
    container.dataset.running = String(moving() || swayOn() || flickerOn());
  };

  const resize = (): void => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w < 1 || h < 1) return;
    pixelRatio = effectivePixelRatio(window.devicePixelRatio, maxPR);
    const key = `${w}x${h}@${pixelRatio * renderScale}`;
    if (key === sizeKey) return;
    sizeKey = key;
    renderer.setPixelRatio(pixelRatio * renderScale);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camDist = 0;
  };

  // The camera sits just far enough back for the current turn. It follows the need at once when the letter
  // needs more room (so no edge is ever cut off) and eases back in when the need drops. With reduced motion
  // it is always exactly where it is needed.
  const outlineW = style.render.outline?.width ?? 0;
  const camDepth = p.curl * 0.06 + p.thickness + style.seal.thickness + 0.03 + outlineW;
  const camNeed = (): number =>
    fitDistanceAt(camera.aspect, style.render.fov, p.width + 2 * outlineW, p.height + 2 * outlineW, camDepth, yaw, pitch) * 1.01;
  const camEase = (dt: number): void => {
    const need = camNeed();
    camDist = reduced || camDist === 0 || need >= camDist ? need : camDist + (need - camDist) * Math.min(1, dt * 5);
    if (Math.abs(camDist - need) < 0.0005) camDist = need;
  };

  const draw = (): void => {
    resize();
    // Never nearer than needed, even when draw() is called outside the frame loop (snapshots).
    camDist = Math.max(camDist, camNeed());
    camera.position.set(0, 0, camDist);
    camera.lookAt(0, 0, 0);
    const swayYaw = swayK * 0.1 * Math.sin(time * 0.6);
    const swayPitch = swayK * 0.035 * Math.sin(time * 0.45 + 0.8);
    world.rotation.set(clampPitch(pitch) + swayPitch, yaw + swayYaw, 0, 'XYZ');
    rig.update(time, reduced);
    renderer.render(scene, camera);
    renders++;
    writeAttrs();
  };

  const frame = (now: number): void => {
    raf = 0;
    if (disposed || !visible || !prepared) return;
    if (!moving() && now - last < 33) {
      raf = requestAnimationFrame(frame);
      return;
    }
    const raw = now - last;
    const dt = Math.min(0.05, Math.max(0, raw / 1000));
    last = now;
    if (moving()) {
      if (raw > 90) renderScale = Math.max(0.5, renderScale * 0.75);
      else if (raw < 45) renderScale = Math.min(1, renderScale * 1.15);
    } else renderScale = 1;
    time += dt;
    camEase(dt);
    if (flipAnim) {
      flipAnim.t = Math.min(1, flipAnim.t + dt / 0.9);
      const e = flipAnim.t < 0.5 ? 4 * flipAnim.t ** 3 : 1 - (-2 * flipAnim.t + 2) ** 3 / 2;
      yaw = flipAnim.from + (flipAnim.to - flipAnim.from) * e;
      if (flipAnim.t >= 1) {
        yaw = flipAnim.to;
        flipAnim = null;
      }
    } else if (!dragging && (vYaw !== 0 || vPitch !== 0)) {
      const a = stepInertia(vYaw, dt, style.motion.inertia);
      const b = stepInertia(vPitch, dt, style.motion.inertia);
      yaw += a.delta;
      pitch = clampPitch(pitch + b.delta);
      vYaw = Math.abs(a.velocity) < 0.01 ? 0 : a.velocity;
      vPitch = Math.abs(b.velocity) < 0.01 ? 0 : b.velocity;
    }
    const idle = !dragging && !flipAnim && vYaw === 0 && vPitch === 0;
    swayK += ((idle && swayOn() ? 1 : 0) - swayK) * Math.min(1, dt * 1.5);
    draw();
    if (renderScale < 1 && !moving()) {
      // The turn is over: do not rest on a soft, reduced-resolution frame.
      renderScale = 1;
      draw();
    }
    if (animating()) raf = requestAnimationFrame(frame);
  };

  const request = (): void => {
    writeAttrs();
    if (raf || disposed || !visible || !prepared) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  // Visibility.
  let inView = true;
  const setVisible = (): void => {
    const v = inView && document.visibilityState === 'visible';
    if (v === visible) return;
    visible = v;
    if (v) request();
    else if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
  const io = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => {
        inView = entries[entries.length - 1].isIntersecting;
        setVisible();
      })
    : null;
  io?.observe(container);
  document.addEventListener('visibilitychange', setVisible, { signal: ac.signal });
  const ro = typeof ResizeObserver === 'function'
    ? new ResizeObserver(() => {
        resize();
        request();
      })
    : null;
  ro?.observe(container);

  // Controls.
  attachControls(
    canvas,
    {
      dragSpeed: style.motion.dragSpeed,
      onDragStart: () => {
        dragging = true;
        vYaw = 0;
        vPitch = 0;
        request();
      },
      onDrag: (dy, dp) => {
        // A touch that only scrolls the page must not interrupt a flip, so it is the first real turn that cancels it.
        if (dy !== 0 || dp !== 0) flipAnim = null;
        yaw += dy;
        pitch = clampPitch(pitch + dp);
        request();
      },
      onDragEnd: (vy, vp) => {
        dragging = false;
        if (!reduced && style.motion.inertia > 0) {
          vYaw = vy;
          vPitch = vp;
        }
        request();
      },
      onKey: (a) => {
        if (a.kind === 'yaw') api.rotateBy(a.amount, 0);
        else if (a.kind === 'pitch') api.rotateBy(0, a.amount);
        else if (a.kind === 'flip') api.flip();
        else api.reset();
      },
    },
    ac.signal,
  );

  canvas.addEventListener(
    'webglcontextlost',
    (ev) => {
      ev.preventDefault();
      if (!disposed) onFatal();
    },
    { signal: ac.signal },
  );

  const offReduced =
    opts.reducedMotion === undefined
      ? onReducedMotionChange((r) => {
          reduced = r;
          if (r) {
            vYaw = 0;
            vPitch = 0;
            swayK = 0;
            if (flipAnim) yaw = flipAnim.to;
            flipAnim = null;
          }
          request();
        })
      : (): void => {};

  const api: LetterHandle = {
    mode: 'webgl',
    ready: Promise.resolve(),
    flip() {
      if (disposed) return;
      const base = logicalYaw();
      const to = (Math.floor(base / Math.PI + 0.5 + 1e-6) + 1) * Math.PI;
      vYaw = 0;
      if (reduced) {
        yaw = to;
        flipAnim = null;
      } else {
        flipAnim = { from: yaw, to, t: 0 };
      }
      request();
    },
    rotateBy(dyaw, dpitch) {
      if (disposed) return;
      flipAnim = null;
      yaw += dyaw;
      pitch = clampPitch(pitch + dpitch);
      request();
    },
    reset() {
      if (disposed) return;
      flipAnim = null;
      vYaw = 0;
      vPitch = 0;
      yaw = init.yaw;
      pitch = init.pitch;
      request();
    },
    getState: () => ({ yaw, pitch, side: sideOf(logicalYaw()), running: moving() || swayOn() || flickerOn() }),
    stats: () => ({ renders, loopActive: raf !== 0, pixelRatio, visible }),
    snapshot() {
      if (disposed || !prepared) return '';
      draw();
      return canvas.toDataURL('image/png');
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      offReduced();
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      ac.abort();
      io?.disconnect();
      ro?.disconnect();
      seal?.dispose();
      rig.dispose();
      owned.forEach((o) => o.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      container.classList.remove('letter-root');
      for (const k of ['letterMode', 'side', 'yaw', 'pitch', 'running']) delete container.dataset[k];
    },
  };

  const loadFonts = async (): Promise<void> => {
    const text = `${note.greeting} ${note.body} ${note.signoff} ${note.addressee}`;
    const spec = `${style.note.fontWeight} ${style.note.fontSizePx}px ${style.note.fontFamily}`;
    try {
      await Promise.race([
        document.fonts.load(spec, text),
        new Promise<void>((r) => setTimeout(r, FONT_TIMEOUT_MS)),
      ]);
    } catch {
      /* draw with the fallback font */
    }
  };

  (api as { ready: Promise<void> }).ready = (async () => {
    try {
      await loadFonts();
      if (disposed) return;
      redraw();
      resize();
      // Compiling off the main thread keeps the page responsive while the shaders build.
      await renderer.compileAsync(scene, camera).catch(() => undefined);
      if (disposed) return;
      prepared = true;
      draw();
      request();
      void document.fonts.ready.then(() => {
        if (disposed) return;
        redraw();
        request();
      });
    } catch (e) {
      console.warn('letter: first frame failed', e);
      if (!disposed) onFatal();
    }
  })();

  writeAttrs();
  return api;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}
