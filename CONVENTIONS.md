# Conventions

Static showcase site: one homepage in four looks (ink, desk, house, hybrid). Vite multi-page, plain TypeScript, no UI framework. Hosted on GitHub Pages at `/wax-seal-letters/` (Vite `base`).

## Versions (installed, pinned by `package-lock.json`, Node 26.15.1)
vite 8.4.4, typescript 6.0.3, three 0.187.0, @types/three 0.187.0, vitest 5.1.2, jsdom 31.3.0, @playwright/test 1.66.1 (Chromium), eslint 10.17.0, @eslint/js 10.0.1, typescript-eslint 8.76.0, globals 17.15.0, cross-env 10.1.0, @types/node 26.6.12.
Fonts (@fontsource, self-hosted, OFL), all installed: caveat 5.3.1, homemade-apple 5.3.1, la-belle-aurore 5.3.1, reenie-beanie 5.3.1, cedarville-cursive 5.3.1, cormorant-garamond 5.3.1, cormorant-sc 5.3.1, playfair-display 5.3.1, im-fell-english 5.3.1, eb-garamond 5.3.1, libre-caslon-text 5.3.1, cinzel 5.3.1, jost 5.3.1, inter 5.3.2, work-sans 5.3.1, special-elite 5.3.1, ibm-plex-mono 5.3.2.
Import with static imports, for example `import '@fontsource/caveat/400.css'`.

## Commands
| purpose | command |
|---|---|
| dev server | `npm run dev` |
| unit tests | `npm test` |
| lint | `npm run lint` |
| typecheck | `npm run typecheck` |
| build | `npm run build` |
| check (typecheck, lint, test, build) | `npm run check` |
| e2e | `npm run test:e2e:<name>` with name one of `foundation`, `engine`, `ink`, `desk`, `house`, `hybrid`, `all` |
| final gate | `npm run verify` (check, then `test:e2e`: ink, home and site checks). The three archived looks: `test:e2e:archive` |

`test:e2e:foundation` excludes tests whose title contains `letter:` until the engine exists (T2). Scripts use `cross-env`, so they work in PowerShell and Git Bash.

## Ports and output folders
Each e2e run builds into its own folder (gitignored) and serves it with `vite preview` on its own port.

| name | port | output | `SITE_ONLY` |
|---|---|---|---|
| foundation | 4310 | `.out/foundation` | unset (all) |
| engine | 4300 | `.out/engine` | `none`, plus `WITH_DEV_PAGES=1` |
| ink | 4301 | `.out/ink` | `ink` |
| desk | 4302 | `.out/desk` | `desk` |
| house | 4303 | `.out/house` | `house` |
| hybrid | 4304 | `.out/hybrid` | `hybrid` |
| all | 4305 | `.out/all` | unset |

Build switches: `SITE_ONLY` (comma list of look ids, `none`, or unset for all), `WITH_DEV_PAGES=1` (adds `dev/letter-test/`), `OUT_DIR` (default `dist`).

## Source layout and ownership
- `src/shared/` shared code only: `config.ts`, `content.ts`, `looks.ts`, `tokens.ts`, `switcher.ts`, `motion.ts`, `tapdemo.ts`. `src/shared/letter/` is the letter engine (T2).
- `looks/<id>/` per-look HTML, CSS, TS, assets. A look task edits only `looks/<id>/**` and `tests/e2e/<id>.spec.ts`. Layout and CSS are not shared between looks.
- Relative imports in files reachable from `vite.config.ts` (`vite-plugins/`, `src/shared/tokens.ts` and what it imports) use explicit `.ts` extensions, because the config is loaded by Node directly.
- `tests/unit/` Vitest (use a `// @vitest-environment jsdom` docblock for DOM tests). `tests/e2e/` Playwright.
- `.claude/` and `.factory/` are never edited by builders.

## HTML tokens
HTML files contain `{{key}}` tokens, replaced at build time by `vite-plugins/copyTokens.ts` with HTML-escaped values from `tokenMap()`. An unknown key fails the build. Keys: `copy.<path>` (arrays by index, for example `copy.how.steps.0.title`), `config.name|email|emailHref|instagramHandle|instagramUrl`, `looks.<id>.label|blurb|href`. TypeScript reads `content` and `siteConfig` directly. Nothing is hard-coded in a page.

## CSS rules
- `backdrop-filter` is banned in every look. `gradient(` is banned in ink, house and hybrid. Desk may use gradients only as light falloff from the candle (amendment A1). Enforced by `tests/unit/bannedCss.test.ts`.
- `prefers-reduced-motion: reduce`: nothing moves by itself and all content is visible.

## Page contract (every look page)
Enforced by `tests/e2e/lookContract.ts`. Keep this DOM and restyle freely.
- `<html lang="en" data-look="<id>">`, `<title>` is `{{config.name}} | {{looks.<id>.label}}`, one `<h1>` equal to `copy.hero.headline`, landmarks `header`, `main`, `footer`.
- Sections in order with these `data-testid` values: `section-hero`, `section-how` (four `step`: write, seal, send, tap), `section-tap` (`tap-demo` with `data-state`, `demo-label`, `tap-demo-trigger`, `tap-result`, `tap-demo-reset`), `section-opens` (one `letter` host, `example-label`, hint, `letter-flip` button), `section-uses` (two `use`, weddings then notes, equal weight), `section-contact` (`contact-email`, `contact-instagram`).
- `data-draw` on SVG strokes and `data-reveal` on blocks that animate on scroll. Fully drawn and visible under reduced motion.
- `main.ts` calls `mountSwitcher({ current: '<id>' })` once and, from T2, `createLetter(...)` once with `letterStyle` from `looks/<id>/letterStyle.ts`.

## Plan amendments in force
A1 gradient and backdrop-filter rule above. A2 the seal is a dense displaced mesh with a physical material. A3 `LetterStyle.seal.side: 'front' | 'back'` (default back). A4 the engine exports `renderSealImage(style, sizePx)`. A5 the example note body is the one in `src/shared/content.ts`.

## Removing the look switcher
Set `siteConfig.showLookSwitcher = false` in `src/shared/config.ts`. `mountSwitcher` then returns null on every page. The chooser page and the look pages stay. `tests/e2e/archive.spec.ts` (cross-look checks, run by `test:e2e:archive`) skips its switcher tests while the switcher is off.
