import type { AuthStatusResponse } from '../core/api/auth.types';
import type { StudioAutoRequest } from '../core/api/auto-request.types';
import type {
  SceneExplorerItem,
  ScenesFeedResponse,
  StudioDetails,
} from '../core/api/discover.types';
import type {
  RuntimeHealthResponse,
  RuntimeHealthServiceKey,
  RuntimeHealthServiceSummary,
} from '../core/api/runtime-health.types';
import type { IntegrationResponse, IntegrationType } from '../core/api/integrations.types';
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

export const buildScene = (overrides: Partial<SceneExplorerItem> = {}): SceneExplorerItem => ({
  id: 'scene-1',
  title: 'Scene Title',
  description: null,
  imageUrl: 'http://cdn.local/image.jpg',
  cardImageUrl: 'http://cdn.local/card.jpg',
  studioId: 'studio-1',
  studio: 'Studio One',
  studioImageUrl: 'http://cdn.local/studio.jpg',
  releaseDate: '2026-03-28',
  duration: null,
  type: 'SCENE',
  source: 'STASHDB',
  status: { state: 'NOT_REQUESTED' },
  requestable: true,
  ...overrides,
});

export const buildScenesFeed = (
  items: SceneExplorerItem[] = [buildScene()],
  overrides: Partial<ScenesFeedResponse> = {},
): ScenesFeedResponse => ({
  total: items.length,
  page: 1,
  perPage: 24,
  hasMore: false,
  items,
  ...overrides,
});

export const buildStudioDetails = (overrides: Partial<StudioDetails> = {}): StudioDetails => ({
  id: 'studio-1',
  name: 'Studio One',
  aliases: [],
  deleted: false,
  isFavorite: false,
  createdAt: null,
  updatedAt: null,
  imageUrl: null,
  images: [],
  urls: [],
  parentStudio: null,
  childStudios: [],
  ...overrides,
});

export const buildAutoRequest = (
  overrides: Partial<StudioAutoRequest> = {},
): StudioAutoRequest => ({
  enabled: false,
  maxPerDay: 5,
  requestedToday: 0,
  waiting: 0,
  retrying: 0,
  failed: 0,
  defaultsReady: true,
  ...overrides,
});

export const buildIntegration = (
  type: IntegrationType,
  overrides: Partial<IntegrationResponse> = {},
): IntegrationResponse => ({
  type,
  enabled: true,
  status: 'CONFIGURED',
  name: null,
  baseUrl: 'http://service.local',
  hasApiKey: true,
  lastHealthyAt: '2026-04-01T00:00:00.000Z',
  lastErrorAt: null,
  lastErrorMessage: null,
  ...overrides,
});

export const buildEmptyIntegration = (type: IntegrationType): IntegrationResponse =>
  buildIntegration(type, {
    status: 'NOT_CONFIGURED',
    baseUrl: null,
    hasApiKey: false,
    lastHealthyAt: null,
  });

export const HEALTH = { status: 'ok', database: 'ok', service: 'sp-api', version: '1.2.3' };
