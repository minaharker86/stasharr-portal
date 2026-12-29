import type { AuthStatusResponse } from '../core/api/auth.types';
import type {
  RuntimeHealthResponse,
  RuntimeHealthServiceKey,
  RuntimeHealthServiceSummary,
} from '../core/api/runtime-health.types';
import type { SetupStatusResponse } from '../core/api/setup.types';

export const SIGNED_IN: AuthStatusResponse = {
  bootstrapRequired: false,
  authenticated: true,
  username: 'admin',
};
export const SIGNED_OUT: AuthStatusResponse = {
  bootstrapRequired: false,
  authenticated: false,
  username: null,
};
export const NO_ADMIN: AuthStatusResponse = { ...SIGNED_OUT, bootstrapRequired: true };

export function buildSetupStatus(
  required: Partial<SetupStatusResponse['required']> = {},
): SetupStatusResponse {
  const services = { stash: true, catalog: true, whisparr: true, ...required };
  return {
    setupComplete: Object.values(services).every(Boolean),
    required: services,
    catalogProvider: 'STASHDB',
  };
}

export function buildRuntimeHealth(...degraded: RuntimeHealthServiceKey[]): RuntimeHealthResponse {
  const service = (key: RuntimeHealthServiceKey): RuntimeHealthServiceSummary => ({
    service: key,
    status: degraded.includes(key) ? 'DEGRADED' : 'HEALTHY',
    degraded: degraded.includes(key),
    consecutiveFailures: degraded.includes(key) ? 3 : 0,
    lastHealthyAt: null,
    lastFailureAt: null,
    lastErrorMessage: null,
    degradedAt: null,
  });
  return {
    degraded: degraded.length > 0,
    failureThreshold: 3,
    services: {
      catalog: service('CATALOG'),
      stash: service('STASH'),
      whisparr: service('WHISPARR'),
    },
  };
}

/** Answers for the requests that every signed-in page makes. */
export const signedInRoutes = (): Record<string, unknown> => ({
  'GET /api/auth/status': SIGNED_IN,
  'GET /api/setup/status': buildSetupStatus(),
  'POST /api/health/runtime/refresh': buildRuntimeHealth(),
});
