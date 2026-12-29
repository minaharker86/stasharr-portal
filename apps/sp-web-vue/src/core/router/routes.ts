import type { RouteRecordRaw } from 'vue-router';
import {
  bootstrapOnlyWhenRequired,
  loginOnlyWhenLoggedOut,
  requireAuthenticated,
  requireSetupComplete,
  setupOnlyWhenIncomplete,
} from './guards';

/** Stands in for pages that only exist in the Angular app so far. */
const pendingPage = () => import('../../pages/PendingPage.vue');

export const routes: RouteRecordRaw[] = [
  { path: '/bootstrap', component: pendingPage, beforeEnter: bootstrapOnlyWhenRequired },
  {
    path: '/login',
    component: () => import('../../features/auth/LoginPage.vue'),
    beforeEnter: loginOnlyWhenLoggedOut,
  },
  {
    path: '/setup',
    component: pendingPage,
    beforeEnter: [requireAuthenticated, setupOnlyWhenIncomplete],
  },
  {
    path: '/',
    component: () => import('../../layouts/AppShellLayout.vue'),
    beforeEnter: [requireAuthenticated, requireSetupComplete],
    children: [
      { path: '', redirect: '/home' },
      { path: 'home', component: pendingPage },
      { path: 'scene/:stashId', component: pendingPage },
      { path: 'scenes', component: () => import('../../features/scenes/ScenesPage.vue') },
      { path: 'acquisition', component: pendingPage },
      { path: 'library', component: pendingPage },
      { path: 'performers', component: pendingPage },
      { path: 'studios', component: pendingPage },
      { path: 'performer/:performerId', component: pendingPage },
      { path: 'studio/:studioId', component: pendingPage },
      { path: 'settings', component: pendingPage },
      { path: 'settings/integrations', component: pendingPage },
      { path: 'settings/indexing', component: pendingPage },
      { path: 'settings/account', component: pendingPage },
      { path: 'settings/about', component: pendingPage },
    ],
  },
  { path: '/:unknown(.*)*', redirect: '/' },
];
