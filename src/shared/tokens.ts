import { siteConfig, emailHref, instagramUrl, siteUrl } from './config.ts';
import { content } from './content.ts';
import { defaultBase, looks, lookUrl } from './looks.ts';

function flatten(value: unknown, prefix: string, out: Record<string, string>): void {
  if (typeof value === 'string') {
    out[prefix] = value;
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => flatten(v, `${prefix}.${i}`, out));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) flatten(v, `${prefix}.${k}`, out);
  }
}

export function tokenMap(base?: string): Record<string, string> {
  const map: Record<string, string> = {};
  flatten(content, 'copy', map);
  map['config.name'] = siteConfig.name;
  map['config.email'] = siteConfig.email;
  map['config.emailHref'] = emailHref();
  map['config.instagramHandle'] = siteConfig.instagramHandle;
  map['config.instagramUrl'] = instagramUrl();
  map['config.siteUrl'] = siteUrl;
  map['config.startHref'] = `${base ?? defaultBase()}start/`;
  map['config.shareImage'] = `${siteUrl}share.png`;
  for (const l of looks) {
    map[`looks.${l.id}.label`] = l.label;
    map[`looks.${l.id}.blurb`] = l.blurb;
    map[`looks.${l.id}.href`] = lookUrl(l.id, base);
  }
  map['looks.home.href'] = lookUrl('home', base);
  return map;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function applyTokens(html: string, map: Record<string, string>): string {
  return html.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, key: string) => {
    const v = map[key];
    if (v === undefined) throw new Error(`Unknown token: ${key}`);
    return escapeHtml(v);
  });
}
