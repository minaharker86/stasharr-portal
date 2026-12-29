import { enableAutoUnmount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { stubMatchMedia } from './match-media';

enableAutoUnmount(afterEach);

beforeEach(() => {
  setActivePinia(createPinia());
  window.localStorage.clear();
  stubMatchMedia();
  // jsdom cannot scroll.
  vi.stubGlobal('scrollTo', vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
});
