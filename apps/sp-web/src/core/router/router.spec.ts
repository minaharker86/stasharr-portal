import { flushPromises } from '@vue/test-utils';
import { createMemoryHistory, type RouteLocationNormalizedLoaded } from 'vue-router';
import { createAppRouter } from '.';
import { reply, stubApi } from '../../testing/api';
import { NO_ADMIN, SIGNED_IN, SIGNED_OUT, buildSetupStatus } from '../../testing/fixtures';
import { useAuthStore } from '../api/auth.store';
import { http } from '../api/http';

const COMPLETE = buildSetupStatus();
const INCOMPLETE = buildSetupStatus({ whisparr: false });

describe('router', () => {
  async function open(path: string, auth: unknown, setup: unknown = COMPLETE) {
    stubApi({
      'GET /api/auth/status': auth,
      'GET /api/setup/status': setup,
      'GET /api/things': reply(401),
    });
    const router = createAppRouter(createMemoryHistory());
    await router.push(path);
    return router;
  }

  it.each([
    // Path, session, setup, result.
    ['/scenes', NO_ADMIN, COMPLETE, '/bootstrap'],
    ['/scenes', SIGNED_OUT, COMPLETE, '/login'],
    ['/scenes', reply(500), COMPLETE, '/login'],
    ['/scenes?sort=TITLE', SIGNED_IN, COMPLETE, '/scenes?sort=TITLE'],
    ['/scenes', SIGNED_IN, INCOMPLETE, '/setup'],
    ['/settings', SIGNED_IN, INCOMPLETE, '/settings'],
    ['/settings/integrations', SIGNED_IN, INCOMPLETE, '/settings/integrations'],
    ['/login', SIGNED_OUT, COMPLETE, '/login'],
    ['/login', NO_ADMIN, COMPLETE, '/bootstrap'],
    ['/login', SIGNED_IN, COMPLETE, '/home'],
    ['/login', reply(500), COMPLETE, '/login'],
    ['/bootstrap', NO_ADMIN, COMPLETE, '/bootstrap'],
    ['/bootstrap', SIGNED_OUT, COMPLETE, '/login'],
    ['/bootstrap', SIGNED_IN, COMPLETE, '/home'],
    ['/setup', SIGNED_OUT, INCOMPLETE, '/login'],
    ['/setup', SIGNED_IN, INCOMPLETE, '/setup'],
    ['/setup', SIGNED_IN, COMPLETE, '/scenes'],
    ['/setup', SIGNED_IN, reply(500), '/setup'],
    ['/', SIGNED_IN, COMPLETE, '/home'],
    ['/unknown/page', SIGNED_IN, COMPLETE, '/home'],
  ])('opens %s with %j and %j at %4$s', async (path, auth, setup, expected) => {
    const router = await open(path, auth, setup);
    expect(router.currentRoute.value.fullPath).toBe(expected);
  });

  it.each([
    '/home',
    '/scene/abc',
    '/scenes',
    '/acquisition',
    '/library',
    '/performers',
    '/studios',
    '/performer/abc',
    '/studio/abc',
    '/settings',
    '/settings/integrations',
    '/settings/indexing',
    '/settings/account',
    '/settings/about',
  ])('has the route %s', async (path) => {
    const router = await open(path, SIGNED_IN);
    expect(router.currentRoute.value.path).toBe(path);
  });

  it('scrolls to the top on another page, but not when a filter changes', async () => {
    const { scrollBehavior } = createAppRouter(createMemoryHistory()).options;
    const router = await open('/scenes', SIGNED_IN);
    const scenes = router.currentRoute.value as RouteLocationNormalizedLoaded;
    const filtered = { ...scenes, query: { sort: 'TITLE' } };
    const library = { ...scenes, path: '/library' };
    expect(scrollBehavior!(filtered, scenes, null)).toBe(false);
    expect(scrollBehavior!(library, scenes, null)).toEqual({ top: 0 });
    expect(scrollBehavior!(scenes, library, { left: 0, top: 50 })).toEqual({ left: 0, top: 50 });
  });

  it('returns to the login page when the session expires', async () => {
    const router = await open('/scenes', SIGNED_IN);
    stubApi({ 'GET /api/things': reply(401), 'GET /api/auth/status': SIGNED_OUT });
    await expect(http.get('/api/things')).rejects.toThrow();
    expect(useAuthStore().status).toBeNull();
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/login'));
    await flushPromises();
  });
});
