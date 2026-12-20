// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { disposeOnPageHide } from '../../../src/shared/letter';

function pagehide(persisted: boolean): Event {
  return Object.assign(new Event('pagehide'), { persisted });
}

describe('disposeOnPageHide', () => {
  it('keeps the letter when the page goes into the back/forward cache', () => {
    const dispose = vi.fn();
    const off = disposeOnPageHide({ dispose });
    window.dispatchEvent(pagehide(true));
    expect(dispose).not.toHaveBeenCalled();
    off();
  });
  it('disposes the letter when the page is really leaving', () => {
    const dispose = vi.fn();
    const off = disposeOnPageHide({ dispose });
    window.dispatchEvent(pagehide(false));
    expect(dispose).toHaveBeenCalledTimes(1);
    off();
  });
  it('stops listening once unsubscribed', () => {
    const dispose = vi.fn();
    disposeOnPageHide({ dispose })();
    window.dispatchEvent(pagehide(false));
    expect(dispose).not.toHaveBeenCalled();
  });
});

describe('look mounts', () => {
  for (const id of ['ink', 'desk', 'house', 'hybrid']) {
    it(`${id} disposes on pagehide only through disposeOnPageHide`, () => {
      const src = readFileSync(`looks/${id}/main.ts`, 'utf8');
      expect(src).toContain('disposeOnPageHide(letter)');
      expect(src).not.toMatch(/addEventListener\('pagehide', \(\) =>/);
    });
  }
});
