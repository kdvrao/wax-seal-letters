export interface SiteConfig {
  readonly name: string;
  readonly email: string;
  readonly instagramHandle: string;
  readonly showLookSwitcher: boolean;
}

export const siteConfig: SiteConfig = {
  name: '[Business name]',
  email: 'email-goes-here@example.com',
  instagramHandle: 'instagram-handle-here',
  showLookSwitcher: false,
};

/** Where the live site is published; share previews need full addresses. */
export const siteUrl = 'https://kdvrao.github.io/wax-seal-letters/';

/** The email a visitor starts when they press "Start your letter", filled in so they know what to send. */
export const startEmail = {
  subject: 'A new letter',
  body: [
    'Hello,',
    '',
    'This is for: a wedding / a personal note',
    'What it should open (my note, or a link):',
    'How many letters:',
    'Who they go to (names and postal addresses, or attach a list):',
    'Any wish for the seal, like an initial:',
    'When they need to arrive:',
    '',
    'Thank you',
  ].join('\n'),
} as const;

export function emailHref(c: SiteConfig = siteConfig): string {
  const q = `subject=${encodeURIComponent(startEmail.subject)}&body=${encodeURIComponent(startEmail.body)}`;
  return `mailto:${c.email}?${q}`;
}

export function instagramUrl(c: SiteConfig = siteConfig): string {
  return `https://www.instagram.com/${c.instagramHandle}/`;
}
