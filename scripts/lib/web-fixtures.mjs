// Made-up API responses for scripts/web-screenshots.mjs. Every value is fixed, so two runs
// of the same build give the same pictures.
const DATE = '2026-03-20T12:00:00.000Z';
const STATES = [
  'NOT_REQUESTED',
  'REQUESTED',
  'DOWNLOADING',
  'IMPORT_PENDING',
  'AVAILABLE',
  'FAILED',
];

const image = (size, label) => `/__image/${size}/${encodeURIComponent(label)}`;
const list = (length, build) => Array.from({ length }, (_, index) => build(index + 1));
const feed = (items) => ({
  total: items.length,
  page: 1,
  perPage: 24,
  hasMore: false,
  items,
});

const scene = (index, state = STATES[(index - 1) % STATES.length]) => ({
  id: `scene-${index}`,
  title: index === 2 ? 'A much longer scene title that needs more than one line' : `Scene ${index}`,
  description: `Description of scene ${index}.`,
  imageUrl: index === 5 ? null : image('640x360', `Scene ${index}`),
  cardImageUrl: index === 5 ? null : image('640x360', `Scene ${index}`),
  studioId: `studio-${(index % 3) + 1}`,
  studio: `Studio ${(index % 3) + 1}`,
  studioImageUrl: index % 3 === 0 ? null : image('240x80', `Studio ${(index % 3) + 1}`),
  releaseDate: '2026-03-20',
  duration: 1500 + index * 60,
  type: 'SCENE',
  source: 'STASHDB',
  status: { state },
  requestable: state === 'NOT_REQUESTED',
});

const performer = (index) => ({
  id: `performer-${index}`,
  name: `Performer ${index}`,
  gender: ['FEMALE', 'MALE', 'NON_BINARY'][index % 3],
  sceneCount: index * 11,
  isFavorite: index % 4 === 1,
  imageUrl: index === 3 ? null : image('300x400', `P${index}`),
  cardImageUrl: index === 3 ? null : image('300x400', `P${index}`),
});

const studio = (index) => ({
  id: `studio-${index}`,
  name: `Studio ${index}`,
  isFavorite: index % 4 === 1,
  imageUrl: index === 3 ? null : image('240x80', `Studio ${index}`),
  parentStudio: index === 2 ? { id: 'studio-1', name: 'Studio 1' } : null,
  childStudios: index === 1 ? list(3, (n) => ({ id: `studio-${n + 1}`, name: `Studio ${n + 1}` })) : [],
  sceneCount: (index * 137) % 1500,
  autoRequest: index % 4 === 1,
});

const sceneDetails = {
  ...scene(1),
  images: [{ id: 'image-1', url: image('1280x720', 'Scene 1'), width: 1280, height: 720 }],
  imageUrl: image('1280x720', 'Scene 1'),
  studioIsFavorite: true,
  studioUrl: 'https://example.com/studio',
  tags: list(8, (n) => ({ id: `tag-${n}`, name: `Tag ${n}`, description: null })),
  performers: list(3, performer),
  sourceUrls: [{ url: 'https://example.com/scene-1', type: 'STUDIO' }],
  stash: { exists: false, hasMultipleCopies: false, copies: [] },
  whisparr: { exists: false, viewUrl: '' },
};

const performerDetails = {
  id: 'performer-1',
  name: 'Performer 1',
  disambiguation: null,
  aliases: ['Alias One', 'Alias Two'],
  gender: 'NON_BINARY',
  birthDate: '1990-01-01',
  deathDate: null,
  age: 36,
  ethnicity: null,
  country: 'US',
  eyeColor: 'BROWN',
  hairColor: 'BLACK',
  height: '170',
  cupSize: null,
  bandSize: null,
  waistSize: null,
  hipSize: null,
  breastType: null,
  careerStartYear: 2015,
  careerEndYear: null,
  deleted: false,
  mergedIds: [],
  mergedIntoId: null,
  isFavorite: true,
  createdAt: DATE,
  updatedAt: DATE,
  imageUrl: image('300x400', 'P1'),
  images: [{ id: 'image-1', url: image('300x400', 'P1'), width: 300, height: 400 }],
};

const studioDetails = (id) => ({
  id,
  name: `Studio ${id.split('-').at(-1)}`,
  aliases: ['Studio Alias'],
  deleted: false,
  isFavorite: true,
  createdAt: DATE,
  updatedAt: DATE,
  imageUrl: image('240x80', 'Studio'),
  images: [],
  urls: [
    {
      url: 'https://example.com',
      type: 'HOME',
      siteName: 'Example',
      siteUrl: 'https://example.com',
      siteIcon: null,
    },
  ],
  parentStudio: {
    id: 'studio-9',
    name: 'Studio 9',
    aliases: [],
    isFavorite: false,
    urls: [],
  },
  childStudios: list(3, (n) => ({
    id: `studio-${n + 1}`,
    name: `Studio ${n + 1}`,
    aliases: [],
    deleted: false,
    isFavorite: n === 1,
    createdAt: DATE,
    updatedAt: DATE,
    imageUrl: n === 2 ? null : image('240x80', `Studio ${n + 1}`),
  })),
});

const homeRail = (id, source, sortOrder, title, key) => ({
  id,
  key,
  kind: key ? 'BUILTIN' : 'CUSTOM',
  source,
  contentType: 'SCENES',
  title,
  subtitle: `Subtitle of ${title}`,
  enabled: true,
  sortOrder,
  editable: !key,
  deletable: !key,
  config: {
    sort: source === 'STASH' ? 'CREATED_AT' : 'DATE',
    direction: 'DESC',
    tagIds: [],
    tagNames: [],
    tagMode: null,
    studioIds: [],
    studioNames: [],
    limit: 16,
    ...(source === 'STASH'
      ? {
          titleQuery: null,
          favoritePerformersOnly: false,
          favoriteStudiosOnly: false,
          favoriteTagsOnly: false,
        }
      : { favorites: 'STUDIO' }),
  },
});

const integration = (type, configured) => ({
  type,
  enabled: configured,
  status: configured ? 'CONFIGURED' : 'NOT_CONFIGURED',
  name: configured ? `My ${type}` : null,
  baseUrl: configured ? `http://${type.toLowerCase()}.example.com` : null,
  hasApiKey: configured,
  lastHealthyAt: configured ? DATE : null,
  lastErrorAt: null,
  lastErrorMessage: null,
});

const health = (service, degraded = false) => ({
  service,
  status: degraded ? 'DEGRADED' : 'HEALTHY',
  degraded,
  consecutiveFailures: degraded ? 3 : 0,
  lastHealthyAt: DATE,
  lastFailureAt: degraded ? DATE : null,
  lastErrorMessage: degraded ? 'Connection refused' : null,
  degradedAt: degraded ? DATE : null,
});

const job = (jobName, status) => ({
  jobName,
  status,
  startedAt: DATE,
  finishedAt: DATE,
  leaseUntil: null,
  cursor: null,
  lastError: status === 'FAILED' ? 'Connection refused' : null,
  lastSuccessAt: DATE,
  lastDurationMs: 4200,
  processedCount: 120,
  updatedCount: 12,
  lastRunReason: 'schedule',
});

const stateBySceneFeed = (state, items) => (state === 'empty' ? [] : items);

/** Returns `{ status, body }`, or null when there is no fixture for the request. */
export function resolveFixture(method, path, state) {
  const ok = (body) => ({ status: 200, body });
  const setupComplete = state !== 'setup';

  if (state === 'error' && path === '/api/scenes') {
    return { status: 502, body: { message: 'Catalog provider is unavailable.' } };
  }

  switch (`${method} ${path}`) {
    case 'GET /api/auth/status':
      return ok({
        bootstrapRequired: state === 'bootstrap',
        authenticated: state !== 'bootstrap' && state !== 'logged-out',
        username: state === 'bootstrap' || state === 'logged-out' ? null : 'admin',
      });
    case 'GET /api/setup/status':
      return ok({
        setupComplete,
        required: { stash: true, catalog: setupComplete, whisparr: setupComplete },
        catalogProvider: setupComplete ? 'STASHDB' : null,
      });
    case 'GET /api/v1/status':
      return ok({ status: 'ok', database: 'ok', service: 'sp-api', version: '0.0.0-dev' });
    case 'GET /api/health/runtime':
    case 'POST /api/health/runtime/refresh':
      return ok({
        degraded: state === 'degraded',
        failureThreshold: 3,
        services: {
          catalog: health('CATALOG', state === 'degraded'),
          stash: health('STASH'),
          whisparr: health('WHISPARR'),
        },
      });
    case 'GET /api/integrations':
      return ok([
        integration('STASH', true),
        integration('WHISPARR', setupComplete),
        integration('STASHDB', setupComplete),
        integration('FANSDB', false),
      ]);
    case 'GET /api/indexing/status':
      return ok({
        totals: {
          indexedScenes: 1200,
          acquisitionTrackedScenes: 34,
          metadataBacklogScenes: 5,
          metadataHydration: { pending: 4, retryable: 1 },
        },
        freshness: {
          indexStatusMaxAgeMs: 900000,
          requestRowsFresh: true,
          whisparrMoviesFresh: true,
          stashAvailabilityFresh: true,
          canResolveUnknownScenesAsNotRequested: true,
          lastIndexWriteAt: DATE,
          acquisitionCountsSource: 'index',
        },
        jobs: [
          job('scene-index-request-rows', 'SUCCEEDED'),
          job('scene-index-whisparr-movies', 'SUCCEEDED'),
          job('scene-index-stash-availability', 'FAILED'),
        ],
      });
    case 'GET /api/home/rails':
      return ok([
        homeRail('rail-1', 'STASHDB', 0, 'Favorite Studios', 'FAVORITE_STUDIOS'),
        homeRail('rail-2', 'STASH', 1, 'Recently Added', 'RECENTLY_ADDED_LIBRARY'),
        homeRail('rail-3', 'STASHDB', 2, 'Custom Rail', null),
      ]);
    case 'GET /api/scenes':
      return ok(feed(stateBySceneFeed(state, list(12, (n) => scene(n)))));
    case 'GET /api/scenes/tags':
      return ok(
        list(3, (n) => ({ id: `tag-${n}`, name: `Tag ${n}`, description: null, aliases: [] })),
      );
    case 'GET /api/library/scenes':
      return ok({
        ...feed(
          list(12, (n) => ({
            ...scene(n),
            activeCatalogSceneId: `scene-${n}`,
            performerNames: ['Performer 1', 'Performer 2'],
            localCreatedAt: DATE,
            source: 'STASH',
            viewUrl: `http://stash.example.com/scenes/${n}`,
          })),
        ),
        latestSyncAt: DATE,
      });
    case 'GET /api/acquisition/scenes': {
      const states = ['REQUESTED', 'DOWNLOADING', 'IMPORT_PENDING', 'FAILED'];
      return ok({
        ...feed(
          list(8, (n) => {
            const lifecycle = states[(n - 1) % states.length];
            return {
              ...scene(n, lifecycle),
              queueStatus: lifecycle === 'DOWNLOADING' ? 'downloading' : null,
              queueState: null,
              errorMessage: lifecycle === 'FAILED' ? 'Import failed' : null,
              whisparrViewUrl: `http://whisparr.example.com/movie/${n}`,
            };
          }),
        ),
        countsByLifecycle: { REQUESTED: 2, DOWNLOADING: 2, IMPORT_PENDING: 2, FAILED: 2 },
      });
    }
    case 'GET /api/performers':
      return ok(feed(list(12, performer)));
    case 'GET /api/performers/studios':
      return ok(list(2, (n) => ({ id: `studio-${n}`, name: `Studio ${n}`, childStudios: [] })));
    case 'GET /api/auto-requests/defaults':
      return ok({
        defaults: { rootFolderPath: '/data', qualityProfileId: 1 },
        rootFolders: [{ id: 1, path: '/data', accessible: true }],
        qualityProfiles: [{ id: 1, name: 'HD-1080p' }],
      });
    case 'GET /api/studios':
      return ok({ ...feed(list(12, studio)), sceneCountsReady: true });
  }

  if (method !== 'GET') {
    return null;
  }
  if (/^\/api\/home\/rails\/[^/]+\/items$/.test(path)) {
    return ok({ items: list(8, (n) => ({ ...scene(n), viewUrl: null })), message: null });
  }
  if (/^\/api\/requests\/[^/]+\/options$/.test(path)) {
    return ok({
      scene: { stashId: 'scene-1', title: 'Scene 1', studio: 'Studio 2' },
      defaults: { monitored: true, searchForMovie: true },
      rootFolders: [{ id: 1, path: '/data', accessible: true }],
      qualityProfiles: [{ id: 1, name: 'HD-1080p' }],
      tags: [{ id: 1, label: 'stasharr' }],
    });
  }
  if (/^\/api\/performers\/[^/]+\/scenes$/.test(path)) {
    return ok(feed(list(8, (n) => scene(n))));
  }
  if (/^\/api\/performers\/[^/]+$/.test(path)) {
    return ok(performerDetails);
  }
  if (/^\/api\/scenes\/[^/]+$/.test(path)) {
    return ok(sceneDetails);
  }
  if (/^\/api\/studios\/[^/]+\/auto-request$/.test(path)) {
    return ok({
      enabled: true,
      maxPerDay: 5,
      requestedToday: 2,
      waiting: 7,
      retrying: 1,
      failed: 0,
      defaultsReady: true,
    });
  }
  if (/^\/api\/studios\/[^/]+$/.test(path)) {
    return ok(studioDetails(path.split('/').at(-1)));
  }
  return null;
}
