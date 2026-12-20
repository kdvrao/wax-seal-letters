import { describe, expect, it } from 'vitest';
import { siteConfig, emailHref, instagramUrl } from '../../src/shared/config';

describe('config', () => {
  it('emailHref is mailto plus the email', () => {
    expect(emailHref()).toBe(`mailto:${siteConfig.email}`);
  });
  it('instagramUrl contains the handle', () => {
    expect(instagramUrl()).toBe(`https://www.instagram.com/${siteConfig.instagramHandle}/`);
  });
  it('placeholders are obviously placeholders', () => {
    expect(siteConfig.email).toContain('example.com');
    expect(siteConfig.instagramHandle).toContain('-here');
    expect(siteConfig.name).toContain('[');
  });
  it('the switcher is on', () => {
    expect(siteConfig.showLookSwitcher).toBe(true);
  });
});
