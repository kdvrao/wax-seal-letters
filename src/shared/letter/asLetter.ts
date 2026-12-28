import type { LetterNote } from '../content';

const SHORT = 40;

/**
 * Finds the greeting and the sign-off in words typed as one piece, so they can sit where a letter puts them.
 * A short first line counts, and a short last line that stands on its own. Anything else stays as it was written.
 */
export function asLetter(words: string, toName: string, initials: string): LetterNote {
  const lines = words.replace(/\n{3,}/g, '\n\n').split('\n').map((l) => l.trim());
  let greeting = '';
  let signoff = '';
  if (lines.length > 1 && lines[0].length <= SHORT) greeting = lines.shift() ?? '';
  if (lines.length > 2 && !lines[lines.length - 2] && lines[lines.length - 1].length <= SHORT) signoff = lines.pop() ?? '';
  return { greeting, body: lines.join('\n').trim(), signoff, addressee: toName ? `For ${toName}` : '', sealText: initials };
}
