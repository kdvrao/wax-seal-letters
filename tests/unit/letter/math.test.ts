import { describe, expect, it } from 'vitest';
import {
  clampPitch,
  effectivePixelRatio,
  fitDistance,
  fitDistanceAt,
  keyToAction,
  sealOutline,
  stepInertia,
  wrapText,
} from '../../../src/shared/letter/math';

describe('sealOutline', () => {
  it('is deterministic per seed and differs between seeds', () => {
    expect(sealOutline(7, 64, 0.5)).toEqual(sealOutline(7, 64, 0.5));
    expect(sealOutline(7, 64, 0.5)).not.toEqual(sealOutline(8, 64, 0.5));
  });
  it('returns `points` radii within 1 +/- irregularity*0.25', () => {
    for (const irr of [0.2, 0.6, 1]) {
      const r = sealOutline(3, 96, irr);
      expect(r).toHaveLength(96);
      for (const v of r) {
        expect(v).toBeGreaterThanOrEqual(1 - irr * 0.25 - 1e-9);
        expect(v).toBeLessThanOrEqual(1 + irr * 0.25 + 1e-9);
      }
    }
  });
  it('is exactly 1 everywhere at irregularity 0', () => {
    expect(sealOutline(5, 40, 0).every((v) => v === 1)).toBe(true);
  });
  it('is not flat at irregularity 1', () => {
    const r = sealOutline(5, 96, 1);
    expect(Math.max(...r) - Math.min(...r)).toBeGreaterThan(0.1);
  });
});

describe('wrapText', () => {
  const measure = (s: string): number => s.length * 10;
  it('never exceeds maxWidth', () => {
    const lines = wrapText(measure, 'the quick brown fox jumps over the lazy dog again and again', 120);
    for (const l of lines) expect(measure(l)).toBeLessThanOrEqual(120);
    expect(lines.join(' ')).toBe('the quick brown fox jumps over the lazy dog again and again');
  });
  it('keeps a single over-long word on its own line', () => {
    const lines = wrapText(measure, 'a supercalifragilistic b', 80);
    expect(lines).toEqual(['a', 'supercalifragilistic', 'b']);
  });
});

describe('stepInertia', () => {
  it('decays monotonically towards zero', () => {
    let v = 5;
    let prev = Math.abs(v);
    for (let i = 0; i < 600; i++) {
      const s = stepInertia(v, 1 / 60, 4);
      expect(Math.abs(s.velocity)).toBeLessThanOrEqual(prev);
      prev = Math.abs(s.velocity);
      v = s.velocity;
    }
    expect(Math.abs(v)).toBeLessThan(0.001);
  });
  it('moves in the direction of the velocity', () => {
    expect(stepInertia(2, 0.1, 3).delta).toBeGreaterThan(0);
    expect(stepInertia(-2, 0.1, 3).delta).toBeLessThan(0);
  });
  it('friction 0 keeps the velocity', () => {
    const s = stepInertia(2, 0.5, 0);
    expect(s.velocity).toBe(2);
    expect(s.delta).toBeCloseTo(1);
  });
});

describe('small helpers', () => {
  it('clampPitch clamps to +/- 1.2', () => {
    expect(clampPitch(5)).toBe(1.2);
    expect(clampPitch(-5)).toBe(-1.2);
    expect(clampPitch(0.3)).toBe(0.3);
  });
  it('effectivePixelRatio caps', () => {
    expect(effectivePixelRatio(3, 2)).toBe(2);
    expect(effectivePixelRatio(1, 2)).toBe(1);
  });
  it('keyToAction maps keys', () => {
    expect(keyToAction('ArrowLeft')).toEqual({ kind: 'yaw', amount: expect.any(Number) });
    expect((keyToAction('ArrowLeft') as { amount: number }).amount).toBeLessThan(0);
    expect((keyToAction('ArrowRight') as { amount: number }).amount).toBeGreaterThan(0);
    expect(keyToAction('ArrowUp')?.kind).toBe('pitch');
    expect(keyToAction('ArrowDown')?.kind).toBe('pitch');
    expect(keyToAction(' ')).toEqual({ kind: 'flip' });
    expect(keyToAction('Enter')).toEqual({ kind: 'flip' });
    expect(keyToAction('Home')).toEqual({ kind: 'reset' });
    expect(keyToAction('a')).toBeNull();
  });
});

describe('fitDistance', () => {
  it('keeps the whole sheet inside the frame at every turn, portrait and landscape', () => {
    const fov = 30;
    for (const aspect of [0.5, 1, 2]) {
      const d = fitDistance(aspect, fov, 1, 1.4, 0.04);
      const ty = Math.tan((fov * Math.PI) / 360);
      const tx = ty * aspect;
      for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.2) {
        for (let pitch = -1.2; pitch <= 1.2; pitch += 0.2) {
          for (const [cx, cy] of [[-0.5, -0.7], [0.5, -0.7], [-0.5, 0.7], [0.5, 0.7]]) {
            const x1 = cx * Math.cos(yaw);
            const z1 = -cx * Math.sin(yaw);
            const y2 = cy * Math.cos(pitch) - z1 * Math.sin(pitch);
            const z2 = cy * Math.sin(pitch) + z1 * Math.cos(pitch);
            expect(Math.abs(x1) / (d - z2)).toBeLessThanOrEqual(tx + 1e-9);
            expect(Math.abs(y2) / (d - z2)).toBeLessThanOrEqual(ty + 1e-9);
          }
        }
      }
    }
  });
  it('moves back for narrower containers', () => {
    expect(fitDistance(0.4, 30, 1, 1.4, 0.04)).toBeGreaterThan(fitDistance(1.6, 30, 1, 1.4, 0.04));
  });
});

describe('fitDistanceAt', () => {
  const fov = 30;
  const args = [1, 1.4, 0.04] as const;
  it('is much nearer than the worst case at rest and never far beyond it (the sway margin)', () => {
    for (const aspect of [0.5, 1, 2]) {
      const worst = fitDistance(aspect, fov, ...args);
      expect(fitDistanceAt(aspect, fov, ...args, 0, 0)).toBeLessThan(worst * 0.9);
      for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.1) {
        for (let pitch = -1.2; pitch <= 1.2; pitch += 0.2) {
          expect(fitDistanceAt(aspect, fov, ...args, yaw, pitch)).toBeLessThanOrEqual(worst * 1.02);
        }
      }
    }
  });
  it('keeps the sheet inside the frame at the orientation asked for', () => {
    const ty = Math.tan((fov * Math.PI) / 360);
    for (const aspect of [0.5, 1, 2]) {
      const tx = ty * aspect;
      for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.13) {
        for (let pitch = -1.2; pitch <= 1.2; pitch += 0.3) {
          const d = fitDistanceAt(aspect, fov, ...args, yaw, pitch);
          for (const [cx, cy] of [[-0.5, -0.7], [0.5, -0.7], [-0.5, 0.7], [0.5, 0.7]]) {
            const x1 = cx * Math.cos(yaw);
            const z1 = -cx * Math.sin(yaw);
            const y2 = cy * Math.cos(pitch) - z1 * Math.sin(pitch);
            const z2 = cy * Math.sin(pitch) + z1 * Math.cos(pitch);
            expect(Math.abs(x1) / (d - z2)).toBeLessThanOrEqual(tx + 1e-9);
            expect(Math.abs(y2) / (d - z2)).toBeLessThanOrEqual(ty + 1e-9);
          }
        }
      }
    }
  });
  it('changes smoothly as the letter turns', () => {
    let prev = fitDistanceAt(1, fov, ...args, 0, 0);
    for (let yaw = 0.01; yaw < Math.PI; yaw += 0.01) {
      const d = fitDistanceAt(1, fov, ...args, yaw, 0.3);
      expect(Math.abs(d - prev)).toBeLessThan(0.02);
      prev = d;
    }
  });
});
