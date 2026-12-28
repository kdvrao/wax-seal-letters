import { describe, expect, it } from 'vitest';
import { siteConfig, emailHref, instagramUrl } from '../../src/shared/config';

describe('config', () => {
  it('emailHref is mailto to the email, with nothing raw that breaks the link', () => {
    expect(emailHref()).toMatch(new RegExp(`^mailto:${siteConfig.email.replace(/\./g, '\\.')}\\?`));
    expect(emailHref()).not.toMatch(/[\s\n]/);
  });
  it('instagramUrl contains the handle', () => {
    expect(instagramUrl()).toBe(`https://www.instagram.com/${siteConfig.instagramHandle}/`);
  });
  it('placeholders are obviously placeholders', () => {
    expect(siteConfig.email).toContain('example.com');
    expect(siteConfig.instagramHandle).toContain('-here');
  });
  it('the name is the one the owner chose', () => {
    expect(siteConfig.name).toBe('Seal & Tell');
  });
  it('the switcher is off now that ink is chosen', () => {
    expect(siteConfig.showLookSwitcher).toBe(false);
  });
  it('the start email is filled in with what we need', () => {
    const href = emailHref();
    expect(href.startsWith(`mailto:${siteConfig.email}?subject=`)).toBe(true);
    const body = decodeURIComponent(href.split('body=')[1]);
    for (const part of ['wedding', 'postal addresses', 'seal', 'arrive']) expect(body).toContain(part);
  });
});
