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
  showLookSwitcher: true,
};

export function emailHref(c: SiteConfig = siteConfig): string {
  return `mailto:${c.email}`;
}

export function instagramUrl(c: SiteConfig = siteConfig): string {
  return `https://www.instagram.com/${c.instagramHandle}/`;
}
