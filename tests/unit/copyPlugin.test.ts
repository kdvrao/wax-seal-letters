import { describe, expect, it } from 'vitest';
import { copyTokens } from '../../vite-plugins/copyTokens';

type Hook = { order: string; handler: (html: string) => string };

describe('copyTokens plugin', () => {
  const hook = copyTokens().transformIndexHtml as unknown as Hook;
  it('runs before other html transforms', () => {
    expect(hook.order).toBe('pre');
  });
  it('replaces tokens', () => {
    expect(hook.handler('<p>{{config.name}}</p>')).toBe('<p>[Business name]</p>');
  });
  it('throws on unknown tokens', () => {
    expect(() => hook.handler('{{nope}}')).toThrow('Unknown token: nope');
  });
});
