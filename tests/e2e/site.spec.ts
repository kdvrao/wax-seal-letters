import { expect, test } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { emailHref, instagramUrl, siteConfig, siteUrl } from '../../src/shared/config.ts';
import { content } from '../../src/shared/content.ts';
import { chooserUrl, looks, lookUrl } from '../../src/shared/looks.ts';
import { expectLetterRenders, lookPath, watchPage, webGLOnlyWhereNeeded } from './helpers.ts';

// Site-wide checks on what is live: the home page (ink), the ink look and the look chooser.
// Run with npm run test:e2e. Comparisons across all four looks live in archive.spec.ts.
const OUT = `.out/${process.env.PW_NAME ?? 'site'}`;
const BASE = '/wax-seal-letters/';
const ids = looks.map((l) => l.id);
const allPages: { name: string; url: string }[] = [
  { name: 'chooser', url: chooserUrl(BASE) },
  { name: 'home', url: lookUrl('home', BASE) },
  { name: 'ink', url: lookPath('ink') },
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const norm = (s: string): string => s.replace(/\s+/g, ' ').trim();


test.describe('site', () => {
  test.beforeEach(async ({ page }, info) => webGLOnlyWhereNeeded(page, info.title));

  test('chooser lists four looks with the right links', async ({ page }) => {
    await page.goto(chooserUrl(BASE), { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveTitle(`${siteConfig.name} | Choose a look`);
    const links = page.locator('main a');
    await expect(links).toHaveCount(4);
    await expect(links).toHaveText(looks.map((l) => l.label));
    for (let i = 0; i < looks.length; i++) await expect(links.nth(i)).toHaveAttribute('href', lookPath(looks[i].id));
  });

  test('the ink letter renders when scrolled into view', async ({ page }) => {
    await expectLetterRenders(page, lookPath('ink'));
  });

  test('name, email and handle come from config on every page', async ({ page }) => {
    test.setTimeout(60000);
    for (const p of allPages) {
      await page.goto(p.url, { waitUntil: 'domcontentloaded' });
      expect(await page.title(), `${p.name} title`).toContain(siteConfig.name);
      if (p.name === 'chooser') continue;
      await expect(page.locator('[data-testid="contact-email"]')).toHaveAttribute('href', emailHref());
      await expect(page.locator('[data-testid="contact-instagram"]')).toHaveAttribute('href', instagramUrl());
      await expect(page.locator('body')).toContainText(siteConfig.name);
    }
  });

  test('no file under looks hard-codes the placeholder strings', () => {
    const needles = [siteConfig.name, siteConfig.email, siteConfig.instagramHandle, 'email-goes-here', 'instagram-handle-here'];
    const textExt = /\.(html|ts|css|svg|json|md)$/;
    const files = walk('looks').filter((f) => textExt.test(f));
    expect(files.length).toBeGreaterThan(8);
    const hits: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const n of needles) if (src.includes(n)) hits.push(`${f}: ${n}`);
    }
    expect(hits).toEqual([]);
  });

  test('the home page is the ink look, with a clear action and a share preview', async ({ page }) => {
    await page.goto(lookUrl('home', BASE), { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-look', 'ink');
    await expect(page.locator('#look-switcher')).toHaveCount(0);
    await expect(page.getByTestId('hero-eyebrow')).toHaveText(content.hero.eyebrow);
    // The first "Start your letter" is on the first screen, phone included, with no scrolling.
    const first = page.getByTestId('cta-start').first();
    await expect(first).toHaveText(content.cta.start);
    await expect(first).toBeInViewport();
    // The same action at the top, after how it works, and at the end; all start the filled-in email.
    const starts = page.locator('[data-testid="cta-start"], [data-testid="contact-email"]');
    await expect(starts).toHaveCount(3);
    for (let i = 0; i < 3; i++) await expect(starts.nth(i)).toHaveAttribute('href', emailHref());
    await expect(page.locator('section[data-testid="section-contact"]')).not.toContainText(/later/i);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', content.meta.description);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', `${siteUrl}share.png`);
    const shot = readFileSync(join(OUT, 'share.png'));
    expect(shot.readUInt32BE(16)).toBe(1200);
    expect(shot.readUInt32BE(20)).toBe(630);
  });

  test('no 404, no foreign hosts, no console errors on every page', async ({ page }) => {
    test.setTimeout(60000);
    for (const p of allPages) {
      const w = watchPage(page);
      await page.goto(p.url, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle');
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 400) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 30));
        }
      });
      await page.waitForLoadState('networkidle');
      expect(w.errors, `${p.name} errors`).toEqual([]);
      expect(w.foreignRequests, `${p.name} foreign`).toEqual([]);
      expect(w.badResponses, `${p.name} 4xx`).toEqual([]);
      page.removeAllListeners();
    }
  });

  test('built HTML has no root-absolute paths outside the base', () => {
    const htmls = walk(OUT).filter((f) => f.endsWith('.html'));
    expect(htmls.map((f) => f.replace(/\\/g, '/'))).toEqual(expect.arrayContaining([`${OUT}/index.html`, `${OUT}/looks/index.html`, `${OUT}/looks/ink/index.html`]));
    const bad: string[] = [];
    for (const f of htmls) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/(?:href|src|content)=["'](\/[^"']*)["']/g)) {
        if (!m[1].startsWith(BASE)) bad.push(`${f}: ${m[1]}`);
      }
      for (const m of src.matchAll(/url\(\s*["']?(\/[^)"']+)/g)) if (!m[1].startsWith(BASE)) bad.push(`${f}: ${m[1]}`);
    }
    expect(bad).toEqual([]);
  });

  test('built output has no dev-only generator', () => {
    const names = walk(OUT);
    expect(names.filter((f) => /make-wood|letter-test/.test(f))).toEqual([]);
    for (const f of names.filter((n) => /\.(js|css|html)$/.test(n))) {
      expect(readFileSync(f, 'utf8'), f).not.toContain('make-wood');
    }
  });

  test('built CSS has no backdrop-filter, and no gradient( outside desk', () => {
    for (const id of ids.filter((i) => existsSync(join(OUT, 'looks', i, 'index.html')))) {
      const html = readFileSync(join(OUT, 'looks', id, 'index.html'), 'utf8');
      const hrefs = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
      expect(hrefs.length, `${id} stylesheets`).toBeGreaterThan(0);
      for (const h of hrefs) {
        const css = readFileSync(join(OUT, h.replace(BASE, '')), 'utf8');
        expect(css, `${id} ${h}`).not.toContain('backdrop-filter');
        if (id !== 'desk') expect(css, `${id} ${h}`).not.toContain('gradient(');
      }
    }
    for (const f of walk(OUT).filter((n) => n.endsWith('.css'))) {
      expect(readFileSync(f, 'utf8'), f).not.toContain('backdrop-filter');
    }
  });

  test('page text has no prices, percentages, stars or review counts', async ({ page }) => {
    test.setTimeout(60000);
    const pattern = /[$£€]\s?\d|\d\s?%|[★☆⭐]|\b(?:five|[1-5])[- ]stars?\b|\bstars?\b|\b\d[\d,]*\s+(?:reviews?|ratings?|customers?|clients?|orders?|letters sent)\b|\b(?:reviews?|testimonials?)\b/i;
    for (const p of allPages) {
      await page.goto(p.url, { waitUntil: 'domcontentloaded' });
      const body = norm(await page.evaluate(() => document.body.textContent ?? ''));
      const m = pattern.exec(body);
      expect(m ? `${p.name}: "${body.slice(Math.max(0, m.index - 30), m.index + 40)}"` : null).toBeNull();
    }
  });
});
