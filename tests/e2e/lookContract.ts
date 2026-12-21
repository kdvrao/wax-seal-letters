import { expect, test, type Page } from '@playwright/test';
import { content } from '../../src/shared/content.ts';
import { emailHref, instagramUrl, siteConfig } from '../../src/shared/config.ts';
import { looks, type LookId } from '../../src/shared/looks.ts';
import {
  dragLetter,
  expectAllContentVisible,
  expectNoHorizontalOverflow,
  expectNothingMoves,
  forceNoWebGL,
  webGLOnlyWhereNeeded,
  lookPath,
  swipeVertical,
  watchPage,
} from './helpers.ts';

const SECTIONS = ['hero', 'how', 'tap', 'opens', 'uses', 'contact'] as const;
// Ink is the chosen look: who it is for comes straight after the hero.
const INK_SECTIONS = ['hero', 'uses', 'how', 'tap', 'opens', 'contact'] as const;
const text = (page: Page, testid: string) => page.locator(`[data-testid="${testid}"]`);
const num = async (page: Page, attr: string): Promise<number> =>
  Number(await text(page, 'letter').getAttribute(attr));

export function runLookContract(id: LookId): void {
  const info = looks.find((l) => l.id === id)!;

  test.describe(`look ${id}`, () => {
    test.beforeEach(async ({ page }, info) => webGLOnlyWhereNeeded(page, info.title));

    test('contract: sections exist in order, with copy equal to content', async ({ page }) => {
      await page.goto(lookPath(id));
      await expect(page).toHaveTitle(`${siteConfig.name} | ${info.label}`);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.locator('html')).toHaveAttribute('data-look', id);
      for (const tag of ['header', 'main', 'footer']) await expect(page.locator(tag).first()).toBeAttached();
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('h1')).toHaveText(content.hero.headline);

      const order = await page.$$eval('[data-testid^="section-"]', (els) =>
        els.map((e) => e.getAttribute('data-testid')),
      );
      expect(order).toEqual((id === 'ink' ? INK_SECTIONS : SECTIONS).map((s) => `section-${s}`));

      await expect(text(page, 'section-hero')).toContainText(content.hero.intro);
      await expect(text(page, 'section-how')).toContainText(content.how.title);
      await expect(text(page, 'section-tap')).toContainText(content.tap.title);
      await expect(text(page, 'section-tap')).toContainText(content.tap.text);
      await expect(text(page, 'section-opens')).toContainText(content.opens.title);
      await expect(text(page, 'section-opens')).toContainText(content.opens.text);
      await expect(text(page, 'section-opens')).toContainText(content.opens.hint);
      await expect(text(page, 'example-label')).toHaveText(content.opens.exampleLabel);
      await expect(text(page, 'letter')).toHaveCount(1);
      await expect(text(page, 'letter-flip')).toHaveText(content.opens.flipButton);
      await expect(text(page, 'section-uses')).toContainText(content.uses.title);
      await expect(text(page, 'section-contact')).toContainText(content.contact.title);
      await expect(text(page, 'section-contact')).toContainText(content.contact.text);
      for (const item of content.contact.needs) await expect(text(page, 'section-contact')).toContainText(item);
      const uses = text(page, 'use');
      await expect(uses).toHaveCount(2);
      for (let i = 0; i < 2; i++) {
        await expect(uses.nth(i)).toContainText(content.uses.items[i].title);
        await expect(uses.nth(i)).toContainText(content.uses.items[i].text);
      }
    });

    test('contract: steps in order, with copy equal to content', async ({ page }) => {
      await page.goto(lookPath(id));
      const steps = text(page, 'step');
      await expect(steps).toHaveCount(4);
      for (let i = 0; i < 4; i++) {
        await expect(steps.nth(i)).toContainText(content.how.steps[i].title);
        await expect(steps.nth(i)).toContainText(content.how.steps[i].text);
      }
    });

    test('contract: switcher shows four links and marks the current look', async ({ page }) => {
      test.skip(!siteConfig.showLookSwitcher, 'the look switcher is turned off');
      await page.goto(lookPath(id));
      const links = page.locator('#look-switcher nav[aria-label="Compare looks"] a');
      await expect(links).toHaveCount(4);
      await expect(links).toHaveText(looks.map((l) => l.label));
      for (let i = 0; i < looks.length; i++) {
        const l = links.nth(i);
        await expect(l).toHaveAttribute('href', lookPath(looks[i].id));
        if (looks[i].id === id) await expect(l).toHaveAttribute('aria-current', 'page');
        else await expect(l).not.toHaveAttribute('aria-current', /.*/);
      }
    });

    for (const reduced of [false, true]) {
      test(`contract: tap demo is labelled and reaches opened${reduced ? ' (reduced motion)' : ''}`, async ({ page }) => {
        if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto(lookPath(id));
        const demo = text(page, 'tap-demo');
        await expect(demo).toHaveAttribute('data-state', 'idle');
        await expect(text(page, 'demo-label')).toBeVisible();
        await expect(text(page, 'demo-label')).toHaveText(content.tap.demoLabel);
        await expect(text(page, 'tap-result')).toBeHidden();
        const trigger = text(page, 'tap-demo-trigger');
        await expect(trigger).toHaveText(content.tap.button);
        await trigger.click();
        if (!reduced) await expect(demo).toHaveAttribute('data-state', 'tapping');
        await expect(demo).toHaveAttribute('data-state', 'opened', { timeout: 5000 });
        await expect(text(page, 'tap-result')).toBeVisible();
        await expect(text(page, 'tap-result')).toHaveText(content.tap.result);
        const reset = text(page, 'tap-demo-reset');
        await expect(reset).toHaveText(content.tap.reset);
        await reset.click();
        await expect(demo).toHaveAttribute('data-state', 'idle');
        await expect(text(page, 'tap-result')).toBeHidden();
      });
    }

    test('contract: contact links use config', async ({ page }) => {
      await page.goto(lookPath(id));
      await expect(text(page, 'contact-email')).toHaveAttribute('href', emailHref());
      await expect(text(page, 'contact-instagram')).toHaveAttribute('href', instagramUrl());
    });

    test('contract: uses have equal weight', async ({ page }, info) => {
      test.skip(info.project.name !== 'desktop', 'desktop project only');
      await page.goto(lookPath(id));
      const boxes = await Promise.all([0, 1].map((i) => text(page, 'use').nth(i).boundingBox()));
      const [a, b] = boxes.map((bx) => (bx ? bx.width * bx.height : 0));
      expect(a).toBeGreaterThan(0);
      expect(a / b).toBeGreaterThanOrEqual(0.8);
      expect(a / b).toBeLessThanOrEqual(1.25);
    });

    test('contract: phone has no horizontal overflow', async ({ page }, info) => {
      test.skip(info.project.name !== 'phone', 'phone project only');
      await page.goto(lookPath(id));
      await expectNoHorizontalOverflow(page);
    });

    test('contract: reduced motion shows all content and nothing moves', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(lookPath(id));
      await page.waitForLoadState('load');
      await expectAllContentVisible(page);
      await expectNothingMoves(page);
    });

    test('contract: no console errors, no foreign requests, no 4xx', async ({ page }) => {
      const w = watchPage(page);
      await page.goto(lookPath(id));
      await page.waitForLoadState('networkidle');
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 400) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 30));
        }
      });
      await page.waitForLoadState('networkidle');
      expect(w.errors).toEqual([]);
      expect(w.foreignRequests).toEqual([]);
      expect(w.badResponses).toEqual([]);
    });

    // The letter tests need the T2 engine. T1 runs with --grep-invert "letter:".
    test('letter: drag with mouse changes data-yaw', async ({ page }, info) => {
      test.skip(info.project.name !== 'desktop', 'mouse drag on desktop only');
      await page.goto(lookPath(id));
      const canvas = page.locator('[data-testid="letter"] .letter-canvas');
      await expect(text(page, 'letter')).toHaveAttribute('data-letter-mode', 'webgl');
      const before = await num(page, 'data-yaw');
      await dragLetter(page, canvas, 150, 0, 'mouse');
      await expect.poll(() => num(page, 'data-yaw')).not.toBe(before);
    });

    test('letter: drag with touch changes data-yaw', async ({ page }, info) => {
      test.skip(info.project.name !== 'phone', 'phone project only');
      await page.goto(lookPath(id));
      const canvas = page.locator('[data-testid="letter"] .letter-canvas');
      await expect(text(page, 'letter')).toHaveAttribute('data-letter-mode', 'webgl');
      const before = await num(page, 'data-yaw');
      await dragLetter(page, canvas, 120, 0, 'touch');
      await expect.poll(() => num(page, 'data-yaw')).not.toBe(before);
    });

    test('letter: arrow keys change yaw', async ({ page }) => {
      await page.goto(lookPath(id));
      const canvas = page.locator('[data-testid="letter"] .letter-canvas');
      await expect(text(page, 'letter')).toHaveAttribute('data-letter-mode', 'webgl');
      const before = await num(page, 'data-yaw');
      await canvas.focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      await expect.poll(() => num(page, 'data-yaw')).not.toBe(before);
    });

    test('letter: flip toggles data-side', async ({ page }) => {
      await page.goto(lookPath(id));
      const letter = text(page, 'letter');
      await expect(letter).toHaveAttribute('data-side', 'front');
      await text(page, 'letter-flip').click();
      await expect(letter).toHaveAttribute('data-side', 'back');
      await text(page, 'letter-flip').click();
      await expect(letter).toHaveAttribute('data-side', 'front');
    });

    test('letter: vertical touch swipe on the letter scrolls the page', async ({ page }, info) => {
      test.skip(info.project.name !== 'phone', 'phone project only');
      await page.goto(lookPath(id));
      const canvas = page.locator('[data-testid="letter"] .letter-canvas');
      await canvas.scrollIntoViewIfNeeded();
      const before = await page.evaluate(() => window.scrollY);
      await swipeVertical(page, canvas, 200);
      await expect.poll(() => page.evaluate(() => window.scrollY)).not.toBe(before);
    });

    test('letter: canvas has touch-action pan-y', async ({ page }) => {
      await page.goto(lookPath(id));
      const canvas = page.locator('[data-testid="letter"] .letter-canvas');
      await expect(canvas).toHaveCSS('touch-action', 'pan-y');
    });

    test('letter: without WebGL a fallback shows the note text and throws nothing', async ({ page }) => {
      const w = watchPage(page);
      await forceNoWebGL(page);
      await page.goto(lookPath(id));
      const fb = page.locator('[data-testid="letter"] .letter-fallback');
      await expect(fb).toBeVisible();
      await expect(fb).toContainText(content.note.greeting);
      await expect(fb).toContainText(content.note.body);
      await expect(fb).toContainText(content.note.signoff);
      await fb.getByRole('button', { name: content.opens.flipButton }).click();
      await expect(fb).toContainText(content.note.addressee);
      expect(w.errors).toEqual([]);
    });

    test('letter: reduced motion leaves yaw and pitch unchanged', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(lookPath(id));
      await expect(text(page, 'letter')).toHaveAttribute('data-letter-mode', /.+/);
      const before = [await num(page, 'data-yaw'), await num(page, 'data-pitch')];
      await page.waitForTimeout(1200);
      expect([await num(page, 'data-yaw'), await num(page, 'data-pitch')]).toEqual(before);
    });
  });
}
