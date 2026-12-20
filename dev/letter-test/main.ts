import '@fontsource/caveat/400.css';
import '@fontsource/homemade-apple/400.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/la-belle-aurore/400.css';
import { content } from '../../src/shared/content';
import { createLetter, mergeStyle, renderSealImage, type LetterHandle } from '../../src/shared/letter';
import { mountSwitcher } from '../../src/shared/switcher';
import { presets } from './presets';

declare global {
  interface Window {
    __letter: LetterHandle;
    __renderSealImage: (id: string, size: number) => Promise<string | null>;
  }
}

const params = new URLSearchParams(location.search);
const id = (params.get('style') ?? 'house') as keyof typeof presets;
const base = presets[id] ?? presets.house;
const seal = params.get('seal');
const sealed = seal === 'front' || seal === 'back' ? mergeStyle(base, { seal: { side: seal } }) : base;
const withoutSway = params.get('sway') === '0' ? mergeStyle(sealed, { motion: { idleSway: false } }) : sealed;
const paperColor = params.get('paper');
const painted = paperColor ? mergeStyle(withoutSway, { paper: { color: paperColor } }) : withoutSway;
const style = params.get('bg') === 'none' ? mergeStyle(painted, { render: { background: null } }) : painted;

const host = document.querySelector<HTMLElement>('[data-testid="letter"]')!;
host.dataset.shape = params.get('shape') ?? 'portrait';

const handle = createLetter({
  container: host,
  style,
  note: content.note,
  ariaLabel: content.opens.ariaLabel,
  flipLabel: content.opens.flipButton,
  forceFallback: params.get('fallback') === '1',
  reducedMotion: params.get('motion') === 'reduce' ? true : undefined,
});
window.__letter = handle;
window.__renderSealImage = (name, size) => renderSealImage(presets[name as keyof typeof presets], size);

if (params.get('switcher') === '1') mountSwitcher({ current: 'house' });
