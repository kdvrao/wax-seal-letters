import { expect, test, type Page } from '@playwright/test';
import { looks } from '../../src/shared/looks.ts';
import { letterStyle } from '../../looks/ink/letterStyle.ts';
import { lookPath, webGLOnlyWhereNeeded } from './helpers.ts';
import { runLookContract } from './lookContract.ts';

runLookContract('ink');

test.beforeEach(async ({ page }, info) => webGLOnlyWhereNeeded(page, info.title));

const POOL = ['IM Fell English', 'Libre Caslon Text', 'Reenie Beanie', 'La Belle Aurore'];
const label = looks.find((l) => l.id === 'ink')!.label;

type Probe = { worst: number; anchors: number; first: number; last: number; order: string };

// Distance from every anchor to the pen trace, in page pixels, measured in the page.
async function probePen(page: Page): Promise<Probe> {
  return page.evaluate(() => {
    const body = document.body.getBoundingClientRect();
    const trace = document.querySelector<SVGPathElement>('#pen-trace')!;
    const total = trace.getTotalLength();
    const pts: [number, number][] = [];
    for (let l = 0; l <= total; l += 2) {
      const p = trace.getPointAtLength(l);
      pts.push([p.x, p.y]);
    }
    const end = trace.getPointAtLength(total);
    pts.push([end.x, end.y]);
    const nearest = (x: number, y: number): number =>
      Math.min(...pts.map(([px, py]) => Math.hypot(px - x, py - y)));
    const anchors = [...document.querySelectorAll<SVGElement>('[data-pen]')].map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2 - body.left, y: r.top + r.height / 2 - body.top, kind: el.dataset.pen! };
    });
    const first = trace.getPointAtLength(0);
    return {
      worst: Math.max(...anchors.map((a) => nearest(a.x, a.y))),
      anchors: anchors.length,
      first: Math.hypot(first.x - anchors[0].x, first.y - anchors[0].y),
      last: Math.hypot(end.x - anchors[anchors.length - 1].x, end.y - anchors[anchors.length - 1].y),
      order: anchors.map((a) => a.kind).join(','),
    };
  });
}

async function settle(page: Page): Promise<void> {
  await page.goto(lookPath('ink'));
  await page.waitForSelector('#pen[data-ready="true"]');
}

test.describe('look ink', () => {
  test('ink: html has data-look and a distinct title', async ({ page }) => {
    await page.goto(lookPath('ink'));
    await expect(page.locator('html')).toHaveAttribute('data-look', 'ink');
    expect(await page.title()).toContain(label);
  });

  test('ink: h1 and body use the fonts from the pool and the letter style note font matches', async ({ page }) => {
    await page.goto(lookPath('ink'));
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return {
        h1: getComputedStyle(document.querySelector('h1')!).fontFamily,
        body: getComputedStyle(document.querySelector('main p')!).fontFamily,
      };
    });
    for (const f of [fonts.h1, fonts.body]) {
      const first = f.split(',')[0].replace(/["']/g, '').trim();
      expect(POOL).toContain(first);
    }
    const family = letterStyle.note.fontFamily;
    expect(POOL).toContain(family.replace(/["']/g, ''));
    const loaded = await page.evaluate(async (fam) => {
      await document.fonts.load(`40px ${fam}`, 'Dear');
      return document.fonts.check(`40px ${fam}`, 'Dear');
    }, family);
    expect(loaded).toBe(true);
  });

  test('ink: no gradient or backdrop-filter is used', async ({ page }) => {
    await page.goto(lookPath('ink'));
    const found = await page.evaluate(() => {
      const hits: string[] = [];
      for (const sheet of [...document.styleSheets]) {
        let rules: CSSRule[];
        try {
          rules = [...sheet.cssRules];
        } catch {
          continue;
        }
        for (const r of rules) if (/gradient\(|backdrop-filter/.test(r.cssText)) hits.push(r.cssText.slice(0, 60));
      }
      document.querySelectorAll('[style]').forEach((el) => {
        if (/gradient\(|backdrop-filter/.test(el.getAttribute('style') ?? '')) hits.push(el.tagName);
      });
      if (document.querySelector('linearGradient, radialGradient')) hits.push('svg gradient element');
      return hits;
    });
    expect(found).toEqual([]);
  });

  test('ink: hero illustration is present and drawn with many strokes', async ({ page }) => {
    await page.goto(lookPath('ink'));
    const hero = page.locator('[data-testid="section-hero"]');
    const svgs = hero.locator('svg');
    expect(await svgs.count()).toBeGreaterThanOrEqual(2);
    const n = await svgs.count();
    for (let i = 0; i < n; i++) {
      const svg = svgs.nth(i);
      const hidden = await svg.getAttribute('aria-hidden');
      const labelled = await svg.getAttribute('aria-label');
      expect(hidden === 'true' || !!labelled).toBe(true);
    }
    expect(await hero.locator('svg path[data-draw]').count()).toBeGreaterThan(20);
  });

  test('ink: letter style produces a non-blank snapshot', async ({ page }) => {
    await page.goto(lookPath('ink'));
    await expect(page.locator('[data-testid="letter"]')).toHaveAttribute('data-letter-mode', 'webgl');
    const filled = await page.evaluate(async () => {
      const handle = (window as unknown as { __letter: { ready: Promise<void>; snapshot(): string } }).__letter;
      await handle.ready;
      const img = new Image();
      img.src = handle.snapshot();
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 10) n++;
      return n / (c.width * c.height);
    });
    expect(filled).toBeGreaterThan(0.05);
  });

  test('ink: one pen line really joins every drawing from the nib to the flourish', async ({ page }) => {
    await settle(page);
    const p = await probePen(page);
    expect(p.anchors).toBeGreaterThanOrEqual(13);
    expect(p.order.startsWith('out,in,out')).toBe(true);
    expect(p.order.endsWith(',in')).toBe(true);
    expect(p.first).toBeLessThanOrEqual(2);
    expect(p.last).toBeLessThanOrEqual(2);
    expect(p.worst, 'every anchor lies on the line').toBeLessThanOrEqual(2.5);
  });

  test('ink: the pen line stays joined after a resize', async ({ page }) => {
    await settle(page);
    const size = page.viewportSize()!;
    const other = size.width > 600 ? { width: 700, height: 900 } : { width: 1100, height: 800 };
    await page.setViewportSize(other);
    await expect.poll(async () => (await probePen(page)).worst, { timeout: 8000 }).toBeLessThanOrEqual(2.5);
    await page.setViewportSize(size);
    await expect.poll(async () => (await probePen(page)).worst, { timeout: 8000 }).toBeLessThanOrEqual(2.5);
  });

  test('ink: the pen line is drawn as the page scrolls', async ({ page }) => {
    await settle(page);
    const start = Number(await page.locator('#pen').getAttribute('data-progress'));
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect
      .poll(async () => Number(await page.locator('#pen').getAttribute('data-progress')))
      .toBeGreaterThan(0.97);
    expect(start).toBeLessThan(0.5);
  });

  test('ink: both uses show their text after a jump straight to the bottom', async ({ page }) => {
    await page.goto(lookPath('ink'));
    await page.waitForSelector('#pen[data-ready="true"]');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    for (let i = 0; i < 2; i++) {
      const use = page.locator('[data-testid="use"]').nth(i);
      await expect
        .poll(() =>
          use.locator('.use-text').evaluate((el) => {
            let o = 1;
            for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
            return o;
          }),
        )
        .toBe(1);
      await use.scrollIntoViewIfNeeded();
      await expect(use.locator('p')).toBeVisible();
    }
  });

  test('ink: the pen line has one piece per gap between drawings and nothing else', async ({ page }) => {
    await settle(page);
    const r = await page.evaluate(() => {
      const trace = document.querySelector<SVGPathElement>('#pen-trace')!;
      const pieces = (trace.getAttribute('d') ?? '').split('M').length - 1;
      const kinds = [...document.querySelectorAll<SVGElement>('[data-pen]')].map((e) => e.dataset.pen);
      return { pieces, gaps: kinds.filter((k, i) => k === 'out' && kinds[i + 1] === 'in').length, extra: !!document.querySelector('#pen .echo') };
    });
    expect(r.pieces).toBe(r.gaps);
    expect(r.extra).toBe(false);
  });

  test('ink: reduced motion shows the whole pen line at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await settle(page);
    expect(Number(await page.locator('#pen').getAttribute('data-progress'))).toBe(1);
  });
});
