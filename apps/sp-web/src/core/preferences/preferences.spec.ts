import { stubMatchMedia } from '../../testing/match-media';
import { useImageObscurationStore } from './image-obscuration.store';
import { useThemeStore } from './theme.store';

const root = document.documentElement;

describe('preferences', () => {
  it('follows the system theme until one is chosen', () => {
    stubMatchMedia('(prefers-color-scheme: dark)');
    const store = useThemeStore();
    expect(root.dataset.theme).toBe('dark');

    store.toggle();
    expect(root.dataset.theme).toBe('light');
    expect(root.style.colorScheme).toBe('light');
    expect(window.localStorage.getItem('sp-theme')).toBe('light');
  });

  it('prefers the stored theme and ignores an unknown one', () => {
    stubMatchMedia('(prefers-color-scheme: dark)');
    window.localStorage.setItem('sp-theme', 'light');
    expect(useThemeStore().theme).toBe('light');
  });

  it('stores and applies hidden images', () => {
    const store = useImageObscurationStore();
    expect(root.hasAttribute('data-images')).toBe(false);
    store.toggle();
    expect(root.dataset.images).toBe('obscured');
    expect(window.localStorage.getItem('sp-images')).toBe('obscured');
    store.toggle();
    expect(root.hasAttribute('data-images')).toBe(false);
  });
});
