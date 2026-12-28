/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import { resolve } from 'node:path';
import { copyTokens } from './vite-plugins/copyTokens.ts';

const ids = ['street', 'ink', 'desk', 'house', 'hybrid'] as const;
const root = process.cwd();
/** The orders server serves the whole site from the top of its own address. Without it only the builder can be tried. */
const shop = process.env.SITE_BASE === '/' ? ['start', 'progress', 'open', 'orders'] : ['start'];

function inputs(): Record<string, string> {
  const only = process.env.SITE_ONLY?.trim();
  const out: Record<string, string> = {};
  if (only !== 'none') out.chooser = resolve(root, 'looks/index.html');
  const wanted = !only ? [...ids] : only === 'none' ? [] : only.split(',').map((s) => s.trim());
  for (const id of wanted) {
    if (!(ids as readonly string[]).includes(id)) throw new Error(`Unknown look in SITE_ONLY: ${id}`);
    out[id] = resolve(root, `looks/${id}/index.html`);
  }
  if (!only || only.split(',').includes('street')) for (const page of shop) out[page] = resolve(root, `${page}/index.html`);
  if (process.env.WITH_DEV_PAGES === '1') out.letterTest = resolve(root, 'dev/letter-test/index.html');
  return out;
}

/** The painted street is also the home page: its built page is copied to the site root. */
function homeIsStreet(): Plugin {
  return {
    name: 'home-is-street',
    generateBundle: {
      order: 'post',
      handler(_opts, bundle) {
        const home = bundle['looks/street/index.html'];
        if (!home || home.type !== 'asset') return;
        this.emitFile({ type: 'asset', fileName: 'index.html', source: home.source });
      },
    },
  };
}

export default defineConfig({
  base: process.env.SITE_BASE ?? '/wax-seal-letters/',
  plugins: [copyTokens(), homeIsStreet()],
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
