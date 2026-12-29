import { createRouter, type Router, type RouterHistory } from 'vue-router';
import { useAuthStore } from '../api/auth.store';
import { onSessionExpired } from '../api/http';
import { routes } from './routes';

export function createAppRouter(history: RouterHistory): Router {
  const router = createRouter({
    history,
    routes,
    scrollBehavior: (_to, _from, savedPosition) => savedPosition ?? { top: 0 },
  });

  onSessionExpired(() => {
    useAuthStore().clear();
    if (router.currentRoute.value.path !== '/login') {
      void router.push('/login');
    }
  });

  return router;
}
