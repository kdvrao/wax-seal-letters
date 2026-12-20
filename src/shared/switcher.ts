import { siteConfig } from './config';
import { looks, lookUrl, type LookId } from './looks';

export interface SwitcherHandle { readonly element: HTMLElement; destroy(): void }

const CSS = `
:host { all: initial; }
nav {
  position: fixed; left: 50%; bottom: 12px; transform: translateX(-50%);
  z-index: 2147483000; box-sizing: border-box; max-width: calc(100vw - 16px);
  display: flex; flex-wrap: nowrap; justify-content: center; gap: 2px; padding: 4px;
  background: #1c1b19; border-radius: 10px; font: 14px/1.2 system-ui, sans-serif;
}
a {
  box-sizing: border-box; min-height: 44px; min-width: 44px; padding: 0 14px;
  display: inline-flex; align-items: center; justify-content: center;
  color: #f2efe8; text-decoration: none; border-radius: 7px;
}
@media (max-width: 480px) { a { padding: 0 9px; font-size: 13px; } }
a:hover { background: #3a3835; }
a:focus-visible { outline: 2px solid #f2efe8; outline-offset: 1px; }
a[aria-current="page"] { background: #f2efe8; color: #1c1b19; font-weight: 700; }
`;

export function mountSwitcher(opts: { current: LookId | 'home'; host?: HTMLElement }): SwitcherHandle | null {
  if (!siteConfig.showLookSwitcher) return null;
  const el = document.createElement('div');
  el.id = 'look-switcher';
  const root = el.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = CSS;
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Compare looks');
  for (const l of looks) {
    const a = document.createElement('a');
    a.textContent = l.label;
    a.href = lookUrl(l.id);
    if (l.id === opts.current) a.setAttribute('aria-current', 'page');
    nav.appendChild(a);
  }
  root.append(style, nav);
  (opts.host ?? document.body).appendChild(el);
  return {
    element: el,
    destroy() {
      el.remove();
    },
  };
}
