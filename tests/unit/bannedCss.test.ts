import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? cssFiles(p) : p.endsWith('.css') ? [p] : [];
  });
}

// Amendment A1: backdrop-filter is banned in every look. gradient( is banned in ink, house and hybrid.
// The desk look may use gradients only as light falloff from the candle.
const gradientBanned = new Set(['ink', 'house', 'hybrid']);

describe('banned css', () => {
  const files = cssFiles('looks');
  it('finds the look stylesheets', () => {
    expect(files.length).toBeGreaterThanOrEqual(4);
  });
  for (const f of files) {
    const look = f.split(/[\\/]/)[1];
    it(`${f} has no backdrop-filter`, () => {
      expect(readFileSync(f, 'utf8')).not.toContain('backdrop-filter');
    });
    if (gradientBanned.has(look)) {
      it(`${f} has no gradient(`, () => {
        expect(readFileSync(f, 'utf8')).not.toContain('gradient(');
      });
    }
  }
});
