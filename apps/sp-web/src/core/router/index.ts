import { createRouter, type Router, type RouterHistory } from 'vue-router';
import { useAuthStore } from '../api/auth.store';
import { onSessionExpired } from '../api/http';
import { routes } from './routes';

export function createAppRouter(history: RouterHistory): Router {
  const router = createRouter({
    history,
    routes,
    // Changing a filter only changes the query, and must not move the page.
    scrollBehavior: (to, from, savedPosition) =>
      savedPosition ?? (to.path === from.path ? false : { top: 0 }),
  });

  onSessionExpired(() => {
    useAuthStore().clear();
    if (router.currentRoute.value.path !== '/login') {
      void router.push('/login');
    }
  });

  return router;
}
