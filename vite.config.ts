/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import { resolve } from 'node:path';
import { copyTokens } from './vite-plugins/copyTokens.ts';

const ids = ['ink', 'desk', 'house', 'hybrid'] as const;
const root = process.cwd();

function inputs(): Record<string, string> {
  const only = process.env.SITE_ONLY?.trim();
  const out: Record<string, string> = {};
  if (only !== 'none') out.chooser = resolve(root, 'looks/index.html');
  const wanted = !only ? [...ids] : only === 'none' ? [] : only.split(',').map((s) => s.trim());
  for (const id of wanted) {
    if (!(ids as readonly string[]).includes(id)) throw new Error(`Unknown look in SITE_ONLY: ${id}`);
    out[id] = resolve(root, `looks/${id}/index.html`);
  }
  if (process.env.WITH_DEV_PAGES === '1') out.letterTest = resolve(root, 'dev/letter-test/index.html');
  return out;
}

/** The chosen look (ink) is also the home page: its built page is copied to the site root. */
function homeIsInk(): Plugin {
  return {
    name: 'home-is-ink',
    generateBundle: {
      order: 'post',
      handler(_opts, bundle) {
        const ink = bundle['looks/ink/index.html'];
        if (!ink || ink.type !== 'asset') return;
        this.emitFile({ type: 'asset', fileName: 'index.html', source: ink.source });
      },
    },
  };
}

export default defineConfig({
  base: '/wax-seal-letters/',
  plugins: [copyTokens(), homeIsInk()],
  build: {
    outDir: process.env.OUT_DIR ?? 'dist',
    emptyOutDir: true,
    rollupOptions: { input: inputs() },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
