import { describe, expect, it } from 'vitest';
import { content } from '../../src/shared/content';

function strings(v: unknown): string[] {
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap(strings);
  if (v && typeof v === 'object') return Object.values(v).flatMap(strings);
  return [];
}
const words = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;

describe('content', () => {
  it('has four steps: your words, their address, we make it, we post it', () => {
    expect(content.how.steps.map((s) => s.title.toLowerCase())).toEqual(['your words', 'their address', 'we make it', 'we post it']);
  });
  it('has two uses: weddings then notes', () => {
    expect(content.uses.items.map((u) => u.id)).toEqual(['weddings', 'notes']);
  });
  it('section copy is 200 to 300 words, excluding the note and the share description', () => {
    // The footer repeats the page in short, so it sits outside the page's word count with the note and share text.
    const { note: _note, meta: _meta, footer: _footer, ...sections } = content;
    const total = strings(sections).reduce((n, s) => n + words(s), 0);
    expect(total).toBeGreaterThanOrEqual(200);
    expect(total).toBeLessThanOrEqual(300);
  });
  it('the note is 40 to 60 words', () => {
    const n = content.note;
    const total = words(`${n.greeting} ${n.body} ${n.signoff}`);
    expect(total).toBeGreaterThanOrEqual(40);
    expect(total).toBeLessThanOrEqual(60);
  });
  it('contains no prices, numbers, reviews or customer claims', () => {
    for (const s of strings(content)) expect(s).not.toMatch(/[$£€%]|\d|review|stars|customers/i);
  });
});
