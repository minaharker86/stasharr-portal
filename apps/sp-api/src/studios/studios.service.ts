import { BadRequestException, Injectable } from '@nestjs/common';
import {
  StudioIndexService,
  type StudioIndexQuery,
} from '../indexing/studio-index.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CatalogProviderService,
  type ConfiguredCatalogProvider,
} from '../providers/catalog/catalog-provider.service';
import { StashdbSortDirection } from '../providers/stashdb/stashdb.adapter';
import { StashdbAdapter } from '../providers/stashdb/stashdb.adapter';
import { StudioDetailsDto } from './dto/studio-details.dto';
import { StudioFeedItemDto } from './dto/studio-feed-item.dto';
import { StudioFeedResponseDto } from './dto/studio-feed-response.dto';
import { StudioSort } from './dto/studios-query.dto';

interface StudioList {
  total: number;
  studios: Omit<StudioFeedItemDto, 'autoRequest'>[];
}

@Injectable()
export class StudiosService {
  private static readonly DEFAULT_PAGE = 1;
  private static readonly DEFAULT_PER_PAGE = 24;
  private static readonly DEFAULT_SORT: StudioSort = 'NAME';
  private static readonly DEFAULT_DIRECTION: StashdbSortDirection = 'ASC';

  constructor(
    private readonly catalogProviderService: CatalogProviderService,
    private readonly stashdbAdapter: StashdbAdapter,
    private readonly studioIndexService: StudioIndexService,
    private readonly prisma: PrismaService,
  ) {}

  async getStudiosFeed(
    page = StudiosService.DEFAULT_PAGE,
    perPage = StudiosService.DEFAULT_PER_PAGE,
    filters?: {
      name?: string;
      sort?: StudioSort;
      direction?: StashdbSortDirection;
      favoritesOnly?: boolean;
      hideEmpty?: boolean;
      autoRequestOnly?: boolean;
    },
  ): Promise<StudioFeedResponseDto> {
    const provider =
      await this.catalogProviderService.getConfiguredCatalogProvider();
    const query = {
      page,
      perPage,
      name: filters?.name,
      sort: filters?.sort ?? StudiosService.DEFAULT_SORT,
      direction: filters?.direction ?? StudiosService.DEFAULT_DIRECTION,
      favoritesOnly: filters?.favoritesOnly === true,
    };

    const autoRequestOnly = filters?.autoRequestOnly === true;
    const autoRequestIds = await this.findAutoRequestIds(provider);
    const indexed = await this.studioIndexService.findStudios(provider, {
      ...query,
      hideEmpty: filters?.hideEmpty === true,
      ...(autoRequestOnly ? { ids: [...autoRequestIds] } : {}),
    });
    // The catalog cannot filter by a setting of Stasharr, so without the index nothing is found.
    const { total, studios }: StudioList =
      indexed ??
      (autoRequestOnly
        ? { total: 0, studios: [] }
        : await this.loadLive(provider, query));

    return {
      total,
      page,
      perPage,
      hasMore: page * perPage < total,
      sceneCountsReady: indexed !== null,
      items: studios.map((studio) => ({
        id: studio.id,
        name: studio.name,
        isFavorite: studio.isFavorite,
        imageUrl: studio.imageUrl,
        parentStudio: studio.parentStudio,
        childStudios: studio.childStudios,
        sceneCount: studio.sceneCount,
        autoRequest: autoRequestIds.has(studio.id),
      })),
    };
  }

  private async findAutoRequestIds({
    providerKey,
  }: ConfiguredCatalogProvider): Promise<Set<string>> {
    const settings = await this.prisma.studioAutoRequest.findMany({
      where: { providerKey, enabled: true },
      select: { studioId: true },
    });
    return new Set(settings.map(({ studioId }) => studioId));
  }

  /** The catalog has no scene counts in its list of studios. */
  private async loadLive(
    { baseUrl, apiKey }: ConfiguredCatalogProvider,
    query: Omit<StudioIndexQuery, 'hideEmpty' | 'ids'>,
  ): Promise<StudioList> {
    const { total, studios } = await this.stashdbAdapter.getStudiosFeed({
      baseUrl,
      apiKey,
      ...query,
    });
    return {
      total,
      studios: studios.map((studio) => ({ ...studio, sceneCount: null })),
    };
  }

  async getStudioById(studioId: string): Promise<StudioDetailsDto> {
    const normalizedStudioId = studioId.trim();
    if (!normalizedStudioId) {
      throw new BadRequestException('Studio id is required.');
    }

    const config = await this.getActiveCatalogConfig();
    const studio = await this.stashdbAdapter.getStudioById(
      normalizedStudioId,
      config,
    );

    return {
      id: studio.id,
      name: studio.name,
      aliases: studio.aliases,
      deleted: studio.deleted,
      isFavorite: studio.isFavorite,
      createdAt: studio.createdAt,
      updatedAt: studio.updatedAt,
      imageUrl: studio.imageUrl,
      images: studio.images,
      urls: studio.urls,
      parentStudio: studio.parentStudio,
      childStudios: studio.childStudios,
    };
  }

  private async getActiveCatalogConfig(): Promise<{
    baseUrl: string;
    apiKey: string | null;
  }> {
    const catalogProvider =
      await this.catalogProviderService.getConfiguredCatalogProvider();

    return {
      baseUrl: catalogProvider.baseUrl,
      apiKey: catalogProvider.apiKey,
    };
  }
}
