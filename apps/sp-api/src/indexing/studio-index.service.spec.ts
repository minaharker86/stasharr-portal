import { SyncJobStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CatalogProviderService,
  type ConfiguredCatalogProvider,
} from '../providers/catalog/catalog-provider.service';
import { StashdbAdapter } from '../providers/stashdb/stashdb.adapter';
import {
  StudioIndexService,
  type StudioIndexQuery,
} from './studio-index.service';
import { SyncStateService } from './sync-state.service';

const PROVIDER: ConfiguredCatalogProvider = {
  integrationType: 'STASHDB',
  providerKey: 'STASHDB',
  label: 'StashDB',
  baseUrl: 'http://stashdb.local/graphql',
  apiKey: 'key',
};
const JOB = 'studio-index-stashdb';
const HOUR = 60 * 60_000;

const buildStudios = (start: number, count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `studio-${start + index}`,
    name: ` Studio ${start + index}`,
    isFavorite: false,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: null,
    imageUrl: null,
    parentStudio: null,
    childStudios: [],
  }));

describe('StudioIndexService', () => {
  const studioIndex = {
    upsert: jest.fn((args: unknown) => args),
    deleteMany: jest.fn(),
    updateMany: jest.fn(),
    count: jest.fn(),
    findMany: jest.fn(),
  };
  const syncState = { findUnique: jest.fn() };
  const transaction = jest.fn((items: unknown[]) => Promise.all(items));
  const getProvider = jest.fn();
  const getStudiosFeed = jest.fn();
  const getStudioSceneCounts = jest.fn();
  const extendLease = jest.fn();
  let cursor: string;
  const runWithLease = jest.fn(
    async (
      config: { onSuccess: (result: unknown) => { cursor: string } },
      handler: () => Promise<unknown>,
    ) => {
      const result = await handler();
      cursor = config.onSuccess(result).cursor;
      return result;
    },
  );

  const service = new StudioIndexService(
    {
      studioIndex,
      syncState,
      $transaction: transaction,
    } as unknown as PrismaService,
    {
      getConfiguredCatalogProviderOrNull: getProvider,
    } as unknown as CatalogProviderService,
    { getStudiosFeed, getStudioSceneCounts } as unknown as StashdbAdapter,
    { runWithLease, extendLease } as unknown as SyncStateService,
  );

  const serve = (total: number | ((page: number) => number), size = 100) =>
    getStudiosFeed.mockImplementation(({ page }: { page: number }) => {
      const count = typeof total === 'number' ? total : total(page);
      const start = (page - 1) * 100;
      return Promise.resolve({
        total: count,
        studios: buildStudios(
          start,
          Math.max(0, Math.min(size, count - start)),
        ),
      });
    });

  async function sync() {
    const result = service.syncIfDue();
    // Handled by the test, but only after the timers have run.
    result.catch(() => undefined);
    await jest.runAllTimersAsync();
    return result;
  }

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    getProvider.mockResolvedValue(PROVIDER);
    syncState.findUnique.mockResolvedValue(null);
    getStudioSceneCounts.mockImplementation((ids: string[]) =>
      Promise.resolve(new Map(ids.map((id, index) => [id, index]))),
    );
  });

  afterEach(() => jest.useRealTimers());

  it('saves every page with its counts and removes studios that are gone', async () => {
    serve(150);
    await expect(sync()).resolves.toEqual({
      processedCount: 150,
      updatedCount: 150,
    });

    expect(getStudiosFeed).toHaveBeenCalledTimes(2);
    expect(getStudioSceneCounts).toHaveBeenCalledTimes(2);
    expect(extendLease).toHaveBeenCalledTimes(1);
    expect(studioIndex.upsert).toHaveBeenCalledTimes(150);
    expect(studioIndex.upsert.mock.calls[1][0]).toMatchObject({
      where: { providerKey_id: { providerKey: 'STASHDB', id: 'studio-1' } },
      create: { sortName: 'studio 1', sceneCount: 1, catalogUpdatedAt: null },
    });
    expect(studioIndex.deleteMany).toHaveBeenCalledTimes(1);
  });

  it('removes nothing when the catalog changed during the sync', async () => {
    serve((page) => (page === 1 ? 151 : 150));
    await sync();
    expect(studioIndex.deleteMany).not.toHaveBeenCalled();
  });

  it.each([
    ['has no studios', 0, 100],
    ['has smaller pages', 150, 40],
  ])('fails when the catalog %s', async (_, total, size) => {
    serve(total, size);
    await expect(sync()).rejects.toThrow('The catalog returned');
    expect(studioIndex.deleteMany).not.toHaveBeenCalled();
  });

  it('keeps a favorite that changed while its page was loading', async () => {
    serve(1);
    getStudioSceneCounts.mockImplementation(async () => {
      await service.setFavorite('STASHDB', 'studio-0', true);
      return new Map([['studio-0', 3]]);
    });
    await sync();
    expect(studioIndex.upsert.mock.calls[0][0]).toMatchObject({
      update: { isFavorite: true },
    });
  });

  it('does not fail when the index cannot save a favorite', async () => {
    studioIndex.updateMany.mockRejectedValueOnce(new Error('No database'));
    await expect(
      service.setFavorite('STASHDB', 'studio-0', true),
    ).resolves.toBeUndefined();
  });

  it('does nothing without a catalog', async () => {
    getProvider.mockResolvedValue(null);
    await expect(sync()).resolves.toBeNull();
    expect(runWithLease).not.toHaveBeenCalled();
  });

  describe('after a sync', () => {
    beforeEach(async () => {
      serve(1);
      await sync();
      runWithLease.mockClear();
    });

    const finished = (hoursAgo: number, overrides: object = {}) => {
      const date = new Date(Date.now() - hoursAgo * HOUR);
      return {
        jobName: JOB,
        status: SyncJobStatus.SUCCEEDED,
        lastSuccessAt: date,
        finishedAt: date,
        cursor,
        ...overrides,
      };
    };
    const failed = { status: SyncJobStatus.FAILED, lastSuccessAt: null };

    it.each([
      ['waits for a day', 23, {}, false],
      ['runs after a day', 24, {}, true],
      ['runs for another account', 1, { cursor: 'other' }, true],
      ['waits after a failure', 0.5, failed, false],
      ['tries again an hour after a failure', 1, failed, true],
    ])('%s', async (_, hoursAgo, overrides, runs) => {
      syncState.findUnique.mockResolvedValue(finished(hoursAgo, overrides));
      await sync();
      expect(runWithLease).toHaveBeenCalledTimes(runs ? 1 : 0);
    });

    const query: StudioIndexQuery = {
      page: 2,
      perPage: 24,
      name: ' Foo ',
      sort: 'UPDATED_AT',
      direction: 'DESC',
      favoritesOnly: true,
      hideEmpty: true,
      ids: ['studio-1'],
    };

    it('has no studios for another account', async () => {
      syncState.findUnique.mockResolvedValue(finished(1));
      await expect(
        service.findStudios({ ...PROVIDER, apiKey: 'other' }, query),
      ).resolves.toBeNull();
    });

    it('filters and sorts the studios, also while a later sync fails', async () => {
      syncState.findUnique.mockResolvedValue(
        finished(1, { status: SyncJobStatus.FAILED }),
      );
      studioIndex.count.mockResolvedValue(25);
      studioIndex.findMany.mockResolvedValue([]);
      await expect(service.findStudios(PROVIDER, query)).resolves.toEqual({
        total: 25,
        studios: [],
      });
      expect(studioIndex.findMany).toHaveBeenCalledWith({
        where: {
          providerKey: 'STASHDB',
          sortName: { contains: 'foo' },
          isFavorite: true,
          sceneCount: { gt: 0 },
          id: { in: ['studio-1'] },
        },
        orderBy: [
          { catalogUpdatedAt: { sort: 'desc', nulls: 'last' } },
          { id: 'desc' },
        ],
        skip: 24,
        take: 24,
      });
    });
  });
});
