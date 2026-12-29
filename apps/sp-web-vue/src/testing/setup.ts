import { enableAutoUnmount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { stubIntersectionObserver } from './intersection-observer';
import { stubMatchMedia } from './match-media';

enableAutoUnmount(afterEach);

beforeEach(() => {
  setActivePinia(createPinia());
  window.localStorage.clear();
  stubMatchMedia();
  stubIntersectionObserver();
  // jsdom cannot scroll.
  vi.stubGlobal('scrollTo', vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
});
