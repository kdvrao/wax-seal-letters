import { expect, type Locator, type Page } from '@playwright/test';
import { lookUrl, type LookId } from '../../src/shared/looks.ts';

const BASE = '/wax-seal-letters/';

export const lookPath = (id: LookId): string => lookUrl(id, BASE);

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const m = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(m.scroll, `scrollWidth ${m.scroll} vs clientWidth ${m.client}`).toBeLessThanOrEqual(m.client);
}

export function watchPage(page: Page): { errors: string[]; foreignRequests: string[]; badResponses: string[] } {
  const state = { errors: [] as string[], foreignRequests: [] as string[], badResponses: [] as string[] };
  let origin: string | null = null;
  page.on('pageerror', (e) => state.errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') state.errors.push(m.text());
  });
  page.on('request', (r) => {
    const url = r.url();
    if (/^(data|blob|about):/.test(url)) return;
    origin ??= new URL(page.url() === 'about:blank' ? url : page.url()).origin;
    if (new URL(url).origin !== origin) state.foreignRequests.push(url);
  });
  page.on('response', (r) => {
    if (r.status() >= 400) state.badResponses.push(`${r.status()} ${r.url()}`);
  });
  return state;
}

export async function forceNoWebGL(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
      return (orig as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
}

async function centre(target: Locator): Promise<{ x: number; y: number }> {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error('target has no bounding box');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export async function dragLetter(
  page: Page,
  target: Locator,
  dx: number,
  dy: number,
  kind: 'mouse' | 'touch',
): Promise<void> {
  const { x, y } = await centre(target);
  const steps = 12;
  if (kind === 'mouse') {
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= steps; i++) await page.mouse.move(x + (dx * i) / steps, y + (dy * i) / steps);
    await page.mouse.up();
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + (dx * i) / steps, y: y + (dy * i) / steps }],
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

// A real touch swipe, sent as touch events. CDP's synthesizeScrollGesture with a touch source does not
// scroll in headless Chromium here, even on a page with no canvas, so it cannot test the letter.
export async function swipeVertical(page: Page, from: Locator, dy: number): Promise<void> {
  const { x, y } = await centre(from);
  const cdp = await page.context().newCDPSession(page);
  const steps = 15;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - (dy * i) / steps }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

export async function expectNothingMoves(page: Page, ms = 800): Promise<void> {
  const read = (): Promise<{ running: number; yaw: string | null; pitch: string | null }> =>
    page.evaluate(() => {
      const el = document.querySelector('[data-testid="letter"]');
      return {
        running: document.getAnimations().filter((a) => a.playState === 'running').length,
        yaw: el?.getAttribute('data-yaw') ?? null,
        pitch: el?.getAttribute('data-pitch') ?? null,
      };
    });
  const before = await read();
  expect(before.running, 'running animations').toBe(0);
  await page.waitForTimeout(ms);
  const after = await read();
  expect(after.running, 'running animations after wait').toBe(0);
  expect(after.yaw).toBe(before.yaw);
  expect(after.pitch).toBe(before.pitch);
}

export async function expectAllContentVisible(page: Page): Promise<void> {
  const sections = page.locator('[data-testid^="section-"]');
  const n = await sections.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) await expect(sections.nth(i)).toBeVisible();
  const bad = await page.evaluate(() => {
    const problems: string[] = [];
    const effectiveOpacity = (el: Element): number => {
      let o = 1;
      for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
      return o;
    };
    document.querySelectorAll('[data-testid^="section-"]').forEach((section) => {
      section.querySelectorAll('h1,h2,h3,p,li,button,a,span').forEach((el) => {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || (el as HTMLElement).hidden) return;
        if (!(el.textContent ?? '').trim()) return;
        if (effectiveOpacity(el) <= 0.99) problems.push(`${el.tagName} "${(el.textContent ?? '').trim().slice(0, 30)}" opacity`);
      });
    });
    document.querySelectorAll('[data-draw]').forEach((el) => {
      const off = getComputedStyle(el).strokeDashoffset;
      if (off !== 'none' && parseFloat(off) !== 0) problems.push(`[data-draw] dashoffset ${off}`);
    });
    return problems;
  });
  expect(bad).toEqual([]);
}

// A vertical touch swipe whose first moves drift a few px sideways, as a thumb does when it starts a scroll.
// The first moves are small, so they arrive before the browser decides the gesture is a scroll.
export async function swipeVerticalWithDrift(page: Page, from: Locator, dy: number): Promise<void> {
  const { x, y } = await centre(from);
  const cdp = await page.context().newCDPSession(page);
  const start = [
    [1, 1],
    [2, 2],
    [3, 3],
    [3, 4],
    [2, 5],
    [2, 6],
  ];
  const steps = 15;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  const moves = [
    ...start.map(([sx, sy]) => ({ x: x + sx, y: y - sy })),
    ...Array.from({ length: steps }, (_, k) => ({ x: x + 2, y: y - 6 - ((dy - 6) * (k + 1)) / steps })),
  ];
  for (const m of moves) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [m] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

/** The 3D letter draws real pixels once it is scrolled into view. */
export async function expectLetterRenders(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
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
}

// Tests whose subject is the 3D letter, or that watch the real page for errors, keep WebGL.
// Every other test gets the flat paper letter: software WebGL on a machine with no graphics card is
// what made the browser run slow, and those tests check copy, order, links and layout only.
const NEEDS_WEBGL = /^letter:|console errors|letter renders|non-blank snapshot|no 404/;

export async function webGLOnlyWhereNeeded(page: Page, title: string): Promise<void> {
  if (!NEEDS_WEBGL.test(title)) await forceNoWebGL(page);
}
