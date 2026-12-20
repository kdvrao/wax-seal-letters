/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { copyTokens } from './vite-plugins/copyTokens.ts';

const ids = ['ink', 'desk', 'house', 'hybrid'] as const;
const root = process.cwd();

function inputs(): Record<string, string> {
  const only = process.env.SITE_ONLY?.trim();
  const out: Record<string, string> = {};
  if (only !== 'none') out.index = resolve(root, 'index.html');
  const wanted = !only ? [...ids] : only === 'none' ? [] : only.split(',').map((s) => s.trim());
  for (const id of wanted) {
    if (!(ids as readonly string[]).includes(id)) throw new Error(`Unknown look in SITE_ONLY: ${id}`);
    out[id] = resolve(root, `looks/${id}/index.html`);
  }
  if (process.env.WITH_DEV_PAGES === '1') out.letterTest = resolve(root, 'dev/letter-test/index.html');
  return out;
}

export default defineConfig({
  base: '/wax-seal-letters/',
  plugins: [copyTokens()],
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
