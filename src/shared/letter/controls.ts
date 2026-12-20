import { keyToAction, type KeyAction } from './math';

export interface ControlHandlers {
  dragSpeed: number;
  onDragStart(): void;
  onDrag(dYaw: number, dPitch: number): void;
  /** Called on release with the turning speed in rad/s, or zeros when the gesture was cancelled. */
  onDragEnd(vYaw: number, vPitch: number): void;
  onKey(action: NonNullable<KeyAction>): void;
}

/** Pointer and keyboard control. Touch turns yaw only, so a vertical swipe stays a page scroll. */
export function attachControls(canvas: HTMLCanvasElement, h: ControlHandlers, signal: AbortSignal): void {
  let active: { id: number; x: number; y: number; t: number; vYaw: number; vPitch: number; touch: boolean; ox: number; oy: number; engaged: boolean } | null = null;
  const opts = { signal };

  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (active || (e.pointerType === 'mouse' && e.button !== 0)) return;
      active = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, vYaw: 0, vPitch: 0, touch: e.pointerType === 'touch', ox: e.clientX, oy: e.clientY, engaged: e.pointerType !== 'touch' };
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* the pointer may already be gone */
      }
      canvas.style.cursor = 'grabbing';
      h.onDragStart();
    },
    opts,
  );

  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!active || e.pointerId !== active.id) return;
      if (!active.engaged) {
        // A thumb drifts a pixel or two when it starts a scroll. Only a clear sideways move turns the letter.
        const sx = e.clientX - active.ox;
        const sy = e.clientY - active.oy;
        if (Math.abs(sx) <= 8 || Math.abs(sx) <= Math.abs(sy)) return;
        active.engaged = true;
        active.x = e.clientX;
        active.y = e.clientY;
        active.t = e.timeStamp;
        return;
      }
      const dx = e.clientX - active.x;
      const dy = e.clientY - active.y;
      const dt = Math.max(1, e.timeStamp - active.t) / 1000;
      const dYaw = dx * h.dragSpeed;
      const dPitch = active.touch ? 0 : dy * h.dragSpeed;
      h.onDrag(dYaw, dPitch);
      active.vYaw = 0.6 * (dYaw / dt) + 0.4 * active.vYaw;
      active.vPitch = 0.6 * (dPitch / dt) + 0.4 * active.vPitch;
      active.x = e.clientX;
      active.y = e.clientY;
      active.t = e.timeStamp;
    },
    opts,
  );

  const end = (e: PointerEvent, cancelled: boolean): void => {
    if (!active || e.pointerId !== active.id) return;
    const stale = e.timeStamp - active.t > 200;
    const { vYaw, vPitch } = active;
    active = null;
    canvas.style.cursor = 'grab';
    if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    h.onDragEnd(cancelled || stale ? 0 : vYaw, cancelled || stale ? 0 : vPitch);
  };
  canvas.addEventListener('pointerup', (e) => end(e, false), opts);
  canvas.addEventListener('pointercancel', (e) => end(e, true), opts);
  canvas.addEventListener('lostpointercapture', (e) => end(e, true), opts);

  canvas.addEventListener(
    'keydown',
    (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const action = keyToAction(e.key);
      if (!action) return;
      e.preventDefault();
      h.onKey(action);
    },
    opts,
  );
}
