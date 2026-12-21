// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountSwitcher } from '../../src/shared/switcher';
import { looks, lookUrl } from '../../src/shared/looks';

// The live site has the switcher off; these tests check the switcher itself, so turn it on here.
vi.mock('../../src/shared/config', async (orig) => {
  const real = await orig<typeof import('../../src/shared/config')>();
  return { ...real, siteConfig: { ...real.siteConfig, showLookSwitcher: true } };
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('switcher', () => {
  it('renders four links in registry order and marks the current one', () => {
    const h = mountSwitcher({ current: 'house' });
    expect(h).not.toBeNull();
    const links = [...h!.element.shadowRoot!.querySelectorAll('nav[aria-label="Compare looks"] a')];
    expect(links.map((a) => a.textContent)).toEqual(looks.map((l) => l.label));
    links.forEach((a, i) => {
      expect(a.getAttribute('href')).toBe(lookUrl(looks[i].id));
      if (looks[i].id === 'house') expect(a.getAttribute('aria-current')).toBe('page');
      else expect(a.hasAttribute('aria-current')).toBe(false);
    });
  });
  it('keeps one row, with a focus ring and touch targets of at least 44px', () => {
    const css = mountSwitcher({ current: 'ink' })!.element.shadowRoot!.querySelector('style')!.textContent!;
    expect(css).toContain('flex-wrap: nowrap');
    expect(css).not.toMatch(/flex-wrap:\s*wrap/);
    expect(css).toContain('min-height: 44px');
    expect(css).toMatch(/a:focus-visible\s*\{\s*outline:\s*2px solid/);
  });
  it('destroy removes the host', () => {
    const h = mountSwitcher({ current: 'ink' })!;
    expect(document.getElementById('look-switcher')).not.toBeNull();
    h.destroy();
    expect(document.getElementById('look-switcher')).toBeNull();
  });
  it('returns null when the flag is off', async () => {
    vi.resetModules();
    vi.doMock('../../src/shared/config', async (orig) => {
      const real = await orig<typeof import('../../src/shared/config')>();
      return { ...real, siteConfig: { ...real.siteConfig, showLookSwitcher: false } };
    });
    const mod = await import('../../src/shared/switcher');
    expect(mod.mountSwitcher({ current: 'ink' })).toBeNull();
    expect(document.getElementById('look-switcher')).toBeNull();
    vi.doUnmock('../../src/shared/config');
  });
});
