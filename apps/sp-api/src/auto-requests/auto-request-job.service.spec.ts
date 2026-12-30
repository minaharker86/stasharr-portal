import { NotFoundException } from '@nestjs/common';
import { SyncStateService } from '../indexing/sync-state.service';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogProviderService } from '../providers/catalog/catalog-provider.service';
import { StashdbAdapter } from '../providers/stashdb/stashdb.adapter';
import {
  WhisparrAdapter,
  WhisparrRefusedException,
} from '../providers/whisparr/whisparr.adapter';
import {
  RequestsService,
  SceneIncompleteException,
} from '../requests/requests.service';
import { AutoRequestJobService } from './auto-request-job.service';
import { AutoRequestsService } from './auto-requests.service';

type Row = Record<string, unknown>;

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const ENABLED_AT = new Date(2026, 5, 1, 12);
const at = (ms: number) => new Date(ENABLED_AT.getTime() + ms);

/** Supports only the conditions that the job uses. */
function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, wanted]) => {
    const value = row[key];
    if (key === 'OR') {
      return (wanted as Row[]).some((option) => matches(row, option));
    }
    if (key === 'studio') {
      return true;
    }
    if (wanted instanceof Date) {
      return (value as Date | null)?.getTime() === wanted.getTime();
    }
    if (wanted && typeof wanted === 'object') {
      const { lte, gte } = wanted as { lte?: Date; gte?: Date };
      return (
        value instanceof Date &&
        (!lte || value <= lte) &&
        (!gte || value >= gte)
      );
    }
    return value === wanted;
  });
}

describe('AutoRequestJobService', () => {
  let studios: Row[];
  let scenes: Row[];
  let catalog: Record<
    string,
    { id: string; createdAt: Date; releaseDate: string | null }[]
  >;
  let knownIds: Set<string>;
  let finishedAt: Date | null;
  const submit = jest.fn();
  const getNewest = jest.fn();
  const getExcludedIds = jest.fn();
  const getDefaults = jest.fn();

  const updateMany =
    (rows: () => Row[]) =>
    ({ where, data }: { where: Row; data: Row }) => {
      const found = rows().filter((row) => matches(row, where));
      found.forEach((row) => Object.assign(row, data));
      return Promise.resolve({ count: found.length });
    };
  const countKnown = ({ where }: { where: Record<string, string> }) =>
    Promise.resolve(knownIds.has(Object.values(where)[0]) ? 1 : 0);
  const newScene = (data: Row): Row => ({
    status: 'PENDING',
    attemptedAt: null,
    nextAttemptAt: null,
    requestedAt: null,
    lastError: null,
    createdAt: new Date(),
    ...data,
  });

  const prisma = {
    syncState: { findUnique: () => Promise.resolve({ finishedAt }) },
    request: { count: countKnown },
    librarySceneIndex: { count: () => Promise.resolve(0) },
    studioAutoRequest: {
      findMany: ({ where }: { where: Row }) =>
        Promise.resolve(
          studios
            .filter((row) => matches(row, where))
            .map((row) => ({ ...row })),
        ),
      findUnique: ({
        where,
      }: {
        where: { providerKey_studioId: { studioId: string } };
      }) =>
        Promise.resolve(
          studios.find(
            ({ studioId }) => studioId === where.providerKey_studioId.studioId,
          ) ?? null,
        ),
      updateMany: updateMany(() => studios),
    },
    autoRequestScene: {
      count: ({ where }: { where: Row }) =>
        Promise.resolve(scenes.filter((row) => matches(row, where)).length),
      findFirst: ({ where }: { where: Row }) => {
        const [first] = scenes
          .filter((row) => matches(row, where))
          .sort((a, b) => +a.catalogCreatedAt! - +b.catalogCreatedAt!);
        return Promise.resolve(first ? { ...first } : null);
      },
      updateMany: updateMany(() => scenes),
      createMany: ({ data }: { data: Row[] }) => {
        const added = data.filter(
          ({ sceneId }) => !scenes.some((row) => row.sceneId === sceneId),
        );
        scenes.push(...added.map(newScene));
        return Promise.resolve({ count: added.length });
      },
      upsert: ({
        where,
        create,
        update,
      }: {
        where: { providerKey_sceneId: { sceneId: string } };
        create: Row;
        update: Row;
      }) => {
        const row = scenes.find(
          ({ sceneId }) => sceneId === where.providerKey_sceneId.sceneId,
        );
        if (row) {
          Object.assign(row, update);
        } else {
          scenes.push(newScene(create));
        }
        return Promise.resolve();
      },
    },
    $transaction: (work: (tx: unknown) => unknown) => work(prisma),
  };

  const settings = new AutoRequestsService(
    prisma as unknown as PrismaService,
    {} as CatalogProviderService,
    {} as WhisparrAdapter,
    {} as RequestsService,
  );
  settings.getDefaults = getDefaults;

  const service = new AutoRequestJobService(
    prisma as unknown as PrismaService,
    {
      getConfiguredCatalogProviderOrNull: () =>
        Promise.resolve({ providerKey: 'STASHDB', baseUrl: 'x', apiKey: null }),
    } as unknown as CatalogProviderService,
    { getNewestStudioScenes: getNewest } as unknown as StashdbAdapter,
    { getExcludedIds } as unknown as WhisparrAdapter,
    {
      submitSceneRequest: submit,
      getWhisparrConfig: () => Promise.resolve({ baseUrl: 'w', apiKey: null }),
    } as unknown as RequestsService,
    {
      runWithLease: (_: unknown, handler: () => unknown) => handler(),
      extendLease: () => Promise.resolve(),
    } as unknown as SyncStateService,
    settings,
  );

  const addStudio = (studioId: string, maxPerDay = 5) =>
    studios.push({
      providerKey: 'STASHDB',
      studioId,
      enabled: true,
      maxPerDay,
      enabledAt: ENABLED_AT,
      discoveredUntil: ENABLED_AT,
    });
  const release = (
    id: string,
    createdAt: Date,
    releaseDate: string | null = '2026-06-01',
    studioId = 'studio-1',
  ) =>
    (catalog[studioId] ??= []).unshift({
      id,
      createdAt,
      releaseDate,
    });
  const requested = () => submit.mock.calls.map(([id]) => id as string);
  const scene = (id: string) => scenes.find(({ sceneId }) => sceneId === id);

  beforeEach(() => {
    jest.useFakeTimers({ now: at(2 * HOUR) });
    jest.resetAllMocks();
    studios = [];
    scenes = [];
    catalog = {};
    knownIds = new Set();
    finishedAt = null;
    addStudio('studio-1');
    getDefaults.mockResolvedValue({
      rootFolderPath: '/data',
      qualityProfileId: 1,
    });
    getExcludedIds.mockResolvedValue(new Set());
    submit.mockResolvedValue({ alreadyExists: false });
    getNewest.mockImplementation(
      ({
        studioId,
        page,
        perPage,
      }: {
        studioId: string;
        page: number;
        perPage: number;
      }) => {
        const all = catalog[studioId] ?? [];
        return Promise.resolve({
          total: all.length,
          scenes: all.slice((page - 1) * perPage, page * perPage),
        });
      },
    );
  });
  afterEach(() => jest.useRealTimers());

  it('requests only what was added after it was turned on', async () => {
    release('before', at(-1));
    release('after', at(HOUR));
    await expect(service.runIfDue()).resolves.toEqual({
      processedCount: 1,
      updatedCount: 1,
    });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledWith('after', {
      rootFolderPath: '/data',
      qualityProfileId: 1,
      monitored: true,
      searchForMovie: true,
      tags: [],
    });
  });

  it('continues with the oldest scenes on the next days', async () => {
    studios[0].maxPerDay = 2;
    for (let n = 1; n <= 5; n += 1) {
      release(`scene-${n}`, at(n * 60_000));
    }
    await service.runIfDue();
    await service.runIfDue();
    expect(requested()).toEqual(['scene-1', 'scene-2']);

    jest.setSystemTime(at(DAY));
    await service.runIfDue();
    expect(requested().slice(2)).toEqual(['scene-3', 'scene-4']);
    jest.setSystemTime(at(3 * DAY));
    await service.runIfDue();
    await service.runIfDue();
    expect(requested().slice(4)).toEqual(['scene-5']);
  });

  it('reads every page of a large release', async () => {
    studios[0].maxPerDay = 1;
    for (let n = 1; n <= 250; n += 1) {
      release(`scene-${n}`, at(n * 1_000));
    }
    await service.runIfDue();
    expect(getNewest).toHaveBeenCalledTimes(3);
    expect(scenes).toHaveLength(250);
  });

  it('leaves out old releases that are only new in the catalog', async () => {
    release('old', at(HOUR), '2019-04-01');
    release('old-year', at(HOUR), '2025');
    release('recent', at(HOUR), '2026-05-03');
    release('this-year', at(HOUR), '2026');
    release('this-month', at(HOUR), '2026-05');
    release('no-date', at(HOUR), null);
    await service.runIfDue();
    expect(requested().sort()).toEqual([
      'no-date',
      'recent',
      'this-month',
      'this-year',
    ]);
  });

  it('skips known and excluded scenes without counting them', async () => {
    studios[0].maxPerDay = 1;
    ['known', 'excluded', 'in-whisparr', 'gone', 'new'].forEach((id, index) =>
      release(id, at(index * 60_000 + 1)),
    );
    knownIds.add('known');
    getExcludedIds.mockResolvedValue(new Set(['excluded']));
    submit.mockImplementation((id: string) =>
      id === 'gone'
        ? Promise.reject(new NotFoundException())
        : Promise.resolve({ alreadyExists: id === 'in-whisparr' }),
    );
    await service.runIfDue();
    expect(requested()).toEqual(['in-whisparr', 'gone', 'new']);
    expect(scene('excluded')).toMatchObject({ status: 'SKIPPED' });
    expect(scene('new')).toMatchObject({ status: 'REQUESTED' });
  });

  it('requests nothing from an excluded studio', async () => {
    release('scene', at(HOUR));
    getExcludedIds.mockResolvedValue(new Set(['studio-1']));
    await service.runIfDue();
    expect(submit).not.toHaveBeenCalled();
  });

  it('requests nothing when the exclusions cannot be read', async () => {
    release('scene', at(HOUR));
    getExcludedIds.mockRejectedValue(new Error('down'));
    await expect(service.runIfDue()).rejects.toThrow('down');
    expect(submit).not.toHaveBeenCalled();
    expect(scene('scene')).toMatchObject({ status: 'PENDING' });
  });

  it.each([
    new WhisparrRefusedException('not found'),
    new SceneIncompleteException('no title'),
  ])('tries a refused scene again later: %p', async (error) => {
    release('refused', at(1));
    release('fine', at(2));
    submit.mockImplementation((id: string) =>
      id === 'refused'
        ? Promise.reject(error)
        : Promise.resolve({ alreadyExists: false }),
    );
    await service.runIfDue();
    await service.runIfDue();
    expect(requested()).toEqual(['refused', 'fine']);
    expect(scene('refused')).toMatchObject({
      status: 'PENDING',
      lastError: error.message,
    });

    jest.setSystemTime(at(9 * HOUR));
    await service.runIfDue();
    expect(requested()).toEqual(['refused', 'fine', 'refused']);
    jest.setSystemTime(at(15 * DAY));
    await service.runIfDue();
    expect(scene('refused')).toMatchObject({ status: 'FAILED' });
    jest.setSystemTime(at(16 * DAY));
    await service.runIfDue();
    expect(submit).toHaveBeenCalledTimes(4);
  });

  it('stops when Whisparr is down, and counts a request that did arrive', async () => {
    studios[0].maxPerDay = 1;
    release('first', at(1));
    release('second', at(2));
    submit.mockRejectedValueOnce(new Error('timeout'));
    await expect(service.runIfDue()).rejects.toThrow('timeout');
    expect(requested()).toEqual(['first']);

    knownIds.add('first');
    submit.mockResolvedValue({ alreadyExists: true });
    await service.runIfDue();
    expect(requested()).toEqual(['first', 'first']);
    expect(scene('first')).toMatchObject({ status: 'REQUESTED' });
  });

  it('stops at once when it is turned off', async () => {
    release('first', at(1));
    release('second', at(2));
    submit.mockImplementation(() => {
      studios[0].enabled = false;
      scenes = [];
      return Promise.resolve({ alreadyExists: false });
    });
    await service.runIfDue();
    expect(requested()).toEqual(['first']);
    // Still counts for the limit of today.
    expect(scenes).toEqual([
      expect.objectContaining({ sceneId: 'first', status: 'REQUESTED' }),
    ]);
  });

  it('ignores a search that began before it was turned off and on again', async () => {
    release('scene', at(HOUR));
    getNewest.mockImplementationOnce(() => {
      studios[0].enabledAt = at(2 * HOUR);
      return Promise.resolve({ total: 1, scenes: catalog['studio-1'] });
    });
    await service.runIfDue();
    expect(scenes).toEqual([]);
  });

  it('goes on with other studios when one fails, and reports the error', async () => {
    addStudio('studio-2');
    release('scene', at(HOUR), '2026-06-01', 'studio-2');
    getNewest.mockRejectedValueOnce(new Error('bad studio'));
    await expect(service.runIfDue()).rejects.toThrow('bad studio');
    expect(requested()).toEqual(['scene']);
  });

  it('stops searching when the catalog is down', async () => {
    ['2', '3', '4', '5'].forEach((n) => addStudio(`studio-${n}`));
    getNewest.mockRejectedValue(new Error('down'));
    await expect(service.runIfDue()).rejects.toThrow('down');
    expect(getNewest).toHaveBeenCalledTimes(3);
  });

  it('keeps scenes waiting until the defaults are chosen', async () => {
    release('scene', at(HOUR));
    getDefaults.mockResolvedValue(null);
    await expect(service.runIfDue()).rejects.toThrow('Choose a root folder');
    expect(scene('scene')).toMatchObject({ status: 'PENDING' });
  });

  it('runs once an hour, and only for studios that are on', async () => {
    finishedAt = at(HOUR + 1);
    await expect(service.runIfDue()).resolves.toBeNull();
    finishedAt = at(HOUR);
    await expect(service.runIfDue()).resolves.not.toBeNull();
    studios[0].enabled = false;
    await expect(service.runIfDue()).resolves.toBeNull();
    expect(getNewest).toHaveBeenCalledTimes(1);
  });
});
