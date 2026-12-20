import { expect, test, type Page } from '@playwright/test';
import { looks } from '../../src/shared/looks.ts';
import { expectNoHorizontalOverflow, forceNoWebGL, lookPath, watchPage } from './helpers.ts';
import { runLookContract } from './lookContract.ts';

runLookContract('hybrid');

const info = looks.find((l) => l.id === 'hybrid')!;
const POOL = [
  'Caveat', 'Homemade Apple', 'La Belle Aurore', 'Reenie Beanie', 'Cedarville Cursive', 'Cormorant Garamond',
  'Cormorant SC', 'Playfair Display', 'IM Fell English', 'EB Garamond', 'Libre Caslon Text', 'Cinzel', 'Jost',
  'Inter', 'Work Sans', 'Special Elite', 'IBM Plex Mono',
];
const STOPS = ['hero', 'envelope', 'postbox', 'phone'] as const;
const REFERENCE = 0.45; // the seal's scroll reference line, as a fraction of the viewport height

const sealRect = (page: Page) => page.locator('[data-testid="travel-seal"]');

/** Scrolls so the anchor's centre sits on the reference line, then waits for two frames. */
async function scrollToAnchor(page: Page, name: string, offset = 0): Promise<void> {
  await page.evaluate(
    async ([n, ref, off]) => {
      const a = document.querySelector(`[data-anchor="${n}"]`)!;
      const r = a.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + r.top + r.height / 2 - window.innerHeight * (ref as number) + (off as number));
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    },
    [name, REFERENCE, offset] as const,
  );
}

async function centreGap(page: Page, name: string): Promise<number> {
  return page.evaluate((n) => {
    const a = document.querySelector(`[data-anchor="${n}"]`)!.getBoundingClientRect();
    const s = document.querySelector('[data-testid="travel-seal"]')!.getBoundingClientRect();
    return Math.hypot(a.left + a.width / 2 - (s.left + s.width / 2), a.top + a.height / 2 - (s.top + s.height / 2));
  }, name);
}

/** Largest overlap (px squared) between the seal and any text line on the page. */
async function textOverlap(page: Page): Promise<{ area: number; text: string }> {
  return page.evaluate(() => {
    const seal = document.querySelector('[data-testid="travel-seal"]')!.getBoundingClientRect();
    const inset = seal.width * 0.12;
    const box = { l: seal.left + inset, r: seal.right - inset, t: seal.top + inset, b: seal.bottom - inset };
    let worst = { area: 0, text: '' };
    const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!(n.textContent ?? '').trim()) continue;
      const el = n.parentElement!;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('[hidden]')) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const q of range.getClientRects()) {
        const w = Math.min(box.r, q.right) - Math.max(box.l, q.left);
        const h = Math.min(box.b, q.bottom) - Math.max(box.t, q.top);
        if (w > 0 && h > 0 && w * h > worst.area) worst = { area: w * h, text: (n.textContent ?? '').trim().slice(0, 40) };
      }
    }
    return worst;
  });
}

test.describe('hybrid', () => {
  test('hybrid: html has data-look and a distinct title', async ({ page }) => {
    await page.goto(lookPath('hybrid'));
    await expect(page.locator('html')).toHaveAttribute('data-look', 'hybrid');
    expect(await page.title()).toContain(info.label);
  });

  test('hybrid: h1 and body use the fonts from the pool and the letter style note font matches', async ({ page }) => {
    await page.goto(lookPath('hybrid'));
    await page.evaluate(() => document.fonts.ready);
    const r = await page.evaluate(() => {
      const first = (el: Element) => getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim();
      const noteFont = (window as unknown as { __letterStyle: { note: { fontFamily: string } } }).__letterStyle.note.fontFamily
        .replace(/["']/g, '')
        .trim();
      const loaded = [...document.fonts].some((f) => f.family.replace(/["']/g, '') === noteFont && f.status === 'loaded');
      return {
        h1: first(document.querySelector('h1')!),
        body: first(document.body),
        noteFont,
        loaded,
        check: document.fonts.check(`400 20px "${noteFont}"`),
      };
    });
    expect(POOL).toContain(r.h1);
    expect(POOL).toContain(r.body);
    expect(POOL).toContain(r.noteFont);
    expect(r.loaded).toBe(true);
    expect(r.check).toBe(true);
  });

  test('hybrid: no gradient or backdrop-filter is used', async ({ page }) => {
    await page.goto(lookPath('hybrid'));
    const found = await page.evaluate(() => {
      const hits: string[] = [];
      for (const sheet of [...document.styleSheets]) {
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const rule of [...rules]) {
          if (/gradient\(|backdrop-filter/.test(rule.cssText)) hits.push(rule.cssText.slice(0, 80));
        }
      }
      document.querySelectorAll('[style]').forEach((el) => {
        if (/gradient\(|backdrop-filter/.test(el.getAttribute('style') ?? '')) hits.push(el.tagName);
      });
      if (document.querySelector('linearGradient, radialGradient')) hits.push('svg gradient element');
      return hits;
    });
    expect(found).toEqual([]);
  });

  test('hybrid: hero illustration is present and the drawings carry no label text', async ({ page }) => {
    await page.goto(lookPath('hybrid'));
    const hero = page.locator('[data-testid="section-hero"]');
    const svg = hero.locator('svg').first();
    await expect(svg).toBeAttached();
    await expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(await page.locator('main svg text').count()).toBe(0);
  });

  test('hybrid: letter style produces a non-blank snapshot', async ({ page }) => {
    await page.goto(lookPath('hybrid'));
    await expect(page.locator('[data-testid="letter"]')).toHaveAttribute('data-letter-mode', 'webgl');
    await page.locator('[data-testid="letter"]').scrollIntoViewIfNeeded();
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
      for (let i = 3; i < d.length; i += 4) if (d[i] > 20) n++;
      return n;
    });
    expect(filled).toBeGreaterThan(2000);
  });

  test('hybrid: the travelling seal sits on its anchor at every stop', async ({ page }) => {
    await page.goto(lookPath('hybrid'));
    await expect(page.locator('html')).toHaveAttribute('data-seal', 'travel');
    await expect(sealRect(page)).toBeVisible();
    for (const stop of STOPS) {
      await scrollToAnchor(page, stop);
      await expect.poll(() => centreGap(page, stop), { message: `seal near ${stop}` }).toBeLessThanOrEqual(3);
    }
    // and back up again
    await scrollToAnchor(page, 'envelope');
    await expect.poll(() => centreGap(page, 'envelope')).toBeLessThanOrEqual(3);
  });

  test('hybrid: the seal never covers text, at the stops or between them', async ({ page }) => {
    await page.goto(lookPath('hybrid'));
    await expect(page.locator('html')).toHaveAttribute('data-seal', 'travel');
    const worst: string[] = [];
    for (let i = 0; i < STOPS.length; i++) {
      await scrollToAnchor(page, STOPS[i]);
      await expect.poll(() => centreGap(page, STOPS[i])).toBeLessThanOrEqual(3);
      const stop = await textOverlap(page);
      if (stop.area > 4) worst.push(`${STOPS[i]} covers "${stop.text}" (${Math.round(stop.area)}px2)`);
      if (i === STOPS.length - 1) break;
      const gap = await page.evaluate(
        ([a, b]) => {
          const ya = document.querySelector(`[data-anchor="${a}"]`)!.getBoundingClientRect().top;
          const yb = document.querySelector(`[data-anchor="${b}"]`)!.getBoundingClientRect().top;
          return yb - ya;
        },
        [STOPS[i], STOPS[i + 1]] as const,
      );
      for (const f of [0.3, 0.5, 0.7]) {
        await scrollToAnchor(page, STOPS[i], gap * f);
        const mid = await textOverlap(page);
        if (mid.area > 4) worst.push(`between ${STOPS[i]} and ${STOPS[i + 1]} at ${f} covers "${mid.text}"`);
      }
    }
    expect(worst).toEqual([]);
  });

  test('hybrid: the seal moves between stops and the shadow tightens when it lands', async ({ page }) => {
    await page.goto(lookPath('hybrid'));
    await expect(page.locator('html')).toHaveAttribute('data-seal', 'travel');
    await scrollToAnchor(page, 'hero');
    const gap = await page.evaluate(() => {
      const a = document.querySelector('[data-anchor="hero"]')!.getBoundingClientRect().top;
      const b = document.querySelector('[data-anchor="envelope"]')!.getBoundingClientRect().top;
      return b - a;
    });
    const read = () =>
      sealRect(page).evaluate((el) => {
        const r = el.getBoundingClientRect();
        const blur = parseFloat(/(\d+(?:\.\d+)?)px\s*\)$/.exec(getComputedStyle(el).filter)?.[1] ?? '0');
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, blur };
      });
    const rest = await read();
    await scrollToAnchor(page, 'hero', gap * 0.5);
    const mid = await read();
    await scrollToAnchor(page, 'envelope');
    await expect.poll(() => centreGap(page, 'envelope')).toBeLessThanOrEqual(3);
    const landed = await read();
    expect(Math.hypot(mid.x - rest.x, mid.y - rest.y)).toBeGreaterThan(40);
    expect(mid.blur).toBeGreaterThan(landed.blur);
    expect(mid.blur).toBeGreaterThan(rest.blur);
  });

  test('hybrid: the hero seal is the largest stop and the image is at least twice its displayed size', async ({ page }) => {
    await page.goto(lookPath('hybrid'));
    await expect(page.locator('html')).toHaveAttribute('data-seal', 'travel');
    const sizes = await page.evaluate(() =>
      ['hero', 'envelope', 'postbox', 'phone'].map((n) => document.querySelector(`[data-anchor="${n}"]`)!.getBoundingClientRect().width),
    );
    expect(sizes[0]).toBeGreaterThan(Math.max(...sizes.slice(1)) * 1.3);
    await scrollToAnchor(page, 'hero');
    await expect.poll(() => centreGap(page, 'hero')).toBeLessThanOrEqual(3);
    const img = await sealRect(page).evaluate((el) => ({
      natural: (el as HTMLImageElement).naturalWidth,
      shown: el.getBoundingClientRect().width,
    }));
    expect(img.natural).toBeGreaterThanOrEqual(img.shown * 2);
  });

  test('hybrid: the seal stays on its anchor after a resize', async ({ page }) => {
    await page.goto(lookPath('hybrid'));
    await expect(page.locator('html')).toHaveAttribute('data-seal', 'travel');
    const original = page.viewportSize()!;
    await page.setViewportSize({ width: 820, height: 900 });
    await scrollToAnchor(page, 'postbox');
    await expect.poll(() => centreGap(page, 'postbox')).toBeLessThanOrEqual(3);
    await expectNoHorizontalOverflow(page);
    await page.setViewportSize(original);
    await scrollToAnchor(page, 'phone');
    await expect.poll(() => centreGap(page, 'phone')).toBeLessThanOrEqual(3);
    await expectNoHorizontalOverflow(page);
  });

  test('hybrid: no horizontal overflow at any scroll position', async ({ page }) => {
    await page.goto(lookPath('hybrid'));
    await page.waitForLoadState('networkidle');
    const widths = await page.evaluate(async () => {
      const out: number[] = [];
      for (let y = 0; y < document.body.scrollHeight; y += 300) {
        window.scrollTo(0, y);
        await new Promise((r) => requestAnimationFrame(r));
        out.push(document.documentElement.scrollWidth - document.documentElement.clientWidth);
      }
      return out;
    });
    expect(Math.max(...widths)).toBeLessThanOrEqual(0);
  });

  test('hybrid: reduced motion shows a still seal in each place and none travels', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(lookPath('hybrid'));
    await expect(page.locator('html')).toHaveAttribute('data-seal', 'still');
    await expect(sealRect(page)).toBeHidden();
    for (const stop of STOPS) {
      const still = page.locator(`[data-anchor="${stop}"] .still`);
      await expect(still).toBeVisible();
      const box = await still.boundingBox();
      expect(box!.width).toBeGreaterThan(48);
      const anchor = await page.locator(`[data-anchor="${stop}"]`).boundingBox();
      expect(Math.abs(box!.x + box!.width / 2 - (anchor!.x + anchor!.width / 2))).toBeLessThanOrEqual(2);
    }
    await expectNoHorizontalOverflow(page);
  });

  test('hybrid: without WebGL the stills use the drawn SVG seal and nothing throws', async ({ page }) => {
    const w = watchPage(page);
    await forceNoWebGL(page);
    await page.goto(lookPath('hybrid'));
    await expect(page.locator('html')).toHaveAttribute('data-seal', 'still');
    await expect(sealRect(page)).toBeHidden();
    for (const stop of STOPS) await expect(page.locator(`[data-anchor="${stop}"] .still svg`)).toBeVisible();
    await expectNoHorizontalOverflow(page);
    expect(w.errors).toEqual([]);
  });

  test('hybrid: the seal docks at the phone before the page opens, and Try again releases it', async ({ page }) => {
    await page.goto(lookPath('hybrid'));
    await expect(page.locator('html')).toHaveAttribute('data-seal', 'travel');
    const vh = page.viewportSize()!.height;
    // the anchor sits half a viewport below the reference line, so the seal is still short of it
    await scrollToAnchor(page, 'phone', -vh * 0.5);
    await expect.poll(() => centreGap(page, 'phone')).toBeGreaterThan(20);
    const gapAtOpened = await page.evaluate(async () => {
      const demo = document.querySelector('[data-testid="tap-demo"]')!;
      const opened = new Promise<void>((res) => {
        new MutationObserver(() => {
          if (demo.getAttribute('data-state') === 'opened') res();
        }).observe(demo, { attributes: true, attributeFilter: ['data-state'] });
      });
      (document.querySelector('[data-testid="tap-demo-trigger"]') as HTMLButtonElement).click();
      await opened;
      const a = document.querySelector('[data-anchor="phone"]')!.getBoundingClientRect();
      const s = document.querySelector('[data-testid="travel-seal"]')!.getBoundingClientRect();
      return Math.hypot(a.left + a.width / 2 - (s.left + s.width / 2), a.top + a.height / 2 - (s.top + s.height / 2));
    });
    expect(gapAtOpened).toBeLessThanOrEqual(3);
    await page.locator('[data-testid="tap-demo-reset"]').evaluate((el) => (el as HTMLButtonElement).click());
    await expect.poll(() => centreGap(page, 'phone'), { timeout: 5000 }).toBeGreaterThan(20);
  });

  test('hybrid: every stop has a seat drawn from the seal outline', async ({ page }) => {
    await page.goto(lookPath('hybrid'));
    await expect(page.locator('html')).toHaveAttribute('data-seal', /travel|still/);
    await expect(page.locator('.seat')).toHaveCount(4);
    await expect(page.locator('.seat path.h')).toHaveCount(4);
  });

  test('hybrid: the tap demo brings the phone to the seal', async ({ page }) => {
    await page.goto(lookPath('hybrid'));
    const demo = page.locator('[data-testid="tap-demo"]');
    await scrollToAnchor(page, 'phone');
    const phone = page.locator('.phone-body');
    const before = await phone.boundingBox();
    await page.locator('[data-testid="tap-demo-trigger"]').click();
    await expect(demo).toHaveAttribute('data-state', 'opened', { timeout: 5000 });
    await expect.poll(async () => (await phone.boundingBox())!.x).toBeLessThan(before!.x - 20);
    const seal = await sealRect(page).boundingBox();
    const moved = await phone.boundingBox();
    expect(moved!.x).toBeGreaterThanOrEqual(seal!.x + seal!.width * 0.5);
    await expect(page.locator('[data-testid="tap-result"]')).toBeVisible();
    expect(await textOverlap(page)).toMatchObject({ area: 0 });
  });
});
