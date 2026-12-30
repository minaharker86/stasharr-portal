import '@fontsource-variable/inter';
import { createPinia } from 'pinia';
import PrimeVue from 'primevue/config';
import ConfirmationService from 'primevue/confirmationservice';
import ToastService from 'primevue/toastservice';
import { createApp } from 'vue';
import { createWebHistory } from 'vue-router';
import App from './App.vue';
import { createAppRouter } from './core/router';
import './styles.scss';
import { themePreset } from './theme';

createApp(App)
  .use(createPinia())
  .use(createAppRouter(createWebHistory()))
  .use(PrimeVue, {
    theme: { preset: themePreset, options: { darkModeSelector: "[data-theme='dark']" } },
  })
  .use(ToastService)
  .use(ConfirmationService)
  .mount('#app');
