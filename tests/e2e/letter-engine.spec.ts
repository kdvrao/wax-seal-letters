import { expect, test, type Page } from '@playwright/test';
import { content } from '../../src/shared/content.ts';
import { defaultLetterStyle } from '../../src/shared/letter/defaults.ts';
import type { LetterHandle } from '../../src/shared/letter/types.ts';
import { dragLetter, forceNoWebGL, swipeVertical, swipeVerticalWithDrift, watchPage } from './helpers.ts';

const PRESETS = ['ink', 'desk', 'house', 'hybrid'] as const;
const PAGE = '/wax-seal-letters/dev/letter-test/';
const HOST = '[data-testid="letter"]';
const presetFont = { ink: 'caveat', desk: 'homemade apple', house: 'cormorant garamond', hybrid: 'la belle aurore' } as const;

// Software WebGL in headless Chromium is slow, so the first frame and each snapshot take seconds.
test.setTimeout(90_000);
// The test page is built only with WITH_DEV_PAGES=1 (npm run test:e2e:engine).
test.skip(process.env.WITH_DEV_PAGES !== '1', 'needs dev/letter-test');

interface TestWindow {
  __letter: LetterHandle;
  __renderSealImage: (id: string, size: number) => Promise<string | null>;
}

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`${PAGE}?${query}`);
  await page.evaluate(() => (window as unknown as TestWindow).__letter.ready);
  await page.locator(HOST).scrollIntoViewIfNeeded();
}

const state = (page: Page) => page.evaluate(() => (window as unknown as TestWindow).__letter.getState());
const stats = (page: Page) => page.evaluate(() => (window as unknown as TestWindow).__letter.stats());

/** Decodes a PNG data URL and reports alpha coverage, luminance spread and whether the outer ring is empty. */
async function analyse(page: Page, url: string): Promise<{ w: number; h: number; covered: number; spread: number; ringOpaque: number; corner: number; centre: number }> {
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let covered = 0;
    let sum = 0;
    let sum2 = 0;
    let ringOpaque = 0;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        const a = d[i + 3];
        if (x < 2 || y < 2 || x >= c.width - 2 || y >= c.height - 2) if (a > 10) ringOpaque++;
        if (a > 200) {
          covered++;
          const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
          sum += l;
          sum2 += l * l;
        }
      }
    }
    const mean = covered ? sum / covered : 0;
    const centreI = (Math.floor(c.height / 2) * c.width + Math.floor(c.width / 2)) * 4;
    return {
      w: c.width,
      h: c.height,
      covered: covered / (c.width * c.height),
      spread: covered ? Math.sqrt(Math.max(0, sum2 / covered - mean * mean)) : 0,
      ringOpaque,
      corner: d[3],
      centre: d[centreI + 3],
    };
  }, url);
}

for (const id of PRESETS) {
  test.describe(`preset ${id}`, () => {
    test(`engine: renders a non-blank canvas for each of four presets (${id})`, async ({ page }) => {
      const w = watchPage(page);
      await open(page, `style=${id}`);
      await expect(page.locator(HOST)).toHaveAttribute('data-letter-mode', 'webgl');
      const url = await page.evaluate(() => (window as unknown as TestWindow).__letter.snapshot());
      expect(url.startsWith('data:image/png')).toBe(true);
      const a = await analyse(page, url);
      expect(a.covered).toBeGreaterThan(0.2);
      expect(a.spread).toBeGreaterThan(8);
      expect(w.errors).toEqual([]);
      expect(w.foreignRequests).toEqual([]);
    });

    test(`engine: flip toggles side and a flipped snapshot differs (${id})`, async ({ page }) => {
      await open(page, `style=${id}&motion=reduce`);
      const before = await page.evaluate(() => (window as unknown as TestWindow).__letter.snapshot());
      await page.evaluate(() => (window as unknown as TestWindow).__letter.flip());
      await expect.poll(async () => (await state(page)).side).toBe('back');
      await expect.poll(() => page.locator(HOST).getAttribute('data-side')).toBe('back');
      await expect.poll(async () => (await state(page)).running).toBe(false);
      const after = await page.evaluate(() => (window as unknown as TestWindow).__letter.snapshot());
      expect(after).not.toBe(before);
      await page.evaluate(() => (window as unknown as TestWindow).__letter.flip());
      await expect.poll(async () => (await state(page)).side).toBe('front');
    });
  });
}

test('engine: mouse drag, touch drag and keyboard change yaw', async ({ page }, info) => {
  await open(page, 'style=hybrid');
  const canvas = page.locator(`${HOST} .letter-canvas`);
  const yaw = async (): Promise<number> => (await state(page)).yaw;
  const y0 = await yaw();
  if (info.project.name === 'desktop') {
    await dragLetter(page, canvas, 140, 0, 'mouse');
  } else {
    await dragLetter(page, canvas, 120, 0, 'touch');
  }
  await expect.poll(yaw).not.toBeCloseTo(y0, 2);
  const y1 = await yaw();
  await canvas.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(yaw).toBeGreaterThan(y1 + 0.1);
  await page.keyboard.press('Home');
  await expect.poll(yaw).toBeCloseTo(0, 2);
  expect(await page.locator(HOST).getAttribute('data-yaw')).toMatch(/^-?\d+\.\d{3}$/);
});

test('engine: mouse drag changes pitch, touch drag does not', async ({ page }, info) => {
  await open(page, 'style=hybrid&motion=reduce');
  const canvas = page.locator(`${HOST} .letter-canvas`);
  const p0 = (await state(page)).pitch;
  if (info.project.name === 'desktop') {
    await dragLetter(page, canvas, 0, 80, 'mouse');
    await expect.poll(async () => (await state(page)).pitch).not.toBeCloseTo(p0, 2);
  } else {
    await dragLetter(page, canvas, 60, 6, 'touch');
    await page.waitForTimeout(200);
    expect((await state(page)).pitch).toBeCloseTo(p0, 3);
  }
});

test('engine: touch-action is pan-y and a vertical touch swipe on the letter scrolls the page', async ({ page }, info) => {
  await open(page, 'style=hybrid');
  const canvas = page.locator(`${HOST} .letter-canvas`);
  await expect(canvas).toHaveCSS('touch-action', 'pan-y');
  await expect(canvas).toHaveAttribute('tabindex', '0');
  await expect(canvas).toHaveAttribute('role', 'group');
  test.skip(info.project.name !== 'phone', 'swipe on the phone project only');
  await canvas.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await swipeVertical(page, canvas, 200);
  await expect.poll(() => page.evaluate(() => window.scrollY)).not.toBe(before);
});

test('engine: stops rendering when scrolled out of view', async ({ page }) => {
  await open(page, 'style=desk');
  await expect.poll(async () => (await stats(page)).visible).toBe(true);
  await expect.poll(async () => (await stats(page)).loopActive).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(async () => (await stats(page)).visible).toBe(false);
  await page.waitForTimeout(300);
  const a = await stats(page);
  await page.waitForTimeout(600);
  const b = await stats(page);
  expect(b.renders).toBe(a.renders);
  expect(b.loopActive).toBe(false);
});

test.describe('pixel ratio', () => {
  test.use({ deviceScaleFactor: 3 });
  test('engine: pixel ratio never exceeds 2', async ({ page }) => {
    await open(page, 'style=house');
    expect((await stats(page)).pixelRatio).toBe(2);
    const m = await page.evaluate((sel) => {
      const c = document.querySelector<HTMLCanvasElement>(`${sel} canvas`)!;
      return { w: c.width, css: c.getBoundingClientRect().width };
    }, HOST);
    expect(m.w).toBeLessThanOrEqual(Math.ceil(m.css * 2) + 1);
  });
});

test('engine: resize updates the canvas', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await open(page, 'style=house&motion=reduce');
  const width = (): Promise<{ canvas: number; box: number }> =>
    page.evaluate((sel) => {
      const c = document.querySelector<HTMLCanvasElement>(`${sel} canvas`)!;
      const r = document.querySelector(sel)!.getBoundingClientRect();
      return { canvas: c.width / (window.devicePixelRatio > 2 ? 2 : window.devicePixelRatio), box: r.width };
    }, HOST);
  const a = await width();
  await page.setViewportSize({ width: 500, height: 800 });
  await expect.poll(async () => Math.round((await width()).box)).toBeLessThan(Math.round(a.box));
  await expect
    .poll(async () => {
      const b = await width();
      return Math.abs(b.canvas - b.box);
    })
    .toBeLessThanOrEqual(1);
});

test('engine: reduced motion has no idle motion', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'style=desk');
  const y0 = (await state(page)).yaw;
  await page.waitForTimeout(1500);
  expect((await state(page)).yaw).toBe(y0);
  expect((await stats(page)).loopActive).toBe(false);
  const canvas = page.locator(`${HOST} .letter-canvas`);
  await dragLetter(page, canvas, info.project.name === 'desktop' ? 140 : 120, 0, info.project.name === 'desktop' ? 'mouse' : 'touch');
  const released = (await state(page)).yaw;
  expect(released).not.toBeCloseTo(y0, 2);
  await page.waitForTimeout(600);
  expect((await state(page)).yaw).toBeCloseTo(released, 3);
  expect((await state(page)).running).toBe(false);
});

test('engine: inertia keeps turning after a drag when motion is allowed', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'desktop only');
  await open(page, 'style=house&sway=0');
  const canvas = page.locator(`${HOST} .letter-canvas`);
  await page.evaluate(() => {
    const h = (window as unknown as TestWindow).__letter;
    h.reset();
  });
  // The whole gesture runs inside the page, so a busy test machine cannot put a gap of more than 200 ms
  // between the last move and the release (the engine treats that as a stop, with no fling).
  await canvas.evaluate(async (el) => {
    const r = el.getBoundingClientRect();
    const x = r.x + r.width / 2;
    const y = r.y + r.height / 2;
    const ev = (type: string, cx: number): PointerEvent =>
      new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: cx, clientY: y, bubbles: true });
    el.dispatchEvent(ev('pointerdown', x));
    for (let i = 1; i <= 8; i++) {
      await new Promise((res) => setTimeout(res, 16));
      el.dispatchEvent(ev('pointermove', x + i * 14));
    }
    el.dispatchEvent(ev('pointerup', x + 8 * 14));
  });
  // The yaw the drag alone accounts for is its pointer travel times dragSpeed, so it does not depend on when the
  // spin ends. Inertia must carry the letter past it. Wait for the letter to come to rest, then compare.
  const draggedYaw = 8 * 14 * defaultLetterStyle.motion.dragSpeed;
  await expect.poll(async () => (await state(page)).running, { timeout: 30_000 }).toBe(false);
  expect((await state(page)).yaw).toBeGreaterThan(draggedYaw + 0.02);
});

test('engine: fallback with ?fallback=1 and with WebGL blocked shows the note text, the flip button works, no console errors', async ({ page }) => {
  for (const mode of ['query', 'blocked'] as const) {
    const w = watchPage(page);
    if (mode === 'blocked') await forceNoWebGL(page);
    await page.goto(`${PAGE}?style=ink${mode === 'query' ? '&fallback=1' : ''}`);
    const host = page.locator(HOST);
    await expect(host).toHaveAttribute('data-letter-mode', 'fallback');
    const fb = host.locator('.letter-fallback');
    await expect(fb).toBeVisible();
    await expect(fb).toContainText(content.note.greeting);
    await expect(fb).toContainText(content.note.body);
    await expect(fb).toContainText(content.note.signoff);
    await expect(host.locator('canvas')).toHaveCount(0);
    await fb.getByRole('button', { name: content.opens.flipButton }).click();
    await expect(fb).toContainText(content.note.addressee);
    await expect(host).toHaveAttribute('data-side', 'back');
    expect(w.errors).toEqual([]);
  }
});

test('engine: dispose removes the canvas and the context is lost', async ({ page }) => {
  await open(page, 'style=hybrid');
  const r = await page.evaluate((sel) => {
    const host = document.querySelector(sel)!;
    const canvas = host.querySelector('canvas')!;
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext;
    const h = (window as unknown as TestWindow).__letter;
    h.dispose();
    return { canvases: host.querySelectorAll('canvas').length, children: host.children.length, lost: gl.isContextLost(), loop: h.stats().loopActive };
  }, HOST);
  expect(r).toEqual({ canvases: 0, children: 0, lost: true, loop: false });
});

test('engine: note text is drawn after fonts load', async ({ page }) => {
  await page.goto(`${PAGE}?style=ink`);
  const ok = await page.evaluate(async () => {
    await (window as unknown as TestWindow).__letter.ready;
    return document.fonts.check('400 58px "Caveat"', 'Dear Mara,') && document.fonts.status === 'loaded';
  });
  expect(ok).toBe(true);
});

for (const shape of ['portrait', 'landscape'] as const) {
  test(`engine: no edge of the sheet is cut off at any rotation (${shape} container)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, `style=hybrid&shape=${shape}`);
    const bad = await page.evaluate(async () => {
      const h = (window as unknown as TestWindow).__letter;
      const out: string[] = [];
      for (const yaw of [0, 0.7, 1.57, 2.4, 3.14]) {
        for (const pitch of [-1.2, -0.6, 0, 0.6, 1.2]) {
          h.reset();
          h.rotateBy(yaw, pitch);
          const url = h.snapshot();
          const img = new Image();
          img.src = url;
          await img.decode();
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          const ctx = c.getContext('2d')!;
          ctx.drawImage(img, 0, 0);
          const d = ctx.getImageData(0, 0, c.width, c.height).data;
          let n = 0;
          for (let x = 0; x < c.width; x++) {
            if (d[x * 4 + 3] > 10) n++;
            if (d[((c.height - 1) * c.width + x) * 4 + 3] > 10) n++;
          }
          for (let y = 0; y < c.height; y++) {
            if (d[y * c.width * 4 + 3] > 10) n++;
            if (d[(y * c.width + c.width - 1) * 4 + 3] > 10) n++;
          }
          if (n > 0) out.push(`yaw ${yaw} pitch ${pitch}: ${n} edge pixels`);
        }
      }
      return out;
    });
    expect(bad).toEqual([]);
  });
}

test('engine: renderSealImage returns a transparent seal PNG and frees its context', async ({ page }) => {
  test.setTimeout(180_000);
  const warnings: string[] = [];
  page.on('console', (m) => {
    if (/too many|context/i.test(m.text())) warnings.push(m.text());
  });
  await open(page, 'style=house');
  for (let i = 0; i < 20; i++) {
    const url = await page.evaluate(([id, n]) => (window as unknown as TestWindow).__renderSealImage(id as string, n as number), ['desk', 192]);
    expect(url).not.toBeNull();
    if (i === 0) {
      expect(url!.startsWith('data:image/png')).toBe(true);
      const a = await analyse(page, url!);
      expect([a.w, a.h]).toEqual([192, 192]);
      expect(a.corner).toBe(0);
      expect(a.centre).toBe(255);
      expect(a.covered).toBeGreaterThan(0.45);
      expect(a.covered).toBeLessThan(0.85);
      expect(a.spread).toBeGreaterThan(10);
    }
  }
  expect(warnings).toEqual([]);
});

test('engine: renderSealImage returns null without WebGL', async ({ page }) => {
  await forceNoWebGL(page);
  await page.goto(`${PAGE}?style=house`);
  await page.waitForFunction(() => Boolean((window as unknown as TestWindow).__renderSealImage));
  const url = await page.evaluate(() => (window as unknown as TestWindow).__renderSealImage('house', 128));
  expect(url).toBeNull();
});

test('engine: seal.side front draws the seal on the front, back on the back', async ({ page }) => {
  const shots: Record<string, string> = {};
  for (const side of ['front', 'back'] as const) {
    await open(page, `style=house&seal=${side}&motion=reduce`);
    shots[`${side}-front`] = await page.evaluate(() => (window as unknown as TestWindow).__letter.snapshot());
    await page.evaluate(() => (window as unknown as TestWindow).__letter.flip());
    await expect.poll(async () => (await state(page)).running).toBe(false);
    shots[`${side}-back`] = await page.evaluate(() => (window as unknown as TestWindow).__letter.snapshot());
  }
  expect(shots['front-front']).not.toBe(shots['back-front']);
  expect(shots['front-back']).not.toBe(shots['back-back']);
});

// ---- Review round: robustness ----

test('engine: a lost WebGL context swaps in the plain letter, and the handle keeps working', async ({ page }) => {
  const w = watchPage(page);
  await open(page, 'style=house&motion=reduce');
  await page.evaluate((sel) => {
    const canvas = document.querySelector<HTMLCanvasElement>(`${sel} canvas`)!;
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext;
    gl.getExtension('WEBGL_lose_context')!.loseContext();
  }, HOST);
  const host = page.locator(HOST);
  await expect(host.locator('.letter-fallback')).toBeVisible();
  await expect(host).toHaveAttribute('data-letter-mode', 'fallback');
  await expect(host.locator('.letter-fallback')).toContainText(content.note.body);
  await expect(host.locator('canvas')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as TestWindow).__letter.mode)).toBe('fallback');
  await page.evaluate(() => (window as unknown as TestWindow).__letter.flip());
  await expect(host).toHaveAttribute('data-side', 'back');
  await expect(host.locator('.letter-fallback')).toContainText(content.note.addressee);
  await page.evaluate(() => (window as unknown as TestWindow).__letter.dispose());
  await expect(host.locator('.letter-fallback')).toHaveCount(0);
  expect(w.errors).toEqual([]);
});

test('engine: the plain letter fits inside its host at 375px, both sides, all presets', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const id of PRESETS) {
    for (const seal of ['front', 'back']) {
      await page.goto(`${PAGE}?style=${id}&fallback=1&seal=${seal}`);
      const host = page.locator(HOST);
      for (const side of ['front', 'back']) {
        if (side === 'back') await page.getByRole('button', { name: content.opens.flipButton }).click();
        const m = await page.evaluate((sel) => {
          const h = document.querySelector<HTMLElement>(sel)!;
          const b = h.querySelector('button')!.getBoundingClientRect();
          const hb = h.getBoundingClientRect();
          const fig = h.querySelector<HTMLElement>('.letter-fallback')!;
          return {
            scroll: fig.scrollHeight - fig.clientHeight,
            hostScroll: h.scrollHeight - h.clientHeight,
            inside: b.top >= hb.top - 0.5 && b.bottom <= hb.bottom + 0.5 && b.left >= hb.left - 0.5 && b.right <= hb.right + 0.5,
          };
        }, HOST);
        expect(m, `${id} seal ${seal} ${side}`).toEqual({ scroll: 0, hostScroll: 0, inside: true });
        await expect(host).toHaveAttribute('data-side', side);
      }
    }
  }
});

test('engine: nothing renders before the fonts and the first frame are ready', async ({ page }) => {
  await page.route('**/*.woff2', async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.goto(`${PAGE}?style=ink&motion=reduce`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean((window as unknown as TestWindow).__letter));
  await page.locator(HOST).scrollIntoViewIfNeeded();
  await expect.poll(async () => (await stats(page)).visible).toBe(true);
  await page.waitForTimeout(600);
  expect((await stats(page)).renders).toBe(0);
  expect(await page.evaluate(() => (window as unknown as TestWindow).__letter.snapshot())).toBe('');
  await page.evaluate(() => (window as unknown as TestWindow).__letter.ready);
  expect((await stats(page)).renders).toBeGreaterThan(0);
});

test('engine: the letter comes to rest at full resolution after a fling', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'mouse fling on desktop only');
  await open(page, 'style=house&sway=0');
  const box = (await page.locator(`${HOST} .letter-canvas`).boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(x + i * 16, y);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await expect.poll(async () => (await state(page)).running, { timeout: 30_000 }).toBe(false);
  await expect
    .poll(
      () =>
        page.evaluate((sel) => {
          const c = document.querySelector<HTMLCanvasElement>(`${sel} canvas`)!;
          const pr = (window as unknown as TestWindow).__letter.stats().pixelRatio;
          return Math.abs(c.width - Math.round(c.clientWidth * pr));
        }, HOST),
      { timeout: 20_000 },
    )
    .toBeLessThanOrEqual(1);
});

test('engine: switching reduced motion on while the letter is open stops all idle motion', async ({ page }) => {
  await open(page, 'style=desk');
  await expect.poll(async () => (await stats(page)).loopActive).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(async () => (await stats(page)).loopActive, { timeout: 20_000 }).toBe(false);
  expect((await state(page)).running).toBe(false);
  const y = (await state(page)).yaw;
  await page.waitForTimeout(800);
  expect((await state(page)).yaw).toBe(y);
  await expect(page.locator(HOST)).toHaveAttribute('data-running', 'false');
});

test('engine: the plain letter keeps keyboard focus on its button when it turns over', async ({ page }) => {
  await open(page, 'style=ink&fallback=1');
  const button = page.getByRole('button', { name: content.opens.flipButton });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(HOST)).toHaveAttribute('data-side', 'back');
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BUTTON');
  await page.keyboard.press('Enter');
  await expect(page.locator(HOST)).toHaveAttribute('data-side', 'front');
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BUTTON');
});

test('engine: touching the letter during a flip does not freeze it edge-on', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'touch swipe on the phone project only');
  await open(page, 'style=hybrid&sway=0');
  const canvas = page.locator(`${HOST} .letter-canvas`);
  await page.evaluate(() => (window as unknown as TestWindow).__letter.flip());
  await swipeVertical(page, canvas, 120);
  await expect.poll(async () => (await state(page)).running, { timeout: 30_000 }).toBe(false);
  const yaw = (await state(page)).yaw;
  expect(Math.abs(yaw / Math.PI - Math.round(yaw / Math.PI))).toBeLessThan(0.01);
});

test('engine: a vertical swipe with a few px of sideways drift does not cancel a flip, and the page scrolls', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'touch swipe on the phone project only');
  await open(page, 'style=hybrid&sway=0');
  const canvas = page.locator(`${HOST} .letter-canvas`);
  const before = await page.evaluate(() => window.scrollY);
  await page.evaluate(() => (window as unknown as TestWindow).__letter.flip());
  await swipeVerticalWithDrift(page, canvas, 200);
  await expect.poll(async () => (await state(page)).running, { timeout: 30_000 }).toBe(false);
  const yaw = (await state(page)).yaw;
  expect(Math.abs(yaw / Math.PI - Math.round(yaw / Math.PI))).toBeLessThan(0.01);
  expect(Math.round(yaw / Math.PI), 'the flip completed').not.toBe(0);
  await expect.poll(() => page.evaluate(() => window.scrollY)).not.toBe(before);
});

test('engine: the paper edge in shade still reads as paper, not black', async ({ page }) => {
  const poses = [
    { id: 'house', pitch: -0.8 },
    { id: 'house', pitch: -0.25 },
    { id: 'hybrid', pitch: -0.8 },
    { id: 'desk', pitch: -0.8 },
  ] as const;
  for (const { id, pitch } of poses) {
    await open(page, `style=${id}&bg=none&motion=reduce&seal=back`);
    const url = await page.evaluate((pt) => {
      const h = (window as unknown as TestWindow).__letter;
      h.reset();
      h.rotateBy(Math.PI + 0.35, pt);
      return h.snapshot();
    }, pitch);
    const lum = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const x = Math.floor(c.width / 2);
      const col = ctx.getImageData(x, 0, 1, c.height).data;
      let bottom = -1;
      for (let y = c.height - 1; y >= 0; y--) if (col[y * 4 + 3] > 200) { bottom = y; break; }
      // The edge strip is the last few opaque rows; the sheet face sits above it.
      const px = (y: number): number => (0.2126 * col[y * 4] + 0.7152 * col[y * 4 + 1] + 0.0722 * col[y * 4 + 2]);
      return { edge: px(bottom - 1), face: px(bottom - 60) };
    }, url);
    expect(lum.edge, `${id} pitch ${pitch}: edge ${lum.edge} vs face ${lum.face}`).toBeGreaterThan(lum.face * 0.5);
  }
});

test('engine: when WebGL setup throws after the renderer exists, its context is released and the plain letter shows', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __gl: WebGL2RenderingContext[] };
    w.__gl = [];
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      const ctx = (orig as (...a: unknown[]) => unknown).call(this, type, ...rest);
      if (type === 'webgl2' && ctx) w.__gl.push(ctx as WebGL2RenderingContext);
      return ctx;
    } as typeof HTMLCanvasElement.prototype.getContext;
    // Three reads this while the letter is being built, after the renderer was created.
    const getExt = WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension = function (this: WebGL2RenderingContext, name: string) {
      if (name === 'EXT_texture_filter_anisotropic') throw new Error('injected setup failure');
      return (getExt as (n: string) => unknown).call(this, name);
    } as typeof WebGL2RenderingContext.prototype.getExtension;
  });
  await page.goto(`${PAGE}?style=house`);
  await page.evaluate(() => (window as unknown as TestWindow).__letter.ready);
  expect(await page.evaluate(() => (window as unknown as TestWindow).__letter.mode)).toBe('fallback');
  const lost = await page.evaluate(() => {
    const gl = (window as unknown as { __gl: WebGL2RenderingContext[] }).__gl;
    return { created: gl.length, lost: gl.filter((g) => g.isContextLost()).length };
  });
  expect(lost.created).toBeGreaterThan(0);
  expect(lost.lost).toBe(lost.created);
});

for (const shape of ['portrait', 'landscape'] as const) {
  test(`engine: the sheet at rest fills most of the limiting dimension (${shape} container)`, async ({ page }) => {
    await open(page, `style=house&bg=none&motion=reduce&seal=back&shape=${shape}`);
    const fill = await page.evaluate(async () => {
      const h = (window as unknown as TestWindow).__letter;
      h.reset();
      const img = new Image();
      img.src = h.snapshot();
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
      for (let y = 0; y < c.height; y++) {
        for (let x = 0; x < c.width; x++) {
          if (d[(y * c.width + x) * 4 + 3] > 200) {
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
          }
        }
      }
      return Math.max((x1 - x0) / c.width, (y1 - y0) / c.height);
    });
    expect(fill).toBeGreaterThanOrEqual(0.8);
  });
}

test('engine: no edge of the sheet is cut off during a flip with motion allowed', async ({ page }) => {
  await open(page, 'style=hybrid&sway=0&bg=none');
  await page.evaluate(() => (window as unknown as TestWindow).__letter.flip());
  const bad: string[] = [];
  for (let i = 0; i < 10; i++) {
    const n = await page.evaluate(async () => {
      const img = new Image();
      img.src = (window as unknown as TestWindow).__letter.snapshot();
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let k = 0;
      for (let x = 0; x < c.width; x++) {
        if (d[x * 4 + 3] > 10) k++;
        if (d[((c.height - 1) * c.width + x) * 4 + 3] > 10) k++;
      }
      for (let y = 0; y < c.height; y++) {
        if (d[y * c.width * 4 + 3] > 10) k++;
        if (d[(y * c.width + c.width - 1) * 4 + 3] > 10) k++;
      }
      return k;
    });
    if (n > 0) bad.push(`sample ${i}: ${n} edge pixels`);
    await page.waitForTimeout(90);
  }
  expect(bad).toEqual([]);
});

test('engine: studio lighting renders a near-white paper near-white and neutral', async ({ page }) => {
  await open(page, 'style=house&paper=%23fcfcfc&bg=none&motion=reduce&seal=back');
  const m = await page.evaluate(async () => {
    const h = (window as unknown as TestWindow).__letter;
    h.reset();
    const img = new Image();
    img.src = h.snapshot();
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        if (d[(y * c.width + x) * 4 + 3] > 200) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
      }
    }
    // A strip of blank paper in the top right margin, clear of the text and the folds.
    const ax = Math.round(x0 + (x1 - x0) * 0.55);
    const bx = Math.round(x0 + (x1 - x0) * 0.9);
    const ay = Math.round(y0 + (y1 - y0) * 0.04);
    const by = Math.round(y0 + (y1 - y0) * 0.1);
    let r = 0, g = 0, b = 0, n = 0, max = 0;
    for (let y = ay; y < by; y++) {
      for (let x = ax; x < bx; x++) {
        const i = (y * c.width + x) * 4;
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
        max = Math.max(max, d[i], d[i + 1], d[i + 2]);
        n++;
      }
    }
    return { r: r / n, g: g / n, b: b / n, max };
  });
  const lum = 0.2126 * m.r + 0.7152 * m.g + 0.0722 * m.b;
  expect(lum, `mean luminance ${lum}`).toBeGreaterThanOrEqual(240);
  expect(Math.abs(m.r - m.b), `r ${m.r} b ${m.b}`).toBeLessThanOrEqual(4);
  expect(m.max, 'paper detail is not clipped to pure white').toBeLessThan(255);
});

for (const width of [375, 320]) {
  test(`engine: the look switcher is one compact row at ${width}px, with large touch targets and no overflow`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto(`${PAGE}?style=house&switcher=1`);
    const m = await page.evaluate(() => {
      const root = document.getElementById('look-switcher')!.shadowRoot!;
      const nav = root.querySelector('nav')!.getBoundingClientRect();
      const links = [...root.querySelectorAll('a')].map((a) => a.getBoundingClientRect());
      return {
        nav: { x: nav.x, right: nav.right, bottom: nav.bottom, height: nav.height },
        tops: links.map((r) => r.top),
        heights: links.map((r) => r.height),
        count: links.length,
        vw: document.documentElement.clientWidth,
        vh: window.innerHeight,
        scrollW: document.documentElement.scrollWidth,
      };
    });
    expect(m.count).toBe(4);
    expect(Math.max(...m.tops) - Math.min(...m.tops), 'all links on one row').toBeLessThanOrEqual(1);
    expect(m.nav.height, 'compact').toBeLessThanOrEqual(56);
    expect(Math.min(...m.heights), 'touch target height').toBeGreaterThanOrEqual(44);
    expect(m.nav.x).toBeGreaterThanOrEqual(0);
    expect(m.nav.right).toBeLessThanOrEqual(m.vw);
    expect(m.scrollW).toBeLessThanOrEqual(m.vw);
    expect(Math.abs((m.nav.x + m.nav.right) / 2 - m.vw / 2), 'centred').toBeLessThanOrEqual(1);
    expect(m.vh - m.nav.bottom, 'fixed at the bottom').toBeLessThanOrEqual(16);
  });
}

for (const id of PRESETS) {
  test(`engine: the plain letter is a sheet with the note font and a seal, inside its host (${id})`, async ({ page }) => {
    for (const seal of ['front', 'back'] as const) {
      await page.goto(`${PAGE}?style=${id}&fallback=1&seal=${seal}`);
      const host = page.locator(HOST);
      const read = () =>
        page.evaluate((sel) => {
          const box = (r: DOMRect) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height });
          const h = document.querySelector<HTMLElement>(sel)!;
          const sheet = h.querySelector<HTMLElement>('.lf-sheet')!;
          const faces = [...h.querySelectorAll<HTMLElement>('.lf-face')].filter((f) => !f.hidden);
          const seals = faces.flatMap((f) => [...f.querySelectorAll<HTMLElement>('.lf-seal')]);
          return {
            host: box(h.getBoundingClientRect()),
            sheet: box(sheet.getBoundingClientRect()),
            font: getComputedStyle(faces[0].querySelector('p')!).fontFamily,
            seals: seals.length,
            sealVisible: seals.every((s) => s.getBoundingClientRect().width > 8),
            sealBg: seals[0] ? getComputedStyle(seals[0]).backgroundColor : '',
          };
        }, HOST);
      for (const face of ['front', 'back'] as const) {
        if (face === 'back') await page.getByRole('button', { name: content.opens.flipButton }).click();
        const m = await read();
        const tag = `${id} seal ${seal} ${face}`;
        expect(m.sheet.left, tag).toBeGreaterThanOrEqual(m.host.left - 0.5);
        expect(m.sheet.right, tag).toBeLessThanOrEqual(m.host.right + 0.5);
        expect(m.sheet.top, tag).toBeGreaterThanOrEqual(m.host.top - 0.5);
        expect(m.sheet.bottom, tag).toBeLessThanOrEqual(m.host.bottom + 0.5);
        expect(m.sheet.height / m.sheet.width, `${tag} aspect`).toBeCloseTo(1.4, 1);
        expect(m.sheet.width / m.host.width, `${tag} fills the host`).toBeGreaterThan(0.8);
        expect(m.font.toLowerCase(), tag).toContain(presetFont[id]);
        expect(m.seals, `${tag} seal on this face`).toBe(face === seal ? 1 : 0);
        if (face === seal) {
          expect(m.sealVisible, tag).toBe(true);
          expect(m.sealBg, tag).not.toBe('rgba(0, 0, 0, 0)');
        }
        await expect(host).toHaveAttribute('data-side', face);
      }
    }
  });
}
