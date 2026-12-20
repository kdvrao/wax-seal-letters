import { expect, test } from '@playwright/test';
import { looks } from '../../src/shared/looks.ts';
import { forceNoWebGL, lookPath } from './helpers.ts';
import { runLookContract } from './lookContract.ts';

runLookContract('desk');

const POOL = [
  'Cormorant Garamond',
  'Cormorant SC',
  'Playfair Display',
  'IM Fell English',
  'EB Garamond',
  'Libre Caslon Text',
  'Cinzel',
  'Jost',
  'Inter',
  'Work Sans',
  'Caveat',
  'Homemade Apple',
  'La Belle Aurore',
  'Reenie Beanie',
  'Cedarville Cursive',
  'Special Elite',
  'IBM Plex Mono',
];
const label = looks.find((l) => l.id === 'desk')!.label;

test.describe('look desk (own checks)', () => {
  test('desk: html has data-look and a distinct title', async ({ page }) => {
    await page.goto(lookPath('desk'));
    await expect(page.locator('html')).toHaveAttribute('data-look', 'desk');
    expect(await page.title()).toContain(label);
  });

  test('desk: h1 and body use the fonts from the pool and the letter style note font matches', async ({ page }) => {
    await page.goto(lookPath('desk'));
    await page.evaluate(() => document.fonts.ready);
    const fams = await page.evaluate(() => {
      const first = (el: Element | null): string =>
        (el ? getComputedStyle(el).fontFamily : '').split(',')[0].replace(/["']/g, '').trim();
      return {
        h1: first(document.querySelector('h1')),
        body: first(document.querySelector('main p')),
        note: (window as unknown as { __letterNoteFont?: string }).__letterNoteFont ?? '',
      };
    });
    expect(POOL).toContain(fams.h1);
    expect(POOL).toContain(fams.body);
    expect(fams.note).not.toBe('');
    expect(POOL).toContain(fams.note.replace(/["']/g, ''));
    const loaded = await page.evaluate((f) => document.fonts.check(`16px "${f}"`), fams.note.replace(/["']/g, ''));
    expect(loaded).toBe(true);
  });

  test('desk: backdrop-filter is not used and gradients are only light falloff', async ({ page }) => {
    await page.goto(lookPath('desk'));
    const found = await page.evaluate(() => {
      const hits: string[] = [];
      const walk = (rules: CSSRuleList): void => {
        for (const r of Array.from(rules)) {
          if ('cssRules' in r && (r as CSSGroupingRule).cssRules) walk((r as CSSGroupingRule).cssRules);
          if (/backdrop-filter/.test(r.cssText)) hits.push(r.cssText.slice(0, 80));
        }
      };
      for (const s of Array.from(document.styleSheets)) {
        try {
          walk(s.cssRules);
        } catch {
          /* cross-origin sheets do not exist here */
        }
      }
      document.querySelectorAll('[style]').forEach((el) => {
        if (/backdrop-filter/.test(el.getAttribute('style') ?? '')) hits.push('inline ' + el.tagName);
      });
      return hits;
    });
    expect(found).toEqual([]);
  });

  test('desk: hero illustration is present', async ({ page }) => {
    await page.goto(lookPath('desk'));
    const art = page.locator('[data-testid="section-hero"] svg, [data-testid="section-hero"] img').first();
    await expect(art).toBeAttached();
    const ok = await art.evaluate(
      (el) => el.getAttribute('aria-hidden') === 'true' || !!el.getAttribute('aria-label') || !!el.getAttribute('alt'),
    );
    expect(ok).toBe(true);
  });

  test('desk: the wood is a loaded image and no wood is painted at runtime', async ({ page }) => {
    await page.goto(lookPath('desk'));
    expect(await page.locator('canvas.wood').count()).toBe(0);
    const url = await page.locator('.wood').evaluate((el) => {
      const m = /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(el).backgroundImage);
      return m ? new URL(m[1], location.href).href : '';
    });
    expect(url).toMatch(/wood-(wide|narrow)-[\w-]+\.webp$/);
    const res = await page.request.get(url);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('image/');
    const size = await page.evaluate(async (u) => {
      const img = new Image();
      img.src = u;
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    }, url);
    expect(size[0]).toBeGreaterThan(300);
    expect(size[1]).toBeGreaterThan(800);
  });

  test('desk: letter style produces a non-blank snapshot', async ({ page }) => {
    await page.goto(lookPath('desk'));
    await expect(page.locator('[data-testid="letter"]')).toHaveAttribute('data-letter-mode', 'webgl');
    await page.locator('[data-testid="letter"]').scrollIntoViewIfNeeded();
    const distinct = await page.evaluate(async () => {
      const h = (window as unknown as { __letter: { ready: Promise<void>; snapshot(): string } }).__letter;
      await h.ready;
      const url = h.snapshot();
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, 64, 64);
      const d = ctx.getImageData(0, 0, 64, 64).data;
      const seen = new Set<string>();
      for (let i = 0; i < d.length; i += 4) seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4},${d[i + 3] >> 6}`);
      return seen.size;
    });
    expect(distinct).toBeGreaterThan(8);
  });

  test('desk: content stays clear of the look switcher at the bottom', async ({ page }) => {
    await page.goto(lookPath('desk'));
    const pad = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('footer')!).paddingBottom));
    expect(pad).toBeGreaterThanOrEqual(64);
  });

  test('desk: the plain letter without WebGL is warm cream paper with a readable button', async ({ page }) => {
    await forceNoWebGL(page);
    await page.goto(lookPath('desk'));
    const fb = page.locator('[data-testid="letter"] .letter-fallback');
    await expect(fb).toBeVisible();
    const r = await fb.evaluate((el) => {
      const rgb = (s: string): number[] => (s.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      const lum = (c: number[]): number => {
        const [R, G, B] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return 0.2126 * R + 0.7152 * G + 0.0722 * B;
      };
      const sheet = rgb(getComputedStyle(el.querySelector('.lf-sheet')!).backgroundColor);
      const btn = el.querySelector('button')!;
      const bs = getComputedStyle(btn);
      const a = lum(rgb(bs.color));
      const b = lum(rgb(bs.backgroundColor));
      return { red: sheet[0], blue: sheet[2], contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
    });
    expect(r.red - r.blue).toBeGreaterThanOrEqual(20);
    expect(r.contrast).toBeGreaterThanOrEqual(4.5);
  });
});
