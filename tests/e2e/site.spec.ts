import { expect, test, type Page } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { emailHref, instagramUrl, siteConfig } from '../../src/shared/config.ts';
import { looks, lookUrl } from '../../src/shared/looks.ts';
import { lookPath, watchPage } from './helpers.ts';

// Cross-look checks. They need the full build (npm run test:e2e:all), which writes .out/all.
const OUT = '.out/all';
const BASE = '/wax-seal-letters/';
const ids = looks.map((l) => l.id);
const TESTIDS = ['section-hero', 'section-how', 'section-tap', 'section-opens', 'section-uses', 'section-contact'];
const allPages: { name: string; url: string }[] = [
  { name: 'chooser', url: lookUrl('home', BASE) },
  ...ids.map((id) => ({ name: id, url: lookPath(id) })),
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const norm = (s: string): string => s.replace(/\s+/g, ' ').trim();

// Contact details come from config, and only some looks print them as text, so they are not copy.
async function sectionTexts(page: Page): Promise<Record<string, string>> {
  return page.evaluate(([tids, cfgEmail, cfgHandle]) => {
    const out: Record<string, string> = {};
    for (const t of tids) {
      const el = document.querySelector(`[data-testid="${t}"]`)?.cloneNode(true) as HTMLElement | undefined;
      // Drawings and aria-hidden decoration (house's monogram, the seal letter from content.note) are not copy.
      el?.querySelectorAll('svg, canvas, script, style, [aria-hidden="true"]').forEach((n) => n.remove());
      // Layouts order blocks differently, so compare the sorted text of each block.
      const blocks = [...(el?.querySelectorAll('*') ?? [])]
        .filter((n) => n.children.length === 0)
        .map((n) => (n.textContent ?? '').replace(/\s+/g, ' ').trim())
        .filter((x) => x && x !== cfgEmail && x !== cfgHandle)
        .sort();
      out[t] = blocks.join(' | ');
    }
    return out;
  }, [TESTIDS, siteConfig.email, siteConfig.instagramHandle] as const);
}

test.describe('site', () => {
  test('chooser lists four looks and each link opens its page', async ({ page }) => {
    test.setTimeout(60000);
    const w = watchPage(page);
    await page.goto(lookUrl('home', BASE), { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveTitle(`${siteConfig.name} | Choose a look`);
    const links = page.locator('main a');
    await expect(links).toHaveCount(4);
    await expect(links).toHaveText(looks.map((l) => l.label));
    for (const l of looks) {
      await page.goto(lookUrl('home', BASE), { waitUntil: 'domcontentloaded' });
      await Promise.all([
        page.waitForURL(`**${lookPath(l.id)}`, { waitUntil: 'commit' }),
        page.locator('main a', { hasText: l.label }).click(),
      ]);
      await expect(page.locator('html')).toHaveAttribute('data-look', l.id);
    }
    expect(w.badResponses).toEqual([]);
  });

  for (const from of ids) {
    for (const to of ids.filter((i) => i !== from)) {
      const link = (page: Page) => page.locator('#look-switcher nav[aria-label="Compare looks"] a', { hasText: new RegExp(`^${looks.find((l) => l.id === to)!.label}$`) });

      test(`switcher ${from} to ${to} by mouse or touch`, async ({ page }, info) => {
        // Two full 3D pages load in software WebGL; on a busy machine that alone can take ~25 s.
        test.setTimeout(60000);
        await page.goto(lookPath(from), { waitUntil: 'domcontentloaded' });
        const current = page.locator('#look-switcher a[aria-current="page"]');
        await expect(current).toHaveCount(1);
        await expect(current).toHaveText(looks.find((l) => l.id === from)!.label);
        if (info.project.name === 'phone') await link(page).tap();
        else await link(page).click();
        await page.waitForURL(`**${lookPath(to)}`, { waitUntil: 'commit' });
        await expect(page.locator('html')).toHaveAttribute('data-look', to);
        await expect(page.locator('#look-switcher a[aria-current="page"]')).toHaveText(looks.find((l) => l.id === to)!.label, { timeout: 15000 });
      });

      test(`switcher ${from} to ${to} by keyboard`, async ({ page }, info) => {
        test.skip(info.project.name !== 'desktop', 'keyboard on desktop only');
        test.setTimeout(60000);
        await page.goto(lookPath(from), { waitUntil: 'domcontentloaded' });
        const label = looks.find((l) => l.id === to)!.label;
        let focused = false;
        for (let i = 0; i < 120 && !focused; i++) {
          await page.keyboard.press('Tab');
          focused = await page.evaluate((lab) => {
            const host = document.getElementById('look-switcher');
            return host?.shadowRoot?.activeElement?.textContent === lab;
          }, label);
        }
        expect(focused, `Tab reached the ${label} link`).toBe(true);
        await page.keyboard.press('Enter');
        await page.waitForURL(`**${lookPath(to)}`, { waitUntil: 'commit' });
        await expect(page.locator('html')).toHaveAttribute('data-look', to);
      });
    }
  }

  test('every look has the same copy in every section', async ({ page }) => {
    test.setTimeout(60000);
    const byLook: Record<string, Record<string, string>> = {};
    for (const id of ids) {
      await page.goto(lookPath(id), { waitUntil: 'domcontentloaded' });
      byLook[id] = await sectionTexts(page);
    }
    for (const t of TESTIDS) {
      const ref = byLook.ink[t];
      expect(ref.length, `${t} has text`).toBeGreaterThan(0);
      for (const id of ids) expect(byLook[id][t], `${t} on ${id}`).toBe(ref);
    }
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

  test('no 404, no foreign hosts, no console errors on all five pages', async ({ page }) => {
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
    expect(htmls.length).toBe(5);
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

  test('the four looks differ in type, background and layout', async ({ page }) => {
    test.setTimeout(60000);
    const sigs: string[] = [];
    for (const id of ids) {
      await page.goto(lookPath(id), { waitUntil: 'domcontentloaded' });
      const s = await page.evaluate((tids) => {
        const top = (t: string) => document.querySelector(`[data-testid="${t}"]`)!.getBoundingClientRect();
        const y0 = window.scrollY;
        return {
          font: getComputedStyle(document.querySelector('h1')!).fontFamily,
          bg: getComputedStyle(document.body).backgroundColor,
          layout: tids.map((t) => `${Math.round((top(t).top + y0) / 50)}:${Math.round(top(t).width / 20)}:${Math.round(top(t).height / 50)}`).join('|'),
        };
      }, TESTIDS);
      sigs.push(JSON.stringify(s));
      expect(s.layout.length).toBeGreaterThan(0);
    }
    expect(new Set(sigs.map((s) => JSON.parse(s).font)).size, 'distinct h1 fonts').toBe(4);
    expect(new Set(sigs.map((s) => JSON.parse(s).bg)).size, 'distinct backgrounds').toBe(4);
    expect(new Set(sigs.map((s) => JSON.parse(s).layout)).size, 'distinct layouts').toBe(4);
  });

  test('built CSS has no backdrop-filter, and no gradient( outside desk', () => {
    for (const id of ids) {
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

  for (const id of ids) {
    test(`letter renders on ${id} when scrolled into view`, async ({ page }) => {
      await page.goto(lookPath(id), { waitUntil: 'domcontentloaded' });
      const letter = page.locator('[data-testid="letter"]');
      await letter.scrollIntoViewIfNeeded();
      await expect(letter).toHaveAttribute('data-letter-mode', 'webgl');
      const canvas = letter.locator('.letter-canvas');
      await expect(canvas).toBeVisible();
      // A WebGL canvas read with toDataURL can be blank, so screenshot the element and count its colours.
      await expect
        .poll(
          async () => {
            const png = (await canvas.screenshot()).toString('base64');
            return page.evaluate(async (b64) => {
              const img = new Image();
              img.src = `data:image/png;base64,${b64}`;
              await img.decode();
              const c = document.createElement('canvas');
              c.width = Math.min(img.width, 200);
              c.height = Math.min(img.height, 200);
              const g = c.getContext('2d')!;
              g.drawImage(img, 0, 0, c.width, c.height);
              const d = g.getImageData(0, 0, c.width, c.height).data;
              const seen = new Set<number>();
              for (let i = 0; i < d.length; i += 4) seen.add((d[i] >> 3) * 1024 + (d[i + 1] >> 3) * 32 + (d[i + 2] >> 3));
              return seen.size;
            }, png);
          },
          { timeout: 15000, message: 'canvas has more than a handful of colours' },
        )
        .toBeGreaterThan(8);
    });
  }
});
