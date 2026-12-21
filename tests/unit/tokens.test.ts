import { describe, expect, it } from 'vitest';
import { applyTokens, tokenMap } from '../../src/shared/tokens';

describe('tokens', () => {
  it('escapes html in values', () => {
    expect(applyTokens('{{a}}', { a: '<&">' })).toBe('&lt;&amp;&quot;&gt;');
  });
  it('throws on an unknown token', () => {
    expect(() => applyTokens('{{nope}}', {})).toThrow('Unknown token: nope');
  });
  it('tokenMap has the documented keys', () => {
    const m = tokenMap();
    expect(m['copy.how.steps.0.title']).toBe('Your words');
    expect(m['config.emailHref']).toMatch(/^mailto:/);
    expect(m['looks.ink.href']).toMatch(/looks\/ink\/$/);
  });
});
