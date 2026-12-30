import { NotFoundException } from '@nestjs/common';
import { StudioIndexService } from '../indexing/studio-index.service';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogProviderService } from '../providers/catalog/catalog-provider.service';
import { StashdbAdapter } from '../providers/stashdb/stashdb.adapter';
import { StudiosService } from './studios.service';

describe('StudiosService', () => {
  const catalogProviderService = {
    getConfiguredCatalogProvider: jest.fn(),
  } as unknown as CatalogProviderService;

  const stashdbAdapter = {
    getStudiosFeed: jest.fn(),
    getStudioById: jest.fn(),
  } as unknown as StashdbAdapter;

  const findStudios = jest.fn();
  const studioIndexService = {
    findStudios,
  } as unknown as StudioIndexService;

  const findAutoRequests = jest.fn();
  const prisma = {
    studioAutoRequest: { findMany: findAutoRequests },
  } as unknown as PrismaService;

  const stashdbIntegration = {
    integrationType: 'STASHDB',
    providerKey: 'STASHDB',
    label: 'StashDB',
    baseUrl: 'http://stashdb.local/graphql',
    apiKey: 'stashdb-key',
  };

  let service: StudiosService;

  beforeEach(() => {
    jest.clearAllMocks();
    findStudios.mockResolvedValue(null);
    findAutoRequests.mockResolvedValue([]);
    service = new StudiosService(
      catalogProviderService,
      stashdbAdapter,
      studioIndexService,
      prisma,
    );

    catalogProviderService.getConfiguredCatalogProvider = jest
      .fn()
      .mockResolvedValue(stashdbIntegration);

    stashdbAdapter.getStudiosFeed = jest.fn().mockResolvedValue({
      total: 1,
      studios: [
        {
          id: 'studio-1',
          name: 'Studio One',
          isFavorite: true,
          imageUrl: 'http://studio-image',
          parentStudio: null,
          childStudios: [{ id: 'child-1', name: 'Studio Child' }],
        },
      ],
    });
    stashdbAdapter.getStudioById = jest.fn().mockResolvedValue({
      id: 'studio-1',
      name: 'Studio One',
      aliases: ['Alias One'],
      deleted: false,
      isFavorite: true,
      createdAt: '2024-01-01',
      updatedAt: '2024-02-01',
      imageUrl: 'http://studio-image',
      images: [
        {
          id: 'img-1',
          url: 'http://studio-image',
          width: 400,
          height: 220,
        },
      ],
      urls: [
        {
          url: 'https://stashdb.org/studios/studio-1',
          type: 'DETAILS',
          siteName: 'StashDB',
          siteUrl: 'https://stashdb.org',
          siteIcon: null,
        },
      ],
      parentStudio: {
        id: 'parent-1',
        name: 'Parent Studio',
        aliases: ['Parent Alias'],
        isFavorite: false,
        urls: [],
      },
      childStudios: [
        {
          id: 'child-1',
          name: 'Child Studio',
          aliases: [],
          deleted: false,
          isFavorite: false,
          createdAt: null,
          updatedAt: null,
          imageUrl: null,
        },
      ],
    });
  });

  it('uses default query behavior for studios feed', async () => {
    await expect(service.getStudiosFeed()).resolves.toEqual({
      total: 1,
      page: 1,
      perPage: 24,
      hasMore: false,
      sceneCountsReady: false,
      items: [
        {
          id: 'studio-1',
          name: 'Studio One',
          isFavorite: true,
          imageUrl: 'http://studio-image',
          parentStudio: null,
          childStudios: [{ id: 'child-1', name: 'Studio Child' }],
          sceneCount: null,
          autoRequest: false,
        },
      ],
    });

    expect(stashdbAdapter.getStudiosFeed).toHaveBeenCalledWith({
      baseUrl: stashdbIntegration.baseUrl,
      apiKey: stashdbIntegration.apiKey,
      page: 1,
      perPage: 24,
      name: undefined,
      sort: 'NAME',
      direction: 'ASC',
      favoritesOnly: false,
    });
  });

  it('serves studios from the index once it is ready', async () => {
    findStudios.mockResolvedValue({
      total: 30,
      studios: [
        {
          id: 'studio-1',
          name: 'Studio One',
          isFavorite: false,
          imageUrl: null,
          parentStudio: null,
          childStudios: [],
          sceneCount: 12,
        },
      ],
    });

    await expect(
      service.getStudiosFeed(1, 24, { hideEmpty: true }),
    ).resolves.toMatchObject({
      total: 30,
      hasMore: true,
      sceneCountsReady: true,
      items: [{ id: 'studio-1', sceneCount: 12 }],
    });

    expect(findStudios).toHaveBeenCalledWith(stashdbIntegration, {
      page: 1,
      perPage: 24,
      name: undefined,
      sort: 'NAME',
      direction: 'ASC',
      favoritesOnly: false,
      hideEmpty: true,
    });
    expect(stashdbAdapter.getStudiosFeed).not.toHaveBeenCalled();
  });

  it('marks and finds the studios with automatic requests', async () => {
    findAutoRequests.mockResolvedValue([{ studioId: 'studio-1' }]);
    await expect(service.getStudiosFeed()).resolves.toMatchObject({
      items: [{ id: 'studio-1', autoRequest: true }],
    });
    expect(findAutoRequests).toHaveBeenCalledWith({
      where: { providerKey: 'STASHDB', enabled: true },
      select: { studioId: true },
    });
    expect(findStudios).toHaveBeenLastCalledWith(
      stashdbIntegration,
      expect.not.objectContaining({ ids: expect.anything() as unknown }),
    );

    await service.getStudiosFeed(1, 24, { autoRequestOnly: true });
    expect(findStudios).toHaveBeenLastCalledWith(
      stashdbIntegration,
      expect.objectContaining({ ids: ['studio-1'] }),
    );
  });

  it('finds no studios with automatic requests until the index is ready', async () => {
    await expect(
      service.getStudiosFeed(1, 24, { autoRequestOnly: true }),
    ).resolves.toMatchObject({ total: 0, items: [], sceneCountsReady: false });
    expect(stashdbAdapter.getStudiosFeed).not.toHaveBeenCalled();
  });

  it('forwards selected studios filters to stashdb adapter', async () => {
    await service.getStudiosFeed(2, 25, {
      name: 'brazz',
      sort: 'UPDATED_AT',
      favoritesOnly: true,
    });

    expect(stashdbAdapter.getStudiosFeed).toHaveBeenCalledWith({
      baseUrl: stashdbIntegration.baseUrl,
      apiKey: stashdbIntegration.apiKey,
      page: 2,
      perPage: 25,
      name: 'brazz',
      sort: 'UPDATED_AT',
      direction: 'ASC',
      favoritesOnly: true,
    });
  });

  it('forwards explicit studios feed direction', async () => {
    await service.getStudiosFeed(1, 50, {
      sort: 'NAME',
      direction: 'DESC',
    });

    expect(stashdbAdapter.getStudiosFeed).toHaveBeenCalledWith({
      baseUrl: stashdbIntegration.baseUrl,
      apiKey: stashdbIntegration.apiKey,
      page: 1,
      perPage: 50,
      name: undefined,
      sort: 'NAME',
      direction: 'DESC',
      favoritesOnly: false,
    });
  });

  it('uses the active FANSDB provider for studio discovery', async () => {
    catalogProviderService.getConfiguredCatalogProvider = jest
      .fn()
      .mockResolvedValue({
        integrationType: 'FANSDB',
        providerKey: 'FANSDB',
        label: 'FansDB',
        baseUrl: 'http://fansdb.local/graphql',
        apiKey: 'fansdb-key',
      });

    await service.getStudiosFeed();

    expect(stashdbAdapter.getStudiosFeed).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: 'http://fansdb.local/graphql',
        apiKey: 'fansdb-key',
      }),
    );
  });

  it('returns normalized studio details by id', async () => {
    await expect(service.getStudioById('studio-1')).resolves.toEqual({
      id: 'studio-1',
      name: 'Studio One',
      aliases: ['Alias One'],
      deleted: false,
      isFavorite: true,
      createdAt: '2024-01-01',
      updatedAt: '2024-02-01',
      imageUrl: 'http://studio-image',
      images: [
        {
          id: 'img-1',
          url: 'http://studio-image',
          width: 400,
          height: 220,
        },
      ],
      urls: [
        {
          url: 'https://stashdb.org/studios/studio-1',
          type: 'DETAILS',
          siteName: 'StashDB',
          siteUrl: 'https://stashdb.org',
          siteIcon: null,
        },
      ],
      parentStudio: {
        id: 'parent-1',
        name: 'Parent Studio',
        aliases: ['Parent Alias'],
        isFavorite: false,
        urls: [],
      },
      childStudios: [
        {
          id: 'child-1',
          name: 'Child Studio',
          aliases: [],
          deleted: false,
          isFavorite: false,
          createdAt: null,
          updatedAt: null,
          imageUrl: null,
        },
      ],
    });

    expect(stashdbAdapter.getStudioById).toHaveBeenCalledWith('studio-1', {
      baseUrl: stashdbIntegration.baseUrl,
      apiKey: stashdbIntegration.apiKey,
    });
  });

  it('rejects studio details fetch when id is empty', async () => {
    await expect(service.getStudioById('   ')).rejects.toThrow(
      'Studio id is required.',
    );
  });

  it('propagates not-found when studio details are missing', async () => {
    stashdbAdapter.getStudioById = jest
      .fn()
      .mockRejectedValue(new NotFoundException('missing'));

    await expect(service.getStudioById('studio-404')).rejects.toThrow(
      NotFoundException,
    );
  });
});
