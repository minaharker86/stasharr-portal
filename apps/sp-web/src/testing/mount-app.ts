import { flushPromises, mount } from '@vue/test-utils';
import { getActivePinia } from 'pinia';
import PrimeVue from 'primevue/config';
import ConfirmationService from 'primevue/confirmationservice';
import ToastService from 'primevue/toastservice';
import { createMemoryHistory } from 'vue-router';
import App from '../App.vue';
import { createAppRouter } from '../core/router';

/** Opens the whole app at a path. Use it with `stubApi`. */
export async function mountApp(path: string) {
  const router = createAppRouter(createMemoryHistory());
  await router.push(path);
  const wrapper = mount(App, {
    attachTo: document.body,
    global: {
      plugins: [getActivePinia()!, router, PrimeVue, ToastService, ConfirmationService],
    },
  });
  await flushPromises();
  return { wrapper, router };
}
