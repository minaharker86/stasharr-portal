import { config, flushPromises, type VueWrapper } from '@vue/test-utils';
import type MultiSelect from 'primevue/multiselect';
import Select from 'primevue/select';
import { stubApi } from './api';
import { signedInRoutes } from './fixtures';
import { mountApp } from './mount-app';

/** Waits for pages that load on demand and for the API. */
export async function settle(): Promise<void> {
  await flushPromises();
  await vi.dynamicImportSettled();
  await flushPromises();
}

/** Opens a page of the app for someone who is signed in. */
export async function openPage(path: string, routes: Record<string, unknown> = {}) {
  const api = stubApi({ ...signedInRoutes(), ...routes });
  const page = await mountApp(path);
  await settle();
  const { router } = page;
  return { api, ...page, url: () => router.currentRoute.value.fullPath };
}

/** Finds a PrimeVue field by the id of its label. */
export function field(
  wrapper: VueWrapper,
  type: typeof MultiSelect | typeof Select,
  labelId: string,
) {
  const found = wrapper
    .findAllComponents(type as typeof Select)
    .find((select) => select.html().includes(`aria-labelledby="${labelId}"`));
  expect(found, labelId).toBeDefined();
  return found!;
}

/** The short messages that the app has shown in the corner. */
export const toasts = (): string[] =>
  Array.from(document.querySelectorAll('.p-toast-summary'), (toast) => toast.textContent ?? '');

export const byTestId = (id: string) => `[data-testid="${id}"]`;

/**
 * Runs animations as in a browser, until the end of the test. The dialogs of PrimeVue only
 * react to the keyboard after their opening animation has started.
 */
export function useRealTransitions(): void {
  const { transition } = config.global.stubs;
  config.global.stubs.transition = false;
  onTestFinished(() => {
    config.global.stubs.transition = transition!;
  });
}

export function pressEscape(): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
}
