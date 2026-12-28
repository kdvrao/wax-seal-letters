import { describe, expect, it } from 'vitest';
import { asLetter } from '../../../src/shared/letter/asLetter';

describe('asLetter', () => {
  it('finds a greeting and a sign-off that stand apart', () => {
    expect(asLetter('Dear Rosa,\n\nThank you.\nCome on Friday.\n\nLove, Ellis', 'Rosa', 'E')).toEqual({
      greeting: 'Dear Rosa,', body: 'Thank you.\nCome on Friday.', signoff: 'Love, Ellis', addressee: 'For Rosa', sealText: 'E',
    });
  });
  it('keeps a two-line sign-off together', () => {
    expect(asLetter('Hi\n\nWords.\n\nAll my love,\nTheodora', '', 'T')).toMatchObject({ body: 'Words.\n\nAll my love,\nTheodora', signoff: '' });
  });
  it('leaves a single line alone', () => {
    expect(asLetter('Happy birthday!', '', 'T')).toMatchObject({ greeting: '', body: 'Happy birthday!', signoff: '' });
  });
});
