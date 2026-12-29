import type { NavigationGuardReturn, RouteLocationNormalized } from 'vue-router';
import { useAuthStore } from '../api/auth.store';
import { ApiError } from '../api/http';
import { useSetupStore } from '../api/setup.store';

type GuardResult = Promise<Exclude<NavigationGuardReturn, void>>;

export async function requireAuthenticated(): GuardResult {
  try {
    const status = await useAuthStore().refresh();
    if (status.bootstrapRequired) {
      return '/bootstrap';
    }
    return status.authenticated || '/login';
  } catch {
    return '/login';
  }
}

export async function loginOnlyWhenLoggedOut(): GuardResult {
  try {
    const status = await useAuthStore().refresh();
    if (status.bootstrapRequired) {
      return '/bootstrap';
    }
    return status.authenticated ? '/' : true;
  } catch {
    return true;
  }
}

export async function bootstrapOnlyWhenRequired(): GuardResult {
  try {
    const status = await useAuthStore().refresh();
    if (status.bootstrapRequired) {
      return true;
    }
    return status.authenticated ? '/' : '/login';
  } catch {
    return true;
  }
}

/** Settings stay open during an incomplete setup, so that integrations can be repaired. */
export async function requireSetupComplete(to: RouteLocationNormalized): GuardResult {
  try {
    const status = await useSetupStore().refresh();
    const isSettings = to.path === '/settings' || to.path.startsWith('/settings/');
    return status.setupComplete || isSettings || '/setup';
  } catch (error) {
    return isUnauthorized(error) ? '/login' : '/setup';
  }
}

export async function setupOnlyWhenIncomplete(): GuardResult {
  try {
    const status = await useSetupStore().refresh();
    return status.setupComplete ? '/scenes' : true;
  } catch (error) {
    return isUnauthorized(error) ? '/login' : true;
  }
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}
