import { expect, test } from '@playwright/test';
import { content } from '../../src/shared/content.ts';
import { looks } from '../../src/shared/looks.ts';
import { runLookContract } from './lookContract.ts';
import { lookPath } from './helpers.ts';

runLookContract('house');

const POOL = ['Cormorant Garamond', 'Cormorant SC', 'EB Garamond'];
const info = looks.find((l) => l.id === 'house')!;

test.describe('house', () => {
  test('house: html has data-look and a distinct title', async ({ page }) => {
    await page.goto(lookPath('house'));
    await expect(page.locator('html')).toHaveAttribute('data-look', 'house');
    expect(await page.title()).toContain(info.label);
  });

  test('house: h1 and body use the fonts from the pool and the letter style note font matches', async ({ page }) => {
    await page.goto(lookPath('house'));
    const fam = async (sel: string) =>
      (await page.locator(sel).first().evaluate((el) => getComputedStyle(el).fontFamily)).replace(/["']/g, '');
    const h1 = await fam('h1');
    const body = await fam('body');
    expect(POOL.some((f) => h1.startsWith(f))).toBe(true);
    expect(POOL.some((f) => body.startsWith(f))).toBe(true);
    const noteFont = await page.evaluate(() => (window as unknown as { __letterFont?: string }).__letterFont ?? '');
    expect(POOL.map((f) => `"${f}"`)).toContain(noteFont);
    const loaded = await page.evaluate(async (f) => {
      await document.fonts.load(`500 52px ${f}`);
      return document.fonts.check(`500 52px ${f}`);
    }, noteFont);
    expect(loaded).toBe(true);
  });

  test('house: no gradient or backdrop-filter is used', async ({ page }) => {
    await page.goto(lookPath('house'));
    const hits = await page.evaluate(() => {
      const found: string[] = [];
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const r of Array.from(rules)) {
          if (/gradient\(|backdrop-filter/.test(r.cssText)) found.push(r.cssText.slice(0, 80));
        }
      }
      document.querySelectorAll('[style]').forEach((el) => {
        if (/gradient\(|backdrop-filter/.test(el.getAttribute('style') ?? '')) found.push(el.tagName);
      });
      return found;
    });
    expect(hits).toEqual([]);
  });

  test('house: hero illustration is present, and the seal is the only colour', async ({ page }) => {
    await page.goto(lookPath('house'));
    const art = page.locator('[data-testid="section-hero"] svg').first();
    await expect(art).toBeVisible();
    expect(await art.getAttribute('aria-label')).toBeTruthy();
    await expect(page.locator('[data-testid="hero-seal"]')).toBeVisible();
    // Paper and ink are neutral: every text colour on the page has equal-ish channels.
    const coloured = await page.evaluate(() => {
      const bad: string[] = [];
      document.querySelectorAll('main *, header *, footer *').forEach((el) => {
        const c = getComputedStyle(el).color.match(/\d+/g)?.map(Number);
        if (c && Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) > 24) bad.push(el.tagName);
      });
      return bad;
    });
    expect(coloured).toEqual([]);
  });

  test('house: the monogram comes from the note seal text', async ({ page }) => {
    await page.goto(lookPath('house'));
    await expect(page.locator('[data-testid="monogram"]')).toHaveText(content.note.sealText);
  });

  test('house: letter style produces a non-blank snapshot', async ({ page }, projectInfo) => {
    test.skip(projectInfo.project.name !== 'desktop', 'desktop only');
    await page.goto(lookPath('house'));
    await expect(page.locator('[data-testid="letter"]')).toHaveAttribute('data-letter-mode', 'webgl');
    await page.locator('[data-testid="letter"]').scrollIntoViewIfNeeded();
    const snap = await page.evaluate(async () => {
      const l = (window as unknown as { __letter: { ready: Promise<void>; snapshot(): string } }).__letter;
      await l.ready;
      return l.snapshot();
    });
    expect(snap.startsWith('data:image/png')).toBe(true);
    expect(snap.length).toBeGreaterThan(5000);
  });

  test('house: no paragraph or element sits in the switcher zone at the end of the page', async ({ page }) => {
    await page.goto(lookPath('house'));
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const gap = await page.evaluate(() => {
      const last = document.querySelector('footer')!.getBoundingClientRect().bottom;
      return window.innerHeight - last;
    });
    expect(gap).toBeGreaterThanOrEqual(64);
  });
});
