import type { Plugin } from 'vite';
import { applyTokens, tokenMap } from '../src/shared/tokens.ts';

export function copyTokens(): Plugin {
  let base = '/wax-seal-letters/';
  return {
    name: 'copy-tokens',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html: string) {
        return applyTokens(html, tokenMap(base));
      },
    },
  };
}
