import { expect, test, type Page } from '@playwright/test';
import { siteConfig } from '../../src/shared/config.ts';
import { chooserUrl, looks } from '../../src/shared/looks.ts';
import { expectLetterRenders, lookPath, watchPage } from './helpers.ts';

// Comparisons across all four looks. Ink is live; desk, house and hybrid are kept for reference.
// These need the full build: run with npm run test:e2e:archive.
const BASE = '/wax-seal-letters/';
const ids = looks.map((l) => l.id);
const TESTIDS = ['section-hero', 'section-how', 'section-tap', 'section-opens', 'section-uses', 'section-contact'];

// Contact details come from config, and only some looks print them as text, so they are not copy.
async function sectionTexts(page: Page): Promise<Record<string, string>> {
  return page.evaluate(([tids, cfgEmail, cfgHandle]) => {
    const out: Record<string, string> = {};
    for (const t of tids) {
      const el = document.querySelector(`[data-testid="${t}"]`)?.cloneNode(true) as HTMLElement | undefined;
      // Drawings and aria-hidden decoration (house's monogram, the seal letter from content.note) are not copy.
      el?.querySelectorAll('svg, canvas, script, style, [aria-hidden="true"]').forEach((n) => n.remove());
      // Ink, the live look, adds a label and "Start your letter" buttons the archived looks do not have.
      el?.querySelectorAll('[data-ink-extra]').forEach((n) => n.remove());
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

test.describe('archive', () => {
  test('chooser lists four looks and each link opens its page', async ({ page }) => {
    test.setTimeout(60000);
    const w = watchPage(page);
    await page.goto(chooserUrl(BASE), { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveTitle(`${siteConfig.name} | Choose a look`);
    const links = page.locator('main a');
    await expect(links).toHaveCount(4);
    await expect(links).toHaveText(looks.map((l) => l.label));
    for (const l of looks) {
      await page.goto(chooserUrl(BASE), { waitUntil: 'domcontentloaded' });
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
        test.skip(!siteConfig.showLookSwitcher, 'the look switcher is turned off');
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
        test.skip(!siteConfig.showLookSwitcher, 'the look switcher is turned off');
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

  for (const id of ids.filter((i) => i !== 'ink')) {
    test(`letter renders on ${id} when scrolled into view`, async ({ page }) => {
      await expectLetterRenders(page, lookPath(id));
    });
  }
});
