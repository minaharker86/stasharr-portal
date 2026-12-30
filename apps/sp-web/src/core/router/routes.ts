import type { RouteRecordRaw } from 'vue-router';
import {
  bootstrapOnlyWhenRequired,
  loginOnlyWhenLoggedOut,
  requireAuthenticated,
  requireSetupComplete,
  setupOnlyWhenIncomplete,
} from './guards';

export const routes: RouteRecordRaw[] = [
  {
    path: '/bootstrap',
    component: () => import('../../features/auth/BootstrapPage.vue'),
    beforeEnter: bootstrapOnlyWhenRequired,
  },
  {
    path: '/login',
    component: () => import('../../features/auth/LoginPage.vue'),
    beforeEnter: loginOnlyWhenLoggedOut,
  },
  {
    path: '/setup',
    component: () => import('../../features/setup/SetupPage.vue'),
    beforeEnter: [requireAuthenticated, setupOnlyWhenIncomplete],
  },
  {
    path: '/',
    component: () => import('../../layouts/AppShellLayout.vue'),
    beforeEnter: [requireAuthenticated, requireSetupComplete],
    children: [
      { path: '', redirect: '/home' },
      { path: 'home', component: () => import('../../features/home/HomePage.vue') },
      {
        path: 'scene/:stashId',
        component: () => import('../../features/scene/ScenePage.vue'),
        props: true,
      },
      { path: 'scenes', component: () => import('../../features/scenes/ScenesPage.vue') },
      {
        path: 'acquisition',
        component: () => import('../../features/acquisition/AcquisitionPage.vue'),
      },
      {
        path: 'library',
        component: () => import('../../features/library/LibraryPage.vue'),
      },
      {
        path: 'performers',
        component: () => import('../../features/performers/PerformersPage.vue'),
      },
      {
        path: 'studios',
        component: () => import('../../features/studios/StudiosPage.vue'),
      },
      {
        path: 'performer/:performerId',
        component: () => import('../../features/performer/PerformerPage.vue'),
        props: true,
      },
      {
        path: 'studio/:studioId',
        component: () => import('../../features/studio/StudioPage.vue'),
        props: true,
      },
      {
        path: 'settings',
        component: () => import('../../features/settings/SettingsPage.vue'),
        children: [
          { path: '', component: () => import('../../features/settings/OverviewPage.vue') },
          {
            path: 'integrations',
            component: () => import('../../features/settings/IntegrationsPage.vue'),
          },
          { path: 'indexing', component: () => import('../../features/settings/IndexingPage.vue') },
          { path: 'account', component: () => import('../../features/settings/AccountPage.vue') },
          { path: 'about', component: () => import('../../features/settings/AboutPage.vue') },
        ],
      },
    ],
  },
  { path: '/:unknown(.*)*', redirect: '/' },
];
