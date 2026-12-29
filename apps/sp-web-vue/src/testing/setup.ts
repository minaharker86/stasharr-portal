import { enableAutoUnmount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { stubIntersectionObserver } from './intersection-observer';
import { stubMatchMedia } from './match-media';
import { stubResizeObserver } from './resize-observer';

enableAutoUnmount(afterEach);

beforeEach(() => {
  setActivePinia(createPinia());
  window.localStorage.clear();
  stubMatchMedia();
  stubIntersectionObserver();
  stubResizeObserver();
  // jsdom cannot scroll.
  vi.stubGlobal('scrollTo', vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
});
